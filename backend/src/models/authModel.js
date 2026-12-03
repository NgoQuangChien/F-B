const {pool} = require ("../configs/database");

const authModel = {

    // THÊM NGƯỜI DÙNG MỚI
    createUser: async (userData) => {
        // LẤY DƯ LIỆU TỪ USERDATA
        const {fullname, email, password, avatar} = userData;

        // THÊM DƯ LIỆU VÀO DB
        const sql = `
            INSERT INTO users (
                fullname, email, password, avatar
            ) 
            VALUES (?, ?, ?, ?)
        `;
        // ? LÀ VỊ TRÍ CHỜ LẤY DỮ LIỆU

        // THÊM NGƯỜI MỚI
        const [result] = await pool.execute(sql, [fullname, email, password, avatar]);
        // TRẢ VỀ ID ĐƯỢC TẠO TỰ ĐỘNG CỦA KẾT QUẢ
        return result.insertId;
    },

    // LẤY THÔNG TIN NGƯỜI DÙNG QUA EMAIL
    getUserByEmail: async (email) => {
        const sql = `
            SELECT
                u.userId,
                u.fullname,
                u.email,
                u.password,
                u.avatar,
                e.businessId
            FROM users u
            LEFT JOIN employees e
                ON u.userId = e.userId
                AND e.status = 'active'
            WHERE u.email = ?
            LIMIT 1
        `;

        // THỰC HIỆN TRUY VẤN VỚI EMAIL ĐƯỢC NHẬP
        const [rows] = await pool.execute(sql, [email]);

        // TRẢ VỀ PHẦN TỬ ĐẦU TIÊN CỦA MẢNG NẾU TÌM THẤY
        if (rows.length > 0) {
            return rows[0];
        } else {
            return null;
        }
    },

    // LẤY ROLE NGƯỜI DÙNG
    getUserRoles: async (userId) => {
        const sql = `
            SELECT
                r.roleId,
                r.roleName
            FROM userroles ur
            JOIN roles r
                ON ur.roleId = r.roleId
            WHERE ur.userId = ?
        `;

        // LẤY TẤT CẢ ROLE CỦA NGƯỜI DÙNG CÓ ID TƯƠNG ỨNG
        const [rows] = await pool.execute(sql, [userId]);

        return rows;
    },

    // GÁN ROLE CHO NGƯỜI DÙNG
    addUserRole: async (userId, roleName) => {
        const sql = `
            INSERT INTO userroles (userId, roleId)
            SELECT ?, r.roleId
            FROM roles r
            WHERE r.roleName = ?
        `;

        const [result] = await pool.execute(sql, [
            userId,
            roleName
        ]);

        // SỐ LƯỢNG KẾT QUẢ KHI TRUY VẤN
        if (result.affectedRows > 0) {
            return true;
        } else {
            return false;
        }
    },
}

module.exports = authModel