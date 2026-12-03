
const { pool } = require("../configs/database");

const paypalModel = {
    // ==========================================
    // 1. LẤY DANH SÁCH TÀI KHOẢN PAYPAL
    // ==========================================

    getAccounts: async (userId) => {
        const [rows] = await pool.execute(
            `SELECT
                paypalId,
                merchantId,
                accountType,
                environment,
                status,
                canReceive,
                isActive,
                createdAt,
                updatedAt
             FROM paypalaccounts
             WHERE userId = ?
             ORDER BY createdAt DESC`,
            [userId]
        );

        return rows;
    },

    // ==========================================
    // 2. TẠO TÀI KHOẢN PAYPAL ĐANG CHỜ
    // ==========================================

    createPending: async (data) => {
        const [result] = await pool.execute(
            `INSERT INTO paypalaccounts (
                userId,
                accountType,
                environment,
                status,
                trackingId,
                canReceive,
                emailConfirmed,
                isActive
            )
            VALUES (?, ?, ?, 'PENDING', ?, 0, 0, 1)`,
            [
                data.userId,
                data.accountType,
                data.environment,
                data.trackingId
            ]
        );

        return result.insertId;
    },

    // ==========================================
    // 3. CẬP NHẬT REFERRAL URL
    // ==========================================

    updateReferral: async (paypalId, referralUrl) => {
        const [result] = await pool.execute(
            `UPDATE paypalaccounts
             SET
                referralId = ?,
                updatedAt = NOW()
             WHERE paypalId = ?
               AND status = 'PENDING'`,
            [referralUrl || null, paypalId]
        );

        return result.affectedRows > 0;
    },

    // ==========================================
    // 4. TÌM TÀI KHOẢN BẰNG TRACKING ID
    // ==========================================

    getByTrackingId: async (trackingId) => {
        const [rows] = await pool.execute(
            `SELECT *
             FROM paypalaccounts
             WHERE trackingId = ?
             LIMIT 1`,
            [trackingId]
        );

        return rows[0] || null;
    },

    // ==========================================
    // 5. LƯU THÔNG TIN CALLBACK PAYPAL
    // ==========================================

    saveCallback: async (data) => {
        const [result] = await pool.execute(
            `UPDATE paypalaccounts
             SET
                merchantId = ?,
                permissionsGranted = ?,
                consentStatus = ?,
                emailConfirmed = ?,
                updatedAt = NOW()
             WHERE paypalId = ?
               AND trackingId = ?
               AND status IN ('PENDING', 'RESTRICTED')`,
            [
                data.merchantId,
                data.permissionsGranted ? 1 : 0,
                data.consentStatus ? 1 : 0,
                data.emailConfirmed ? 1 : 0,
                data.paypalId,
                data.trackingId
            ]
        );

        if (result.affectedRows > 0) {
            return true;
        }

        // Kiểm tra bản ghi vẫn tồn tại nếu dữ liệu không thay đổi
        const [rows] = await pool.execute(
            `SELECT paypalId
             FROM paypalaccounts
             WHERE paypalId = ?
               AND trackingId = ?
               AND status IN ('PENDING', 'RESTRICTED')
             LIMIT 1`,
            [data.paypalId, data.trackingId]
        );

        return rows.length > 0;
    },

    // ==========================================
    // 6. KIỂM TRA TÀI KHOẢN PAYPAL ĐÃ TỒN TẠI
    // ==========================================

    findByMerchant: async (userId, merchantId, environment) => {
        const [rows] = await pool.execute(
            `SELECT *
             FROM paypalaccounts
             WHERE userId = ?
               AND merchantId = ?
               AND environment = ?
               AND status = 'LINKED'
               AND isActive = 1
             LIMIT 1`,
            [userId, merchantId, environment]
        );

        return rows[0] || null;
    },

    // ==========================================
    // 7. XÓA YÊU CẦU ĐANG CHỜ
    // ==========================================

    deletePending: async (paypalId) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            // Chỉ xóa quan hệ nếu tài khoản vẫn đang PENDING
            await connection.execute(
                `DELETE FROM paypallinks
                 WHERE paypalId = ?
                   AND EXISTS (
                       SELECT 1
                       FROM paypalaccounts
                       WHERE paypalaccounts.paypalId = ?
                         AND paypalaccounts.status = 'PENDING'
                   )`,
                [paypalId, paypalId]
            );

            const [result] = await connection.execute(
                `DELETE FROM paypalaccounts
                 WHERE paypalId = ?
                   AND status = 'PENDING'`,
                [paypalId]
            );

            await connection.commit();

            return result.affectedRows > 0;

        } catch (error) {
            await connection.rollback();
            throw error;

        } finally {
            connection.release();
        }
    },

    // ==========================================
    // 8. CẬP NHẬT TRẠNG THÁI MERCHANT
    // ==========================================

    updateMerchantStatus: async (paypalId, data) => {
        const [result] = await pool.execute(
            `UPDATE paypalaccounts
             SET
                merchantId = COALESCE(?, merchantId),
                status = ?,
                canReceive = ?,
                emailConfirmed = COALESCE(?, emailConfirmed),
                updatedAt = NOW()
             WHERE paypalId = ?`,
            [
                data.merchantId || null,
                data.status,
                data.canReceive ? 1 : 0,
                data.emailConfirmed === undefined ||
                data.emailConfirmed === null
                    ? null
                    : data.emailConfirmed
                        ? 1
                        : 0,
                paypalId
            ]
        );

        if (result.affectedRows > 0) {
            return true;
        }

        // Kiểm tra bản ghi vẫn tồn tại nếu dữ liệu không thay đổi
        const [rows] = await pool.execute(
            `SELECT paypalId
             FROM paypalaccounts
             WHERE paypalId = ?
             LIMIT 1`,
            [paypalId]
        );

        return rows.length > 0;
    },

    // ==========================================
    // 9. LẤY TÀI KHOẢN PAYPAL THUỘC NGƯỜI DÙNG
    // ==========================================

    getOwnedAccount: async (userId, paypalId) => {
        const [rows] = await pool.execute(
            `SELECT *
             FROM paypalaccounts
             WHERE paypalId = ?
               AND userId = ?
             LIMIT 1`,
            [paypalId, userId]
        );

        return rows[0] || null;
    },

    // ==========================================
    // 10. KIỂM TRA QUYỀN SỞ HỮU QUÁN/SHIPPER
    // ==========================================

    checkTargetOwner: async (userId, targetType, targetId) => {
        let sql;

        if (targetType === "BUSINESS") {
            sql = `
                SELECT businessId
                FROM Businesses
                WHERE businessId = ?
                  AND userId = ?
                LIMIT 1
            `;
        } else if (targetType === "SHIPPER") {
            sql = `
                SELECT shipperId
                FROM Shippers
                WHERE shipperId = ?
                  AND userId = ?
                LIMIT 1
            `;
        } else {
            return false;
        }

        const [rows] = await pool.execute(
            sql,
            [targetId, userId]
        );

        return rows.length > 0;
    },

    // ==========================================
    // 11. LIÊN KẾT PAYPAL VỚI QUÁN/SHIPPER
    // ==========================================

    linkAccount: async (paypalId, targetType, targetId) => {
        if (!["BUSINESS", "SHIPPER"].includes(targetType)) {
            throw new Error("Loại hồ sơ PayPal không hợp lệ");
        }

        if (
            !Number.isInteger(Number(paypalId)) ||
            Number(paypalId) <= 0 ||
            !Number.isInteger(Number(targetId)) ||
            Number(targetId) <= 0
        ) {
            throw new Error("paypalId hoặc targetId không hợp lệ");
        }

        // Kiểm tra quan hệ đã tồn tại chưa
        const [existing] = await pool.execute(
            `SELECT linkId
             FROM paypallinks
             WHERE paypalId = ?
               AND targetType = ?
               AND targetId = ?
             LIMIT 1`,
            [paypalId, targetType, targetId]
        );

        if (existing.length > 0) {
            return existing[0];
        }

        // Tạo quan hệ mới
        const [result] = await pool.execute(
            `INSERT INTO paypallinks (
                paypalId,
                targetType,
                targetId,
                createdAt
            )
            VALUES (?, ?, ?, NOW())`,
            [paypalId, targetType, targetId]
        );

        return {
            linkId: result.insertId,
            paypalId,
            targetType,
            targetId
        };
    },

    // ==========================================
    // 12. LẤY QUAN HỆ LIÊN KẾT THEO PAYPAL ID
    // ==========================================

    getLinkByPaypalId: async (paypalId) => {
        const [rows] = await pool.execute(
            `SELECT
                linkId,
                paypalId,
                targetType,
                targetId,
                createdAt
             FROM paypallinks
             WHERE paypalId = ?
             ORDER BY createdAt DESC
             LIMIT 1`,
            [paypalId]
        );

        return rows[0] || null;
    },

    // ==========================================
    // 13. LẤY PAYPAL ĐANG LIÊN KẾT VỚI HỒ SƠ
    // ==========================================

    getTargetLink: async (targetType, targetId) => {
        const [rows] = await pool.execute(
            `SELECT
                l.linkId,
                l.targetType,
                l.targetId,
                l.createdAt,
                p.paypalId,
                p.userId,
                p.merchantId,
                p.accountType,
                p.environment,
                p.status,
                p.canReceive,
                p.emailConfirmed,
                p.isActive
             FROM paypallinks l
             INNER JOIN paypalaccounts p
                ON l.paypalId = p.paypalId
             WHERE l.targetType = ?
               AND l.targetId = ?
               AND p.status = 'LINKED'
               AND p.isActive = 1
             ORDER BY l.createdAt DESC, l.linkId DESC
             LIMIT 1`,
            [targetType, targetId]
        );

        return rows[0] || null;
    }
};

module.exports = paypalModel;
