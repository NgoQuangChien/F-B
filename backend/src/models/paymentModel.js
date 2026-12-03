
const { pool } = require("../configs/database");
const crypto = require("crypto");
const { getIO } = require("../configs/socket");

// =====================================================
// 1. PHÁT THÔNG BÁO ĐƠN HÀNG MỚI
// =====================================================

const emitNewOrderNotification = (order) => {
    try {
        const io = getIO();

        const orderId = Number(order.orderId);
        const businessId = Number(order.businessId);

        if (
            !Number.isInteger(orderId) ||
            orderId <= 0 ||
            !Number.isInteger(businessId) ||
            businessId <= 0
        ) {
            throw new Error("Thông tin đơn hàng không hợp lệ");
        }

        const room = `business_${businessId}`;

        const data = {
            orderId,
            businessId,
            orderCode: order.orderCode,
            message: "Bạn có đơn hàng mới cần xác nhận"
        };

        io.to(room).emit("newOrder", data);

        console.log("[SOCKET] newOrder:", data);

        console.log(
            `[SOCKET] Số kết nối trong ${room}:`,
            io.sockets.adapter.rooms.get(room)?.size || 0
        );

        return true;

    } catch (error) {
        console.error(
            "[SOCKET] Không thể phát newOrder:",
            error.message
        );

        return false;
    }
};

