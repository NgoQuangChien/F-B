
import { useEffect, useRef, useState } from "react";
import {
    useLocation,
    useNavigate,
    useSearchParams
} from "react-router-dom";

import paymentApi from "../../../api/paymentApi";
import bookingPaymentApi from "../../../api/bookingPaymentApi";
import "./paypalSuccess.css";

function PaypalSuccess() {
    const [searchParams] = useSearchParams();
    const location = useLocation();
    const navigate = useNavigate();

    const [message, setMessage] = useState(
        "Đang xác nhận thanh toán với PayPal..."
    );

    const [loading, setLoading] = useState(true);
    const [isSuccess, setIsSuccess] = useState(false);

    // Tránh gọi Capture nhiều lần khi component render lại
    const hasProcessed = useRef(false);

    // Nhận biết loại thanh toán theo URL
    const isBookingPayment =
        location.pathname.startsWith("/booking/payment/");

    useEffect(() => {
        if (hasProcessed.current) return;

        hasProcessed.current = true;

        const handlePayment = async () => {
            const paymentId = searchParams.get("paymentId");
            const paypalOrderId = searchParams.get("token");

            if (!paymentId || !paypalOrderId) {
                setMessage("Thiếu thông tin giao dịch PayPal.");
                setLoading(false);
                return;
            }

            try {
                let response;

                // =========================================
                // 1. THANH TOÁN BOOKING
                // =========================================
                if (isBookingPayment) {
                    response = await bookingPaymentApi.capturePayment({
                        paymentId: Number(paymentId),
                        paypalOrderId
                    });
                }

                // =========================================
                // 2. THANH TOÁN ĐƠN HÀNG
                // =========================================
                else {
                    response = await paymentApi.capturePaypalOrder(
                        Number(paymentId)
                    );
                }

                const result =
                    response?.data?.data ||
                    response?.data ||
                    response;

                // =========================================
                // 3. KIỂM TRA KẾT QUẢ BACKEND
                // =========================================
                if (
                    result?.success === false ||
                    result?.paymentStatus === "FAILED"
                ) {
                    throw new Error(
                        result?.message ||
                        "Thanh toán không thành công."
                    );
                }

                // PayPal đã duyệt nhưng chưa Capture
                if (result?.action === "CAPTURE") {
                    setMessage(
                        "PayPal đã duyệt giao dịch nhưng chưa xác nhận thu tiền. Vui lòng thử lại."
                    );

                    setLoading(false);
                    return;
                }

                // Chưa xác định được kết quả Capture
                if (
                    result?.paymentStatus === "CAPTURE_UNKNOWN" ||
                    result?.action === "RECONCILE"
                ) {
                    setMessage(
                        "Chưa xác định được kết quả thanh toán. Vui lòng kiểm tra lại giao dịch sau."
                    );

                    setLoading(false);
                    return;
                }

                // Chỉ xác nhận thành công khi backend trả về PAID
                if (
                    result?.paymentStatus !== "PAID" &&
                    result?.success !== true
                ) {
                    throw new Error(
                        result?.message ||
                        "Backend chưa xác nhận thanh toán thành công."
                    );
                }

                // =========================================
                // 4. THANH TOÁN THÀNH CÔNG
                // =========================================
                setIsSuccess(true);

                if (isBookingPayment) {
                    setMessage(
                        "Thanh toán tiền cọc thành công! Yêu cầu đặt chỗ đã được gửi đến quán."
                    );
                } else {
                    setMessage(
                        "Thanh toán đơn hàng thành công!"
                    );
                }

            } catch (error) {
                console.error(
                    "PayPal payment error:",
                    error
                );

                setMessage(
                    error.response?.data?.message ||
                    error.message ||
                    "Không thể xác nhận thanh toán."
                );

            } finally {
                setLoading(false);
            }
        };

        handlePayment();

    }, [searchParams, isBookingPayment]);

    // =========================================
    // ĐIỀU HƯỚNG SAU THANH TOÁN
    // =========================================
    const handleContinue = () => {
        if (isBookingPayment) {
            navigate("/don-hang-cua-toi");
        } else {
            navigate("/don-hang-cua-toi");
        }
    };

    const handleRetry = () => {
        // Tải lại trang để thực hiện lại quy trình xác nhận
        window.location.reload();
    };

    return (
        <div className="paypal-success">
            <div className="paypal-success__content">

                <h2>
                    {loading
                        ? "Đang xử lý thanh toán"
                        : isSuccess
                            ? "Thanh toán thành công"
                            : "Kết quả thanh toán"}
                </h2>

                <p>{message}</p>

                {loading && (
                    <p>Vui lòng không đóng trang này...</p>
                )}

                {!loading && isSuccess && (
                    <button onClick={handleContinue}>
                        {isBookingPayment
                            ? "Xem lịch đặt chỗ"
                            : "Xem đơn hàng"}
                    </button>
                )}

                {!loading && !isSuccess && (
                    <button onClick={handleRetry}>
                        Thử xác nhận lại
                    </button>
                )}

            </div>
        </div>
    );
}

export default PaypalSuccess;
