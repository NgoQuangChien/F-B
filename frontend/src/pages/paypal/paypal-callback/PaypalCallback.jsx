
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import paypalApi from "../../../api/paypalApi";
import "./paypalCallback.css";

const PaypalCallback = () => {
    const [searchParams] = useSearchParams();

    const status = searchParams.get("status");
    const trackingId = searchParams.get("trackingId");

    const [loading, setLoading] = useState(true);
    const [message, setMessage] = useState(
        "Đang xác minh tài khoản PayPal..."
    );
    const [isSuccess, setIsSuccess] = useState(false);

    const hasVerified = useRef(false);

    useEffect(() => {
        const verifyPayPal = async () => {
            if (hasVerified.current) return;
            hasVerified.current = true;

            // PayPal trả về thất bại
            if (status !== "success") {
                setMessage("Liên kết PayPal thất bại hoặc đã bị hủy.");
                setLoading(false);
                return;
            }

            // Không có trackingId
            if (!trackingId) {
                setMessage("Không tìm thấy mã xác minh PayPal.");
                setLoading(false);
                return;
            }

            try {
                // Gọi API xác minh tài khoản
                const response = await paypalApi.verifyOnboarding({
                    trackingId
                });

                const result = response.data;

                if (result.success) {
                    setIsSuccess(true);
                    setMessage(
                        result.message ||
                        "Liên kết tài khoản PayPal thành công!"
                    );
                } else {
                    setMessage(
                        result.message ||
                        "Không thể xác minh tài khoản PayPal."
                    );
                }
            } catch (error) {
                console.error("PayPal verification error:", error);

                setMessage(
                    error.response?.data?.message ||
                    "Có lỗi xảy ra khi xác minh tài khoản PayPal."
                );
            } finally {
                setLoading(false);
            }
        };

        verifyPayPal();
    }, [status, trackingId]);

    return (
        <div className="paypal-callback">
            <div className="paypal-callback-container">
                <h2 className="paypal-callback-title">
                    PayPal Callback
                </h2>

                {loading ? (
                    <div className="paypal-callback-loading">
                        <div className="paypal-spinner"></div>
                        <p>{message}</p>
                    </div>
                ) : (
                    <div className="paypal-callback-result">
                        <div
                            className={`paypal-result-icon ${
                                isSuccess ? "success" : "error"
                            }`}
                        >
                            {isSuccess ? "✓" : "✕"}
                        </div>

                        <h3 className={isSuccess ? "success-text" : "error-text"}>
                            {isSuccess
                                ? "Liên kết thành công"
                                : "Liên kết thất bại"}
                        </h3>

                        <p className="paypal-result-message">
                            {message}
                        </p>
                    </div>
                )}

                <div className="paypal-tracking">
                    <span>Tracking ID:</span>
                    <p>{trackingId || "Không có"}</p>
                </div>
            </div>
        </div>
    );
};

export default PaypalCallback;
