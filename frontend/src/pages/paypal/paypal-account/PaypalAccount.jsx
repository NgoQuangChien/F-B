
import { useEffect, useState, useCallback, useRef } from "react";
import { useParams, useLocation } from "react-router-dom";
import paypalApi from "../../../api/paypalApi";
import "./paypalAccount.css";

function PaypalAccount() {
    // ==========================================
    // LẤY BUSINESS ID TỪ URL
    // ==========================================

    const { id } = useParams();
    const location = useLocation();

    const targetType = "BUSINESS";
    const targetId = Number(id);

    // ==========================================
    // STATE
    // ==========================================

    const [paypalAccount, setPaypalAccount] = useState(null);
    const [loading, setLoading] = useState(false);
    const [loadingData, setLoadingData] = useState(true);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    // Tránh gọi API nhiều lần liên tiếp
    const lastRefreshTime = useRef(0);

    // ==========================================
    // TRẠNG THÁI TÀI KHOẢN
    // ==========================================

    const status = paypalAccount?.status || "NOT_LINKED";

    const statusInfo = {
        NOT_LINKED: {
            text: "Chưa liên kết",
            className: "not-linked"
        },

        PENDING: {
            text: "Đang xác thực",
            className: "pending"
        },

        LINKED: {
            text: "Đã liên kết",
            className: "linked"
        },

        RESTRICTED: {
            text: "Tài khoản bị hạn chế",
            className: "restricted"
        },

        REVOKED: {
            text: "Đã hủy liên kết",
            className: "revoked"
        }
    };

    const currentStatus =
        statusInfo[status] || statusInfo.NOT_LINKED;

    // ==========================================
    // KIỂM TRA KHẢ NĂNG NHẬN TIỀN
    // ==========================================

    const canReceive =
        status === "LINKED" &&
        Number(paypalAccount?.canReceive) === 1 &&
        Number(paypalAccount?.isActive) === 1;

    // ==========================================
    // LẤY TÀI KHOẢN PAYPAL
    // ==========================================

    const getPaypalAccount = useCallback(async () => {
        try {
            setLoadingData(true);
            setError("");

            if (!targetId || Number.isNaN(targetId)) {
                throw new Error(
                    "Không tìm thấy ID hồ sơ kinh doanh."
                );
            }

            const response =
                await paypalApi.getBusinessAccount(targetId);

            console.log(
                "========== THÔNG TIN PAYPAL =========="
            );

            console.log("API Response:", response.data);

            // Hỗ trợ các cấu trúc response phổ biến
            const responseData = response.data;

            const data =
                responseData?.data ?? responseData;

            const account =
                data?.paypalAccount ||
                data?.account ||
                data;

            console.log("PayPal Account:", account);

            // Không tìm thấy tài khoản
            if (
                !account ||
                !account.paypalId
            ) {
                setPaypalAccount(null);
                return;
            }

            // Cập nhật thông tin tài khoản
            setPaypalAccount(account);

        } catch (error) {
            console.error(
                "Lỗi lấy tài khoản PayPal:",
                error.response?.data || error
            );

            setPaypalAccount(null);

            setError(
                error.response?.data?.message ||
                error.message ||
                "Không thể lấy thông tin tài khoản PayPal."
            );

        } finally {
            setLoadingData(false);
        }
    }, [targetId]);

    // ==========================================
    // TẢI DỮ LIỆU KHI MỞ TRANG
    // ==========================================

    useEffect(() => {
        getPaypalAccount();
    }, [getPaypalAccount]);

    // ==========================================
    // TỰ ĐỘNG TẢI LẠI KHI QUAY VỀ TAB
    // ==========================================

    useEffect(() => {
        const refreshAccount = () => {
            // Chỉ tải lại khi tab đang hiển thị
            if (document.visibilityState !== "visible") {
                return;
            }

            const now = Date.now();

            // Tránh gọi API 2 lần liên tiếp
            if (now - lastRefreshTime.current < 1500) {
                return;
            }

            lastRefreshTime.current = now;

            console.log(
                "Quay lại trang quản lý quán. Đang tải lại PayPal..."
            );

            setLoading(false);

            getPaypalAccount();
        };

        window.addEventListener(
            "focus",
            refreshAccount
        );

        document.addEventListener(
            "visibilitychange",
            refreshAccount
        );

        return () => {
            window.removeEventListener(
                "focus",
                refreshAccount
            );

            document.removeEventListener(
                "visibilitychange",
                refreshAccount
            );
        };
    }, [getPaypalAccount]);

    // ==========================================
    // XỬ LÝ KHI PAYPAL QUAY VỀ WEBSITE
    // ==========================================

    useEffect(() => {
        const params = new URLSearchParams(location.search);

        const paypalStatus = params.get("paypal");

        if (paypalStatus === "success") {
            setSuccess(
                "PayPal đã quay lại website. Đang cập nhật trạng thái tài khoản..."
            );

            setLoading(false);

            getPaypalAccount();

        } else if (paypalStatus === "cancel") {
            setError(
                "Bạn đã hủy quá trình liên kết PayPal."
            );

            setLoading(false);
        }
    }, [location.search, getPaypalAccount]);

    // ==========================================
    // BẮT ĐẦU LIÊN KẾT PAYPAL
    // ==========================================

    const handleLink = async () => {
        if (loading) return;

        if (!targetId || Number.isNaN(targetId)) {
            setError(
                "Không tìm thấy ID hồ sơ kinh doanh."
            );
            return;
        }

        try {
            setLoading(true);
            setError("");
            setSuccess("");

            const onboardingData = {
                accountType: "BUSINESS",
                environment: "SANDBOX",
                targetType: targetType,
                targetId: targetId
            };

            console.log(
                "Dữ liệu gửi onboarding:",
                onboardingData
            );

            const response =
                await paypalApi.startOnboarding(onboardingData);

            console.log(
                "Kết quả onboarding:",
                response.data
            );

            const data =
                response.data?.data ?? response.data;

            // Lấy URL chuyển sang PayPal
            const approvalUrl =
                data?.approvalUrl ||
                data?.actionUrl ||
                data?.redirectUrl ||
                data?.url ||
                data?.links?.find(
                    item =>
                        item.rel === "action_url" ||
                        item.rel === "approve" ||
                        item.rel === "payer-action"
                )?.href;

            if (!approvalUrl) {
                throw new Error(
                    "Backend không trả về đường dẫn đăng nhập PayPal."
                );
            }

            // Kiểm tra URL
            const paypalUrl = new URL(approvalUrl);

            if (
                paypalUrl.protocol !== "https:" ||
                !paypalUrl.hostname.endsWith("paypal.com")
            ) {
                throw new Error(
                    "Đường dẫn xác thực PayPal không hợp lệ."
                );
            }

            // Mở PayPal ở tab mới
            window.open(
                approvalUrl,
                "_blank",
                "noopener,noreferrer"
            );

            // Không để nút bị kẹt loading
            setLoading(false);

        } catch (error) {
            console.error(
                "Lỗi liên kết PayPal:",
                error.response?.data || error
            );

            setError(
                error.response?.data?.message ||
                error.response?.data?.error ||
                error.message ||
                "Không thể bắt đầu liên kết PayPal."
            );

            setLoading(false);
        }
    };

    // ==========================================
    // HỦY LIÊN KẾT PAYPAL
    // ==========================================

    const handleUnlink = async () => {
        const confirmed = window.confirm(
            "Bạn có chắc chắn muốn hủy liên kết tài khoản PayPal?"
        );

        if (!confirmed || loading) return;

        // Chưa triển khai API hủy liên kết
        alert(
            "Chức năng hủy liên kết PayPal chưa được triển khai."
        );
    };

    // ==========================================
    // LOADING
    // ==========================================

    if (loadingData) {
        return (
            <div className="paypal-account-loading">
                Đang tải thông tin tài khoản PayPal...
            </div>
        );
    }

    // ==========================================
    // GIAO DIỆN
    // ==========================================

    return (
        <div className="paypal-account">

            {/* TIÊU ĐỀ */}

            <div className="paypal-account-header">
                <h2>Tài khoản nhận tiền</h2>
            </div>

            {/* THẺ PAYPAL */}

            <div className="paypal-account-card">

                {/* HEADER */}

                <div className="paypal-account-top">

                    <div className="paypal-brand">

                        <div className="paypal-logo">
                            <span>P</span>
                        </div>

                        <div>
                            <h3>PayPal</h3>

                            <p>
                                Phương thức nhận tiền trực tuyến
                            </p>
                        </div>

                    </div>

                    <span
                        className={`paypal-status ${currentStatus.className}`}
                    >
                        {currentStatus.text}
                    </span>

                </div>

                {/* THÔNG TIN TÀI KHOẢN */}

                <div className="paypal-account-body">

                    {paypalAccount &&
                    status !== "REVOKED" &&
                    status !== "NOT_LINKED" ? (

                        <>

                            <div className="paypal-info-row">
                                <span>Merchant ID</span>

                                <strong>
                                    {paypalAccount.merchantId || "Chưa có"}
                                </strong>
                            </div>

                            <div className="paypal-info-row">
                                <span>Loại tài khoản</span>

                                <strong>
                                    {paypalAccount.accountType === "BUSINESS"
                                        ? "Doanh nghiệp"
                                        : "Cá nhân"}
                                </strong>
                            </div>

                            <div className="paypal-info-row">
                                <span>Môi trường</span>

                                <strong>
                                    {paypalAccount.environment === "LIVE"
                                        ? "Live"
                                        : "Sandbox"}
                                </strong>
                            </div>

                            <div className="paypal-info-row">
                                <span>Khả năng nhận tiền</span>

                                <strong
                                    className={
                                        canReceive
                                            ? "receive-yes"
                                            : "receive-no"
                                    }
                                >
                                    {canReceive
                                        ? "Có thể nhận tiền"
                                        : "Chưa thể nhận tiền"}
                                </strong>
                            </div>

                        </>

                    ) : (

                        <div className="paypal-empty">

                            <div className="paypal-empty-icon">
                                <i className="fa-brands fa-paypal"></i>
                            </div>

                            <h3>
                                Bạn chưa liên kết PayPal
                            </h3>

                            <p>
                                Liên kết tài khoản PayPal để thiết lập
                                phương thức nhận tiền từ hệ thống.
                            </p>

                        </div>

                    )}

                </div>

                {/* FOOTER */}

                <div className="paypal-account-footer">

                    {status === "LINKED" && (
                        <>

                            <div className="paypal-footer-note">
                                {canReceive
                                    ? "Tài khoản đã sẵn sàng nhận tiền."
                                    : "Tài khoản đã liên kết nhưng chưa đủ điều kiện nhận tiền."}
                            </div>

                            <button
                                type="button"
                                className="paypal-unlink-btn"
                                onClick={handleUnlink}
                                disabled={loading}
                            >
                                Hủy liên kết
                            </button>

                        </>
                    )}

                    {(status === "NOT_LINKED" ||
                        status === "REVOKED") && (

                        <>

                            <div className="paypal-footer-note">
                                Bạn có thể thiết lập bất cứ lúc nào.
                            </div>

                            <button
                                type="button"
                                className="paypal-link-btn"
                                onClick={handleLink}
                                disabled={loading}
                            >
                                {loading
                                    ? "Đang chuyển đến PayPal..."
                                    : "Liên kết tài khoản PayPal"}
                            </button>

                        </>

                    )}

                    {status === "PENDING" && (
                        <div className="paypal-message pending-message">
                            Tài khoản đang được xác thực.
                            Vui lòng chờ hoàn tất.
                        </div>
                    )}

                    {status === "RESTRICTED" && (
                        <div className="paypal-message restricted-message">
                            Tài khoản đang bị hạn chế.
                            Vui lòng kiểm tra tài khoản PayPal.
                        </div>
                    )}

                </div>

            </div>

            {/* THÔNG BÁO */}

            {success && (
                <div className="paypal-message">
                    {success}
                </div>
            )}

            {error && (
                <div className="paypal-error">
                    {error}
                </div>
            )}

        </div>
    );
}

export default PaypalAccount;
