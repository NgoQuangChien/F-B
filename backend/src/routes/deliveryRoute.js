
const express = require("express");
const router = express.Router();

const deliveryController = require("../controllers/deliveryController");
const authMiddleware = require("../middlewares/auth");
const uploadDelivery = require("../middlewares/uploadDelivery");

// ==========================================
// DANH SÁCH ĐƠN ĐANG CHỜ SHIPPER NHẬN
// ==========================================
router.get(
    "/available",
    authMiddleware,
    deliveryController.getAvailableDeliveries
);

// ==========================================
// CHI TIẾT ĐƠN HÀNG TRƯỚC KHI NHẬN
// ==========================================
router.get(
    "/available/:deliveryId",
    authMiddleware,
    deliveryController.getAvailableDeliveryDetail
);

// ==========================================
// DANH SÁCH ĐƠN SHIPPER ĐANG PHỤ TRÁCH
// ==========================================
router.get(
    "/my-deliveries",
    authMiddleware,
    deliveryController.getMyDeliveries
);

// ==========================================
// SHIPPER NHẬN ĐƠN
// ==========================================
router.post(
    "/:deliveryId/accept",
    authMiddleware,
    deliveryController.acceptDelivery
);

// ==========================================
// TẢI ẢNH XÁC NHẬN NHẬN HÀNG / GIAO HÀNG
// imageType: PICKUP hoặc DELIVERY
// Tối đa 2 ảnh mỗi lần tải lên
// ==========================================
router.post(
    "/:deliveryId/images",
    authMiddleware,
    uploadDelivery,
    deliveryController.uploadDeliveryImage
);

// ==========================================
// CẬP NHẬT TRẠNG THÁI GIAO HÀNG
// ==========================================
router.put(
    "/:deliveryId/status",
    authMiddleware,
    deliveryController.updateDeliveryStatus
);

// ==========================================
// CHI TIẾT ĐƠN GIAO HÀNG
// ==========================================
router.get(
    "/:deliveryId",
    authMiddleware,
    deliveryController.getDeliveryDetail
);


// ==========================================
// TÌM SHIPPER MỚI CHO ĐƠN HÀNG
// ==========================================
router.put(
    "/order/:orderId/find-new-shipper",
    authMiddleware,
    deliveryController.findNewShipper
);

module.exports = router;
