
import axiosApi from "./axios";

const orderManagementApi = {
    // ==========================================
    // LẤY DANH SÁCH ĐƠN HÀNG
    // ==========================================
    getOrders: (params = {}) => {
        return axiosApi.get("/orderManageRoute/orders", { params });
    },

    // ==========================================
    // LẤY CHI TIẾT ĐƠN HÀNG
    // ==========================================
    getOrderDetail: (orderId) => {
        return axiosApi.get(
            `/orderManageRoute/orders/${orderId}`
        );
    },

    // ==========================================
    // QUÁN CHẤP NHẬN HOẶC TỪ CHỐI ĐƠN
    // ==========================================
    updateOrderStatus: (orderId, data) => {
        return axiosApi.put(
            `/orderManageRoute/orders/${orderId}/status`,
            data
        );
    },

    // ==========================================
    // QUÁN XÁC NHẬN ĐÃ CHUẨN BỊ XONG
    // PREPARING -> READY
    // ==========================================
    markOrderReady: (orderId) => {
        return axiosApi.put(
            `/orderManageRoute/orders/${orderId}/ready`
        );
    }
};

export default orderManagementApi;
