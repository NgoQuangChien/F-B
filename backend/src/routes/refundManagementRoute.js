
const express = require("express");
const router = express.Router();

const refundManagementController = require("../controllers/refundManagementController");
const authMiddleware = require("../middlewares/auth");

// Admin xem danh sách hoàn tiền
router.get(
    "/admin/all",
    authMiddleware,
    refundManagementController.getAllRefunds
);

// Admin xem chi tiết hoàn tiền
router.get(
    "/admin/:refundId",
    authMiddleware,
    refundManagementController.getRefundDetail
);

module.exports = router;
