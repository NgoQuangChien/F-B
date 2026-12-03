
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    FaSearch,
    FaArrowDown,
    FaArrowUp,
    FaEye,
    FaSyncAlt,
    FaChevronLeft,
    FaChevronRight,
    FaExclamationCircle
} from "react-icons/fa";

import ledgerApi from "../../../api/ledgerApi";
import "./walletTransactions.css";

// Danh sách các loại giao dịch được hỗ trợ trong hệ thống sổ cái.
const ENTRY_TYPES = [
    { value: "", label: "Tất cả loại giao dịch" },
    { value: "ORDER_INCOME", label: "Thu nhập đơn hàng" },
    { value: "SHIPPER_INCOME", label: "Thu nhập giao hàng" },
    { value: "WITHDRAWAL", label: "Rút tiền" },
    { value: "REFUND_ADJUSTMENT", label: "Điều chỉnh hoàn tiền" },
    { value: "MANUAL_ADJUSTMENT", label: "Điều chỉnh thủ công" },
    { value: "WITHDRAWAL_REVERSAL", label: "Hoàn lại tiền rút" }
];

// Chuyển mã loại giao dịch thành tên tiếng Việt.
const getEntryTypeLabel = (type) => {
    return (
        ENTRY_TYPES.find((item) => item.value === type)?.label ||
        type ||
        "Không xác định"
    );
};

// Chuyển mã trạng thái thành tên tiếng Việt.
const getStatusLabel = (status) => {
    const statusMap = {
        COMPLETED: "Hoàn tất",
        PENDING: "Đang chờ xử lý",
        PROCESSING: "Đang xử lý",
        FAILED: "Thất bại",
        CANCELLED: "Đã hủy",
        REVERSED: "Đã hoàn tác"
    };

    return statusMap[status] || status || "Không xác định";
};

// Chuẩn hóa trạng thái để sử dụng trong class CSS.
const getStatusClass = (status) => {
    return String(status || "unknown")
        .toLowerCase()
        .replaceAll("_", "-");
};

// Định dạng số tiền theo đơn vị VND.
const formatCurrency = (value) => {
    return new Intl.NumberFormat("vi-VN", {
        style: "currency",
        currency: "VND"
    }).format(Number(value) || 0);
};

// Định dạng ngày giờ giao dịch.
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

// Xác định chiều giao dịch.
// Backend nên trả direction = IN hoặc OUT dựa trên tài khoản ví hiện tại.
const getTransactionDirection = (transaction) => {
    if (transaction.direction === "IN") {
        return "IN";
    }

    if (transaction.direction === "OUT") {
        return "OUT";
    }

    // Dự phòng trong trường hợp backend chưa trả về direction.
    if (
        transaction.entryType === "WITHDRAWAL" ||
        transaction.entryType === "WITHDRAWAL_REVERSAL"
    ) {
        return transaction.entryType === "WITHDRAWAL" ? "OUT" : "IN";
    }

    return "IN";
};

