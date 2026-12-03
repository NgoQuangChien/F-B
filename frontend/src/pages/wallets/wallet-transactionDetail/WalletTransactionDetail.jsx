
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
    FaArrowLeft,
    FaArrowDown,
    FaArrowUp,
    FaExchangeAlt,
    FaCalendarAlt,
    FaFileInvoice,
    FaInfoCircle,
    FaSyncAlt,
    FaExclamationCircle
} from "react-icons/fa";

import ledgerApi from "../../../api/ledgerApi";
import "./walletTransactionDetail.css";

// Chuyển mã loại giao dịch thành tên hiển thị tiếng Việt.
const getEntryTypeLabel = (type) => {
    const typeMap = {
        ORDER_INCOME: "Thu nhập đơn hàng",
        SHIPPER_INCOME: "Thu nhập giao hàng",
        WITHDRAWAL: "Rút tiền",
        REFUND_ADJUSTMENT: "Điều chỉnh do hoàn tiền",
        MANUAL_ADJUSTMENT: "Điều chỉnh thủ công",
        WITHDRAWAL_REVERSAL: "Hoàn lại tiền rút"
    };

    return typeMap[type] || type || "Không xác định";
};

// Chuyển mã trạng thái giao dịch thành tên hiển thị tiếng Việt.
const getStatusLabel = (status) => {
    const statusMap = {
        PENDING: "Đang chờ xử lý",
        PROCESSING: "Đang xử lý",
        COMPLETED: "Hoàn tất",
        FAILED: "Thất bại",
        CANCELLED: "Đã hủy",
        REVERSED: "Đã hoàn tác"
    };

    return statusMap[status] || status || "Không xác định";
};

// Định dạng số tiền theo đơn vị VND.
const formatCurrency = (value) => {
    return new Intl.NumberFormat("vi-VN", {
        style: "currency",
        currency: "VND"
    }).format(Number(value) || 0);
};

// Định dạng số tiền theo đơn vị USD.
const formatUSD = (value) => {
    return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD"
    }).format(Number(value) || 0);
};

// Định dạng ngày giờ theo ngôn ngữ Việt Nam.
const formatDate = (value) => {
    if (!value) return "Không xác định";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Không xác định";
    }

    return date.toLocaleString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
    });
};

// Chuẩn hóa trạng thái để sử dụng làm class CSS.
const getStatusClass = (status) => {
    return String(status || "unknown")
        .toLowerCase()
        .replaceAll("_", "-");
};

// Xác định chiều giao dịch.
// Backend nên trả về direction = IN hoặc OUT để tránh suy đoán sai.
const getTransactionDirection = (transaction) => {
    if (transaction.direction === "IN") {
        return "IN";
    }

    if (transaction.direction === "OUT") {
        return "OUT";
    }

    // Dự phòng khi backend chưa trả về direction.
    const outgoingTypes = [
        "WITHDRAWAL"
    ];

    if (outgoingTypes.includes(transaction.entryType)) {
        return "OUT";
    }

    return "IN";
};

