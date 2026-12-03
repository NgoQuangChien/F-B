
import { useState } from "react";
import {
    FaWallet,
    FaHistory,
    FaExchangeAlt,
    FaMoneyBillWave
} from "react-icons/fa";

import WalletSummary from "../../../components/wallet/wallet-summary/WalletSummary";
import WalletTransactions from "../wallet-transactions/WalletTransactions";
import WalletTransactionDetail from "../wallet-transactionDetail/WalletTransactionDetail";
import WithdrawRequest from "../withdraw-request/WithdrawRequest";
import WithdrawHistory from "../withdraw-history/WithdrawHistory";

import "./wallet.css";

// Danh sách tab của chức năng ví.
const WALLET_TABS = [
    {
        id: "overview",
        label: "Tổng quan",
        icon: FaWallet
    },
    {
        id: "transactions",
        label: "Giao dịch",
        icon: FaExchangeAlt
    },
    {
        id: "withdraw",
        label: "Rút tiền",
        icon: FaMoneyBillWave
    },
    {
        id: "withdraw-history",
        label: "Lịch sử rút tiền",
        icon: FaHistory
    }
];

const Wallet = () => {
    // Quản lý tab đang được chọn.
    const [activeTab, setActiveTab] = useState("overview");

    // Lưu mã giao dịch được chọn để mở chi tiết.
    const [selectedEntryId, setSelectedEntryId] = useState(null);

    // Quay lại danh sách giao dịch.
    const handleBackToTransactions = () => {
        setSelectedEntryId(null);
    };

    // Mở chi tiết giao dịch ngay trong trang Ví.
    const handleViewTransaction = (entryId) => {
        setSelectedEntryId(entryId);
    };

    // Chuyển tab và xóa chi tiết giao dịch cũ.
    const handleChangeTab = (tabId) => {
        setActiveTab(tabId);
        setSelectedEntryId(null);
    };

    return (
        <div className="wallet-page">
            <div className="wallet-page-header">
                <div>
                    <h1>Ví của tôi</h1>
                </div>
            </div>

            {/* Thanh tab điều hướng các nội dung thuộc chức năng Ví. */}
            <div className="wallet-tabs">
                {WALLET_TABS.map((tab) => {
                    const Icon = tab.icon;

                    return (
                        <button
                            key={tab.id}
                            type="button"
                            className={
                                activeTab === tab.id
                                    ? "wallet-tab active"
                                    : "wallet-tab"
                            }
                            onClick={() => handleChangeTab(tab.id)}
                        >
                            <Icon />
                            <span>{tab.label}</span>
                        </button>
                    );
                })}
            </div>

            {/* Nội dung được thay đổi theo tab đang chọn. */}
            <div className="wallet-tab-content">
                {activeTab === "overview" && (
                    <WalletSummary />
                )}

                {activeTab === "transactions" && (
                    selectedEntryId ? (
                        <WalletTransactionDetail
                            entryId={selectedEntryId}
                            onBack={handleBackToTransactions}
                        />
                    ) : (
                        <WalletTransactions
                            onViewDetail={handleViewTransaction}
                        />
                    )
                )}

                {activeTab === "withdraw" && (
                    <WithdrawRequest />
                )}

                {activeTab === "withdraw-history" && (
                    <WithdrawHistory />
                )}
            </div>
        </div>
    );
};

export default Wallet;
