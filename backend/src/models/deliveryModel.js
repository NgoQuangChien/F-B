
const { pool } = require("../configs/database");

const deliveryModel = {

    // ==========================================
    // 1. LẤY THÔNG TIN SHIPPER TỪ TÀI KHOẢN
    //
    // forUpdate = true:
    // Khóa hồ sơ shipper trong transaction
    // để tránh nhận nhiều đơn cùng lúc.
    // ==========================================

    getShipperByUserId: async (connection, userId, forUpdate = false) => {
        const [rows] = await connection.query(
            `SELECT
                shipperId,
                userId,
                status
             FROM shippers
             WHERE userId = ?
             LIMIT 1
             ${forUpdate ? "FOR UPDATE" : ""}`,
            [userId]
        );

        if (!rows.length) {
            throw new Error("Bạn chưa đăng ký hồ sơ shipper");
        }

        const shipper = rows[0];

        if (String(shipper.status).toLowerCase() !== "approved") {
            throw new Error("Hồ sơ shipper chưa được duyệt");
        }

        return shipper;
    },

    // ==========================================
    // 2. LẤY ẢNH XÁC NHẬN NHẬN HÀNG / GIAO HÀNG
    // Không lấy ảnh sự cố
    // ==========================================

    getDeliveryImagesById: async (connection, deliveryId) => {
        const [images] = await connection.query(
            `SELECT
                imageId,
                deliveryId,
                shipperId,
                imageType,
                imageUrl,
                description,
                createdAt
             FROM deliveryImage
             WHERE deliveryId = ?
               AND imageType IN ('PICKUP', 'DELIVERY')
             ORDER BY createdAt ASC`,
            [deliveryId]
        );

        return images;
    },

    // ==========================================
    // 3. UPLOAD ẢNH XÁC NHẬN NHẬN HÀNG / GIAO HÀNG
    //
    // PICKUP: tối đa 2 ảnh
    // DELIVERY: tối đa 2 ảnh
    // INCIDENT xử lý riêng
    // ==========================================

    addDeliveryImage: async ({
        userId,
        deliveryId,
        imageType,
        imageUrl,
        description
    }) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const shipper = await deliveryModel.getShipperByUserId(
                connection,
                userId
            );

            const type = String(imageType || "").toUpperCase();

            if (!["PICKUP", "DELIVERY"].includes(type)) {
                throw new Error(
                    "Loại ảnh chỉ được là PICKUP hoặc DELIVERY"
                );
            }

            if (!imageUrl) {
                throw new Error("Thiếu thông tin ảnh");
            }

            const [deliveries] = await connection.query(
                `SELECT
                    deliveryId,
                    shipperId,
                    deliveryStatus
                 FROM OrderDelivery
                 WHERE deliveryId = ?
                   AND shipperId = ?
                 FOR UPDATE`,
                [deliveryId, shipper.shipperId]
            );

            if (!deliveries.length) {
                throw new Error(
                    "Không tìm thấy đơn giao hàng hoặc bạn không có quyền"
                );
            }

            const delivery = deliveries[0];

            if (
                type === "PICKUP" &&
                delivery.deliveryStatus !== "ASSIGNED"
            ) {
                throw new Error(
                    "Chỉ được tải ảnh xác nhận nhận hàng khi đơn đang ở trạng thái ASSIGNED"
                );
            }

            if (
                type === "DELIVERY" &&
                delivery.deliveryStatus !== "DELIVERING"
            ) {
                throw new Error(
                    "Chỉ được tải ảnh xác nhận giao hàng khi đơn đang ở trạng thái DELIVERING"
                );
            }

            const [countRows] = await connection.query(
                `SELECT COUNT(*) AS total
                 FROM deliveryImage
                 WHERE deliveryId = ?
                   AND shipperId = ?
                   AND imageType = ?`,
                [
                    deliveryId,
                    shipper.shipperId,
                    type
                ]
            );

            const currentCount = Number(countRows[0].total);

            if (currentCount >= 2) {
                throw new Error(
                    type === "PICKUP"
                        ? "Đơn hàng đã có đủ 2 ảnh xác nhận nhận hàng"
                        : "Đơn hàng đã có đủ 2 ảnh xác nhận giao hàng"
                );
            }

            const [result] = await connection.query(
                `INSERT INTO deliveryImage (
                    deliveryId,
                    shipperId,
                    imageType,
                    imageUrl,
                    description,
                    createdAt,
                    updatedAt
                ) VALUES (?, ?, ?, ?, ?, NOW(), NOW())`,
                [
                    deliveryId,
                    shipper.shipperId,
                    type,
                    imageUrl,
                    description || null
                ]
            );

            await connection.commit();

            return {
                imageId: result.insertId,
                deliveryId,
                shipperId: shipper.shipperId,
                imageType: type,
                imageUrl,
                description: description || null,
                totalImages: currentCount + 1,
                remainingImages: 2 - (currentCount + 1)
            };

        } catch (error) {
            await connection.rollback();
            throw error;

        } finally {
            connection.release();
        }
    },

    // ==========================================
    // 4. LẤY DANH SÁCH ĐƠN ĐANG CHỜ SHIPPER NHẬN
    //
    // PREPARING / READY + WAITING
    //
    // Hiển thị trước:
    // - Khoảng cách giao hàng
    // - Tiền ship
    // ==========================================

    getAvailableDeliveries: async (userId) => {
        const connection = await pool.getConnection();

        try {
            await deliveryModel.getShipperByUserId(
                connection,
                userId
            );

            const [rows] = await connection.query(
                `SELECT
                    d.deliveryId,
                    d.orderId,
                    d.receiverName,
                    d.receiverPhone,
                    d.deliveryAddress,
                    d.latitude,
                    d.longitude,
                    d.deliveryNote,
                    d.deliveryStatus,
                    d.createdAt,

                    d.deliveryDistance AS deliveryDistance,
                    COALESCE(d.shippingFee, o.deliveryFee, 0) AS shippingFee,

                    o.orderCode,
                    o.businessId,
                    o.subtotal,
                    o.deliveryFee,
                    o.discountAmount,
                    o.totalAmount,
                    o.paymentMethod,
                    o.paymentStatus,
                    o.orderStatus,

                    b.businessName,
                    b.address AS businessAddress

                 FROM OrderDelivery d

                 INNER JOIN Orders o
                    ON o.orderId = d.orderId

                 INNER JOIN Businesses b
                    ON b.businessId = o.businessId

                 WHERE d.shipperId IS NULL
                   AND d.deliveryStatus = 'WAITING'
                   AND o.orderStatus IN ('PREPARING', 'READY')
                   AND (
                        UPPER(o.paymentMethod) = 'COD'
                        OR o.paymentStatus = 'PAID'
                   )

                 ORDER BY d.createdAt ASC`
            );

            return rows;

        } finally {
            connection.release();
        }
    },

    // ==========================================
    // 5. SHIPPER NHẬN ĐƠN GIAO HÀNG
    //
    // QUY TẮC:
    // Mỗi shipper chỉ được có 1 đơn chưa hoàn thành.
    //
    // Đơn chưa hoàn thành:
    // - ASSIGNED
    // - PICKED_UP
    // - DELIVERING
    //
    // Đơn đã kết thúc:
    // - DELIVERED
    // - FAILED
    //
    // Sử dụng transaction và FOR UPDATE
    // để tránh nhận hai đơn cùng lúc.
    // ==========================================

    acceptDelivery: async ({ userId, deliveryId }) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            // ------------------------------------------
            // BƯỚC 1: KHÓA HỒ SƠ SHIPPER
            // ------------------------------------------

            const shipper = await deliveryModel.getShipperByUserId(
                connection,
                userId,
                true
            );

            // ------------------------------------------
            // BƯỚC 2: KIỂM TRA ĐƠN CHƯA HOÀN THÀNH
            // ------------------------------------------

            const [activeDeliveries] = await connection.query(
                `SELECT
                    deliveryId,
                    deliveryStatus
                 FROM OrderDelivery
                 WHERE shipperId = ?
                   AND deliveryStatus IN (
                        'ASSIGNED',
                        'PICKED_UP',
                        'DELIVERING'
                   )
                 LIMIT 1
                 FOR UPDATE`,
                [shipper.shipperId]
            );

            if (activeDeliveries.length > 0) {
                throw new Error(
                    "Vui lòng hoàn thành đơn hiện tại trước khi nhận đơn mới!"
                );
            }

            // ------------------------------------------
            // BƯỚC 3: KIỂM TRA ĐƠN MUỐN NHẬN
            // ------------------------------------------

            const [deliveries] = await connection.query(
                `SELECT
                    d.*,
                    o.orderStatus,
                    o.paymentStatus,
                    o.paymentMethod
                 FROM OrderDelivery d

                 INNER JOIN Orders o
                    ON o.orderId = d.orderId

                 WHERE d.deliveryId = ?
                 FOR UPDATE`,
                [deliveryId]
            );

            if (!deliveries.length) {
                throw new Error("Không tìm thấy đơn giao hàng");
            }

            const delivery = deliveries[0];

            if (delivery.shipperId !== null) {
                throw new Error("Đơn hàng đã có shipper nhận");
            }

            if (delivery.deliveryStatus !== "WAITING") {
                throw new Error(
                    "Đơn hàng không còn ở trạng thái chờ nhận"
                );
            }

            if (!["PREPARING", "READY"].includes(delivery.orderStatus)) {
                throw new Error(
                    "Đơn hàng chưa được quán xác nhận"
                );
            }

            // ------------------------------------------
            // BƯỚC 4: KIỂM TRA THANH TOÁN
            // ------------------------------------------

            const isCOD =
                String(delivery.paymentMethod).toUpperCase() === "COD";

            if (!isCOD && delivery.paymentStatus !== "PAID") {
                throw new Error("Đơn hàng chưa được thanh toán");
            }

            // ------------------------------------------
            // BƯỚC 5: CẬP NHẬT SHIPPER VÀO ĐƠN
            // ------------------------------------------

            const [result] = await connection.query(
                `UPDATE OrderDelivery
                 SET shipperId = ?,
                     deliveryStatus = 'ASSIGNED',
                     assignedAt = NOW()
                 WHERE deliveryId = ?
                   AND shipperId IS NULL
                   AND deliveryStatus = 'WAITING'`,
                [
                    shipper.shipperId,
                    deliveryId
                ]
            );

            if (result.affectedRows !== 1) {
                throw new Error("Không thể nhận đơn hàng này");
            }

            await connection.commit();

            return {
                deliveryId,
                orderId: delivery.orderId,
                shipperId: shipper.shipperId,
                deliveryStatus: "ASSIGNED",
                orderStatus: delivery.orderStatus
            };

        } catch (error) {
            await connection.rollback();
            throw error;

        } finally {
            connection.release();
        }
    },

    // ==========================================
    // 6. LẤY DANH SÁCH ĐƠN GIAO HÀNG CỦA SHIPPER
    // ==========================================

    getMyDeliveries: async (userId, filters = {}) => {
        const connection = await pool.getConnection();

        try {
            const shipper = await deliveryModel.getShipperByUserId(
                connection,
                userId
            );

            let sql = `
                SELECT
                    d.deliveryId,
                    d.orderId,
                    d.receiverName,
                    d.receiverPhone,
                    d.deliveryAddress,
                    d.latitude,
                    d.longitude,
                    d.deliveryNote,
                    d.deliveryStatus,
                    d.assignedAt,
                    d.pickedUpAt,
                    d.deliveredAt,

                    d.deliveryDistance AS deliveryDistance,
                    COALESCE(d.shippingFee, o.deliveryFee, 0) AS shippingFee,

                    o.orderCode,
                    o.businessId,
                    o.subtotal,
                    o.deliveryFee,
                    o.discountAmount,
                    o.totalAmount,
                    o.paymentMethod,
                    o.paymentStatus,
                    o.orderStatus,

                    b.businessName,
                    b.address AS businessAddress

                FROM OrderDelivery d

                INNER JOIN Orders o
                    ON o.orderId = d.orderId

                INNER JOIN Businesses b
                    ON b.businessId = o.businessId

                WHERE d.shipperId = ?
            `;

            const params = [shipper.shipperId];

            if (filters.deliveryStatus) {
                sql += ` AND d.deliveryStatus = ?`;
                params.push(filters.deliveryStatus);
            }

            sql += ` ORDER BY d.assignedAt DESC`;

            const [rows] = await connection.query(sql, params);

            return rows;

        } finally {
            connection.release();
        }
    },

    // ==========================================
    // 7. XEM CHI TIẾT ĐƠN GIAO HÀNG CỦA SHIPPER
    // KÈM ẢNH PICKUP VÀ DELIVERY
    // ==========================================

    getDeliveryDetail: async (userId, deliveryId) => {
        const connection = await pool.getConnection();

        try {
            const shipper = await deliveryModel.getShipperByUserId(
                connection,
                userId
            );

            const [deliveries] = await connection.query(
                `SELECT
                    d.*,

                    o.orderCode,
                    o.userId,
                    o.businessId,
                    o.subtotal,
                    o.deliveryFee,
                    o.discountAmount,
                    o.totalAmount,
                    o.paymentMethod,
                    o.note,
                    o.orderStatus,
                    o.paymentStatus,

                    b.businessName,
                    b.address AS businessAddress

                 FROM OrderDelivery d

                 INNER JOIN Orders o
                    ON o.orderId = d.orderId

                 INNER JOIN Businesses b
                    ON b.businessId = o.businessId

                 WHERE d.deliveryId = ?
                   AND d.shipperId = ?

                 LIMIT 1`,
                [
                    deliveryId,
                    shipper.shipperId
                ]
            );

            if (!deliveries.length) {
                return null;
            }

            const delivery = deliveries[0];

            const [items] = await connection.query(
                `SELECT
                    orderItemId,
                    dishName,
                    image,
                    price,
                    quantity,
                    note,
                    totalPrice
                 FROM OrderItems
                 WHERE orderId = ?
                 ORDER BY orderItemId ASC`,
                [delivery.orderId]
            );

            const images = await deliveryModel.getDeliveryImagesById(
                connection,
                deliveryId
            );

            return {
                ...delivery,
                items,
                images
            };

        } finally {
            connection.release();
        }
    },

    // ==========================================
    // 8. CẬP NHẬT TRẠNG THÁI GIAO HÀNG
    //
    // ASSIGNED -> PICKED_UP
    // PICKED_UP -> DELIVERING
    // DELIVERING -> DELIVERED / FAILED
    // ==========================================

    updateDeliveryStatus: async ({
        userId,
        deliveryId,
        newStatus,
        description
    }) => {
        const connection = await pool.getConnection();

        const transitions = {
            ASSIGNED: ["PICKED_UP"],
            PICKED_UP: ["DELIVERING"],
            DELIVERING: ["DELIVERED", "FAILED"]
        };

        try {
            await connection.beginTransaction();

            const shipper = await deliveryModel.getShipperByUserId(
                connection,
                userId
            );

            const [deliveries] = await connection.query(
                `SELECT
                    d.*,
                    o.orderStatus,
                    o.paymentStatus,
                    o.paymentMethod

                 FROM OrderDelivery d

                 INNER JOIN Orders o
                    ON o.orderId = d.orderId

                 WHERE d.deliveryId = ?
                   AND d.shipperId = ?

                 FOR UPDATE`,
                [
                    deliveryId,
                    shipper.shipperId
                ]
            );

            if (!deliveries.length) {
                throw new Error(
                    "Không tìm thấy đơn giao hàng hoặc bạn không có quyền"
                );
            }

            const delivery = deliveries[0];

            const status = String(newStatus || "").toUpperCase();

            const allowedStatuses =
                transitions[delivery.deliveryStatus] || [];

            if (!allowedStatuses.includes(status)) {
                throw new Error(
                    `Không thể chuyển trạng thái từ ${delivery.deliveryStatus} sang ${status}`
                );
            }

            // ==========================================
            // XÁC NHẬN ĐÃ NHẬN HÀNG
            // ASSIGNED -> PICKED_UP
            // ==========================================

            if (status === "PICKED_UP") {

                if (delivery.orderStatus !== "READY") {
                    throw new Error(
                        "Quán chưa chuẩn bị xong đơn hàng, chưa thể lấy hàng"
                    );
                }

                const [pickupImages] = await connection.query(
                    `SELECT COUNT(*) AS total
                     FROM deliveryImage
                     WHERE deliveryId = ?
                       AND shipperId = ?
                       AND imageType = 'PICKUP'`,
                    [
                        deliveryId,
                        shipper.shipperId
                    ]
                );

                if (Number(pickupImages[0].total) < 1) {
                    throw new Error(
                        "Bạn phải tải ít nhất 1 ảnh xác nhận nhận hàng trước khi xác nhận đã lấy hàng"
                    );
                }
            }

            // ==========================================
            // HOÀN THÀNH GIAO HÀNG
            // DELIVERING -> DELIVERED
            // ==========================================

            if (status === "DELIVERED") {

                const [deliveryImages] = await connection.query(
                    `SELECT COUNT(*) AS total
                     FROM deliveryImage
                     WHERE deliveryId = ?
                       AND shipperId = ?
                       AND imageType = 'DELIVERY'`,
                    [
                        deliveryId,
                        shipper.shipperId
                    ]
                );

                if (Number(deliveryImages[0].total) < 1) {
                    throw new Error(
                        "Bạn phải tải ít nhất 1 ảnh xác nhận giao hàng trước khi hoàn thành đơn"
                    );
                }

                if (delivery.orderStatus !== "READY") {
                    throw new Error(
                        "Trạng thái đơn hàng không hợp lệ để hoàn thành"
                    );
                }
            }

            // ==========================================
            // CẬP NHẬT TRẠNG THÁI VÀ THỜI GIAN
            // ==========================================

            let updateSql = `
                UPDATE OrderDelivery
                SET deliveryStatus = ?
            `;

            if (status === "PICKED_UP") {
                updateSql += `,
                    pickedUpAt = NOW()
                `;
            }

            if (status === "DELIVERED") {
                updateSql += `,
                    deliveredAt = NOW()
                `;
            }

            updateSql += `
                WHERE deliveryId = ?
                  AND shipperId = ?
            `;

            const [updateResult] = await connection.query(
                updateSql,
                [
                    status,
                    deliveryId,
                    shipper.shipperId
                ]
            );

            if (updateResult.affectedRows !== 1) {
                throw new Error(
                    "Không thể cập nhật trạng thái giao hàng"
                );
            }

            // ==========================================
            // CẬP NHẬT ĐƠN HÀNG KHI GIAO THÀNH CÔNG
            // READY -> COMPLETED
            // ==========================================

            if (status === "DELIVERED") {

                const [orderResult] = await connection.query(
                    `UPDATE Orders
                     SET orderStatus = 'COMPLETED'
                     WHERE orderId = ?
                       AND orderStatus = 'READY'`,
                    [delivery.orderId]
                );

                if (orderResult.affectedRows !== 1) {
                    throw new Error(
                        "Không thể cập nhật trạng thái hoàn thành đơn hàng"
                    );
                }

                await connection.query(
                    `INSERT INTO OrderStatusHistory (
                        orderId,
                        oldStatus,
                        newStatus,
                        changedBy,
                        description,
                        createdAt
                    ) VALUES (?, ?, ?, ?, ?, NOW())`,
                    [
                        delivery.orderId,
                        "READY",
                        "COMPLETED",
                        userId,
                        description ||
                            "Shipper đã giao hàng thành công"
                    ]
                );
            }

            const [updatedRows] = await connection.query(
                `SELECT
                    deliveryStatus,
                    pickedUpAt,
                    deliveredAt
                 FROM OrderDelivery
                 WHERE deliveryId = ?
                   AND shipperId = ?`,
                [
                    deliveryId,
                    shipper.shipperId
                ]
            );

            await connection.commit();

            const updatedDelivery = updatedRows[0];

            return {
                deliveryId,
                orderId: delivery.orderId,
                oldDeliveryStatus: delivery.deliveryStatus,
                newDeliveryStatus: status,
                pickedUpAt: updatedDelivery.pickedUpAt,
                deliveredAt: updatedDelivery.deliveredAt,
                orderStatus:
                    status === "DELIVERED"
                        ? "COMPLETED"
                        : delivery.orderStatus
            };

        } catch (error) {
            await connection.rollback();
            throw error;

        } finally {
            connection.release();
        }
    },

    // ==========================================
    // 9. CHI TIẾT ĐƠN HÀNG ĐANG CHỜ SHIPPER NHẬN
    // ==========================================

    getAvailableDeliveryDetail: async (userId, deliveryId) => {
        const connection = await pool.getConnection();

        try {
            await deliveryModel.getShipperByUserId(
                connection,
                userId
            );

            const [deliveries] = await connection.query(
                `SELECT
                    d.deliveryId,
                    d.orderId,
                    d.deliveryStatus,
                    d.createdAt,

                    d.deliveryDistance AS deliveryDistance,
                    COALESCE(d.shippingFee, o.deliveryFee, 0) AS shippingFee,

                    o.orderCode,
                    o.businessId,
                    o.subtotal,
                    o.deliveryFee,
                    o.discountAmount,
                    o.totalAmount,
                    o.paymentMethod,
                    o.paymentStatus,
                    o.orderStatus,

                    b.businessName,
                    b.address AS businessAddress

                 FROM OrderDelivery d

                 INNER JOIN Orders o
                    ON o.orderId = d.orderId

                 INNER JOIN Businesses b
                    ON b.businessId = o.businessId

                 WHERE d.deliveryId = ?
                   AND d.shipperId IS NULL
                   AND d.deliveryStatus = 'WAITING'
                   AND o.orderStatus IN ('PREPARING', 'READY')
                   AND (
                        UPPER(o.paymentMethod) = 'COD'
                        OR o.paymentStatus = 'PAID'
                   )

                 LIMIT 1`,
                [deliveryId]
            );

            if (!deliveries.length) {
                throw new Error(
                    "Đơn hàng không tồn tại hoặc đã được shipper khác nhận"
                );
            }

            const delivery = deliveries[0];

            const [items] = await connection.query(
                `SELECT
                    orderItemId,
                    dishName,
                    image,
                    price,
                    quantity,
                    note,
                    totalPrice

                 FROM OrderItems

                 WHERE orderId = ?

                 ORDER BY orderItemId ASC`,
                [delivery.orderId]
            );

            return {
                ...delivery,
                items
            };

        } finally {
            connection.release();
        }
    },

    // ==========================================
    // 10. TÌM SHIPPER MỚI

    findNewShipper: async ({ orderId, requestedBy, reason }) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            // ------------------------------------------
            // BƯỚC 1: KHÓA BẢN GHI GIAO HÀNG
            // ------------------------------------------

            const [deliveries] = await connection.query(
                `SELECT
                    d.deliveryId,
                    d.orderId,
                    d.shipperId,
                    d.deliveryStatus,
                    d.pickedUpAt,
                    o.orderStatus,
                    o.paymentStatus,
                    o.paymentMethod
                FROM OrderDelivery d
                INNER JOIN Orders o
                    ON o.orderId = d.orderId
                WHERE d.orderId = ?
                FOR UPDATE`,
                [orderId]
            );

            if (deliveries.length === 0) {
                throw new Error("Không tìm thấy thông tin giao hàng");
            }

            const delivery = deliveries[0];

            // ------------------------------------------
            // BƯỚC 2: KIỂM TRA SHIPPER CŨ
            // ------------------------------------------

            if (!delivery.shipperId) {
                throw new Error(
                    "Đơn hàng hiện chưa có shipper, không cần tìm shipper mới"
                );
            }

            if (delivery.deliveryStatus !== "ASSIGNED") {
                throw new Error(
                    "Chỉ có thể tìm shipper mới khi shipper cũ chưa nhận hàng"
                );
            }

            if (delivery.pickedUpAt !== null) {
                throw new Error(
                    "Shipper đã nhận hàng, không thể phân công shipper mới theo quy trình này"
                );
            }

            // ------------------------------------------
            // BƯỚC 3: KIỂM TRA ĐƠN HÀNG
            // ------------------------------------------

            if (!["PREPARING", "READY"].includes(delivery.orderStatus)) {
                throw new Error(
                    "Trạng thái đơn hàng không phù hợp để tìm shipper mới"
                );
            }

            const isCOD =
                String(delivery.paymentMethod).toUpperCase() === "COD";

            if (!isCOD && delivery.paymentStatus !== "PAID") {
                throw new Error(
                    "Đơn hàng chưa thanh toán, không thể tìm shipper mới"
                );
            }

            // ------------------------------------------
            // BƯỚC 4: LƯU SHIPPER CŨ
            // ------------------------------------------

            const oldShipperId = delivery.shipperId;

            // ------------------------------------------
            // BƯỚC 5: GIẢI PHÓNG SHIPPER CŨ
            // ------------------------------------------

            const [result] = await connection.query(
                `UPDATE OrderDelivery
                SET
                    shipperId = NULL,
                    deliveryStatus = 'WAITING',
                    assignedAt = NULL
                WHERE deliveryId = ?
                AND shipperId = ?
                AND deliveryStatus = 'ASSIGNED'
                AND pickedUpAt IS NULL`,
                [
                    delivery.deliveryId,
                    oldShipperId
                ]
            );

            if (result.affectedRows !== 1) {
                throw new Error(
                    "Không thể giải phóng shipper cũ. Vui lòng thử lại"
                );
            }

            await connection.commit();

            return {
                deliveryId: delivery.deliveryId,
                orderId: delivery.orderId,
                oldShipperId,
                shipperId: null,
                deliveryStatus: "WAITING",
                message: "Đã giải phóng shipper cũ. Đơn hàng đang chờ shipper mới"
            };

        } catch (error) {
            await connection.rollback();
            throw error;

        } finally {
            connection.release();
        }
    },
    

    releaseShipperForNewAssignment: async (connection, orderId) => {

    // Khóa thông tin giao hàng và đơn hàng
    const [rows] = await connection.execute(
        `SELECT
            d.deliveryId,
            d.orderId,
            d.shipperId,
            d.deliveryStatus,
            d.pickedUpAt,
            o.orderStatus,
            o.paymentStatus,
            o.paymentMethod
         FROM orderdelivery d
         INNER JOIN orders o
            ON o.orderId = d.orderId
         WHERE d.orderId = ?
         FOR UPDATE`,
        [orderId]
    );

    if (rows.length === 0) {
        throw new Error("Không tìm thấy thông tin giao hàng");
    }

    const delivery = rows[0];

    if (!delivery.shipperId) {
        throw new Error(
            "Đơn hàng hiện chưa có shipper, không cần tìm shipper mới"
        );
    }

    if (delivery.deliveryStatus !== "ASSIGNED") {
        throw new Error(
            "Chỉ có thể tìm shipper mới khi shipper cũ chưa nhận hàng"
        );
    }

    if (delivery.pickedUpAt !== null) {
        throw new Error(
            "Shipper đã nhận hàng, không thể phân công shipper mới"
        );
    }

    if (!["PREPARING", "READY"].includes(delivery.orderStatus)) {
        throw new Error(
            "Trạng thái đơn hàng không phù hợp để tìm shipper mới"
        );
    }

    const isCOD =
        String(delivery.paymentMethod).toUpperCase() === "COD";

    if (!isCOD && delivery.paymentStatus !== "PAID") {
        throw new Error(
            "Đơn hàng chưa thanh toán, không thể tìm shipper mới"
        );
    }

    const oldShipperId = delivery.shipperId;

    // Giải phóng shipper cũ, giữ nguyên các thông tin giao hàng khác
    const [result] = await connection.execute(
        `UPDATE orderdelivery
         SET
            shipperId = NULL,
            deliveryStatus = 'WAITING',
            assignedAt = NULL
         WHERE deliveryId = ?
           AND shipperId = ?
           AND deliveryStatus = 'ASSIGNED'
           AND pickedUpAt IS NULL`,
        [
            delivery.deliveryId,
            oldShipperId
        ]
    );

    if (result.affectedRows !== 1) {
        throw new Error(
            "Không thể giải phóng shipper cũ. Vui lòng thử lại"
        );
    }

    return {
        deliveryId: delivery.deliveryId,
        orderId: delivery.orderId,
        oldShipperId,
        shipperId: null,
        deliveryStatus: "WAITING"
    };
},
};

module.exports = deliveryModel;
