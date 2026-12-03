import axiosApi from "./axios";

const refundApi = {
    // Hoàn tiền đơn hàng
    refundOrder: (orderId, data) =>
        axiosApi.post(`/refundRoute/order/${orderId}`, data),

    // Hoàn tiền đặt dịch vụ
    refundBooking: (bookingId, data) =>
        axiosApi.post(`/refundRoute/booking/${bookingId}`, data),

    // Đối soát giao dịch hoàn tiền
    reconcileRefund: (refundId) =>
        axiosApi.post(`/refundRoute/${refundId}/reconcile`)
};

export default refundApi;