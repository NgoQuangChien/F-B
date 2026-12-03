
const notificationModel = require("../models/notificationModel");

const notificationController = {

    // =====================================================
    // 1. LẤY DANH SÁCH THÔNG BÁO
    // =====================================================
    getNotifications: async (req, res) => {
        try {
            const userId = req.user.userId;

            const {
                page = 1,
                limit = 10,
                businessId
            } = req.query;

            const selectedBusinessId =
                businessId !== undefined && businessId !== ""
                    ? Number(businessId)
                    : null;

            if (
                selectedBusinessId !== null &&
                (!Number.isInteger(selectedBusinessId) ||
                    selectedBusinessId <= 0)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "businessId không hợp lệ!"
                });
            }

            const notifications =
                await notificationModel.getNotificationsByUserId(
                    userId,
                    {
                        page,
                        limit,
                        businessId: selectedBusinessId
                    }
                );

            const total =
                await notificationModel.countNotifications(
                    userId,
                    selectedBusinessId
                );

            return res.status(200).json({
                success: true,
                message: "Lấy danh sách thông báo thành công!",
                data: notifications,
                pagination: {
                    page: Math.max(1, Number(page) || 1),
                    limit: Math.min(50, Math.max(1, Number(limit) || 10)),
                    total,
                    totalPages: Math.ceil(
                        total / Math.min(50, Math.max(1, Number(limit) || 10))
                    )
                }
            });

        } catch (error) {
            console.error("Lỗi lấy thông báo:", error);

            return res.status(500).json({
                success: false,
                message: "Không thể lấy danh sách thông báo!"
            });
        }
    },


    // =====================================================
    // 2. ĐẾM SỐ THÔNG BÁO CHƯA ĐỌC
    // =====================================================
    getUnreadCount: async (req, res) => {
        try {
            const userId = req.user.userId;

            const businessId =
                req.query.businessId !== undefined &&
                req.query.businessId !== ""
                    ? Number(req.query.businessId)
                    : null;

            if (
                businessId !== null &&
                (!Number.isInteger(businessId) || businessId <= 0)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "businessId không hợp lệ!"
                });
            }

            const total =
                await notificationModel.countUnreadNotifications(
                    userId,
                    businessId
                );

            return res.status(200).json({
                success: true,
                unreadCount: total
            });

        } catch (error) {
            console.error("Lỗi đếm thông báo chưa đọc:", error);

            return res.status(500).json({
                success: false,
                message: "Không thể đếm thông báo chưa đọc!"
            });
        }
    },


    // =====================================================
    // 3. ĐÁNH DẤU MỘT THÔNG BÁO ĐÃ ĐỌC
    // =====================================================
    markAsRead: async (req, res) => {
        try {
            const userId = req.user.userId;
            const notificationId = Number(req.params.notificationId);

            if (
                !Number.isInteger(notificationId) ||
                notificationId <= 0
            ) {
                return res.status(400).json({
                    success: false,
                    message: "notificationId không hợp lệ!"
                });
            }

            const updated =
                await notificationModel.markNotificationAsRead(
                    notificationId,
                    userId
                );

            if (!updated) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy thông báo!"
                });
            }

            return res.status(200).json({
                success: true,
                message: "Đã đánh dấu thông báo là đã đọc!"
            });

        } catch (error) {
            console.error("Lỗi đánh dấu thông báo:", error);

            return res.status(500).json({
                success: false,
                message: "Không thể cập nhật thông báo!"
            });
        }
    },


    // =====================================================
    // 4. ĐÁNH DẤU TẤT CẢ THÔNG BÁO ĐÃ ĐỌC
    // =====================================================
    markAllAsRead: async (req, res) => {
        try {
            const userId = req.user.userId;

            const businessId =
                req.body.businessId !== undefined &&
                req.body.businessId !== null
                    ? Number(req.body.businessId)
                    : null;

            if (
                businessId !== null &&
                (!Number.isInteger(businessId) || businessId <= 0)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "businessId không hợp lệ!"
                });
            }

            const updated =
                await notificationModel.markAllNotificationsAsRead(
                    userId,
                    businessId
                );

            return res.status(200).json({
                success: true,
                message: "Đã đánh dấu tất cả thông báo là đã đọc!",
                updatedCount: updated
            });

        } catch (error) {
            console.error("Lỗi đánh dấu tất cả thông báo:", error);

            return res.status(500).json({
                success: false,
                message: "Không thể cập nhật thông báo!"
            });
        }
    },


    // =====================================================
    // 5. XÓA MỘT THÔNG BÁO
    // =====================================================
    deleteNotification: async (req, res) => {
        try {
            const userId = req.user.userId;
            const notificationId = Number(req.params.notificationId);

            if (
                !Number.isInteger(notificationId) ||
                notificationId <= 0
            ) {
                return res.status(400).json({
                    success: false,
                    message: "notificationId không hợp lệ!"
                });
            }

            const deleted =
                await notificationModel.deleteNotification(
                    notificationId,
                    userId
                );

            if (!deleted) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy thông báo!"
                });
            }

            return res.status(200).json({
                success: true,
                message: "Xóa thông báo thành công!"
            });

        } catch (error) {
            console.error("Lỗi xóa thông báo:", error);

            return res.status(500).json({
                success: false,
                message: "Không thể xóa thông báo!"
            });
        }
    }

};

module.exports = notificationController;
