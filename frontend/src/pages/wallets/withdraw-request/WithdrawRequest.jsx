
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    FaArrowLeft,
    FaMoneyBillWave,
    FaUniversity,
    FaInfoCircle,
    FaExclamationCircle,
    FaWallet
} from "react-icons/fa";

import ledgerApi from "../../../api/ledgerApi";

import "./withdrawRequest.css"

const formatCurrency = (value) => {
    return new Intl.NumberFormat("vi-VN", {
        style: "currency",
        currency: "VND"
    }).format(Number(value) || 0);
};

const WithdrawRequest = () => {
    const navigate = useNavigate();

    // Lưu số dư ví được lấy từ backend.
    const [availableBalance, setAvailableBalance] = useState(0);

    // Lưu dữ liệu biểu mẫu yêu cầu rút tiền.
    const [formData, setFormData] = useState({
        amount: "",
        bankName: "",
        bankAccountNumber: "",
        bankAccountHolder: "",
        note: ""
    });

    // Quản lý trạng thái tải số dư.
    const [loading, setLoading] = useState(true);

    // Lưu thông báo lỗi.
    const [error, setError] = useState("");

    // Tải số dư ví để kiểm tra hạn mức rút tiền.
    useEffect(() => {
        const fetchBalance = async () => {
            try {
                setLoading(true);

                const response = await ledgerApi.getSummary();
                const result = response.data?.data ?? response.data;

                // Chỉ sử dụng availableBalance khi backend thực sự cung cấp.
                // Không tự lấy balance làm số dư có thể rút.
                setAvailableBalance(
                    Number(result?.availableBalance ?? 0)
                );
            } catch (err) {
                console.error("Lỗi lấy số dư có thể rút:", err);

                setError(
                    err.response?.data?.message ||
                    "Không thể lấy thông tin số dư."
                );
            } finally {
                setLoading(false);
            }
        };

        fetchBalance();
    }, []);

    // Cập nhật dữ liệu khi người dùng nhập biểu mẫu.
    const handleChange = (event) => {
        const { name, value } = event.target;

        setFormData((previous) => ({
            ...previous,
            [name]: value
        }));

        // Xóa lỗi cũ khi người dùng sửa dữ liệu.
        if (error) {
            setError("");
        }
    };

    // Kiểm tra dữ liệu trước khi gửi yêu cầu.
    const validateForm = () => {
        const amount = Number(formData.amount);

        if (!Number.isFinite(amount) || amount <= 0) {
            return "Vui lòng nhập số tiền rút hợp lệ.";
        }

        if (!Number.isInteger(amount)) {
            return "Số tiền rút phải là số nguyên theo đơn vị VND.";
        }

        if (amount > availableBalance) {
            return "Số tiền yêu cầu vượt quá số dư có thể rút.";
        }

        if (!formData.bankName.trim()) {
            return "Vui lòng nhập tên ngân hàng.";
        }

        if (!/^\d{6,25}$/.test(formData.bankAccountNumber.trim())) {
            return "Số tài khoản ngân hàng không hợp lệ.";
        }

        if (!formData.bankAccountHolder.trim()) {
            return "Vui lòng nhập tên chủ tài khoản.";
        }

        return "";
    };

    // Xử lý gửi biểu mẫu.
    // Chưa gọi API vì backend chưa triển khai chức năng rút tiền.
    const handleSubmit = (event) => {
        event.preventDefault();

        const validationError = validateForm();

        if (validationError) {
            setError(validationError);
            return;
        }

        setError(
            "Chức năng gửi yêu cầu rút tiền chưa được kết nối backend."
        );
    };

    return (
        <div className="withdraw-request-page">
            <div className="withdraw-request-header">
                <h2>Yêu cầu rút tiền</h2>
            </div>

            <div className="withdraw-balance-card">
                <div>
                    <FaWallet />
                    <span>Số dư có thể rút</span>
                </div>

                <h2>
                    {loading ? "Đang tải..." : formatCurrency(availableBalance)}
                </h2>
            </div>

            <form
                className="withdraw-form"
                onSubmit={handleSubmit}
            >
                <h3>
                    <FaMoneyBillWave />
                    Thông tin rút tiền
                </h3>

                <div className="withdraw-form-group">
                    <label>Số tiền muốn rút (VND)</label>

                    <input
                        type="number"
                        name="amount"
                        min="1"
                        step="1"
                        placeholder="Nhập số tiền muốn rút"
                        value={formData.amount}
                        onChange={handleChange}
                        disabled={loading}
                    />

                    {formData.amount && (
                        <small>
                            {formatCurrency(formData.amount)}
                        </small>
                    )}
                </div>

                <h3>
                    <FaUniversity />
                    Tài khoản ngân hàng nhận tiền
                </h3>

                <div className="withdraw-form-group">
                    <label>Tên ngân hàng</label>

                    <input
                        type="text"
                        name="bankName"
                        placeholder="Ví dụ: Vietcombank"
                        value={formData.bankName}
                        onChange={handleChange}
                    />
                </div>

                <div className="withdraw-form-group">
                    <label>Số tài khoản</label>

                    <input
                        type="text"
                        name="bankAccountNumber"
                        inputMode="numeric"
                        placeholder="Nhập số tài khoản ngân hàng"
                        value={formData.bankAccountNumber}
                        onChange={handleChange}
                    />
                </div>

                <div className="withdraw-form-group">
                    <label>Tên chủ tài khoản</label>

                    <input
                        type="text"
                        name="bankAccountHolder"
                        placeholder="Nhập tên chủ tài khoản"
                        value={formData.bankAccountHolder}
                        onChange={handleChange}
                    />
                </div>

                <div className="withdraw-form-group">
                    <label>Nội dung yêu cầu</label>

                    <textarea
                        name="note"
                        rows="3"
                        placeholder="Nhập ghi chú nếu có..."
                        value={formData.note}
                        onChange={handleChange}
                    />
                </div>

                {error && (
                    <div className="withdraw-error">
                        <FaExclamationCircle />
                        {error}
                    </div>
                )}

                <div className="withdraw-info">
                    <FaInfoCircle />
                    <p>
                        Yêu cầu rút tiền sẽ cần được quản trị viên kiểm tra
                        và xử lý. Không nên gửi yêu cầu nhiều lần cho cùng
                        một khoản tiền.
                    </p>
                </div>

                <button
                    type="submit"
                    className="withdraw-submit-btn"
                    disabled={loading}
                >
                    Gửi yêu cầu rút tiền
                </button>
            </form>
        </div>
    );
};

export default WithdrawRequest;
