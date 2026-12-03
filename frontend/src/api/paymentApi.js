
import axiosApi from "./axios";

const paymentApi = {
    // Tạo PayPal Order
    createPaypalOrder: (orderId) => {
        return axiosApi.post(
            `/paymentRoute/create-order/${orderId}`
        );
    },

    // Capture thanh toán PayPal
    capturePaypalOrder: (paymentId) => {
        return axiosApi.post(
            `/paymentRoute/capture/${paymentId}`
        );
    },

    // Kiểm tra và đồng bộ trạng thái thanh toán
    reconcilePayment: (paymentId) => {
        return axiosApi.post(
            `/paymentRoute/reconcile/${paymentId}`
        );
    },

    // Lấy thông tin một giao dịch
    getPayment: (paymentId) => {
        return axiosApi.get(
            `/paymentRoute/payment/${paymentId}`
        );
    },

    // Lấy danh sách giao dịch của đơn hàng
    getPaymentsByOrder: (orderId) => {
        return axiosApi.get(
            `/paymentRoute/order/${orderId}`
        );
    }
};

export default paymentApi;
