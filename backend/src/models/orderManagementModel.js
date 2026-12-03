
const { pool } = require("../configs/database");
const { getIO } = require("../configs/socket");
const orderModel = require("./orderModel");

// ==========================================
// CẤU HÌNH THỜI GIAN CHỜ XÁC NHẬN
// ==========================================

const CONFIRMATION_TIMEOUT_SECONDS = Number(
    process.env.ORDER_CONFIRMATION_TIMEOUT_SECONDS || 900
);

if (
    !Number.isSafeInteger(CONFIRMATION_TIMEOUT_SECONDS) ||
    CONFIRMATION_TIMEOUT_SECONDS <= 0
) {
    throw new Error(
        "ORDER_CONFIRMATION_TIMEOUT_SECONDS không hợp lệ"
    );
}

// ==========================================
// PHÁT THÔNG BÁO CHO KHÁCH HÀNG
// ==========================================

const emitOrderStatusUpdated = (order) => {
    try {
        const io = getIO();

        const data = {
            orderId: Number(order.orderId),
            userId: Number(order.userId),
            businessId: Number(order.businessId),
            orderStatus: order.orderStatus,
            paymentStatus: order.paymentStatus,
            message: order.message
        };

        if (
            !Number.isInteger(data.userId) ||
            data.userId <= 0
        ) {
            console.error(
                "[SOCKET] userId không hợp lệ, không thể gửi thông báo"
            );
            return false;
        }

        // Chỉ gửi đến khách hàng đặt đơn
        io.to(`user_${data.userId}`).emit(
            "orderStatusUpdated",
            data
        );

        console.log(
            "[SOCKET] orderStatusUpdated đã gửi đến khách hàng:",
            data
        );

        return true;

    } catch (error) {
        console.error(
            "[SOCKET] Lỗi phát thông báo trạng thái đơn hàng:",
            error.message
        );

        return false;
    }
};

