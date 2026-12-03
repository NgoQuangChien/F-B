
const express = require("express");
const router = express.Router();

const supportController = require("../controllers/supportController");

const authMiddleware = require("../middlewares/auth");
const checkBusinessAccess = require("../middlewares/checkBusinessAccess");

const {
    uploadSupportMiddleware
} = require("../middlewares/uploadSupport");


// =====================================================
// 1. KIỂM TRA QUYỀN TÀI KHOẢN
// =====================================================

const checkRole = (...allowedRoles) => {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: "Vui lòng đăng nhập!"
            });
        }

        const userRoles = req.user.roles || [];

        const normalizedRoles = userRoles.map(role =>
            String(
                typeof role === "string"
                    ? role
                    : role?.roleName || ""
            ).toLowerCase()
        );

        const hasPermission = normalizedRoles.some(role =>
            allowedRoles.includes(role)
        );

        if (!hasPermission) {
            return res.status(403).json({
                success: false,
                message: "Bạn không có quyền thực hiện chức năng này"
            });
        }

        next();
    };
};


// =====================================================
// 2. PHÂN QUYỀN
// =====================================================

// Khách hàng, chủ quán, nhân viên quản lý, shipper
const customerBusinessShipper = checkRole(
    "user",
    "owner",
    "manage",
    "shipper"
);

// Chỉ Admin
const adminOnly = checkRole("admin");

// Chỉ tài khoản quán
const businessOnly = checkRole(
    "owner",
    "manage"
);


// =====================================================
// 3. KHÁCH HÀNG / QUÁN / SHIPPER
// =====================================================

// Tạo báo cáo sự cố
router.post(
    "/",
    authMiddleware,
    customerBusinessShipper,
    uploadSupportMiddleware("reports"),
    supportController.createRequest
);


// Xem danh sách báo cáo của mình
router.get(
    "/my-requests",
    authMiddleware,
    customerBusinessShipper,
    supportController.getMyRequests
);


// =====================================================
// 4. KHÁCH HÀNG / SHIPPER XEM YÊU CẦU XÁC MINH
// =====================================================

router.get(
    "/my-verifications",
    authMiddleware,
    customerBusinessShipper,
    supportController.getMyVerifications
);


// Khách hàng / shipper phản hồi yêu cầu xác minh
router.post(
    "/verifications/:verificationId/submit",
    authMiddleware,
    customerBusinessShipper,
    uploadSupportMiddleware("verifications"),
    supportController.submitVerification
);


// =====================================================
// 5. QUÁN XEM VÀ PHẢN HỒI YÊU CẦU XÁC MINH
// =====================================================

// Lấy danh sách yêu cầu xác minh của quán
router.get(
    "/business/:businessId/my-verifications",
    authMiddleware,
    businessOnly,
    checkBusinessAccess,
    supportController.getMyVerifications
);


// Quán phản hồi yêu cầu xác minh
router.post(
    "/business/:businessId/verifications/:verificationId/submit",
    authMiddleware,
    businessOnly,
    checkBusinessAccess,
    uploadSupportMiddleware("verifications"),
    supportController.submitVerification
);


// =====================================================
// 6. ADMIN
// =====================================================
// Admin xem tất cả báo cáo

router.get("/admin",authMiddleware,adminOnly,supportController.getAllRequests);


// Admin gửi yêu cầu xác minh cho khách hàng / quán / shipper
router.post("/:requestId/verifications",authMiddleware,adminOnly,supportController.createVerification);


// Admin đưa ra kết luận xử lý sự cố
router.post( "/:requestId/decision", authMiddleware,adminOnly,supportController.makeDecision);


// Admin cập nhật trạng thái hoàn tiền
router.put("/:requestId/refund-status",authMiddleware,adminOnly,supportController.updateRefundStatus);


// =====================================================
// 7. LẤY CHI TIẾT BÁO CÁO
// =====================================================
router.get("/:requestId",authMiddleware,supportController.getRequestById);


module.exports = router;
