
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    FaArrowLeft,
    FaSyncAlt,
    FaSearch,
    FaMoneyBillWave,
    FaExclamationCircle
} from "react-icons/fa";

// import withdrawalApi from "../../api/withdrawalApi";

import "./withdrawHistory.css"

// Các trạng thái yêu cầu rút tiền.
const STATUS_OPTIONS = [
    { value: "", label: "Tất cả trạng thái" },
    { value: "PENDING", label: "Chờ duyệt" },
    { value: "APPROVED", label: "Đã duyệt" },
    { value: "PROCESSING", label: "Đang chuyển tiền" },
    { value: "COMPLETED", label: "Đã hoàn tất" },
    { value: "REJECTED", label: "Bị từ chối" },
    { value: "FAILED", label: "Chuyển tiền thất bại" },
    { value: "CANCELLED", label: "Đã hủy" }
];

// Định dạng số tiền VND.
const formatCurrency = (value) => {
    return new Intl.NumberFormat("vi-VN", {
        style: "currency",
        currency: "VND"
    }).format(Number(value) || 0);
};

// Định dạng thời gian yêu cầu.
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
        minute: "2-digit"
    });
};

// Chuyển trạng thái thành tên tiếng Việt.
const getStatusLabel = (status) => {
    return STATUS_OPTIONS.find((item) => item.value === status)?.label || status;
};