const WalletTransactionDetail = () => {
    const navigate = useNavigate();
    const { entryId } = useParams();

    // Lưu dữ liệu giao dịch sau khi lấy từ backend.
    const [transaction, setTransaction] = useState(null);

    // Quản lý trạng thái tải dữ liệu.
    const [loading, setLoading] = useState(true);

    // Lưu nội dung lỗi để hiển thị cho người dùng.
    const [error, setError] = useState("");

    // Gọi API lấy chi tiết giao dịch theo mã entryId.
    const fetchDetail = useCallback(async () => {
        try {
            setLoading(true);
            setError("");
            setTransaction(null);

            // Chỉ chấp nhận mã giao dịch là số nguyên dương.
            const numericEntryId = Number(entryId);

            if (
                !entryId ||
                !Number.isSafeInteger(numericEntryId) ||
                numericEntryId <= 0
            ) {
                throw new Error("Mã giao dịch không hợp lệ.");
            }

            const response = await ledgerApi.getEntryDetail(numericEntryId);

            // Hỗ trợ nhiều cấu trúc response phổ biến của backend.
            const result = response.data?.data ?? response.data;
            const detail = result?.entry ?? result;

            if (
                !detail ||
                Number(detail.entryId) !== numericEntryId
            ) {
                throw new Error("Không tìm thấy thông tin giao dịch.");
            }

            setTransaction(detail);
        } catch (err) {
            console.error("Lỗi lấy chi tiết giao dịch:", err);

            setError(
                err.response?.data?.message ||
                err.message ||
                "Không thể tải thông tin giao dịch."
            );
        } finally {
            setLoading(false);
        }
    }, [entryId]);

    // Tải lại dữ liệu khi mã giao dịch trên URL thay đổi.
    useEffect(() => {
        fetchDetail();
    }, [fetchDetail]);

    // Quay về trang danh sách giao dịch.
    const handleBack = () => {
        navigate("/wallet/transactions");
    };

    if (loading) {
        return (
            <div className="wallet-detail-loading">
                <FaSyncAlt className="wallet-loading-icon" />
                <p>Đang tải chi tiết giao dịch...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="wallet-detail-error">
                <FaExclamationCircle />
                <p>{error}</p>

                <div>
                    <button onClick={fetchDetail}>
                        Thử lại
                    </button>

                    <button onClick={handleBack}>
                        Quay lại
                    </button>
                </div>
            </div>
        );
    }

    if (!transaction) {
        return null;
    }

    // Xác định giao dịch là tiền vào hay tiền ra.
    const direction = getTransactionDirection(transaction);
    const incoming = direction === "IN";

    // Chuẩn hóa trạng thái để hiển thị đúng màu sắc CSS.
    const statusClass = getStatusClass(transaction.entryStatus);

    return (
        <div className="wallet-detail-page">
            <div className="wallet-detail-header">
                <button
                    className="wallet-back-btn"
                    onClick={handleBack}
                >
                    <FaArrowLeft />
                    Quay lại
                </button>

                <div>
                    <h2>Chi tiết giao dịch</h2>
                    <p>
                        Xem thông tin đầy đủ của giao dịch trong ví.
                    </p>
                </div>
            </div>

            <div className="wallet-detail-main-card">
                <div
                    className={`wallet-detail-direction ${
                        incoming ? "incoming" : "outgoing"
                    }`}
                >
                    {incoming ? <FaArrowDown /> : <FaArrowUp />}
                    {incoming ? "Tiền vào" : "Tiền ra"}
                </div>

                <h1
                    className={
                        incoming
                            ? "wallet-amount-in"
                            : "wallet-amount-out"
                    }
                >
                    {incoming ? "+" : "-"}
                    {formatCurrency(transaction.amountVND)}
                </h1>

                {Number(transaction.amountUSD) > 0 && (
                    <p>{formatUSD(transaction.amountUSD)}</p>
                )}

                <span
                    className={`wallet-status wallet-status-${statusClass}`}
                >
                    {getStatusLabel(transaction.entryStatus)}
                </span>
            </div>

            <div className="wallet-detail-section">
                <h3>
                    <FaFileInvoice />
                    Thông tin giao dịch
                </h3>

                <div className="wallet-detail-grid">
                    <div>
                        <span>Mã giao dịch</span>
                        <strong>#{transaction.entryId}</strong>
                    </div>

                    <div>
                        <span>Loại giao dịch</span>
                        <strong>
                            {getEntryTypeLabel(transaction.entryType)}
                        </strong>
                    </div>

                    <div>
                        <span>Trạng thái</span>
                        <strong>
                            {getStatusLabel(transaction.entryStatus)}
                        </strong>
                    </div>

                    <div>
                        <span>Thời gian tạo</span>
                        <strong>
                            {formatDate(transaction.createdAt)}
                        </strong>
                    </div>

                    <div>
                        <span>Loại đối tượng liên quan</span>
                        <strong>
                            {transaction.referenceType || "Không có"}
                        </strong>
                    </div>

                    <div>
                        <span>Mã đối tượng liên quan</span>
                        <strong>
                            {transaction.referenceId ?? "Không có"}
                        </strong>
                    </div>

                    <div>
                        <span>Mã yêu cầu</span>
                        <strong>
                            {transaction.requestId || "Không có"}
                        </strong>
                    </div>
                </div>
            </div>

            <div className="wallet-detail-section">
                <h3>
                    <FaExchangeAlt />
                    Thông tin luân chuyển tiền
                </h3>

                <div className="wallet-transfer-info">
                    <div>
                        <span>Tài khoản nguồn</span>
                        <strong>
                            {transaction.fromAccountName ||
                                transaction.fromAccountCode ||
                                (
                                    transaction.fromAccountId
                                        ? `Tài khoản #${transaction.fromAccountId}`
                                        : "Không có"
                                )}
                        </strong>
                    </div>

                    <div className="wallet-transfer-icon">
                        <FaArrowDown />
                    </div>

                    <div>
                        <span>Tài khoản nhận</span>
                        <strong>
                            {transaction.toAccountName ||
                                transaction.toAccountCode ||
                                (
                                    transaction.toAccountId
                                        ? `Tài khoản #${transaction.toAccountId}`
                                        : "Không có"
                                )}
                        </strong>
                    </div>
                </div>
            </div>

            <div className="wallet-detail-section">
                <h3>
                    <FaInfoCircle />
                    Nội dung giao dịch
                </h3>

                <p className="wallet-detail-description">
                    {transaction.description ||
                        "Không có nội dung mô tả."}
                </p>
            </div>

            <div className="wallet-detail-footer">
                <FaCalendarAlt />
                <span>
                    Giao dịch được ghi nhận lúc{" "}
                    {formatDate(transaction.createdAt)}
                </span>
            </div>
        </div>
    );
};

export default WalletTransactionDetail;
