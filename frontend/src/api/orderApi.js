
import axiosApi from "./axios";

const orderApi = {
    // ==========================================
    // TÍNH KHOẢNG CÁCH VÀ PHÍ VẬN CHUYỂN
    // ==========================================
    calculateShipping: (data) => {
        return axiosApi.post(
            "/orderRoute/calculate-shipping",
            data
        );
    },

    // ==========================================
    // TẠO ĐƠN HÀNG
    // ==========================================
    createOrder: (orderData) => {
        return axiosApi.post(
            "/orderRoute/create",
            orderData
        );
    },

    // ==========================================
    // LẤY DANH SÁCH ĐƠN HÀNG CỦA KHÁCH
    // ==========================================
    getMyOrders: () => {
        return axiosApi.get(
            "/orderRoute/my-orders"
        );
    },

    // ==========================================
    // LẤY CHI TIẾT ĐƠN HÀNG
    // ==========================================
    getOrderDetail: (orderId) => {
        return axiosApi.get(
            `/orderRoute/${orderId}`
        );
    },

    // ==========================================
    // HỦY ĐƠN HÀNG
    // ==========================================
    cancelOrder: (orderId, reason) => {
        return axiosApi.put(
            `/orderRoute/${orderId}/cancel`,
            { reason }
        );
    }
};

export default orderApi;
