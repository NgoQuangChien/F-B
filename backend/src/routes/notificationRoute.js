
const express = require("express");
const router = express.Router();

const notificationController = require("../controllers/notificationController");
const authMiddleware = require("../middlewares/auth");

// =====================================================
// 1. LẤY DANH SÁCH THÔNG BÁO
// =====================================================
router.get(
    "/",
    authMiddleware,
    notificationController.getNotifications
);

// =====================================================
// 2. ĐẾM SỐ THÔNG BÁO CHƯA ĐỌC
// =====================================================
router.get(
    "/unread-count",
    authMiddleware,
    notificationController.getUnreadCount
);

// =====================================================
// 3. ĐÁNH DẤU TẤT CẢ THÔNG BÁO ĐÃ ĐỌC
// =====================================================
router.put(
    "/read-all",
    authMiddleware,
    notificationController.markAllAsRead
);

// =====================================================
// 4. ĐÁNH DẤU MỘT THÔNG BÁO ĐÃ ĐỌC
// =====================================================
router.put(
    "/:notificationId/read",
    authMiddleware,
    notificationController.markAsRead
);

// =====================================================
// 5. XÓA MỘT THÔNG BÁO
// =====================================================
router.delete(
    "/:notificationId",
    authMiddleware,
    notificationController.deleteNotification
);

module.exports = router;
