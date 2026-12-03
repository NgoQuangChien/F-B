
const { pool } = require("../configs/database");
const refundModel = require("./refundModel");
const deliveryModel = require("./deliveryModel");

const supportModel = {
    // =====================================================
    // 1. LẤY THÔNG TIN ĐƠN HÀNG VÀ SỐ TIỀN
    // =====================================================

    getOrderInfo: async (orderId, executor = pool) => {
        const [rows] = await executor.execute(
            `SELECT *
             FROM orders
             WHERE orderId = ?`,
            [orderId]
        );

        if (rows.length === 0) return null;

        const order = rows[0];

        const amountColumns = [
            "totalAmount",
            "totalPrice",
            "orderTotal",
            "orderAmount",
            "finalAmount",
            "grandTotal",
            "total"
        ];

        let orderTotal = null;

        for (const column of amountColumns) {
            if (
                order[column] !== undefined &&
                order[column] !== null &&
                order[column] !== ""
            ) {
                orderTotal = Number(order[column]);
                break;
            }
        }

        if (
            orderTotal === null ||
            !Number.isFinite(orderTotal) ||
            orderTotal < 0
        ) {
            throw new Error(
                "Không tìm thấy cột tổng tiền hợp lệ trong bảng orders"
            );
        }

        return {
            ...order,
            orderCode: order.orderCode || null,
            orderTotal
        };
    },

    // =====================================================
    // 2. LẤY SỐ TIỀN ĐƠN HÀNG
    // =====================================================

    getOrderAmount: async (orderId, executor = pool) => {
        const order = await supportModel.getOrderInfo(
            orderId,
            executor
        );

        if (!order) {
            throw new Error("Không tìm thấy đơn hàng");
        }

        return order.orderTotal;
    },

    // =====================================================
    // 3. LẤY THÔNG TIN CÁC BÊN TRONG ĐƠN HÀNG
    // =====================================================

    getOrderParties: async (
        orderId,
        executor = pool,
        request = null
    ) => {
        const reporterShipperId =
            request?.reporterType === "SHIPPER"
                ? request.reporterId
                : null;

        const responsibleShipperId =
            request?.responsibleType === "SHIPPER"
                ? request.responsibleId
                : null;

        const verificationShipperId =
            request?.targetType === "SHIPPER"
                ? request.targetId
                : null;

        const [rows] = await executor.execute(
            `SELECT
                o.orderId,
                o.orderCode,

                u.userId AS customerId,
                u.fullname AS customerName,

                od.receiverName,
                od.receiverPhone AS customerPhone,

                b.businessId,
                b.businessName,
                b.phone AS businessPhone,

                currentS.shipperId AS currentShipperId,
                currentS.shipperName AS currentShipperName,
                currentS.phone AS currentShipperPhone,

                reporterS.shipperId AS reporterShipperId,
                reporterS.shipperName AS reporterShipperName,
                reporterS.phone AS reporterShipperPhone,

                responsibleS.shipperId AS responsibleShipperId,
                responsibleS.shipperName AS responsibleShipperName,
                responsibleS.phone AS responsibleShipperPhone,

                verificationS.shipperId AS verificationShipperId,
                verificationS.shipperName AS verificationShipperName,
                verificationS.phone AS verificationShipperPhone

            FROM orders o

            LEFT JOIN users u
                ON o.userId = u.userId

            LEFT JOIN businesses b
                ON o.businessId = b.businessId

            LEFT JOIN (
                SELECT od1.*
                FROM orderdelivery od1
                INNER JOIN (
                    SELECT
                        orderId,
                        MAX(deliveryId) AS latestDeliveryId
                    FROM orderdelivery
                    GROUP BY orderId
                ) latest
                    ON od1.deliveryId = latest.latestDeliveryId
            ) od
                ON o.orderId = od.orderId

            LEFT JOIN shippers currentS
                ON od.shipperId = currentS.shipperId

            LEFT JOIN shippers reporterS
                ON reporterS.shipperId = ?

            LEFT JOIN shippers responsibleS
                ON responsibleS.shipperId = ?

            LEFT JOIN shippers verificationS
                ON verificationS.shipperId = ?

            WHERE o.orderId = ?`,
            [
                reporterShipperId,
                responsibleShipperId,
                verificationShipperId,
                orderId
            ]
        );

        if (rows.length === 0) return null;

        const row = rows[0];

        const customer = row.customerId
            ? {
                id: row.customerId,
                name: row.customerName || row.receiverName || null,
                phone: row.customerPhone || null
            }
            : null;

        const business = row.businessId
            ? {
                id: row.businessId,
                name: row.businessName || null,
                phone: row.businessPhone || null
            }
            : null;

        const currentShipper = row.currentShipperId
            ? {
                id: row.currentShipperId,
                name: row.currentShipperName || null,
                phone: row.currentShipperPhone || null
            }
            : null;

        const reporterShipper = row.reporterShipperId
            ? {
                id: row.reporterShipperId,
                name: row.reporterShipperName || null,
                phone: row.reporterShipperPhone || null
            }
            : null;

        const responsibleShipper = row.responsibleShipperId
            ? {
                id: row.responsibleShipperId,
                name: row.responsibleShipperName || null,
                phone: row.responsibleShipperPhone || null
            }
            : null;

        const verificationShipper = row.verificationShipperId
            ? {
                id: row.verificationShipperId,
                name: row.verificationShipperName || null,
                phone: row.verificationShipperPhone || null
            }
            : null;

        const shipper =
            currentShipper ||
            reporterShipper ||
            responsibleShipper ||
            verificationShipper ||
            null;

        return {
            orderId: row.orderId,
            orderCode: row.orderCode || null,
            customer,
            business,
            shipper,
            currentShipper,
            reporterShipper,
            responsibleShipper,
            verificationShipper
        };
    },

    // =====================================================
    // 4. LẤY THÔNG TIN NGƯỜI GỬI BÁO CÁO
    // =====================================================

    getReporterInfo: (request, orderParties) => {
        if (!orderParties) return null;

        const reporterKey = {
            CUSTOMER: "customer",
            BUSINESS: "business",
            SHIPPER: "reporterShipper"
        }[request.reporterType];

        if (!reporterKey) return null;

        const party = orderParties[reporterKey];

        if (
            !party ||
            Number(party.id) !== Number(request.reporterId)
        ) {
            return null;
        }

        return {
            id: party.id,
            name: party.name || null,
            phone: party.phone || null
        };
    },

    // =====================================================
    // 5. KIỂM TRA BÊN CÓ THUỘC ĐƠN HÀNG KHÔNG
    // =====================================================

    validateOrderParty: async (
        orderId,
        targetType,
        targetId,
        executor = pool
    ) => {
        const parties = await supportModel.getOrderParties(
            orderId,
            executor
        );

        if (!parties) {
            throw new Error("Không tìm thấy đơn hàng");
        }

        const partyKey = {
            CUSTOMER: "customer",
            BUSINESS: "business",
            SHIPPER: "currentShipper"
        }[targetType];

        if (!partyKey) {
            throw new Error("Loại bên được chọn không hợp lệ");
        }

        const party = parties[partyKey];

        if (!party) {
            throw new Error(
                `Đơn hàng không có ${targetType.toLowerCase()} hiện tại để lựa chọn`
            );
        }

        if (Number(party.id) !== Number(targetId)) {
            throw new Error(
                "ID được chọn không thuộc đơn hàng này"
            );
        }

        return party;
    },

    // =====================================================
    // 6. LƯU DANH SÁCH ẢNH
    // =====================================================

    insertAttachments: async (
        connection,
        requestId,
        attachments = [],
        verificationId = null
    ) => {
        for (const file of attachments) {
            if (!file.fileUrl) continue;

            await connection.execute(
                `INSERT INTO support_attachments
                (
                    requestId,
                    verificationId,
                    fileUrl,
                    publicId,
                    fileName,
                    fileType,
                    fileSize
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [
                    requestId,
                    verificationId,
                    file.fileUrl,
                    file.publicId || null,
                    file.fileName || null,
                    file.fileType || null,
                    file.fileSize || null
                ]
            );
        }
    },

    // =====================================================
    // 7. TẠO BÁO CÁO SỰ CỐ
    // =====================================================

    createRequest: async (data) => {
        const {
            orderId,
            reporterType,
            reporterId,
            issueStage,
            reason,
            description,
            attachments = []
        } = data;

        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const [orders] = await connection.execute(
                `SELECT orderId, orderCode
                 FROM orders
                 WHERE orderId = ?`,
                [orderId]
            );

            if (orders.length === 0) {
                throw new Error("Không tìm thấy đơn hàng");
            }

            await supportModel.validateOrderParty(
                orderId,
                reporterType,
                reporterId,
                connection
            );

            const [result] = await connection.execute(
                `INSERT INTO support_requests
                (
                    orderId,
                    reporterType,
                    reporterId,
                    issueStage,
                    reason,
                    description,
                    status,
                    resolutionType,
                    refundAmount,
                    refundStatus
                )
                VALUES (?, ?, ?, ?, ?, ?, 'PENDING', NULL, 0, 'NOT_REQUIRED')`,
                [
                    orderId,
                    reporterType,
                    reporterId,
                    issueStage,
                    reason,
                    description
                ]
            );

            const requestId = result.insertId;

            await supportModel.insertAttachments(
                connection,
                requestId,
                attachments
            );

            await connection.commit();

            return {
                requestId,
                orderId: orders[0].orderId,
                orderCode: orders[0].orderCode || null,
                message: "Tạo báo cáo sự cố thành công"
            };
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },

    // =====================================================
    // 8. LẤY DANH SÁCH BÁO CÁO CỦA NGƯỜI DÙNG
    // =====================================================

    getMyRequests: async (reporterType, reporterId) => {
        const [rows] = await pool.execute(
            `SELECT *
             FROM support_requests
             WHERE reporterType = ?
             AND reporterId = ?
             ORDER BY createdAt DESC`,
            [reporterType, reporterId]
        );

        const result = [];

        for (const request of rows) {
            const orderParties = await supportModel.getOrderParties(
                request.orderId,
                pool,
                request
            );

            const orderInfo = await supportModel.getOrderInfo(
                request.orderId
            );

            const reporterInfo = supportModel.getReporterInfo(
                request,
                orderParties
            );

            result.push({
                ...request,
                orderCode:
                    orderInfo?.orderCode ||
                    orderParties?.orderCode ||
                    null,
                orderTotal: orderInfo?.orderTotal ?? null,
                order: orderInfo,
                reporterInfo,
                reporterName: reporterInfo?.name || null,
                reporterPhone: reporterInfo?.phone || null,
                orderParties,
                orderParticipants: orderParties
            });
        }

        return result;
    },

    // =====================================================
    // 9. ADMIN LẤY DANH SÁCH TẤT CẢ BÁO CÁO
    // =====================================================

    getAllRequests: async (status = null) => {
        let sql = `
            SELECT *
            FROM support_requests
        `;

        const params = [];

        if (status) {
            sql += ` WHERE status = ?`;
            params.push(status);
        }

        sql += ` ORDER BY createdAt DESC`;

        const [rows] = await pool.execute(sql, params);

        const result = [];

        for (const request of rows) {
            const orderParties = await supportModel.getOrderParties(
                request.orderId,
                pool,
                request
            );

            const orderInfo = await supportModel.getOrderInfo(
                request.orderId
            );

            const reporterInfo = supportModel.getReporterInfo(
                request,
                orderParties
            );

            result.push({
                ...request,
                orderCode:
                    orderInfo?.orderCode ||
                    orderParties?.orderCode ||
                    null,
                orderTotal: orderInfo?.orderTotal ?? null,
                order: orderInfo,
                reporterInfo,
                reporterName: reporterInfo?.name || null,
                reporterPhone: reporterInfo?.phone || null,
                orderParties,
                orderParticipants: orderParties
            });
        }

        return result;
    },

    // =====================================================
    // 10. LẤY CHI TIẾT BÁO CÁO
    // =====================================================

    getRequestById: async (requestId) => {
        const [requests] = await pool.execute(
            `SELECT *
             FROM support_requests
             WHERE requestId = ?`,
            [requestId]
        );

        if (requests.length === 0) return null;

        const request = requests[0];

        const orderParties = await supportModel.getOrderParties(
            request.orderId,
            pool,
            request
        );

        const orderInfo = await supportModel.getOrderInfo(
            request.orderId
        );

        const reporterInfo = supportModel.getReporterInfo(
            request,
            orderParties
        );

        const [attachments] = await pool.execute(
            `SELECT *
             FROM support_attachments
             WHERE requestId = ?
             AND verificationId IS NULL
             ORDER BY attachmentId ASC`,
            [requestId]
        );

        const [verifications] = await pool.execute(
            `SELECT *
             FROM support_verifications
             WHERE requestId = ?
             ORDER BY createdAt ASC`,
            [requestId]
        );

        for (const verification of verifications) {
            const [files] = await pool.execute(
                `SELECT *
                 FROM support_attachments
                 WHERE verificationId = ?
                 ORDER BY attachmentId ASC`,
                [verification.verificationId]
            );

            verification.attachments = files;
        }

        return {
            ...request,
            orderCode:
                orderInfo?.orderCode ||
                orderParties?.orderCode ||
                null,
            orderTotal: orderInfo?.orderTotal ?? null,
            order: orderInfo,
            reporterInfo,
            reporterName: reporterInfo?.name || null,
            reporterPhone: reporterInfo?.phone || null,
            orderParties,
            orderParticipants: orderParties,
            attachments,
            verifications
        };
    },

    // =====================================================
    // 11. ADMIN GỬI YÊU CẦU XÁC MINH
    // =====================================================

    createVerification: async (data) => {
        const {
            requestId,
            requestedBy,
            targetType,
            targetId,
            requestContent
        } = data;

        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const [requests] = await connection.execute(
                `SELECT requestId, orderId, status
                 FROM support_requests
                 WHERE requestId = ?
                 FOR UPDATE`,
                [requestId]
            );

            if (requests.length === 0) {
                throw new Error("Không tìm thấy báo cáo sự cố");
            }

            const request = requests[0];

            if (
                ["RESOLVED", "CANCELLED", "REFUNDING"].includes(
                    request.status
                )
            ) {
                throw new Error(
                    "Báo cáo đã kết thúc hoặc đang hoàn tiền"
                );
            }

            const allowedTypes = [
                "CUSTOMER",
                "BUSINESS",
                "SHIPPER"
            ];

            if (!allowedTypes.includes(targetType)) {
                throw new Error("Loại bên xác minh không hợp lệ");
            }

            await supportModel.validateOrderParty(
                request.orderId,
                targetType,
                targetId,
                connection
            );

            const [result] = await connection.execute(
                `INSERT INTO support_verifications
                (
                    requestId,
                    requestedBy,
                    targetType,
                    targetId,
                    requestContent,
                    status
                )
                VALUES (?, ?, ?, ?, ?, 'PENDING')`,
                [
                    requestId,
                    requestedBy,
                    targetType,
                    targetId,
                    requestContent
                ]
            );

            await connection.execute(
                `UPDATE support_requests
                 SET status = 'VERIFYING'
                 WHERE requestId = ?`,
                [requestId]
            );

            await connection.commit();

            return {
                verificationId: result.insertId,
                message: "Đã gửi yêu cầu xác minh"
            };
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },

    // =====================================================
    // 12. LẤY DANH SÁCH YÊU CẦU XÁC MINH
    // =====================================================

    getMyVerifications: async (targetType, targetId) => {
        const [rows] = await pool.execute(
            `SELECT
                sv.*,

                sr.orderId,
                sr.reporterType,
                sr.reporterId,
                sr.reason,
                sr.issueStage,
                sr.description,
                sr.status AS requestStatus,
                sr.resolutionType,
                sr.responsibleType,
                sr.responsibleId,
                sr.createdAt AS reportCreatedAt

            FROM support_verifications sv

            JOIN support_requests sr
                ON sv.requestId = sr.requestId

            WHERE sv.targetType = ?
            AND sv.targetId = ?
            AND sv.status = 'PENDING'

            ORDER BY sv.createdAt DESC`,
            [targetType, targetId]
        );

        const result = [];

        for (const verification of rows) {
            const request = {
                requestId: verification.requestId,
                orderId: verification.orderId,
                reporterType: verification.reporterType,
                reporterId: verification.reporterId,
                reason: verification.reason,
                issueStage: verification.issueStage,
                description: verification.description,
                status: verification.requestStatus,
                resolutionType: verification.resolutionType,
                responsibleType: verification.responsibleType,
                responsibleId: verification.responsibleId,
                targetType: verification.targetType,
                targetId: verification.targetId,
                createdAt: verification.reportCreatedAt
            };

            const orderInfo = await supportModel.getOrderInfo(
                verification.orderId
            );

            const orderParties = await supportModel.getOrderParties(
                verification.orderId,
                pool,
                request
            );

            const reporterInfo = supportModel.getReporterInfo(
                request,
                orderParties
            );

            const [reportAttachments] = await pool.execute(
                `SELECT
                    attachmentId,
                    fileUrl,
                    publicId,
                    fileName,
                    fileType,
                    fileSize,
                    createdAt
                 FROM support_attachments
                 WHERE requestId = ?
                 AND verificationId IS NULL
                 ORDER BY attachmentId ASC`,
                [verification.requestId]
            );

            const [verificationAttachments] = await pool.execute(
                `SELECT
                    attachmentId,
                    fileUrl,
                    publicId,
                    fileName,
                    fileType,
                    fileSize,
                    createdAt
                 FROM support_attachments
                 WHERE verificationId = ?
                 ORDER BY attachmentId ASC`,
                [verification.verificationId]
            );

            const orderCode =
                orderInfo?.orderCode ||
                orderParties?.orderCode ||
                null;

            request.orderCode = orderCode;

            const report = {
                requestId: request.requestId,
                orderId: request.orderId,
                orderCode,
                reporterType: request.reporterType,
                reporterId: request.reporterId,
                reporterInfo,
                reason: request.reason,
                issueStage: request.issueStage,
                description: request.description,
                status: request.status,
                resolutionType: request.resolutionType,
                createdAt: request.createdAt,
                attachments: reportAttachments
            };

            const verificationInfo = {
                verificationId: verification.verificationId,
                requestId: verification.requestId,
                requestedBy: verification.requestedBy,
                targetType: verification.targetType,
                targetId: verification.targetId,
                requestContent: verification.requestContent,
                status: verification.status,
                createdAt: verification.createdAt,
                responseContent: verification.responseContent,
                respondedAt: verification.respondedAt,
                attachments: verificationAttachments
            };

            result.push({
                ...verification,
                orderId: verification.orderId,
                orderCode,
                order: orderInfo,
                orderTotal: orderInfo?.orderTotal ?? null,
                orderParties,
                orderParticipants: orderParties,
                reporterInfo,
                reporterName: reporterInfo?.name || null,
                reporterPhone: reporterInfo?.phone || null,
                report,
                reportAttachments,
                verificationInfo,
                verificationAttachments
            });
        }

        return result;
    },

    // =====================================================
    // 13. BÊN ĐƯỢC YÊU CẦU GỬI PHẢN HỒI XÁC MINH
    // =====================================================

    submitVerification: async (data) => {
        const {
            verificationId,
            targetType,
            targetId,
            responseContent,
            attachments = []
        } = data;

        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const [rows] = await connection.execute(
                `SELECT *
                 FROM support_verifications
                 WHERE verificationId = ?
                 AND targetType = ?
                 AND targetId = ?
                 FOR UPDATE`,
                [
                    verificationId,
                    targetType,
                    targetId
                ]
            );

            if (rows.length === 0) {
                throw new Error("Không tìm thấy yêu cầu xác minh");
            }

            if (rows[0].status !== "PENDING") {
                throw new Error(
                    "Yêu cầu xác minh không còn chờ phản hồi"
                );
            }

            const requestId = rows[0].requestId;

            const [requests] = await connection.execute(
                `SELECT status
                 FROM support_requests
                 WHERE requestId = ?
                 FOR UPDATE`,
                [requestId]
            );

            if (
                requests.length === 0 ||
                ["RESOLVED", "CANCELLED", "REFUNDING"].includes(
                    requests[0].status
                )
            ) {
                throw new Error("Báo cáo đã kết thúc xử lý");
            }

            await connection.execute(
                `UPDATE support_verifications
                 SET
                    responseContent = ?,
                    status = 'SUBMITTED',
                    respondedAt = NOW()
                 WHERE verificationId = ?`,
                [
                    responseContent,
                    verificationId
                ]
            );

            await supportModel.insertAttachments(
                connection,
                requestId,
                attachments,
                verificationId
            );

            await connection.commit();

            return {
                message: "Gửi phản hồi xác minh thành công"
            };
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },

    // =====================================================
    // 14. ADMIN ĐƯA RA KẾT LUẬN
    // =====================================================

    makeDecision: async (data) => {
        const {
            requestId,
            adminId,
            resolutionType = "REFUND",
            responsibleType,
            responsibleId,
            decisionReason
        } = data;

        const allowedResolutions = [
            "FIND_NEW_SHIPPER",
            "WAITING_LATER",
            "CANCEL_ORDER_CUSTOMER",
            "REFUND"
        ];

        const allowedResponsibleTypes = [
            "PLATFORM",
            "BUSINESS",
            "CUSTOMER",
            "SHIPPER"
        ];

        const connection = await pool.getConnection();

        let request;

        try {
            await connection.beginTransaction();

            // ---------------------------------------------
            // A. KHÓA BÁO CÁO
            // ---------------------------------------------

            const [requests] = await connection.execute(
                `SELECT *
                 FROM support_requests
                 WHERE requestId = ?
                 FOR UPDATE`,
                [requestId]
            );

            if (requests.length === 0) {
                throw new Error("Không tìm thấy báo cáo sự cố");
            }

            request = requests[0];

            if (!allowedResolutions.includes(resolutionType)) {
                throw new Error(
                    "Phương thức xử lý sự cố không hợp lệ"
                );
            }

            if (
                ["RESOLVED", "CANCELLED"].includes(request.status)
            ) {
                throw new Error("Báo cáo đã kết thúc xử lý");
            }

            if (request.status === "REFUNDING") {
                throw new Error(
                    "Báo cáo đang được xử lý hoàn tiền"
                );
            }

            if (request.refundStatus === "SUCCESS") {
                throw new Error(
                    "Báo cáo này đã hoàn tiền thành công"
                );
            }

            // ---------------------------------------------
            // B. KIỂM TRA XÁC MINH
            // ---------------------------------------------

            const [pending] = await connection.execute(
                `SELECT verificationId
                 FROM support_verifications
                 WHERE requestId = ?
                 AND status = 'PENDING'`,
                [requestId]
            );

            if (pending.length > 0) {
                throw new Error(
                    "Vẫn còn yêu cầu xác minh chưa được phản hồi"
                );
            }

            // ---------------------------------------------
            // C. LẤY BẢN GHI GIAO HÀNG MỚI NHẤT
            // ---------------------------------------------

            const [deliveries] = await connection.execute(
                `SELECT *
                 FROM orderdelivery
                 WHERE orderId = ?
                 ORDER BY deliveryId DESC
                 LIMIT 1
                 FOR UPDATE`,
                [request.orderId]
            );

            const delivery = deliveries[0] || null;

            // ---------------------------------------------
            // D. TÌM SHIPPER MỚI
            // ---------------------------------------------

            if (resolutionType === "FIND_NEW_SHIPPER") {
                const deliveryResult =
                    await deliveryModel.releaseShipperForNewAssignment(
                        connection,
                        request.orderId
                    );

                await connection.execute(
                    `UPDATE support_requests
                     SET
                        resolutionType = ?,
                        responsibleType = 'SHIPPER',
                        responsibleId = ?,
                        refundAmount = 0,
                        refundStatus = 'NOT_REQUIRED',
                        decisionReason = ?,
                        adminId = ?,
                        status = 'RESOLVED'
                     WHERE requestId = ?`,
                    [
                        resolutionType,
                        deliveryResult.oldShipperId || null,
                        decisionReason || null,
                        adminId,
                        requestId
                    ]
                );

                await connection.commit();

                return {
                    message:
                        "Đã giải phóng shipper cũ. Đơn hàng đang chờ shipper mới",
                    resolutionType,
                    oldShipperId: deliveryResult.oldShipperId,
                    deliveryId: deliveryResult.deliveryId,
                    orderId: deliveryResult.orderId,
                    deliveryStatus: "WAITING",
                    refundAmount: 0,
                    refundStatus: "NOT_REQUIRED",
                    status: "RESOLVED"
                };
            }

            // ---------------------------------------------
            // E. CHUYỂN SANG CHỜ GIAO SAU
            // ---------------------------------------------

            if (resolutionType === "WAITING_LATER") {
                if (!delivery) {
                    throw new Error(
                        "Đơn hàng chưa có thông tin giao hàng"
                    );
                }

                if (!delivery.shipperId) {
                    throw new Error(
                        "Đơn hàng chưa được phân công shipper"
                    );
                }

                const allowedDeliveryStatuses = [
                    "NOT_READY",
                    "ASSIGNED",
                    "PICKED_UP",
                    "DELIVERING"
                ];

                if (
                    !allowedDeliveryStatuses.includes(
                        delivery.deliveryStatus
                    )
                ) {
                    throw new Error(
                        "Trạng thái giao hàng hiện tại không thể chuyển sang chờ giao sau"
                    );
                }

                const orderParties =
                    await supportModel.getOrderParties(
                        request.orderId,
                        connection
                    );

                if (!orderParties?.customer) {
                    throw new Error(
                        "Không tìm thấy thông tin khách hàng của đơn hàng"
                    );
                }

                const customer =
                    await supportModel.validateOrderParty(
                        request.orderId,
                        "CUSTOMER",
                        orderParties.customer.id,
                        connection
                    );

                // Giữ nguyên shipperId.
                await connection.execute(
                    `UPDATE orderdelivery
                     SET deliveryStatus = 'WAITING_LATER'
                     WHERE deliveryId = ?`,
                    [delivery.deliveryId]
                );

                await connection.execute(
                    `UPDATE support_requests
                     SET
                        resolutionType = ?,
                        responsibleType = 'CUSTOMER',
                        responsibleId = ?,
                        refundAmount = 0,
                        refundStatus = 'NOT_REQUIRED',
                        decisionReason = ?,
                        adminId = ?,
                        status = 'RESOLVED'
                     WHERE requestId = ?`,
                    [
                        resolutionType,
                        customer.id,
                        decisionReason || null,
                        adminId,
                        requestId
                    ]
                );

                await connection.commit();

                return {
                    message:
                        "Đã chuyển đơn sang chờ giao sau. Shipper cũ vẫn được giữ phân công",
                    resolutionType,
                    orderId: request.orderId,
                    deliveryId: delivery.deliveryId,
                    shipperId: delivery.shipperId,
                    deliveryStatus: "WAITING_LATER",
                    refundAmount: 0,
                    refundStatus: "NOT_REQUIRED",
                    status: "RESOLVED"
                };
            }

            // ---------------------------------------------
            // F. HỦY ĐƠN DO KHÁCH CHỊU TRÁCH NHIỆM
            // ---------------------------------------------

            if (resolutionType === "CANCEL_ORDER_CUSTOMER") {
                if (!responsibleId) {
                    throw new Error(
                        "Thiếu ID khách hàng chịu trách nhiệm"
                    );
                }

                const customer =
                    await supportModel.validateOrderParty(
                        request.orderId,
                        "CUSTOMER",
                        responsibleId,
                        connection
                    );

                const [orders] = await connection.execute(
                    `SELECT orderStatus
                     FROM orders
                     WHERE orderId = ?
                     FOR UPDATE`,
                    [request.orderId]
                );

                if (orders.length === 0) {
                    throw new Error("Không tìm thấy đơn hàng");
                }

                if (
                    ["COMPLETED", "CANCELLED"].includes(
                        String(orders[0].orderStatus).toUpperCase()
                    )
                ) {
                    throw new Error(
                        "Đơn hàng đã hoàn thành hoặc đã bị hủy"
                    );
                }

                // Hủy đơn hàng.
                await connection.execute(
                    `UPDATE orders
                     SET
                        orderStatus = 'CANCELLED',
                        updatedAt = NOW()
                     WHERE orderId = ?`,
                    [request.orderId]
                );

                // Kết thúc giao hàng, giữ shipperId để bảo toàn lịch sử.
                if (delivery) {
                    await connection.execute(
                        `UPDATE orderdelivery
                         SET deliveryStatus = 'FAILED'
                         WHERE deliveryId = ?`,
                        [delivery.deliveryId]
                    );
                }

                await connection.execute(
                    `UPDATE support_requests
                     SET
                        resolutionType = ?,
                        responsibleType = 'CUSTOMER',
                        responsibleId = ?,
                        refundAmount = 0,
                        refundStatus = 'NOT_REQUIRED',
                        decisionReason = ?,
                        adminId = ?,
                        status = 'RESOLVED'
                     WHERE requestId = ?`,
                    [
                        resolutionType,
                        customer.id,
                        decisionReason || null,
                        adminId,
                        requestId
                    ]
                );

                await connection.commit();

                return {
                    message:
                        "Đã hủy đơn hàng do khách chịu trách nhiệm. Không thực hiện hoàn tiền",
                    resolutionType,
                    orderId: request.orderId,
                    deliveryId: delivery?.deliveryId || null,
                    orderStatus: "CANCELLED",
                    deliveryStatus: delivery ? "FAILED" : null,
                    refundAmount: 0,
                    refundStatus: "NOT_REQUIRED",
                    status: "RESOLVED"
                };
            }

            // ---------------------------------------------
            // G. HOÀN TIỀN
            // ---------------------------------------------

            if (!allowedResponsibleTypes.includes(responsibleType)) {
                throw new Error(
                    "Loại bên chịu trách nhiệm không hợp lệ"
                );
            }

            // Trường hợp khách chịu trách nhiệm phải chọn
            // CANCEL_ORDER_CUSTOMER, không đi qua REFUND.
            if (responsibleType === "CUSTOMER") {
                throw new Error(
                    "Khách hàng chịu trách nhiệm không được hoàn tiền. Hãy chọn Hủy đơn do khách chịu trách nhiệm"
                );
            }

            let validatedResponsibleId = null;

            if (responsibleType === "PLATFORM") {
                if (
                    responsibleId !== null &&
                    responsibleId !== undefined &&
                    responsibleId !== ""
                ) {
                    throw new Error(
                        "Nền tảng không cần ID bên chịu trách nhiệm"
                    );
                }
            } else {
                if (
                    !responsibleId ||
                    !Number.isInteger(Number(responsibleId)) ||
                    Number(responsibleId) <= 0
                ) {
                    throw new Error(
                        "ID bên chịu trách nhiệm không hợp lệ"
                    );
                }

                const party =
                    await supportModel.validateOrderParty(
                        request.orderId,
                        responsibleType,
                        responsibleId,
                        connection
                    );

                validatedResponsibleId = party.id;
            }

            await connection.execute(
                `UPDATE support_requests
                 SET
                    resolutionType = 'REFUND',
                    responsibleType = ?,
                    responsibleId = ?,
                    refundAmount = 0,
                    refundStatus = 'PENDING',
                    decisionReason = ?,
                    adminId = ?,
                    status = 'REFUNDING'
                 WHERE requestId = ?`,
                [
                    responsibleType,
                    validatedResponsibleId,
                    decisionReason || null,
                    adminId,
                    requestId
                ]
            );

            await connection.commit();

        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }

        // =================================================
        // H. GỌI PAYPAL SAU KHI COMMIT DATABASE
        // =================================================

        const refundRequestId = `SUP-${requestId}`;

        try {
            const refundResult = await refundModel.processRefund({
                targetType: "ORDER",
                targetId: request.orderId,
                refundReason:
                    `Hoàn tiền báo cáo sự cố #${requestId}: ` +
                    (decisionReason || "Xử lý sự cố"),
                requestedBy: adminId,
                requestId: refundRequestId
            });

            const paypalStatus = String(
                refundResult.refundStatus ||
                refundResult.status ||
                ""
            ).toUpperCase();

            const refundAmountVND = Number(
                refundResult.refundAmountVND || 0
            );

            let finalRefundStatus;
            let finalRequestStatus;

            if (paypalStatus === "COMPLETED") {
                finalRefundStatus = "SUCCESS";
                finalRequestStatus = "RESOLVED";
            } else if (
                ["FAILED", "CANCELLED", "DENIED"].includes(paypalStatus)
            ) {
                finalRefundStatus = "FAILED";
                finalRequestStatus = "REFUND_FAILED";
            } else {
                finalRefundStatus = "PENDING";
                finalRequestStatus = "REFUNDING";
            }

            await pool.execute(
                `UPDATE support_requests
                 SET
                    refundAmount = ?,
                    refundStatus = ?,
                    status = ?
                 WHERE requestId = ?`,
                [
                    refundAmountVND,
                    finalRefundStatus,
                    finalRequestStatus,
                    requestId
                ]
            );

            return {
                message:
                    finalRefundStatus === "SUCCESS"
                        ? "Hoàn tiền PayPal thành công"
                        : finalRefundStatus === "FAILED"
                            ? "PayPal không thể thực hiện hoàn tiền"
                            : "Yêu cầu hoàn tiền đã được gửi và đang xử lý",
                resolutionType: "REFUND",
                refundAmount: refundAmountVND,
                refundStatus: finalRefundStatus,
                status: finalRequestStatus,
                refundResult
            };

        } catch (error) {
            let refundRecord = null;

            try {
                const [refunds] = await pool.execute(
                    `SELECT
                        refundId,
                        refundAmountVND,
                        refundStatus
                     FROM refunds
                     WHERE requestId = ?
                     ORDER BY refundId DESC
                     LIMIT 1`,
                    [refundRequestId]
                );

                if (refunds.length > 0) {
                    refundRecord = refunds[0];
                }
            } catch (databaseError) {
                console.error(
                    "Không thể lấy thông tin refund:",
                    databaseError
                );
            }

            const currentRefundStatus = String(
                refundRecord?.refundStatus ||
                error.refundInfo?.refundStatus ||
                error.refundInfo?.status ||
                ""
            ).toUpperCase();

            let finalRefundStatus;
            let finalRequestStatus;

            if (currentRefundStatus === "COMPLETED") {
                finalRefundStatus = "SUCCESS";
                finalRequestStatus = "RESOLVED";
            } else if (
                ["FAILED", "CANCELLED", "DENIED"].includes(
                    currentRefundStatus
                )
            ) {
                finalRefundStatus = "FAILED";
                finalRequestStatus = "REFUND_FAILED";
            } else if (
                ["PROCESSING", "PENDING", "UNKNOWN"].includes(
                    currentRefundStatus
                )
            ) {
                finalRefundStatus = "PENDING";
                finalRequestStatus = "REFUNDING";
            } else {
                finalRefundStatus = "FAILED";
                finalRequestStatus = "REFUND_FAILED";
            }

            const refundAmountVND = Number(
                refundRecord?.refundAmountVND ||
                error.refundInfo?.refundAmountVND ||
                0
            );

            await pool.execute(
                `UPDATE support_requests
                 SET
                    refundAmount = ?,
                    refundStatus = ?,
                    status = ?
                 WHERE requestId = ?`,
                [
                    refundAmountVND,
                    finalRefundStatus,
                    finalRequestStatus,
                    requestId
                ]
            );

            error.refundStatus = finalRefundStatus;
            error.supportStatus = finalRequestStatus;
            error.refundAmountVND = refundAmountVND;

            throw error;
        }
    },

    // =====================================================
    // 15. CẬP NHẬT TRẠNG THÁI HOÀN TIỀN
    // =====================================================

    updateRefundStatus: async (requestId, refundStatus) => {
        const allowedStatuses = [
            "PENDING",
            "SUCCESS",
            "FAILED"
        ];

        if (!allowedStatuses.includes(refundStatus)) {
            throw new Error("Trạng thái hoàn tiền không hợp lệ");
        }

        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const [requests] = await connection.execute(
                `SELECT
                    requestId,
                    resolutionType,
                    refundAmount,
                    refundStatus,
                    responsibleType,
                    status
                 FROM support_requests
                 WHERE requestId = ?
                 FOR UPDATE`,
                [requestId]
            );

            if (requests.length === 0) {
                throw new Error("Không tìm thấy báo cáo sự cố");
            }

            const request = requests[0];

            if (request.resolutionType !== "REFUND") {
                throw new Error(
                    "Báo cáo này không thuộc trường hợp hoàn tiền"
                );
            }

            if (
                !["PLATFORM", "BUSINESS", "SHIPPER"].includes(
                    request.responsibleType
                )
            ) {
                throw new Error(
                    "Báo cáo này không thuộc trường hợp hoàn tiền"
                );
            }

            if (request.refundStatus === "SUCCESS") {
                throw new Error(
                    "Yêu cầu này đã hoàn tiền thành công"
                );
            }

            if (request.status === "CANCELLED") {
                throw new Error("Báo cáo đã bị hủy");
            }

            const status = refundStatus === "SUCCESS"
                ? "RESOLVED"
                : refundStatus === "FAILED"
                    ? "REFUND_FAILED"
                    : "REFUNDING";

            await connection.execute(
                `UPDATE support_requests
                 SET
                    refundStatus = ?,
                    status = ?
                 WHERE requestId = ?`,
                [
                    refundStatus,
                    status,
                    requestId
                ]
            );

            await connection.commit();

            return {
                message: "Cập nhật trạng thái hoàn tiền thành công"
            };
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },

    // =====================================================
    // 16. LẤY SHIPPER ID TỪ USER ID
    // =====================================================

    getShipperIdByUserId: async (userId) => {
        const [rows] = await pool.execute(
            `SELECT shipperId
             FROM shippers
             WHERE userId = ?
             AND status = 'approved'
             LIMIT 1`,
            [userId]
        );

        if (rows.length === 0) {
            return null;
        }

        return rows[0].shipperId;
    }
};

module.exports = supportModel;
