
const orderManagementModel = require("../models/orderManagementModel");
const orderModel = require("../models/orderModel");
const refundModel = require("../models/refundModel");

const orderManagementController = {
    // ==========================================
    // LẤY DANH SÁCH ĐƠN HÀNG CỦA CHỦ QUÁN
    // ==========================================
    getOrders: async (req, res) => {
        try {
            const userId = req.user.userId;

            const filters = {
                businessId: req.query.businessId,
                orderStatus: req.query.orderStatus,
                paymentStatus: req.query.paymentStatus,
                deliveryStatus: req.query.deliveryStatus,
                keyword: req.query.keyword
            };

            if (filters.businessId !== undefined) {
                const businessId = Number(filters.businessId);

                if (!Number.isInteger(businessId) || businessId <= 0) {
                    return res.status(400).json({
                        success: false,
                        message: "Mã quán không hợp lệ"
                    });
                }

                filters.businessId = businessId;
            }

            const orders =
                await orderManagementModel.getOrdersByBusiness(
                    userId,
                    filters
                );

            return res.status(200).json({
                success: true,
                data: orders
            });

        } catch (error) {
            console.error("Get orders error:", error);

            return res.status(500).json({
                success: false,
                message: error.message || "Không thể lấy danh sách đơn hàng"
            });
        }
    },

    // ==========================================
    // LẤY CHI TIẾT ĐƠN HÀNG
    // ==========================================
    getOrderDetail: async (req, res) => {
        try {
            const userId = req.user.userId;
            const orderId = Number(req.params.orderId);

            if (!Number.isInteger(orderId) || orderId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Mã đơn hàng không hợp lệ"
                });
            }

            const order =
                await orderManagementModel.getOrderDetail(
                    userId,
                    orderId
                );

            if (!order) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy đơn hàng hoặc bạn không có quyền truy cập"
                });
            }

            return res.status(200).json({
                success: true,
                data: order
            });

        } catch (error) {
            console.error("Get order detail error:", error);

            return res.status(500).json({
                success: false,
                message: error.message || "Không thể lấy chi tiết đơn hàng"
            });
        }
    },

    // ==========================================
    // QUÁN XÁC NHẬN HOẶC TỪ CHỐI ĐƠN HÀNG
    // PENDING_CONFIRMATION -> PREPARING / REJECTED
    // ==========================================
    updateOrderStatus: async (req, res) => {
        try {
            const userId = req.user.userId;
            const orderId = Number(req.params.orderId);

            if (!Number.isInteger(orderId) || orderId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Mã đơn hàng không hợp lệ"
                });
            }

            const { newStatus, description } = req.body;

            const allowedStatuses = [
                "PREPARING",
                "REJECTED"
            ];

            if (!allowedStatuses.includes(newStatus)) {
                return res.status(400).json({
                    success: false,
                    message: "Trạng thái đơn hàng không hợp lệ"
                });
            }

            // ==========================================
            // 1. QUÁN XÁC NHẬN ĐƠN HÀNG
            // ==========================================
            if (newStatus === "PREPARING") {
                const result =
                    await orderManagementModel.updateOrderStatus({
                        userId,
                        orderId,
                        newStatus,
                        description
                    });

                return res.status(200).json({
                    success: true,
                    message: "Đã xác nhận đơn hàng",
                    data: result
                });
            }

            // ==========================================
            // 2. QUÁN TỪ CHỐI ĐƠN HÀNG
            // ==========================================

            // Lấy thông tin đơn hàng và kiểm tra quyền
            const order = await orderManagementModel.getOrderDetail(
                userId,
                orderId
            );

            if (!order) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy đơn hàng hoặc bạn không có quyền truy cập"
                });
            }

            if (order.orderStatus !== "PENDING_CONFIRMATION") {
                return res.status(400).json({
                    success: false,
                    message: "Đơn hàng không còn ở trạng thái chờ xác nhận"
                });
            }

            // Quán từ chối đơn hàng
            const rejectResult = await orderModel.rejectOrder(
                orderId,
                order.businessId,
                userId,
                description || "Quán từ chối đơn hàng"
            );

            // ==========================================
            // 3. NẾU ĐƠN ĐÃ THANH TOÁN PAYPAL
            // THÌ TIẾN HÀNH HOÀN TIỀN
            // ==========================================
            if (rejectResult.requiresRefund) {
                const refundResult = await refundModel.refundOrder({
                    orderId,
                    trigger: "BUSINESS_REJECT",
                    requestedBy: userId
                });

                const refundStatus = refundResult.refundStatus;

                let message = "Quán đã từ chối đơn hàng.";

                if (refundStatus === "COMPLETED") {
                    message += " Tiền đã được hoàn về tài khoản PayPal của khách.";
                } else if (refundStatus === "FAILED") {
                    message += " Yêu cầu hoàn tiền thất bại, cần kiểm tra lại.";
                } else {
                    message += " Yêu cầu hoàn tiền đang được xử lý.";
                }

                return res.status(200).json({
                    success: true,
                    message,
                    data: {
                        orderId,
                        orderStatus: "REJECTED",
                        paymentStatus:
                            refundStatus === "COMPLETED"
                                ? "REFUNDED"
                                : "REFUND_PENDING",
                        refund: refundResult
                    }
                });
            }

            // ==========================================
            // 4. NẾU ĐƠN COD CHƯA THANH TOÁN
            // KHÔNG CẦN HOÀN TIỀN
            // ==========================================
            return res.status(200).json({
                success: true,
                message: "Đã từ chối đơn hàng",
                data: {
                    orderId,
                    orderStatus: rejectResult.orderStatus,
                    paymentStatus: rejectResult.paymentStatus,
                    requiresRefund: false
                }
            });

        } catch (error) {
            console.error("Update order status error:", error);

            return res.status(error.statusCode || 400).json({
                success: false,
                message: error.message || "Không thể cập nhật trạng thái đơn hàng",
                refund: error.refundInfo || null
            });
        }
    },

    // ==========================================
    // QUÁN XÁC NHẬN ĐÃ CHUẨN BỊ XONG
    // PREPARING -> READY
    // ==========================================
    markOrderReady: async (req, res) => {
        try {
            const userId = req.user.userId;
            const orderId = Number(req.params.orderId);

            if (!Number.isInteger(orderId) || orderId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Mã đơn hàng không hợp lệ"
                });
            }

            const result =
                await orderManagementModel.markOrderReady({
                    userId,
                    orderId
                });

            return res.status(200).json({
                success: true,
                message: "Đã xác nhận chuẩn bị xong đơn hàng",
                data: result
            });

        } catch (error) {
            console.error("Mark order ready error:", error);

            return res.status(error.statusCode || 400).json({
                success: false,
                message: error.message || "Không thể xác nhận chuẩn bị xong đơn hàng"
            });
        }
    }
};

module.exports = orderManagementController;
