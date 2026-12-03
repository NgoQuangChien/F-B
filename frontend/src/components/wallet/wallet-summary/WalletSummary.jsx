
import {
    FaWallet,
    FaArrowDown,
    FaArrowUp,
    FaHourglassHalf,
    FaMoneyBillWave
} from "react-icons/fa";

import "./walletSummary.css";

// Định dạng tiền tệ theo đơn vị Việt Nam đồng.
const formatCurrency = (value) => {
    return new Intl.NumberFormat("vi-VN", {
        style: "currency",
        currency: "VND"
    }).format(Number(value) || 0);
};

const WalletSummary = ({ summary }) => {
    // Nếu backend chưa trả dữ liệu thì sử dụng giá trị mặc định.
    const data = summary || {};

    // Danh sách các chỉ số cần hiển thị.
    // availableBalance và pendingBalance chỉ hiển thị khi backend cung cấp.
    const summaryItems = [
        {
            key: "balance",
            title: "Số dư hiện tại",
            value: data.balance,
            icon: FaWallet,
            className: "wallet-summary-balance"
        },
        {
            key: "totalIncoming",
            title: "Tổng tiền nhận",
            value: data.totalIncoming,
            icon: FaArrowDown,
            className: "wallet-summary-incoming"
        },
        {
            key: "totalOutgoing",
            title: "Tổng tiền chuyển ra",
            value: data.totalOutgoing,
            icon: FaArrowUp,
            className: "wallet-summary-outgoing"
        }
    ];

    // Chỉ bổ sung hai chỉ số này khi backend đã triển khai.
    if (data.availableBalance !== undefined) {
        summaryItems.push({
            key: "availableBalance",
            title: "Số dư có thể rút",
            value: data.availableBalance,
            icon: FaMoneyBillWave,
            className: "wallet-summary-available"
        });
    }

    if (data.pendingBalance !== undefined) {
        summaryItems.push({
            key: "pendingBalance",
            title: "Số tiền đang chờ",
            value: data.pendingBalance,
            icon: FaHourglassHalf,
            className: "wallet-summary-pending"
        });
    }

    return (
        <div className="wallet-summary-grid">
            {summaryItems.map((item) => {
                const Icon = item.icon;

                return (
                    <div
                        className={`wallet-summary-card ${item.className}`}
                        key={item.key}
                    >
                        <div className="wallet-summary-icon">
                            <Icon />
                        </div>

                        <div className="wallet-summary-content">
                            <p>{item.title}</p>

                            <h3>
                                {formatCurrency(item.value)}
                            </h3>
                        </div>
                    </div>
                );
            })}
        </div>
    );
};

export default WalletSummary;
