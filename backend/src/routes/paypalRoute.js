

const express = require("express");
const router = express.Router();

const paypalController = require("../controllers/paypalController");
const authMiddleware = require("../middlewares/auth");

router.get(
    "/connection", paypalController.checkConnection
);

// Danh sách tài khoản PayPal
router.get(
    "/accounts",
    authMiddleware,
    paypalController.getAccounts
);

// Bắt đầu liên kết PayPal mới
router.post(
    "/onboarding",
    authMiddleware,
    paypalController.startOnboarding
);

// PayPal redirect về website
router.get(
    "/callback",
    paypalController.callback
);

// Xác minh sau khi PayPal redirect
router.post(
    "/verify",
    authMiddleware,
    paypalController.verifyOnboarding
);

// Liên kết PayPal đã có với quán
router.put(
    "/business/:targetId/:paypalId",
    authMiddleware,
    paypalController.linkBusiness
);

// Liên kết PayPal đã có với shipper
router.put(
    "/shipper/:targetId/:paypalId",
    authMiddleware,
    paypalController.linkShipper
);

// Lấy PayPal đang sử dụng của quán
router.get(
    "/business/:targetId",
    authMiddleware,
    paypalController.getBusinessAccount
);

// Lấy PayPal đang sử dụng của shipper
router.get(
    "/shipper/:targetId",
    authMiddleware,
    paypalController.getShipperAccount
);

module.exports = router;
