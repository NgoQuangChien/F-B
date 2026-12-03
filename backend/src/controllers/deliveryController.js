
const deliveryModel = require("../models/deliveryModel");
const uploadDeliveryImage = require("../middlewares/uploadDelivery");

const deliveryController = {

    // ==========================================
    // DANH SÁCH ĐƠN ĐANG CHỜ SHIPPER NHẬN
    // ==========================================

    getAvailableDeliveries: async (req, res) => {
        try {
            const userId = req.user.userId;

            const deliveries =
                await deliveryModel.getAvailableDeliveries(userId);

            return res.status(200).json({
                success: true,
                data: deliveries
            });

        } catch (error) {
            console.error("Get available deliveries error:", error);

            return res.status(400).json({
                success: false,
                message: error.message ||
                    "Không thể lấy danh sách đơn chờ giao"
            });
        }
    },

    // ==========================================
    // SHIPPER NHẬN ĐƠN GIAO HÀNG
    // ==========================================

    acceptDelivery: async (req, res) => {
        try {
            const userId = req.user.userId;
            const deliveryId = Number(req.params.deliveryId);

            if (!Number.isInteger(deliveryId) || deliveryId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Mã đơn giao hàng không hợp lệ"
                });
            }

            const result =
                await deliveryModel.acceptDelivery({
                    userId,
                    deliveryId
                });

            return res.status(200).json({
                success: true,
                message: "Nhận đơn giao hàng thành công",
                data: result
            });

        } catch (error) {
            console.error("Accept delivery error:", error);

            return res.status(400).json({
                success: false,
                message: error.message ||
                    "Không thể nhận đơn giao hàng"
            });
        }
    },

    // ==========================================
    // DANH SÁCH ĐƠN GIAO HÀNG CỦA SHIPPER
    // ==========================================

    getMyDeliveries: async (req, res) => {
        try {
            const userId = req.user.userId;

            const filters = {
                deliveryStatus: req.query.deliveryStatus
            };

            const deliveries =
                await deliveryModel.getMyDeliveries(
                    userId,
                    filters
                );

            return res.status(200).json({
                success: true,
                data: deliveries
            });

        } catch (error) {
            console.error("Get my deliveries error:", error);

            return res.status(400).json({
                success: false,
                message: error.message ||
                    "Không thể lấy danh sách đơn giao hàng"
            });
        }
    },

    // ==========================================
    // CHI TIẾT ĐƠN GIAO HÀNG CỦA SHIPPER
    // KÈM ẢNH PICKUP VÀ DELIVERY
    // ==========================================

    getDeliveryDetail: async (req, res) => {
        try {
            const userId = req.user.userId;
            const deliveryId = Number(req.params.deliveryId);

            if (!Number.isInteger(deliveryId) || deliveryId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Mã đơn giao hàng không hợp lệ"
                });
            }

            const delivery =
                await deliveryModel.getDeliveryDetail(
                    userId,
                    deliveryId
                );

            if (!delivery) {
                return res.status(404).json({
                    success: false,
                    message:
                        "Không tìm thấy đơn giao hàng hoặc bạn không có quyền truy cập"
                });
            }

            return res.status(200).json({
                success: true,
                data: delivery
            });

        } catch (error) {
            console.error("Get delivery detail error:", error);

            return res.status(400).json({
                success: false,
                message: error.message ||
                    "Không thể lấy chi tiết đơn giao hàng"
            });
        }
    },

    // ==========================================
    // UPLOAD ẢNH XÁC NHẬN NHẬN HÀNG / GIAO HÀNG
    //
    // PICKUP: tối đa 2 ảnh
    // DELIVERY: tối đa 2 ảnh
    //
    // Không xử lý INCIDENT tại đây
    // ==========================================

    uploadDeliveryImage: async (req, res) => {
        const uploadedImages = [];

        try {
            const userId = req.user.userId;
            const deliveryId = Number(req.params.deliveryId);

            const imageType = String(
                req.body.imageType || ""
            ).toUpperCase();

            const description = req.body.description || null;

            // 1. Kiểm tra deliveryId
            if (!Number.isInteger(deliveryId) || deliveryId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Mã đơn giao hàng không hợp lệ"
                });
            }

            // 2. Chỉ chấp nhận PICKUP và DELIVERY
            if (!["PICKUP", "DELIVERY"].includes(imageType)) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Loại ảnh chỉ được là PICKUP hoặc DELIVERY"
                });
            }

            // 3. Kiểm tra file ảnh
            if (!req.files || req.files.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: "Vui lòng chọn ít nhất một ảnh"
                });
            }

            if (req.files.length > 2) {
                return res.status(400).json({
                    success: false,
                    message: "Mỗi lần tải lên tối đa 2 ảnh"
                });
            }

            // 4. Upload từng ảnh lên Cloudinary
            for (const file of req.files) {

                const cloudinaryResult =
                    await uploadDeliveryImage.uploadImage(
                        file.buffer,
                        imageType
                    );

                try {
                    // 5. Lưu thông tin ảnh vào database
                    const savedImage =
                        await deliveryModel.addDeliveryImage({
                            userId,
                            deliveryId,
                            imageType,
                            imageUrl: cloudinaryResult.imageUrl,
                            publicId: cloudinaryResult.publicId,
                            description
                        });

                    uploadedImages.push(savedImage);

                } catch (databaseError) {

                    // Nếu database thất bại, xóa ảnh vừa upload
                    try {
                        await uploadDeliveryImage.deleteImage(
                            cloudinaryResult.publicId
                        );
                    } catch (deleteError) {
                        console.error(
                            "Delete Cloudinary image error:",
                            deleteError
                        );
                    }

                    throw databaseError;
                }
            }

            // 6. Trả kết quả
            return res.status(201).json({
                success: true,
                message:
                    imageType === "PICKUP"
                        ? "Upload ảnh xác nhận nhận hàng thành công"
                        : "Upload ảnh xác nhận giao hàng thành công",

                data: {
                    deliveryId,
                    imageType,
                    totalUploaded: uploadedImages.length,
                    images: uploadedImages
                }
            });

        } catch (error) {
            console.error("Upload delivery image error:", error);

            return res.status(400).json({
                success: false,
                message: error.message ||
                    "Không thể tải ảnh xác nhận giao hàng lên",

                // Có thể đã lưu thành công một số ảnh trước khi gặp lỗi
                uploadedImages
            });
        }
    },

    // ==========================================
    // CẬP NHẬT TRẠNG THÁI GIAO HÀNG
    //
    // ASSIGNED -> PICKED_UP
    // PICKED_UP -> DELIVERING
    // DELIVERING -> DELIVERED / FAILED
    //
    // Model tự kiểm tra ảnh trước khi chuyển trạng thái
    // ==========================================

    updateDeliveryStatus: async (req, res) => {
        try {
            const userId = req.user.userId;
            const deliveryId = Number(req.params.deliveryId);

            if (!Number.isInteger(deliveryId) || deliveryId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Mã đơn giao hàng không hợp lệ"
                });
            }

            const {
                newStatus,
                description
            } = req.body;

            const allowedStatuses = [
                "PICKED_UP",
                "DELIVERING",
                "DELIVERED",
                "FAILED"
            ];

            if (!allowedStatuses.includes(newStatus)) {
                return res.status(400).json({
                    success: false,
                    message: "Trạng thái giao hàng không hợp lệ"
                });
            }

            const result =
                await deliveryModel.updateDeliveryStatus({
                    userId,
                    deliveryId,
                    newStatus,
                    description
                });

            const messages = {
                PICKED_UP: "Đã xác nhận lấy hàng",
                DELIVERING: "Đã bắt đầu giao hàng",
                DELIVERED: "Đã giao hàng thành công",
                FAILED: "Đã cập nhật trạng thái giao hàng thất bại"
            };

            return res.status(200).json({
                success: true,
                message: messages[newStatus],
                data: result
            });

        } catch (error) {
            console.error("Update delivery status error:", error);

            return res.status(400).json({
                success: false,
                message: error.message ||
                    "Không thể cập nhật trạng thái giao hàng"
            });
        }
    },

    // ==========================================
    // CHI TIẾT ĐƠN HÀNG TRƯỚC KHI SHIPPER NHẬN
    // ==========================================

    getAvailableDeliveryDetail: async (req, res) => {
        try {
            const userId = req.user.userId;
            const deliveryId = Number(req.params.deliveryId);

            if (!Number.isInteger(deliveryId) || deliveryId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Mã đơn giao hàng không hợp lệ"
                });
            }

            const delivery =
                await deliveryModel.getAvailableDeliveryDetail(
                    userId,
                    deliveryId
                );

            return res.status(200).json({
                success: true,
                message: "Lấy chi tiết đơn hàng thành công",
                data: delivery
            });

        } catch (error) {
            console.error(
                "Get available delivery detail error:",
                error
            );

            return res.status(400).json({
                success: false,
                message: error.message ||
                    "Không thể lấy chi tiết đơn hàng"
            });
        }
    },

    // ==========================================
    // TÌM SHIPPER MỚI CHO ĐƠN HÀNG

    findNewShipper: async (req, res) => {
        try {
            const orderId = Number(req.params.orderId);

            if (!Number.isInteger(orderId) || orderId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Mã đơn hàng không hợp lệ"
                });
            }

            const result = await deliveryModel.findNewShipper({
                orderId,
                requestedBy: req.user.userId,
                reason: req.body.reason || null
            });

            return res.status(200).json({
                success: true,
                message: "Đã giải phóng shipper cũ. Đơn hàng đang chờ shipper mới",
                data: result
            });

        } catch (error) {
            console.error("Find new shipper error:", error);

            return res.status(400).json({
                success: false,
                message: error.message ||
                    "Không thể tìm shipper mới"
            });
        }
    }
};

module.exports = deliveryController;