const orderManagementModel = {
    // ==========================================
    // KIỂM TRA QUYỀN QUẢN LÝ QUÁN
    // ==========================================

    checkBusinessPermission: async (
        connection,
        userId,
        businessId
    ) => {
        const [businesses] = await connection.query(
            `SELECT businessId
             FROM Businesses
             WHERE businessId = ?
               AND userId = ?
             LIMIT 1`,
            [businessId, userId]
        );

        if (!businesses.length) {
            throw new Error(
                "Bạn không có quyền quản lý đơn hàng này"
            );
        }

        return true;
    },

    // ==========================================
    // LẤY DANH SÁCH ĐƠN HÀNG CỦA CHỦ QUÁN
    // ==========================================

    getOrdersByBusiness: async (userId, filters = {}) => {
        const connection = await pool.getConnection();

        try {
            let sql = `
                SELECT
                    o.orderId,
                    o.orderCode,
                    o.userId,
                    o.businessId,
                    o.subtotal,
                    o.deliveryFee,
                    o.discountAmount,
                    o.totalAmount,
                    o.totalAmountUsd,
                    o.note,
                    o.orderStatus,
                    o.paymentStatus,
                    o.createdAt,
                    o.updatedAt,

                    CASE
                        WHEN o.orderStatus = 'PENDING_CONFIRMATION'
                        THEN UNIX_TIMESTAMP(
                            DATE_ADD(
                                o.createdAt,
                                INTERVAL ? SECOND
                            )
                        ) * 1000
                        ELSE NULL
                    END AS confirmationDeadline,

                    d.deliveryId,
                    d.shipperId,
                    d.receiverName,
                    d.receiverPhone,
                    d.deliveryAddress,
                    d.deliveryStatus,
                    d.assignedAt,
                    d.pickedUpAt,
                    d.deliveredAt,

                    (
                        SELECT COUNT(*)
                        FROM OrderItems oi
                        WHERE oi.orderId = o.orderId
                    ) AS totalItems

                FROM Orders o

                INNER JOIN Businesses b
                    ON b.businessId = o.businessId

                LEFT JOIN OrderDelivery d
                    ON d.orderId = o.orderId

                WHERE b.userId = ?
            `;

            const params = [
                CONFIRMATION_TIMEOUT_SECONDS,
                userId
            ];

            if (filters.businessId) {
                sql += ` AND o.businessId = ?`;
                params.push(filters.businessId);
            }

            if (filters.orderStatus) {
                sql += ` AND o.orderStatus = ?`;
                params.push(filters.orderStatus);
            }

            if (filters.paymentStatus) {
                sql += ` AND o.paymentStatus = ?`;
                params.push(filters.paymentStatus);
            }

            if (filters.deliveryStatus) {
                sql += ` AND d.deliveryStatus = ?`;
                params.push(filters.deliveryStatus);
            }

            if (
                filters.keyword &&
                filters.keyword.trim()
            ) {
                sql += `
                    AND (
                        o.orderCode LIKE ?
                        OR d.receiverName LIKE ?
                        OR d.receiverPhone LIKE ?
                    )
                `;

                const keyword =
                    `%${filters.keyword.trim()}%`;

                params.push(
                    keyword,
                    keyword,
                    keyword
                );
            }

            sql += ` ORDER BY o.createdAt DESC`;

            const [rows] = await connection.query(
                sql,
                params
            );

            return rows;

        } finally {
            connection.release();
        }
    },

    // ==========================================
    // LẤY CHI TIẾT ĐƠN HÀNG
    // ==========================================

    getOrderDetail: async (userId, orderId) => {
        const connection = await pool.getConnection();

        try {
            const [orders] = await connection.query(
                `SELECT
                    o.*,

                    CASE
                        WHEN o.orderStatus = 'PENDING_CONFIRMATION'
                        THEN UNIX_TIMESTAMP(
                            DATE_ADD(
                                o.createdAt,
                                INTERVAL ? SECOND
                            )
                        ) * 1000
                        ELSE NULL
                    END AS confirmationDeadline,

                    d.deliveryId,
                    d.shipperId,
                    d.receiverName,
                    d.receiverPhone,
                    d.deliveryAddress,
                    d.latitude,
                    d.longitude,
                    d.deliveryNote,
                    d.deliveryStatus,
                    d.assignedAt,
                    d.pickedUpAt,
                    d.deliveredAt

                 FROM Orders o

                 INNER JOIN Businesses b
                    ON b.businessId = o.businessId

                 LEFT JOIN OrderDelivery d
                    ON d.orderId = o.orderId

                 WHERE o.orderId = ?
                   AND b.userId = ?

                 LIMIT 1`,
                [
                    CONFIRMATION_TIMEOUT_SECONDS,
                    orderId,
                    userId
                ]
            );

            if (!orders.length) {
                return null;
            }

            const order = orders[0];

            const [items] = await connection.query(
                `SELECT *
                 FROM OrderItems
                 WHERE orderId = ?
                 ORDER BY orderItemId ASC`,
                [orderId]
            );

            const [history] = await connection.query(
                `SELECT
                    historyId,
                    oldStatus,
                    newStatus,
                    changedBy,
                    description,
                    createdAt
                 FROM OrderStatusHistory
                 WHERE orderId = ?
                 ORDER BY createdAt ASC, historyId ASC`,
                [orderId]
            );

            return {
                ...order,
                items,
                history
            };

        } finally {
            connection.release();
        }
    },

    // ==========================================
    // QUÁN XÁC NHẬN HOẶC TỪ CHỐI ĐƠN HÀNG
    // ==========================================

    updateOrderStatus: async ({
        userId,
        orderId,
        newStatus,
        description
    }) => {
        let connection;

        try {
            const allowedStatuses = [
                "PREPARING",
                "REJECTED"
            ];

            if (!allowedStatuses.includes(newStatus)) {
                throw new Error(
                    "Trạng thái đơn hàng không hợp lệ"
                );
            }

            connection = await pool.getConnection();

            await connection.beginTransaction();

            const [orders] = await connection.query(
                `SELECT
                    orderId,
                    businessId,
                    orderStatus,
                    paymentStatus
                 FROM Orders
                 WHERE orderId = ?
                 FOR UPDATE`,
                [orderId]
            );

            if (!orders.length) {
                throw new Error(
                    "Không tìm thấy đơn hàng"
                );
            }

            const order = orders[0];

            await orderManagementModel.checkBusinessPermission(
                connection,
                userId,
                order.businessId
            );

            if (
                order.orderStatus !== "PENDING_CONFIRMATION"
            ) {
                throw new Error(
                    "Đơn hàng không còn ở trạng thái chờ xác nhận"
                );
            }

            await connection.commit();

            connection.release();
            connection = null;

            if (newStatus === "PREPARING") {
                return await orderModel.acceptOrder(
                    orderId,
                    order.businessId,
                    userId
                );
            }

            return await orderModel.rejectOrder(
                orderId,
                order.businessId,
                userId,
                description || "Quán từ chối đơn hàng"
            );

        } catch (error) {
            if (connection) {
                await connection.rollback();
            }

            throw error;

        } finally {
            if (connection) {
                connection.release();
            }
        }
    },

    // ==========================================
    // QUÁN XÁC NHẬN ĐÃ CHUẨN BỊ XONG
    // PREPARING -> READY
    // ==========================================

    markOrderReady: async ({
        userId,
        orderId
    }) => {
        const connection = await pool.getConnection();

        // Lưu thông tin để phát socket sau khi commit
        let notificationData = null;

        try {
            await connection.beginTransaction();

            // Lấy và khóa đơn hàng
            const [orders] = await connection.query(
                `SELECT
                    orderId,
                    userId,
                    businessId,
                    orderStatus,
                    paymentStatus
                 FROM Orders
                 WHERE orderId = ?
                 FOR UPDATE`,
                [orderId]
            );

            if (!orders.length) {
                throw new Error(
                    "Không tìm thấy đơn hàng"
                );
            }

            const order = orders[0];

            // Kiểm tra quyền sở hữu quán
            await orderManagementModel.checkBusinessPermission(
                connection,
                userId,
                order.businessId
            );

            // Chỉ cho phép PREPARING -> READY
            if (order.orderStatus !== "PREPARING") {
                throw new Error(
                    "Chỉ có thể xác nhận đơn hàng đang trong trạng thái chuẩn bị"
                );
            }

            // Cập nhật trạng thái đơn hàng
            await connection.query(
                `UPDATE Orders
                 SET orderStatus = 'READY',
                     updatedAt = NOW()
                 WHERE orderId = ?`,
                [orderId]
            );

            // Ghi lịch sử trạng thái
            await connection.query(
                `INSERT INTO OrderStatusHistory
                 (
                    orderId,
                    oldStatus,
                    newStatus,
                    changedBy,
                    description,
                    createdAt
                 )
                 VALUES (?, ?, ?, ?, ?, NOW())`,
                [
                    orderId,
                    "PREPARING",
                    "READY",
                    userId,
                    "Quán đã chuẩn bị xong đơn hàng"
                ]
            );

            // Chuẩn bị dữ liệu thông báo
            notificationData = {
                orderId: order.orderId,
                userId: order.userId,
                businessId: order.businessId,
                orderStatus: "READY",
                paymentStatus: order.paymentStatus,
                message: "Quán đã chuẩn bị xong đơn hàng"
            };

            // Commit trước khi phát thông báo
            await connection.commit();

        } catch (error) {
            await connection.rollback();
            throw error;

        } finally {
            connection.release();
        }

        // ======================================
        // PHÁT THÔNG BÁO SAU KHI COMMIT
        // CHỈ GỬI ĐẾN KHÁCH HÀNG ĐẶT ĐƠN
        // ======================================

        emitOrderStatusUpdated(notificationData);

        return {
            orderId: notificationData.orderId,
            orderStatus: "READY",
            message: "Quán đã chuẩn bị xong đơn hàng"
        };
    }
};

module.exports = orderManagementModel;
