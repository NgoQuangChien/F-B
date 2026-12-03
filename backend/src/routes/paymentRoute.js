
const express = require("express");
const router = express.Router();

const paymentController = require("../controllers/paymentController");
const authMiddleware = require("../middlewares/auth");

// Tạo PayPal Order từ đơn hàng nội bộ
router.post(
    "/create-order/:orderId",
    authMiddleware,
    paymentController.createPaypalOrder
);

// Capture sau khi khách chấp thuận thanh toán
router.post(
    "/capture/:paymentId",
    authMiddleware,
    paymentController.capturePaypalOrder
);

// Kiểm tra và đối soát giao dịch chưa rõ kết quả
router.post(
    "/reconcile/:paymentId",
    authMiddleware,
    paymentController.reconcilePayment
);

// Xem thông tin một lần thanh toán
router.get(
    "/payment/:paymentId",
    authMiddleware,
    paymentController.getPayment
);

// Xem lịch sử thanh toán của đơn
router.get(
    "/order/:orderId",
    authMiddleware,
    paymentController.getPaymentsByOrder
);

module.exports = router;
