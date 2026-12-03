
const express = require("express");
const router = express.Router();

const bookingPaymentController = require("../controllers/bookingPaymentController");
const authMiddleware = require("../middlewares/auth");

// =====================================================
// THANH TOÁN BOOKING
// =====================================================

// 1. Tạo PayPal Order thanh toán tiền cọc
router.post(
    "/create",
    authMiddleware,
    bookingPaymentController.createPayment
);

// 2. Capture PayPal Order sau khi khách thanh toán
router.post(
    "/capture",
    authMiddleware,
    bookingPaymentController.capturePayment
);

// 3. Xem thông tin giao dịch
router.get(
    "/:paymentId",
    authMiddleware,
    bookingPaymentController.getPayment
);

// 4. Xem lịch sử thanh toán của Booking
router.get(
    "/booking/:bookingId",
    authMiddleware,
    bookingPaymentController.getPaymentsByBooking
);

module.exports = router;
