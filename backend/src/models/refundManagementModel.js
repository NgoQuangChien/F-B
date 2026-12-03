
const { pool } = require("../configs/database");

const refundManagementModel = {

    // ==========================================
    // LẤY DANH SÁCH HOÀN TIỀN
    // ==========================================
    getAllRefunds: async ({
        page = 1,
        limit = 10,
        refundStatus = "",
        keyword = "",
        incidentId = null,
        paymentId = null
    }) => {
        const offset = (page - 1) * limit;

        const conditions = [];
        const params = [];

        // Lọc trạng thái hoàn tiền
        if (refundStatus) {
            conditions.push("r.refundStatus = ?");
            params.push(refundStatus);
        }

        // Lọc theo sự cố
        if (incidentId) {
            conditions.push("r.incidentId = ?");
            params.push(incidentId);
        }

        // Lọc theo thanh toán
        if (paymentId) {
            conditions.push("r.paymentId = ?");
            params.push(paymentId);
        }

        // Tìm kiếm
        if (keyword) {
            conditions.push(`(
                CAST(r.refundId AS CHAR) LIKE ?
                OR CAST(r.orderId AS CHAR) LIKE ?
                OR o.orderCode LIKE ?
                OR r.paypalRefundId LIKE ?
                OR r.requestId LIKE ?
                OR u.email LIKE ?
            )`);

            const searchValue = `%${keyword}%`;

            params.push(
                searchValue,
                searchValue,
                searchValue,
                searchValue,
                searchValue,
                searchValue
            );
        }

        const whereSQL = conditions.length
            ? `WHERE ${conditions.join(" AND ")}`
            : "";

        // Đếm tổng số bản ghi
        const [countRows] = await pool.query(
            `SELECT COUNT(*) AS total
             FROM Refunds r
             INNER JOIN Orders o
                ON o.orderId = r.orderId
             INNER JOIN Payments p
                ON p.paymentId = r.paymentId
             LEFT JOIN Users u
                ON u.userId = r.requestedBy
             ${whereSQL}`,
            params
        );

        // Lấy danh sách
        const [refunds] = await pool.query(
            `SELECT
                r.refundId,
                r.orderId,
                o.orderCode,
                r.paymentId,
                r.incidentId,

                r.paypalRefundId,
                r.requestId,

                r.refundAmount,
                r.refundAmountVND,
                r.currency,
                r.exchangeRate,

                r.refundReason,
                r.refundStatus,

                r.requestedBy,
                u.email AS requestedByEmail,

                r.requestedAt,
                r.processedAt,

                p.captureId,
                p.paymentStatus

             FROM Refunds r

             INNER JOIN Orders o
                ON o.orderId = r.orderId

             INNER JOIN Payments p
                ON p.paymentId = r.paymentId

             LEFT JOIN Users u
                ON u.userId = r.requestedBy

             ${whereSQL}

             ORDER BY r.requestedAt DESC, r.refundId DESC
             LIMIT ? OFFSET ?`,
            [...params, limit, offset]
        );

        const total = Number(countRows[0].total);

        return {
            refunds,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        };
    },


    // ==========================================
    // LẤY CHI TIẾT MỘT YÊU CẦU HOÀN TIỀN
    // ==========================================
    getRefundDetail: async (refundId) => {
        const [refunds] = await pool.query(
            `SELECT
                r.refundId,
                r.orderId,
                r.paymentId,
                r.incidentId,

                r.paypalRefundId,
                r.requestId,

                r.refundAmount,
                r.refundAmountVND,
                r.currency,
                r.exchangeRate,

                r.refundReason,
                r.refundStatus,

                r.requestedBy,
                requester.email AS requestedByEmail,

                r.requestedAt,
                r.processedAt,

                -- Thông tin đơn hàng
                o.orderCode,
                o.userId AS customerId,
                o.businessId,
                o.subtotal,
                o.deliveryFee,
                o.discountAmount,
                o.totalAmount,
                o.totalAmountUsd,
                o.orderStatus,
                o.paymentStatus,
                o.createdAt AS orderCreatedAt,

                -- Thông tin cơ sở kinh doanh
                b.businessName,

                -- Thông tin thanh toán
                p.paypalOrderId,
                p.captureId,
                p.amount AS paymentAmountUSD,
                p.currency AS paymentCurrency,
                p.originalAmount AS paymentAmountVND,
                p.originalCurrency,
                p.exchangeRate AS paymentExchangeRate,
                p.paymentStatus AS originalPaymentStatus,
                p.paidAt,

                -- Thông tin sự cố
                i.incidentType,
                i.incidentDescription,
                i.incidentStatus,
                i.resolutionNote,
                i.resolvedBy,
                i.resolvedAt

             FROM Refunds r

             INNER JOIN Orders o
                ON o.orderId = r.orderId

             INNER JOIN Payments p
                ON p.paymentId = r.paymentId

             LEFT JOIN Businesses b
                ON b.businessId = o.businessId

             LEFT JOIN Incidents i
                ON i.incidentId = r.incidentId

             LEFT JOIN Users requester
                ON requester.userId = r.requestedBy

             WHERE r.refundId = ?
             LIMIT 1`,
            [refundId]
        );

        if (!refunds.length) {
            return null;
        }

        const refund = refunds[0];

        // Lấy thông tin khách hàng
        const [customers] = await pool.query(
            `SELECT userId, email
             FROM Users
             WHERE userId = ?
             LIMIT 1`,
            [refund.customerId]
        );

        refund.customer = customers[0] || null;

        // Lấy thông tin người quản trị đã xử lý sự cố
        if (refund.resolvedBy) {
            const [admins] = await pool.query(
                `SELECT userId, email
                 FROM Users
                 WHERE userId = ?
                 LIMIT 1`,
                [refund.resolvedBy]
            );

            refund.resolvedByUser = admins[0] || null;
        } else {
            refund.resolvedByUser = null;
        }

        return refund;
    }

};

module.exports = refundManagementModel;
