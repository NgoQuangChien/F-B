
import {
    FaArrowDown,
    FaArrowUp,
    FaEye,
    FaExchangeAlt
} from "react-icons/fa";

import "./transactionTable.css"

// Các loại giao dịch được chuyển thành tên tiếng Việt để người dùng dễ hiểu.
const ENTRY_TYPE_LABELS = {
    ORDER_INCOME: "Thu nhập từ đơn hàng",
    SHIPPER_INCOME: "Thu nhập giao hàng",
    WITHDRAWAL: "Rút tiền",
    WITHDRAWAL_REVERSAL: "Hoàn tiền rút",
    REFUND_ADJUSTMENT: "Điều chỉnh hoàn tiền",
    MANUAL_ADJUSTMENT: "Điều chỉnh thủ công"
};

// Chuyển trạng thái giao dịch thành nội dung hiển thị.
const ENTRY_STATUS_LABELS = {
    PENDING: "Đang chờ",
    PROCESSING: "Đang xử lý",
    COMPLETED: "Thành công",
    FAILED: "Thất bại",
    CANCELLED: "Đã hủy",
    REVERSED: "Đã đảo ngược"
};

// Định dạng số tiền theo đơn vị tiền Việt Nam.
const formatVND = (amount) => {
    const value = Number(amount || 0);

    return new Intl.NumberFormat("vi-VN", {
        style: "currency",
        currency: "VND"
    }).format(value);
};

// Định dạng ngày giờ giao dịch.
const formatDateTime = (date) => {
    if (!date) {
        return "Không có thông tin";
    }

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
        return "Không có thông tin";
    }

    return parsedDate.toLocaleString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
    });
};

// Xác định giao dịch là tiền vào hay tiền ra.
// Backend nên trả về direction = IN hoặc OUT để frontend không phải tự suy đoán.
const getDirection = (transaction) => {
    if (transaction.direction === "IN") {
        return "IN";
    }

    if (transaction.direction === "OUT") {
        return "OUT";
    }

    // Trường hợp backend chưa trả direction, có thể suy ra từ loại giao dịch.
    const outgoingTypes = [
        "WITHDRAWAL"
    ];

    return outgoingTypes.includes(transaction.entryType)
        ? "OUT"
        : "IN";
};

// Hiển thị tên loại giao dịch.
// Nếu gặp loại mới chưa khai báo, hiển thị trực tiếp mã loại để tránh mất thông tin.
const getEntryTypeLabel = (entryType) => {
    return ENTRY_TYPE_LABELS[entryType] || entryType || "Giao dịch khác";
};

// Hiển thị tên trạng thái giao dịch.
const getStatusLabel = (status) => {
    return ENTRY_STATUS_LABELS[status] || status || "Không xác định";
};

// Chọn class CSS theo trạng thái để có thể tô màu riêng.
const getStatusClass = (status) => {
    switch (status) {
        case "COMPLETED":
            return "transaction-status transaction-status-success";

        case "PENDING":
        case "PROCESSING":
            return "transaction-status transaction-status-pending";

        case "FAILED":
        case "CANCELLED":
        case "REVERSED":
            return "transaction-status transaction-status-failed";

        default:
            return "transaction-status";
    }
};

const TransactionTable = ({
    transactions = [],
    loading = false,
    onViewDetail
}) => {
    // Khi dữ liệu đang tải, hiển thị trạng thái chờ thay vì bảng trống.
    if (loading) {
        return (
            <div className="transaction-table-loading">
                Đang tải danh sách giao dịch...
            </div>
        );
    }

    // Hiển thị thông báo khi không có giao dịch phù hợp với bộ lọc.
    if (!Array.isArray(transactions) || transactions.length === 0) {
        return (
            <div className="transaction-table-empty">
                <FaExchangeAlt />

                <p>Chưa có giao dịch nào.</p>
            </div>
        );
    }

    return (
        <div className="transaction-table-wrapper">
            <table className="transaction-table">
                <thead>
                    <tr>
                        <th>Mã giao dịch</th>
                        <th>Nội dung</th>
                        <th>Thời gian</th>
                        <th>Loại giao dịch</th>
                        <th>Số tiền</th>
                        <th>Trạng thái</th>
                        <th>Thao tác</th>
                    </tr>
                </thead>

                <tbody>
                    {transactions.map((transaction) => {
                        // Xác định chiều tiền để hiển thị biểu tượng và màu sắc.
                        const direction = getDirection(transaction);
                        const isIncoming = direction === "IN";

                        // Mỗi giao dịch cần có entryId duy nhất từ database.
                        const entryId = transaction.entryId;

                        return (
                            <tr key={entryId}>
                                <td>
                                    <span className="transaction-id">
                                        #{entryId ?? "N/A"}
                                    </span>
                                </td>

                                <td>
                                    <span className="transaction-description">
                                        {transaction.description ||
                                            "Không có mô tả"}
                                    </span>
                                </td>

                                <td>
                                    {formatDateTime(transaction.createdAt)}
                                </td>

                                <td>
                                    {getEntryTypeLabel(transaction.entryType)}
                                </td>

                                <td>
                                    <span
                                        className={
                                            isIncoming
                                                ? "transaction-amount transaction-amount-in"
                                                : "transaction-amount transaction-amount-out"
                                        }
                                    >
                                        {isIncoming ? (
                                            <FaArrowDown />
                                        ) : (
                                            <FaArrowUp />
                                        )}

                                        {isIncoming ? "+" : "-"}
                                        {formatVND(transaction.amountVND)}
                                    </span>
                                </td>

                                <td>
                                    <span className={getStatusClass(
                                        transaction.entryStatus
                                    )}>
                                        {getStatusLabel(
                                            transaction.entryStatus
                                        )}
                                    </span>
                                </td>

                                <td>
                                    <button
                                        type="button"
                                        className="transaction-detail-button"
                                        onClick={() => {
                                            // Chỉ gọi callback khi component cha truyền vào.
                                            // Component cha chịu trách nhiệm điều hướng sang trang chi tiết.
                                            if (
                                                typeof onViewDetail === "function"
                                            ) {
                                                onViewDetail(entryId);
                                            }
                                        }}
                                        disabled={!entryId}
                                        title="Xem chi tiết giao dịch"
                                    >
                                        <FaEye />
                                        Xem
                                    </button>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
};

export default TransactionTable;