const WithdrawHistory = () => {
    const navigate = useNavigate();

    // Danh sách yêu cầu rút tiền từ backend.
    const [withdrawals, setWithdrawals] = useState([]);

    // Thông tin phân trang.
    const [pagination, setPagination] = useState({
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 0
    });

    // Bộ lọc lịch sử rút tiền.
    const [filters, setFilters] = useState({
        status: "",
        keyword: ""
    });

    // Trạng thái tải dữ liệu.
    const [loading, setLoading] = useState(true);

    // Thông báo lỗi.
    const [error, setError] = useState("");

    // Gọi API lấy lịch sử yêu cầu rút tiền.
    const fetchWithdrawals = async (page = 1) => {
        try {
            setLoading(true);
            setError("");

            const params = {
                page,
                limit: pagination.limit,
                ...filters
            };

            // Không gửi những tham số lọc đang để trống.
            Object.keys(params).forEach((key) => {
                if (params[key] === "") {
                    delete params[key];
                }
            });

            const response = await withdrawalApi.getHistory(params);

            const result = response.data?.data ?? response.data;

            const list =
                result?.withdrawals ??
                result?.rows ??
                result?.items ??
                [];

            setWithdrawals(Array.isArray(list) ? list : []);

            // Cập nhật thông tin phân trang từ backend.
            const pageInfo = result?.pagination ?? {};

            setPagination((previous) => ({
                ...previous,
                page: Number(pageInfo.page ?? page),
                limit: Number(pageInfo.limit ?? previous.limit),
                total: Number(pageInfo.total ?? 0),
                totalPages: Number(pageInfo.totalPages ?? 0)
            }));
        } catch (err) {
            console.error("Lỗi lấy lịch sử rút tiền:", err);

            setError(
                err.response?.data?.message ||
                "Không thể tải lịch sử yêu cầu rút tiền."
            );
        } finally {
            setLoading(false);
        }
    };

    // Tự động tải lại danh sách khi trạng thái lọc thay đổi.
    useEffect(() => {
        fetchWithdrawals(1);
    }, [filters.status]);

    // Xử lý tìm kiếm yêu cầu rút tiền.
    const handleSearch = (event) => {
        event.preventDefault();
        fetchWithdrawals(1);
    };

    // Cập nhật giá trị bộ lọc.
    const handleChange = (event) => {
        const { name, value } = event.target;

        setFilters((previous) => ({
            ...previous,
            [name]: value
        }));
    };

    // Chuyển đến trang trước.
    const handlePreviousPage = () => {
        if (pagination.page > 1) {
            fetchWithdrawals(pagination.page - 1);
        }
    };

    // Chuyển đến trang tiếp theo.
    const handleNextPage = () => {
        if (pagination.page < pagination.totalPages) {
            fetchWithdrawals(pagination.page + 1);
        }
    };

    return (
        <div className="withdraw-history-page">
            <div className="withdraw-history-header">
                <div>
                    <h2>Lịch sử rút tiền</h2>
                </div>

                <button
                    className="withdraw-refresh-btn"
                    onClick={() => fetchWithdrawals(pagination.page)}
                    disabled={loading}
                >
                    <FaSyncAlt />
                    Làm mới
                </button>
            </div>

            {/* Bộ lọc và tìm kiếm yêu cầu rút tiền */}
            <div className="withdraw-history-filter">
                <form onSubmit={handleSearch}>
                    <div className="withdraw-search-box">
                        <FaSearch />

                        <input
                            type="text"
                            name="keyword"
                            value={filters.keyword}
                            onChange={handleChange}
                            placeholder="Tìm mã yêu cầu..."
                        />

                        <button type="submit">
                            Tìm kiếm
                        </button>
                    </div>
                </form>

                <select
                    name="status"
                    value={filters.status}
                    onChange={handleChange}
                >
                    {STATUS_OPTIONS.map((item) => (
                        <option key={item.value} value={item.value}>
                            {item.label}
                        </option>
                    ))}
                </select>
            </div>

            {/* Hiển thị lỗi khi API không hoạt động */}
            {error && (
                <div className="withdraw-history-error">
                    <FaExclamationCircle />
                    <span>{error}</span>

                    <button onClick={() => fetchWithdrawals(1)}>
                        Thử lại
                    </button>
                </div>
            )}

            {/* Bảng danh sách yêu cầu rút tiền */}
            <div className="withdraw-history-table-wrapper">
                <table className="withdraw-history-table">
                    <thead>
                        <tr>
                            <th>Mã yêu cầu</th>
                            <th>Số tiền</th>
                            <th>Ngân hàng</th>
                            <th>Số tài khoản</th>
                            <th>Ngày yêu cầu</th>
                            <th>Trạng thái</th>
                            <th>Thông tin xử lý</th>
                        </tr>
                    </thead>

                    <tbody>
                        {loading ? (
                            <tr>
                                <td colSpan="7" className="withdraw-table-empty">
                                    <FaSyncAlt className="wallet-loading-icon" />
                                    Đang tải dữ liệu...
                                </td>
                            </tr>
                        ) : withdrawals.length === 0 ? (
                            <tr>
                                <td colSpan="7" className="withdraw-table-empty">
                                    <FaMoneyBillWave />
                                    <p>Chưa có yêu cầu rút tiền nào.</p>
                                </td>
                            </tr>
                        ) : (
                            withdrawals.map((item) => (
                                <tr key={item.withdrawalId}>
                                    <td>
                                        #{item.withdrawalId}
                                    </td>

                                    <td className="withdraw-amount">
                                        {formatCurrency(item.amountVND)}
                                    </td>

                                    <td>
                                        {item.bankName || "Không có thông tin"}
                                    </td>

                                    <td>
                                        {item.bankAccountNumber
                                            ? `****${String(item.bankAccountNumber).slice(-4)}`
                                            : "Không có thông tin"}
                                    </td>

                                    <td>
                                        {formatDate(item.createdAt)}
                                    </td>

                                    <td>
                                        <span className={`withdraw-status withdraw-status-${String(item.status || "").toLowerCase()}`}>
                                            {getStatusLabel(item.status)}
                                        </span>
                                    </td>

                                    <td>
                                        {item.rejectReason ||
                                            item.processingNote ||
                                            "Không có ghi chú"}
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {/* Điều khiển chuyển trang */}
            <div className="withdraw-pagination">
                <span>
                    Tổng cộng {pagination.total} yêu cầu
                </span>

                <div>
                    <button
                        onClick={handlePreviousPage}
                        disabled={loading || pagination.page <= 1}
                    >
                        Trang trước
                    </button>

                    <span>
                        {pagination.page} / {pagination.totalPages || 1}
                    </span>

                    <button
                        onClick={handleNextPage}
                        disabled={
                            loading ||
                            pagination.page >= pagination.totalPages
                        }
                    >
                        Trang sau
                    </button>
                </div>
            </div>
        </div>
    );
};

export default WithdrawHistory;
