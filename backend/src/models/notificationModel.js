
const { pool } = require("../configs/database");

const notificationModel = {

    // =====================================================
    // 1. TẠO THÔNG BÁO
    // =====================================================
    createNotification: async (data) => {
        const {
            userId,
            businessId = null,
            title,
            message,
            notificationType,
            referenceId = null,
            referenceType = null
        } = data;

        const [result] = await pool.execute(
            `INSERT INTO notifications (
                userId,
                businessId,
                title,
                message,
                notificationType,
                referenceId,
                referenceType
            ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                userId,
                businessId,
                title,
                message,
                notificationType,
                referenceId,
                referenceType
            ]
        );

        return result.insertId;
    },


    // =====================================================
    // 2. LẤY DANH SÁCH THÔNG BÁO CỦA NGƯỜI DÙNG
    // =====================================================
    getNotificationsByUserId: async (
        userId,
        { page = 1, limit = 10, businessId = null } = {}
    ) => {
        page = Math.max(1, Number(page) || 1);
        limit = Math.min(50, Math.max(1, Number(limit) || 10));

        const offset = (page - 1) * limit;

        let sql = `
            SELECT
                notificationId,
                userId,
                businessId,
                title,
                message,
                notificationType,
                referenceId,
                referenceType,
                isRead,
                createdAt
            FROM notifications
            WHERE userId = ?
        `;

        const params = [userId];

        // Nếu chọn một quán:
        // Lấy thông báo của quán đó và thông báo chung
        if (businessId !== null && businessId !== undefined) {
            sql += ` AND (businessId = ? OR businessId IS NULL)`;
            params.push(businessId);
        }

        sql += `
            ORDER BY createdAt DESC, notificationId DESC
            LIMIT ? OFFSET ?
        `;

        params.push(limit, offset);

        const [rows] = await pool.execute(sql, params);

        return rows;
    },


    // =====================================================
    // 3. ĐẾM TỔNG SỐ THÔNG BÁO
    // =====================================================
    countNotifications: async (userId, businessId = null) => {
        let sql = `
            SELECT COUNT(*) AS total
            FROM notifications
            WHERE userId = ?
        `;

        const params = [userId];

        if (businessId !== null && businessId !== undefined) {
            sql += ` AND (businessId = ? OR businessId IS NULL)`;
            params.push(businessId);
        }

        const [rows] = await pool.execute(sql, params);

        return rows[0].total;
    },


    // =====================================================
    // 4. ĐẾM SỐ THÔNG BÁO CHƯA ĐỌC
    // =====================================================
    countUnreadNotifications: async (userId, businessId = null) => {
        let sql = `
            SELECT COUNT(*) AS total
            FROM notifications
            WHERE userId = ?
                AND isRead = 0
        `;

        const params = [userId];

        if (businessId !== null && businessId !== undefined) {
            sql += ` AND (businessId = ? OR businessId IS NULL)`;
            params.push(businessId);
        }

        const [rows] = await pool.execute(sql, params);

        return rows[0].total;
    },


    // =====================================================
    // 5. ĐÁNH DẤU MỘT THÔNG BÁO ĐÃ ĐỌC
    // =====================================================
    markNotificationAsRead: async (notificationId, userId) => {
        const [result] = await pool.execute(
            `UPDATE notifications
             SET isRead = 1
             WHERE notificationId = ?
                AND userId = ?`,
            [notificationId, userId]
        );

        return result.affectedRows > 0;
    },


    // =====================================================
    // 6. ĐÁNH DẤU TẤT CẢ THÔNG BÁO ĐÃ ĐỌC
    // =====================================================
    markAllNotificationsAsRead: async (userId, businessId = null) => {
        let sql = `
            UPDATE notifications
            SET isRead = 1
            WHERE userId = ?
                AND isRead = 0
        `;

        const params = [userId];

        if (businessId !== null && businessId !== undefined) {
            sql += ` AND (businessId = ? OR businessId IS NULL)`;
            params.push(businessId);
        }

        const [result] = await pool.execute(sql, params);

        return result.affectedRows;
    },


    // =====================================================
    // 7. XÓA MỘT THÔNG BÁO
    // =====================================================
    deleteNotification: async (notificationId, userId) => {
        const [result] = await pool.execute(
            `DELETE FROM notifications
             WHERE notificationId = ?
                AND userId = ?`,
            [notificationId, userId]
        );

        return result.affectedRows > 0;
    }

};

module.exports = notificationModel;
