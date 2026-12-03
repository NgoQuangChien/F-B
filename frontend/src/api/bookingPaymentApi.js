
import axiosApi from "./axios";

const bookingPaymentApi = {
    // 1. TẠO PAYPAL ORDER THANH TOÁN TIỀN ĐẶT CỌC
    createPayment: (data) =>
        axiosApi.post("bookingPaymentRoute/create", data),

    // 2. CAPTURE PAYPAL ORDER SAU KHI THANH TOÁN
    capturePayment: (data) =>
        axiosApi.post("bookingPaymentRoute/capture", data),

    // 3. LẤY THÔNG TIN GIAO DỊCH
    getPayment: (paymentId) =>
        axiosApi.get(`bookingPaymentRoute/${paymentId}`),

    // 4. LẤY LỊCH SỬ THANH TOÁN CỦA BOOKING
    getPaymentsByBooking: (bookingId) =>
        axiosApi.get(`bookingPaymentRoute/booking/${bookingId}`)
};

export default bookingPaymentApi;
