
import axiosApi from "./axios";

const bookingApi = {

    // =====================================================
    // 1. LẤY DANH SÁCH DỊCH VỤ CỦA QUÁN
    // =====================================================
    getServicesByBusinessId: (businessId) => {
        return axiosApi.get(`bookingRoute/services/${businessId}`);
    },

    // =====================================================
    // 2. KHÁCH HÀNG TẠO YÊU CẦU ĐẶT CHỖ
    // =====================================================
    createBooking: (data) => {
        return axiosApi.post("bookingRoute/createBooking", data);
    },

    completeBooking: (bookingId) => {
        return axiosApi.put(
            `/bookingRoute/${bookingId}/complete`
        );
    },

    // =====================================================
    // 3. TÍNH TIỀN CỌC CHO LƯỢT ĐẶT CHỖ
    // =====================================================
    calculateBookingDeposit: (bookingId) => {
        return axiosApi.get(`bookingRoute/${bookingId}/deposit`);
    },

    // =====================================================
    // 4. KHÁCH HÀNG XEM DANH SÁCH ĐẶT CHỖ
    // =====================================================
    getMyBookings: () => {
        return axiosApi.get("bookingRoute/myBookings");
    },

    // =====================================================
    // 5. KHÁCH HÀNG XEM CHI TIẾT ĐẶT CHỖ
    // =====================================================
    getMyBookingDetail: (bookingId) => {
        return axiosApi.get(`bookingRoute/myBookings/${bookingId}`);
    },

    // =====================================================
    // 6. KHÁCH HÀNG HỦY ĐẶT CHỖ
    // =====================================================
    cancelBooking: (bookingId) => {
        return axiosApi.put(`bookingRoute/cancelBooking/${bookingId}`);
    },

    // =====================================================
    // 7. QUÁN XEM DANH SÁCH ĐẶT CHỖ
    // =====================================================
    getBookingsByBusiness: (businessId, status = "") => {
        return axiosApi.get(`bookingRoute/business/${businessId}`, {
            params: status ? { status } : {}
        });
    },

    // =====================================================
    // 8. QUÁN XEM CHI TIẾT ĐẶT CHỖ
    // =====================================================
    getBusinessBookingDetail: (businessId, bookingId) => {
        return axiosApi.get(
            `bookingRoute/business/${businessId}/${bookingId}`
        );
    },

    // =====================================================
    // 9. LẤY DANH SÁCH TÀI NGUYÊN VÀ TRẠNG THÁI
    // =====================================================
    getResourcesByBooking: (businessId, bookingId) => {
        return axiosApi.get(
            `bookingRoute/business/${businessId}/booking/${bookingId}/resources`
        );
    },

    // =====================================================
    // 10. QUÁN XÁC NHẬN ĐẶT CHỖ VÀ PHÂN BỔ TÀI NGUYÊN
    // =====================================================
    confirmBooking: (businessId, bookingId, resourceIds = []) => {
        return axiosApi.put(
            `bookingRoute/business/${businessId}/confirm/${bookingId}`,
            {
                resourceIds
            }
        );
    },

    // =====================================================
    // 11. QUÁN TỪ CHỐI ĐẶT CHỖ
    // =====================================================
    rejectBooking: (businessId, bookingId, rejectionReason) => {
        return axiosApi.put(
            `bookingRoute/business/${businessId}/reject/${bookingId}`,
            {
                rejectionReason
            }
        );
    }

};

export default bookingApi;
