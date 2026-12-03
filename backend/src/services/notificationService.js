
const notificationModel = require("../models/notificationModel");
const { getIO } = require("../configs/socket");

const notificationService = {
    // =====================================================
    // GỬI THÔNG BÁO CHO NGƯỜI DÙNG
    // =====================================================
    sendNotification: async (data) => {
        const {
            userId,
            businessId = null,
            title,
            message,
            notificationType,
            referenceId = null,
            referenceType = null
        } = data;

        // Kiểm tra dữ liệu bắt buộc
        if (!userId || !title || !message || !notificationType) {
            throw new Error("Thiếu thông tin để tạo thông báo!");
        }

        // 1. Lưu thông báo vào database
        const notificationId = await notificationModel.createNotification({
            userId,
            businessId,
            title,
            message,
            notificationType,
            referenceId,
            referenceType
        });

        // 2. Tạo dữ liệu thông báo để gửi qua Socket.IO
        const notification = {
            notificationId,
            userId,
            businessId,
            title,
            message,
            notificationType,
            referenceId,
            referenceType,
            isRead: 0,
            createdAt: new Date()
        };

        // 3. Gửi thông báo đến tài khoản người nhận
        try {
            const io = getIO();

            io.to(`user_${userId}`).emit(
                "notification:new",
                notification
            );
        } catch (error) {
            // Không để lỗi Socket.IO làm mất thông báo đã lưu
            console.error("Không thể gửi thông báo Socket.IO:", error.message);
        }

        return notification;
    }
};

module.exports = notificationService;
