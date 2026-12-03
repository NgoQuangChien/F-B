
const express = require("express");
const router = express.Router();

const refundController = require("../controllers/refundController");
const authMiddleware = require("../middlewares/auth");

// =====================================================
// HOÀN TIỀN ĐƠN HÀNG
// =====================================================
router.post(
    "/order/:orderId",
    authMiddleware,
    refundController.refundOrder
);

// =====================================================
// HOÀN TIỀN CỌC BOOKING
// =====================================================
router.post(
    "/booking/:bookingId",
    authMiddleware,
    refundController.refundBooking
);

// =====================================================
// ĐỐI SOÁT / THỬ LẠI GIAO DỊCH HOÀN TIỀN
// =====================================================
router.post(
    "/:refundId/reconcile",
    authMiddleware,
    refundController.reconcileRefund
);

module.exports = router;
