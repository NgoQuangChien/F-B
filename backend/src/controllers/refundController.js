
const refundModel = require("../models/refundModel");

// =====================================================
// HÀM KIỂM TRA ID
// =====================================================
const isValidId = (id) => {
    return Number.isInteger(Number(id)) && Number(id) > 0;
};

const refundController = {

    // =====================================================
    // 1. HOÀN TIỀN ĐƠN HÀNG
    // =====================================================
    refundOrder: async (req, res) => {
        try {
            const { orderId } = req.params;
            const { refundReason } = req.body;

            if (!isValidId(orderId)) {
                return res.status(400).json({
                    success: false,
                    message: "Mã đơn hàng không hợp lệ"
                });
            }

            const result = await refundModel.refundOrder({
                orderId: Number(orderId),
                refundReason: refundReason || "Hoàn tiền đơn hàng",
                requestedBy: req.user.userId
            });

            return res.status(200).json({
                success: true,
                message: "Đã xử lý yêu cầu hoàn tiền đơn hàng",
                data: result
            });

        } catch (error) {
            console.error("refundOrder error:", error);

            return res.status(error.statusCode || 500).json({
                success: false,
                message: error.message || "Không thể hoàn tiền đơn hàng"
            });
        }
    },

    // =====================================================
    // 2. HOÀN TIỀN CỌC BOOKING
    // =====================================================
    refundBooking: async (req, res) => {
        try {
            const { bookingId } = req.params;
            const { refundReason } = req.body;

            if (!isValidId(bookingId)) {
                return res.status(400).json({
                    success: false,
                    message: "Mã đặt dịch vụ không hợp lệ"
                });
            }

            const result = await refundModel.refundBooking({
                bookingId: Number(bookingId),
                refundReason: refundReason || "Hoàn tiền cọc đặt dịch vụ",
                requestedBy: req.user.userId
            });

            return res.status(200).json({
                success: true,
                message: "Đã xử lý yêu cầu hoàn tiền đặt dịch vụ",
                data: result
            });

        } catch (error) {
            console.error("refundBooking error:", error);

            return res.status(error.statusCode || 500).json({
                success: false,
                message: error.message || "Không thể hoàn tiền đặt dịch vụ"
            });
        }
    },

    // =====================================================
    // 3. ĐỐI SOÁT / THỬ LẠI GIAO DỊCH HOÀN TIỀN
    // =====================================================
    reconcileRefund: async (req, res) => {
        try {
            const { refundId } = req.params;

            if (!isValidId(refundId)) {
                return res.status(400).json({
                    success: false,
                    message: "Mã hoàn tiền không hợp lệ"
                });
            }

            const result = await refundModel.reconcileRefund({
                refundId: Number(refundId)
            });

            return res.status(200).json({
                success: true,
                message: "Đã thực hiện đối soát hoàn tiền",
                data: result
            });

        } catch (error) {
            console.error("reconcileRefund error:", error);

            return res.status(error.statusCode || 500).json({
                success: false,
                message: error.message || "Không thể đối soát giao dịch hoàn tiền"
            });
        }
    }
};

module.exports = refundController;
