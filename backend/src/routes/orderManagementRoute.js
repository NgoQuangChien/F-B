
const express = require("express");
const router = express.Router();

const orderManagementController =
    require("../controllers/orderManagementController");

const authMiddleware = require("../middlewares/auth");

// ==========================================
// LẤY DANH SÁCH ĐƠN HÀNG CỦA QUÁN
// ==========================================
router.get(
    "/orders",
    authMiddleware,
    orderManagementController.getOrders
);

// ==========================================
// LẤY CHI TIẾT ĐƠN HÀNG
// ==========================================
router.get(
    "/orders/:orderId",
    authMiddleware,
    orderManagementController.getOrderDetail
);

// ==========================================
// QUÁN CHẤP NHẬN HOẶC TỪ CHỐI ĐƠN
// ==========================================
router.put(
    "/orders/:orderId/status",
    authMiddleware,
    orderManagementController.updateOrderStatus
);

// ==========================================
// QUÁN XÁC NHẬN ĐÃ CHUẨN BỊ XONG
// PREPARING -> READY
// ==========================================
router.put(
    "/orders/:orderId/ready",
    authMiddleware,
    orderManagementController.markOrderReady
);

module.exports = router;
