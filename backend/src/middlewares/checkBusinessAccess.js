const { pool } = require("../configs/database");

// =====================================================
// MIDDLEWARE KIỂM TRA QUYỀN TRUY CẬP QUÁN
// =====================================================

const checkBusinessAccess = async (req, res, next) => {
    try {
        const user = req.user;

        // 1. Kiểm tra đăng nhập
        if (!user || !user.userId) {
            return res.status(401).json({
                success: false,
                message: "Vui lòng đăng nhập!"
            });
        }

        // 2. Kiểm tra businessId trên URL
        const businessId = Number(req.params.businessId);

        if (
            !Number.isInteger(businessId) ||
            businessId <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Mã quán không hợp lệ!"
            });
        }

        // 3. Kiểm tra role
        const roles = (user.roles || []).map(role =>
            String(
                typeof role === "string"
                    ? role
                    : role?.roleName || ""
            ).toLowerCase()
        );

        const hasBusinessRole = (
            roles.includes("owner") ||
            roles.includes("manage")
        );

        if (!hasBusinessRole) {
            return res.status(403).json({
                success: false,
                message: "Bạn không có quyền quản lý quán!"
            });
        }

        // 4. Kiểm tra quán có thuộc tài khoản không
        const [rows] = await pool.query(
            `SELECT businessId
             FROM businesses
             WHERE businessId = ?
               AND userId = ?
             LIMIT 1`,
            [businessId, user.userId]
        );

        if (rows.length === 0) {
            return res.status(403).json({
                success: false,
                message: "Bạn không có quyền truy cập quán này!"
            });
        }

        // 5. Lưu businessId đã xác thực
        // Controller sử dụng req.businessId,
        // không cần tin tưởng trực tiếp URL nữa.
        req.businessId = Number(rows[0].businessId);

        next();

    } catch (error) {
        console.error(
            "Check business access error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Không thể xác thực quyền truy cập quán!"
        });
    }
};

module.exports = checkBusinessAccess;