const WalletTransactions = () => {
    const navigate = useNavigate();

    // Danh sách giao dịch được lấy từ backend.
    const [transactions, setTransactions] = useState([]);

    // Thông tin phân trang.
    const [pagination, setPagination] = useState({
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 0
    });

    // Các điều kiện lọc dữ liệu.
    const [filters, setFilters] = useState({
        direction: "",
        entryType: "",
        keyword: "",
        startDate: "",
        endDate: ""
    });

    // Lưu từ khóa đã được người dùng gửi tìm kiếm.
    // Việc tách riêng giúp tránh gọi API mỗi khi người dùng gõ một ký tự.
    const [searchKeyword, setSearchKeyword] = useState("");

    // Quản lý trạng thái tải dữ liệu.
    const [loading, setLoading] = useState(true);

    // Lưu lỗi khi gọi API.
    const [error, setError] = useState("");

    // Gọi API lấy danh sách giao dịch và thông tin phân trang.
    const fetchTransactions = useCallback(async (page = 1) => {
        try {
            setLoading(true);
            setError("");

            // Chuẩn bị tham số tìm kiếm và lọc gửi lên backend.
            const params = {
                page,
                limit: pagination.limit,
                direction: filters.direction,
                entryType: filters.entryType,
                keyword: searchKeyword,
                startDate: filters.startDate,
                endDate: filters.endDate
            };

            // Loại bỏ các tham số rỗng để request gọn hơn.
            Object.keys(params).forEach((key) => {
                if (params[key] === "") {
                    delete params[key];
                }
            });

            const response = await ledgerApi.getEntries(params);

            // Hỗ trợ response dạng:
            // { data: { entries: [], pagination: {} } }
            // hoặc { entries: [], pagination: {} }.
            const result = response.data?.data ?? response.data;

            const entryList =
                result?.entries ??
                result?.rows ??
                result?.items ??
                [];

            if (!Array.isArray(entryList)) {
                throw new Error("Dữ liệu lịch sử giao dịch không hợp lệ.");
            }

            setTransactions(entryList);

            // Nhận thông tin phân trang từ backend.
            const pageInfo = result?.pagination ?? {};

            const currentPage = Number(pageInfo.page ?? page);
            const currentLimit = Number(
                pageInfo.limit ?? pagination.limit
            );
            const total = Number(pageInfo.total ?? entryList.length);

            // Nếu backend không trả totalPages, tự tính từ tổng số bản ghi.
            const totalPages = Number(
                pageInfo.totalPages ??
                Math.ceil(total / Math.max(currentLimit, 1))
            );

            setPagination({
                page: currentPage,
                limit: currentLimit,
                total,
                totalPages
            });
        } catch (err) {
            console.error("Lỗi lấy lịch sử giao dịch:", err);

            setTransactions([]);

            setError(
                err.response?.data?.message ||
                err.message ||
                "Không thể tải lịch sử giao dịch."
            );
        } finally {
            setLoading(false);
        }
    }, [
        filters.direction,
        filters.entryType,
        filters.startDate,
        filters.endDate,
        searchKeyword,
        pagination.limit
    ]);

    // Tự động tải lại danh sách khi các bộ lọc được áp dụng thay đổi.
    useEffect(() => {
        fetchTransactions(1);
    }, [fetchTransactions]);

    // Cập nhật giá trị của từng bộ lọc.
    const handleFilterChange = (event) => {
        const { name, value } = event.target;

        setFilters((previous) => ({
            ...previous,
            [name]: value
        }));
    };

    // Gửi từ khóa tìm kiếm lên backend khi người dùng nhấn nút tìm kiếm.
    const handleSearch = (event) => {
        event.preventDefault();

        setSearchKeyword(filters.keyword.trim());
    };

    // Tải lại dữ liệu hiện tại.
    const handleRefresh = () => {
        fetchTransactions(pagination.page);
    };

    // Chuyển đến trang trước.
    const handlePreviousPage = () => {
        if (pagination.page > 1 && !loading) {
            fetchTransactions(pagination.page - 1);
        }
    };

    // Chuyển đến trang tiếp theo.
    const handleNextPage = () => {
        if (
            pagination.page < pagination.totalPages &&
            !loading
        ) {
            fetchTransactions(pagination.page + 1);
        }
    };

    // Mở trang chi tiết của một giao dịch.
    const handleViewDetail = (entryId) => {
        if (!entryId) return;

        navigate(`/wallet/transactions/${entryId}`);
    };

    return (
        <div className="wallet-transactions-page">
            <div className="wallet-transactions-header">
                <div>
                    <h2>Lịch sử giao dịch</h2>
                </div>

                <button
                    className="wallet-refresh-btn"
                    onClick={handleRefresh}
                    disabled={loading}
                >
                    <FaSyncAlt className={loading ? "wallet-loading-icon" : ""} />
                    Làm mới
                </button>
            </div>

            <div className="wallet-transaction-filters">
                <form onSubmit={handleSearch}>
                    <div className="wallet-filter-search">
                        <FaSearch />

                        <input
                            type="text"
                            name="keyword"
                            placeholder="Tìm mã giao dịch hoặc nội dung..."
                            value={filters.keyword}
                            onChange={handleFilterChange}
                        />

                        <button type="submit" disabled={loading}>
                            Tìm kiếm
                        </button>
                    </div>
                </form>

                <div className="wallet-filter-options">
                    <select
                        name="direction"
                        value={filters.direction}
                        onChange={handleFilterChange}
                    >
                        <option value="">Tất cả giao dịch</option>
                        <option value="IN">Tiền vào</option>
                        <option value="OUT">Tiền ra</option>
                    </select>

                    <select
                        name="entryType"
                        value={filters.entryType}
                        onChange={handleFilterChange}
                    >
                        {ENTRY_TYPES.map((item) => (
                            <option
                                key={item.value}
                                value={item.value}
                            >
                                {item.label}
                            </option>
                        ))}
                    </select>

                    <input
                        type="date"
                        name="startDate"
                        value={filters.startDate}
                        onChange={handleFilterChange}
                    />

                    <input
                        type="date"
                        name="endDate"
                        value={filters.endDate}
                        onChange={handleFilterChange}
                    />
                </div>
            </div>

            {error && (
                <div className="wallet-transactions-error">
                    <FaExclamationCircle />
                    <span>{error}</span>

                    <button onClick={handleRefresh}>
                        Thử lại
                    </button>
                </div>
            )}

            <div className="wallet-transaction-table-wrapper">
                <table className="wallet-transaction-table">
                    <thead>
                        <tr>
                            <th>Mã giao dịch</th>
                            <th>Loại giao dịch</th>
                            <th>Nội dung</th>
                            <th>Thời gian</th>
                            <th>Số tiền</th>
                            <th>Trạng thái</th>
                            <th>Chi tiết</th>
                        </tr>
                    </thead>

                    <tbody>
                        {loading ? (
                            <tr>
                                <td
                                    colSpan="7"
                                    className="wallet-table-message"
                                >
                                    <FaSyncAlt className="wallet-loading-icon" />
                                    Đang tải giao dịch...
                                </td>
                            </tr>
                        ) : transactions.length === 0 ? (
                            <tr>
                                <td
                                    colSpan="7"
                                    className="wallet-table-message"
                                >
                                    Chưa có giao dịch nào.
                                </td>
                            </tr>
                        ) : (
                            transactions.map((transaction) => {
                                const incoming =
                                    getTransactionDirection(transaction) === "IN";

                                const statusClass =
                                    getStatusClass(transaction.entryStatus);

                                return (
                                    <tr key={transaction.entryId}>
                                        <td>
                                            #{transaction.entryId}
                                        </td>

                                        <td>
                                            {getEntryTypeLabel(
                                                transaction.entryType
                                            )}
                                        </td>

                                        <td className="wallet-transaction-description">
                                            {transaction.description ||
                                                "Không có mô tả"}
                                        </td>

                                        <td>
                                            {formatDate(transaction.createdAt)}
                                        </td>

                                        <td>
                                            <span
                                                className={
                                                    incoming
                                                        ? "wallet-amount-in"
                                                        : "wallet-amount-out"
                                                }
                                            >
                                                {incoming ? (
                                                    <FaArrowDown />
                                                ) : (
                                                    <FaArrowUp />
                                                )}

                                                {incoming ? "+" : "-"}
                                                {formatCurrency(
                                                    transaction.amountVND
                                                )}
                                            </span>
                                        </td>

                                        <td>
                                            <span
                                                className={`wallet-status wallet-status-${statusClass}`}
                                            >
                                                {getStatusLabel(
                                                    transaction.entryStatus
                                                )}
                                            </span>
                                        </td>

                                        <td>
                                            <button
                                                className="wallet-view-detail-btn"
                                                onClick={() =>
                                                    handleViewDetail(
                                                        transaction.entryId
                                                    )
                                                }
                                                title="Xem chi tiết"
                                            >
                                                <FaEye />
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>

            <div className="wallet-pagination">
                <span>
                    Tổng số {pagination.total} giao dịch
                </span>

                <div>
                    <button
                        onClick={handlePreviousPage}
                        disabled={
                            loading ||
                            pagination.page <= 1
                        }
                    >
                        <FaChevronLeft />
                    </button>

                    <span>
                        Trang {pagination.page} / {pagination.totalPages || 1}
                    </span>

                    <button
                        onClick={handleNextPage}
                        disabled={
                            loading ||
                            pagination.page >= pagination.totalPages
                        }
                    >
                        <FaChevronRight />
                    </button>
                </div>
            </div>
        </div>
    );
};

export default WalletTransactions;
