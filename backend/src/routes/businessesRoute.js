const express = require("express");
const router = express.Router();

const businessController = require("../controllers/businessesController");
const authMiddleware = require("../middlewares/auth");
const uploadBusinesses = require("../middlewares/uploadBusinesses");


// 1. LOẠI HÌNH KINH DOANH
// Lấy tất cả loại hình kinh doanh
router.get("/getAllBusinessTypes", businessController.getAllBusinessTypes);

// Lấy loại hình kinh doanh theo businessId
router.get("/:businessId/businessTypes",businessController.getBusinessTypes);

// 2. ĐĂNG KÝ VÀ QUẢN LÝ HỒ SƠ QUÁN
// Chủ quán đăng ký hồ sơ
router.post("/register",authMiddleware,uploadBusinesses,businessController.register);

// Admin lấy danh sách hồ sơ chờ duyệt
router.get("/pending", authMiddleware, businessController.getPending);

// Lấy tất cả hồ sơ quán
router.get("/getAllBusiness",businessController.getAllBusiness);

// Lấy chi tiết hồ sơ quán
router.get("/detail/:businessId",businessController.getBusinessDetail);

// Lấy danh sách quán theo userId
router.get("/by-user/:userId",authMiddleware,businessController.getBusinessByUserId);

// Admin duyệt hoặc từ chối hồ sơ
router.patch("/:businessId/review",authMiddleware,businessController.review);

router.get("/owner/:businessId",authMiddleware,businessController.getBusinessById);

// Chủ quán cập nhật hồ sơ
router.put("/update/:businessId",authMiddleware,uploadBusinesses,businessController.updateProfile);


router.get("/getBusinessStatistics",authMiddleware,businessController.getBusinessStatistics);

module.exports = router;