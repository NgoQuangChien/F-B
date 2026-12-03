
const express = require("express");
const router = express.Router();

const orderController = require("../controllers/orderController");
const authMiddleware = require("../middlewares/auth");

// ==========================================
// CÁC API ĐƠN HÀNG
// ==========================================

// Tính khoảng cách và phí vận chuyển
router.post(
    "/calculate-shipping",
    authMiddleware,
    orderController.calculateShipping
);

// Tạo đơn hàng
router.post(
    "/create",
    authMiddleware,
    orderController.createOrder
);

// Lấy danh sách đơn hàng của khách đang đăng nhập
router.get(
    "/my-orders",
    authMiddleware,
    orderController.getMyOrders
);

// Lấy chi tiết đơn hàng
router.get(
    "/:orderId",
    authMiddleware,
    orderController.getOrderDetail
);

// Khách hàng hủy đơn hàng
router.put(
    "/:orderId/cancel",
    authMiddleware,
    orderController.cancelOrder
);

module.exports = router;
