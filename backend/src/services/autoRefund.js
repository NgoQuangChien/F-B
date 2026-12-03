
const orderModel = require("../models/orderModel");
const refundModel = require("../models/refundModel");
const bookingModel = require("../models/bookingModel");

const BATCH_SIZE = 100;

let isRunning = false;

const runAutoRefund = async () => {
    if (isRunning) return;

    isRunning = true;

    try {
        // ==========================================
        // 1. TỰ ĐỘNG HOÀN TIỀN ORDER HẾT HẠN
        // ==========================================

        const expiredOrders =
            await orderModel.getExpiredConfirmationOrders(BATCH_SIZE);

        for (const order of expiredOrders) {
            try {
                const result = await refundModel.refundOrder({
                    orderId: order.orderId,
                    trigger: "TIMEOUT",
                    requestedBy: null
                });

                console.log(
                    `[AUTO REFUND][ORDER] Order ${order.orderId}:`,
                    result.refundStatus
                );

                // Thông báo đến đúng khách hàng và quán
                orderModel.emitOrderStatus({
                    orderId: order.orderId,
                    userId: order.userId,
                    businessId: order.businessId,
                    orderStatus: "CANCELLED",
                    paymentStatus: "REFUND_PENDING",
                    message:
                        "Đơn hàng đã hết thời gian chờ quán xác nhận. " +
                        "Hệ thống đang xử lý hoàn tiền."
                });

            } catch (error) {
                console.error(
                    `[AUTO REFUND][ORDER] Order ${order.orderId}:`,
                    error.message
                );
            }
        }

        // ==========================================
        // 2. TỰ ĐỘNG HOÀN TIỀN BOOKING HẾT HẠN
        // ==========================================

        const expiredBookings =
            await bookingModel.getExpiredConfirmationBookings(BATCH_SIZE);

        for (const booking of expiredBookings) {
            try {
                const result = await refundModel.refundBooking({
                    bookingId: booking.bookingId,
                    trigger: "TIMEOUT",
                    requestedBy: null
                });

                console.log(
                    `[AUTO REFUND][BOOKING] Booking ${booking.bookingId}:`,
                    result.refundStatus
                );

                // Thông báo đến đúng khách hàng
                bookingModel.emitBookingStatusUpdated({
                    bookingId: booking.bookingId,
                    userId: booking.userId,
                    businessId: booking.businessId,
                    status: "CANCELLED",
                    message:
                        "Đơn đặt chỗ đã hết thời gian chờ quán xác nhận. " +
                        "Hệ thống đang xử lý hoàn tiền cọc."
                });

            } catch (error) {
                console.error(
                    `[AUTO REFUND][BOOKING] Booking ${booking.bookingId}:`,
                    error.message
                );
            }
        }

        // ==========================================
        // 3. ĐỐI SOÁT TẤT CẢ YÊU CẦU HOÀN TIỀN
        // ==========================================

        const pendingRefunds =
            await refundModel.getPendingRefunds(BATCH_SIZE);

        for (const refund of pendingRefunds) {
            try {
                const result = await refundModel.reconcileRefund({
                    refundId: refund.refundId
                });

                const targetType = refund.orderId
                    ? "ORDER"
                    : "BOOKING";

                console.log(
                    `[AUTO REFUND][${targetType}] Reconcile ${refund.refundId}:`,
                    result.refundStatus
                );

            } catch (error) {
                console.error(
                    `[AUTO REFUND][RECONCILE] Refund ${refund.refundId}:`,
                    error.response?.data || error.message
                );
            }
        }

    } catch (error) {
        console.error(
            "[AUTO REFUND] JOB ERROR:",
            error.message
        );
    } finally {
        isRunning = false;
    }
};

module.exports = {
    runAutoRefund
};