const paymentModel = {

    // =====================================================
    // 2. LẤY ĐƠN HÀNG ĐỂ THANH TOÁN
    // =====================================================

    getOrderForPayment: async (orderId, userId) => {
        const [rows] = await pool.query(
            `SELECT
                orderId,
                userId,
                orderCode,
                totalAmount,
                orderStatus,
                paymentStatus
             FROM Orders
             WHERE orderId = ?
               AND userId = ?`,
            [orderId, userId]
        );

        return rows[0] || null;
    },

    // =====================================================
    // 3. TẠO LẦN THỬ THANH TOÁN
    // =====================================================

    createPaymentAttempt: async (order) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const [orders] = await connection.query(
                `SELECT *
                 FROM Orders
                 WHERE orderId = ?
                   AND userId = ?
                 FOR UPDATE`,
                [order.orderId, order.userId]
            );

            if (!orders.length) {
                throw new Error("Không tìm thấy đơn hàng");
            }

            const currentOrder = orders[0];

            if (currentOrder.paymentStatus === "PAID") {
                throw new Error("Đơn hàng đã được thanh toán");
            }

            if (
                ["CANCELLED", "REJECTED"].includes(
                    currentOrder.orderStatus
                )
            ) {
                throw new Error(
                    "Đơn hàng đã bị hủy hoặc từ chối"
                );
            }

            if (currentOrder.orderStatus !== "PENDING_PAYMENT") {
                throw new Error(
                    "Đơn hàng không ở trạng thái chờ thanh toán"
                );
            }

            const [activePayments] = await connection.query(
                `SELECT paymentId, paymentStatus
                 FROM Payments
                 WHERE orderId = ?
                   AND paymentStatus IN (
                       'CREATED',
                       'APPROVED',
                       'CAPTURING',
                       'CAPTURE_UNKNOWN'
                   )
                 LIMIT 1
                 FOR UPDATE`,
                [currentOrder.orderId]
            );

            if (activePayments.length) {
                throw new Error(
                    "Đơn hàng đang có giao dịch thanh toán chưa được xử lý"
                );
            }

            const originalAmount = Number(
                currentOrder.totalAmount
            );

            const exchangeRate = Number(
                process.env.VND_PER_USD
            );

            if (
                !Number.isFinite(originalAmount) ||
                originalAmount <= 0 ||
                !Number.isFinite(exchangeRate) ||
                exchangeRate <= 0
            ) {
                throw new Error(
                    "Số tiền hoặc tỷ giá thanh toán không hợp lệ"
                );
            }

            const amount = (
                originalAmount / exchangeRate
            ).toFixed(2);

            const requestId = crypto.randomUUID();

            const [result] = await connection.query(
                `INSERT INTO Payments (
                    orderId,
                    amount,
                    currency,
                    originalAmount,
                    originalCurrency,
                    exchangeRate,
                    paymentStatus,
                    requestId
                ) VALUES (?, ?, 'USD', ?, 'VND', ?, 'CREATED', ?)`,
                [
                    currentOrder.orderId,
                    amount,
                    originalAmount,
                    exchangeRate,
                    requestId
                ]
            );

            await connection.commit();

            return {
                paymentId: result.insertId,
                orderId: currentOrder.orderId,
                orderCode: currentOrder.orderCode,
                amount,
                currency: "USD",
                requestId,
                paymentStatus: "CREATED"
            };

        } catch (error) {
            await connection.rollback();
            throw error;

        } finally {
            connection.release();
        }
    },

    // =====================================================
    // 4. LƯU PAYPAL ORDER ID
    // =====================================================

    updatePaypalOrder: async (paymentId, paypalOrderId) => {
        if (!paypalOrderId) {
            throw new Error("Thiếu PayPal Order ID");
        }

        const [result] = await pool.query(
            `UPDATE Payments
             SET paypalOrderId = ?
             WHERE paymentId = ?
               AND paymentStatus = 'CREATED'
               AND (
                   paypalOrderId IS NULL
                   OR paypalOrderId = ?
               )`,
            [paypalOrderId, paymentId, paypalOrderId]
        );

        if (result.affectedRows === 0) {
            const [rows] = await pool.query(
                `SELECT paypalOrderId
                 FROM Payments
                 WHERE paymentId = ?`,
                [paymentId]
            );

            if (
                !rows.length ||
                rows[0].paypalOrderId !== paypalOrderId
            ) {
                throw new Error(
                    "Không thể cập nhật PayPal Order ID"
                );
            }
        }
    },

    // =====================================================
    // 5. ĐÁNH DẤU ĐANG CAPTURE
    // =====================================================

    markCapturing: async (paymentId) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const [payments] = await connection.query(
                `SELECT *
                 FROM Payments
                 WHERE paymentId = ?
                 FOR UPDATE`,
                [paymentId]
            );

            if (!payments.length) {
                throw new Error("Không tìm thấy giao dịch");
            }

            const payment = payments[0];

            if (payment.paymentStatus === "PAID") {
                await connection.commit();
                return payment;
            }

            if (!payment.paypalOrderId) {
                throw new Error(
                    "Giao dịch chưa có PayPal Order ID"
                );
            }

            if (
                ![
                    "CREATED",
                    "APPROVED",
                    "CAPTURE_UNKNOWN",
                    "CAPTURING"
                ].includes(payment.paymentStatus)
            ) {
                throw new Error(
                    "Giao dịch không thể thực hiện Capture"
                );
            }

            const captureRequestId =
                payment.captureRequestId ||
                crypto.randomUUID();

            await connection.query(
                `UPDATE Payments
                 SET paymentStatus = 'CAPTURING',
                     captureRequestId = ?
                 WHERE paymentId = ?`,
                [captureRequestId, paymentId]
            );

            await connection.commit();

            return {
                ...payment,
                paymentStatus: "CAPTURING",
                captureRequestId
            };

        } catch (error) {
            await connection.rollback();
            throw error;

        } finally {
            connection.release();
        }
    },

    // =====================================================
    // 6. CẬP NHẬT THANH TOÁN THÀNH CÔNG
    // =====================================================

    completePayment: async ({
        paymentId,
        captureId
    }) => {
        const connection = await pool.getConnection();

        let orderForNotification = null;

        try {
            await connection.beginTransaction();

            if (!captureId) {
                throw new Error("Thiếu PayPal Capture ID");
            }

            // ----------------------------------
            // KHÓA GIAO DỊCH
            // ----------------------------------

            const [payments] = await connection.query(
                `SELECT *
                 FROM Payments
                 WHERE paymentId = ?
                 FOR UPDATE`,
                [paymentId]
            );

            if (!payments.length) {
                throw new Error("Không tìm thấy giao dịch");
            }

            const payment = payments[0];

            // ----------------------------------
            // KHÓA ĐƠN HÀNG
            // ----------------------------------

            const [orders] = await connection.query(
                `SELECT *
                 FROM Orders
                 WHERE orderId = ?
                 FOR UPDATE`,
                [payment.orderId]
            );

            if (!orders.length) {
                throw new Error("Không tìm thấy đơn hàng");
            }

            const order = orders[0];

            // ----------------------------------
            // ĐÃ THANH TOÁN TRƯỚC ĐÓ
            // ----------------------------------

            if (payment.paymentStatus === "PAID") {

                if (
                    payment.captureId &&
                    payment.captureId !== captureId
                ) {
                    throw new Error(
                        "Capture ID không khớp với giao dịch đã thanh toán"
                    );
                }

                // Chỉ phát lại nếu đơn vẫn đang chờ quán xác nhận.
                // Không phát lại khi quán đã nhận hoặc xử lý đơn.
                if (
                    order.paymentStatus === "PAID" &&
                    order.orderStatus === "PENDING_CONFIRMATION"
                ) {
                    orderForNotification = {
                        orderId: order.orderId,
                        businessId: order.businessId,
                        orderCode: order.orderCode
                    };
                }

                await connection.commit();

                console.log(
                    `[PAYMENT] Giao dịch ${paymentId} đã PAID trước đó`
                );

            } else {

                // ----------------------------------
                // KIỂM TRA TRẠNG THÁI ĐƠN HÀNG
                // ----------------------------------

                if (order.paymentStatus === "PAID") {
                    throw new Error(
                        "Đơn hàng đã có giao dịch thanh toán thành công khác"
                    );
                }

                if (order.orderStatus !== "PENDING_PAYMENT") {
                    throw new Error(
                        "Đơn hàng không còn ở trạng thái chờ thanh toán"
                    );
                }

                // ----------------------------------
                // KIỂM TRA GIAO DỊCH PAID KHÁC
                // ----------------------------------

                const [otherPayments] = await connection.query(
                    `SELECT paymentId
                     FROM Payments
                     WHERE orderId = ?
                       AND paymentStatus = 'PAID'
                       AND paymentId <> ?
                     LIMIT 1`,
                    [payment.orderId, paymentId]
                );

                if (otherPayments.length) {
                    throw new Error(
                        "Đơn hàng đã được thanh toán"
                    );
                }

                // ----------------------------------
                // CẬP NHẬT PAYMENTS
                // ----------------------------------

                await connection.query(
                    `UPDATE Payments
                     SET captureId = ?,
                         paymentStatus = 'PAID',
                         paidAt = CURRENT_TIMESTAMP
                     WHERE paymentId = ?`,
                    [captureId, paymentId]
                );

                // ----------------------------------
                // CẬP NHẬT ORDERS
                // ----------------------------------

                await connection.query(
                    `UPDATE Orders
                     SET paymentStatus = 'PAID',
                         orderStatus = 'PENDING_CONFIRMATION'
                     WHERE orderId = ?`,
                    [payment.orderId]
                );

                // ----------------------------------
                // GHI LỊCH SỬ ĐƠN HÀNG
                // ----------------------------------

                await connection.query(
                    `INSERT INTO OrderStatusHistory (
                        orderId,
                        oldStatus,
                        newStatus,
                        changedBy,
                        description,
                        createdAt
                    ) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
                    [
                        payment.orderId,
                        order.orderStatus,
                        "PENDING_CONFIRMATION",
                        order.userId,
                        "Khách hàng đã thanh toán PayPal thành công. Đơn hàng đang chờ quán xác nhận."
                    ]
                );

                orderForNotification = {
                    orderId: order.orderId,
                    businessId: order.businessId,
                    orderCode: order.orderCode
                };

                // ----------------------------------
                // COMMIT DATABASE
                // ----------------------------------

                await connection.commit();

                console.log(
                    `[PAYMENT] Thanh toán thành công - Payment: ${paymentId}, Order: ${order.orderId}`
                );
            }

        } catch (error) {
            await connection.rollback();
            throw error;

        } finally {
            connection.release();
        }

        // ----------------------------------
        // PHÁT SOCKET SAU KHI COMMIT
        // ----------------------------------

        if (orderForNotification) {
            emitNewOrderNotification(orderForNotification);
        }
    },

    // =====================================================
    // 7. CẬP NHẬT TRẠNG THÁI GIAO DỊCH
    // =====================================================

    updatePaymentStatus: async (paymentId, status) => {
        const allowedStatuses = [
            "CREATED",
            "APPROVED",
            "CAPTURING",
            "CAPTURE_UNKNOWN",
            "FAILED",
            "CANCELLED"
        ];

        if (!allowedStatuses.includes(status)) {
            throw new Error(
                "Trạng thái thanh toán không hợp lệ"
            );
        }

        await pool.query(
            `UPDATE Payments
             SET paymentStatus = ?
             WHERE paymentId = ?
               AND paymentStatus <> 'PAID'`,
            [status, paymentId]
        );
    },

    // =====================================================
    // 8. LẤY THÔNG TIN GIAO DỊCH
    // =====================================================

    getPaymentById: async (paymentId, userId) => {
        const [rows] = await pool.query(
            `SELECT
                p.*,
                o.orderCode,
                o.totalAmount,
                o.orderStatus,
                o.paymentStatus AS orderPaymentStatus
             FROM Payments p
             INNER JOIN Orders o
                ON o.orderId = p.orderId
             WHERE p.paymentId = ?
               AND o.userId = ?`,
            [paymentId, userId]
        );

        return rows[0] || null;
    },

    // =====================================================
    // 9. LỊCH SỬ THANH TOÁN CỦA ĐƠN HÀNG
    // =====================================================

    getPaymentsByOrder: async (orderId, userId) => {
        const [rows] = await pool.query(
            `SELECT
                p.*,
                o.orderCode,
                o.totalAmount,
                o.orderStatus,
                o.paymentStatus AS orderPaymentStatus
             FROM Payments p
             INNER JOIN Orders o
                ON o.orderId = p.orderId
             WHERE p.orderId = ?
               AND o.userId = ?
             ORDER BY p.createdAt DESC`,
            [orderId, userId]
        );

        return rows;
    }
};

module.exports = paymentModel;
