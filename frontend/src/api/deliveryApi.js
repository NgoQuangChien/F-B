
import axiosApi from "./axios";

const deliveryApi = {
    // ==========================================
    // LẤY DANH SÁCH ĐƠN ĐANG CHỜ SHIPPER NHẬN
    // ==========================================
    getAvailableDeliveries: () =>
        axiosApi.get("/deliveryRoute/available"),

    // ==========================================
    // XEM CHI TIẾT ĐƠN TRƯỚC KHI NHẬN
    // ==========================================
    getAvailableDeliveryDetail: (deliveryId) =>
        axiosApi.get(`/deliveryRoute/available/${deliveryId}`),

    // ==========================================
    // SHIPPER NHẬN ĐƠN
    // ==========================================
    acceptDelivery: (deliveryId) =>
        axiosApi.post(`/deliveryRoute/${deliveryId}/accept`),

    // ==========================================
    // LẤY DANH SÁCH ĐƠN SHIPPER ĐANG PHỤ TRÁCH
    // ==========================================
    getMyDeliveries: (params = {}) =>
        axiosApi.get("/deliveryRoute/my-deliveries", { params }),

    // ==========================================
    // XEM CHI TIẾT ĐƠN GIAO HÀNG
    // ==========================================
    getDeliveryDetail: (deliveryId) =>
        axiosApi.get(`/deliveryRoute/${deliveryId}`),

    // ==========================================
    // TẢI ẢNH XÁC NHẬN NHẬN HÀNG / GIAO HÀNG
    // ==========================================
    uploadDeliveryImages: (deliveryId, formData) =>
        axiosApi.post(
            `/deliveryRoute/${deliveryId}/images`,
            formData
        ),

    // ==========================================
    // CẬP NHẬT TRẠNG THÁI GIAO HÀNG
    // ==========================================
    updateDeliveryStatus: (deliveryId, data) =>
        axiosApi.put(
            `/deliveryRoute/${deliveryId}/status`,
            data
        ),

    // ==========================================
    // TÌM SHIPPER MỚI CHO ĐƠN HÀNG
    // ==========================================
    findNewShipper: (orderId, reason = "") =>
        axiosApi.put(
            `/deliveryRoute/order/${orderId}/find-new-shipper`,
            { reason }
        ),
};

export default deliveryApi;
