
import { useEffect, useMemo, useState, useCallback } from "react";
import { useParams } from "react-router-dom";

import {
    FaSearch,
    FaEye,
    FaCheck,
    FaTimes,
    FaUtensils,
    FaClipboardList,
    FaMapMarkerAlt,
    FaPhone,
    FaUser,
    FaTruck,
    FaClock,
    FaClipboardCheck,
    FaSync,
    FaExclamationCircle
} from "react-icons/fa";

import orderManagementApi from "../../../api/orderManageApi";
import supportApi from "../../../api/supportApi";
import SupportForm from "../../../components/support/SupportForm";

import "./manageOrder.css";

// ==========================================
// NHÃN TRẠNG THÁI
// ==========================================

const orderStatusLabels = {
    PENDING_CONFIRMATION: "Chờ quán xác nhận",
    PREPARING: "Đang chuẩn bị",
    READY: "Chuẩn bị xong",
    COMPLETED: "Hoàn thành",
    REJECTED: "Đã từ chối",
    REFUNDING: "Đang hoàn tiền",
    CANCELLED: "Đã hủy",
    PAYMENT_FAILED: "Thanh toán thất bại"
};

const paymentStatusLabels = {
    PAID: "Đã thanh toán",
    UNPAID: "Chưa thanh toán",
    FAILED: "Thanh toán thất bại",
    REFUND_PENDING: "Chờ hoàn tiền",
    REFUNDED: "Đã hoàn tiền"
    
};

const deliveryStatusLabels = {
    NOT_READY: "Chưa sẵn sàng",
    WAITING: "Chờ shipper",
    ASSIGNED: "Shipper nhận đơn",
    PICKED_UP: "Shipper nhận hàng",
    DELIVERING: "Shipper đang giao",
    DELIVERED: "Hoàn thành",
    FAILED: "Giao hàng thất bại",
    CANCELLED: "Đã hủy giao hàng"
};

// ==========================================
// CÁC TAB LỌC
// ==========================================

const orderStatusTabs = [
    { value: "ALL", label: "Tất cả" },
    { value: "PENDING_CONFIRMATION", label: "Chờ xác nhận" },
    { value: "PREPARING", label: "Đang chuẩn bị" },
    { value: "READY", label: "Đã chuẩn bị xong" },
    { value: "COMPLETED", label: "Hoàn thành" },
    { value: "REFUNDING", label: "Đang hoàn tiền" },
    { value: "REJECTED", label: "Đã từ chối" },
    { value: "CANCELLED", label: "Đã hủy" },
    { value: "VERIFICATIONS", label: "Yêu cầu xác minh" }
];

// ==========================================
// HÀM ĐỊNH DẠNG
// ==========================================

const formatMoney = (value) => {
    if (value === null || value === undefined || value === "") {
        return "--";
    }

    return Number(value).toLocaleString("vi-VN") + " đ";
};

const formatDate = (value) => {
    if (!value) return "--";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "--";

    return date.toLocaleString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
};

const getRemainingTime = (confirmationDeadline, currentTime) => {
    if (
        confirmationDeadline === null ||
        confirmationDeadline === undefined
    ) {
        return null;
    }

    const deadline = Number(confirmationDeadline);

    if (!Number.isFinite(deadline)) return null;

    return Math.max(0, deadline - currentTime);
};

const formatCountdown = (milliseconds) => {
    const totalSeconds = Math.ceil(milliseconds / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;

    return (
        String(minutes).padStart(2, "0") +
        ":" +
        String(seconds).padStart(2, "0")
    );
};

// ==========================================
// COMPONENT ĐẾM NGƯỢC
// ==========================================

const OrderCountdown = ({ confirmationDeadline, currentTime }) => {
    const remainingTime = getRemainingTime(
        confirmationDeadline,
        currentTime
    );

    if (remainingTime === null) {
        return (
            <span className="order-countdown-invalid">
                <FaClock />
                Không xác định thời gian
            </span>
        );
    }

    if (remainingTime <= 0) {
        return (
            <span className="order-countdown-expired">
                <FaClock />
                Đã hết thời gian xác nhận
            </span>
        );
    }

    return (
        <span
            className={`order-countdown ${
                remainingTime <= 10000 ? "urgent" : ""
            }`}
        >
            <FaClock />
            Còn {formatCountdown(remainingTime)}
        </span>
    );
};

// ==========================================
// LỊCH SỬ ĐƠN HÀNG
// ==========================================

const getHistoryLabel = (history) => {
    const status = history.newStatus || history.deliveryStatus;

    return (
        orderStatusLabels[status] ||
        deliveryStatusLabels[status] ||
        status ||
        "Cập nhật trạng thái"
    );
};

const getCombinedHistory = (order) => {
    const orderHistory = (order.history || []).map((item) => ({
        ...item,
        historyType: "ORDER",
        historyStatus: item.newStatus,
        historyDescription: item.description
    }));

    const deliveryHistory = (order.deliveryHistory || []).map((item) => ({
        ...item,
        historyType: "DELIVERY",
        historyStatus: item.deliveryStatus || item.newStatus,
        historyDescription: item.description
    }));

    return [...orderHistory, ...deliveryHistory]
        .filter((item) => item.createdAt)
        .sort((a, b) => {
            const timeA = new Date(a.createdAt).getTime();
            const timeB = new Date(b.createdAt).getTime();

            if (Number.isNaN(timeA)) return 1;
            if (Number.isNaN(timeB)) return -1;

            return timeA - timeB;
        });
};

// ==========================================
// CHUẨN HÓA DANH SÁCH XÁC MINH
// ==========================================

const normalizeVerificationList = (response) => {
    const data = response?.data?.data;

    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.verifications)) return data.verifications;
    if (Array.isArray(data?.requests)) return data.requests;

    return [];
};

const getVerificationId = (item) => {
    return (
        item?.verificationInfo?.verificationId ||
        item?.verificationId ||
        null
    );
};

const getVerificationReporterName = (item) => {
    const reporter = item?.reporterInfo || {};

    return (
        item?.reporterName ||
        reporter.fullname ||
        reporter.fullName ||
        reporter.name ||
        reporter.businessName ||
        reporter.shipperName ||
        "--"
    );
};

const getVerificationContent = (item) => {
    return (
        item?.verificationInfo?.requestContent ||
        item?.verificationInfo?.content ||
        item?.requestContent ||
        item?.verificationContent ||
        "Không có nội dung yêu cầu."
    );
};

// ==========================================
// COMPONENT CHÍNH
// ==========================================

function ManageOrder() {
    const { id } = useParams();
    const businessId = Number(id);

    // ==========================================
    // TAB VÀ TÌM KIẾM
    // ==========================================

    const [statusFilter, setStatusFilter] = useState("ALL");
    const [keyword, setKeyword] = useState("");
    const [paymentFilter, setPaymentFilter] = useState("ALL");

    // ==========================================
    // STATE ĐƠN HÀNG
    // ==========================================

    const [orders, setOrders] = useState([]);
    const [selectedOrder, setSelectedOrder] = useState(null);

    const [rejectOrderId, setRejectOrderId] = useState(null);
    const [rejectReason, setRejectReason] = useState("");

    const [loading, setLoading] = useState(true);
    const [detailLoading, setDetailLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");

    // ==========================================
    // STATE XÁC MINH
    // ==========================================

    const [verificationRequests, setVerificationRequests] = useState([]);
    const [verificationLoading, setVerificationLoading] = useState(false);
    const [verificationError, setVerificationError] = useState("");

    const [selectedVerification, setSelectedVerification] = useState(null);

    // ==========================================
    // ĐỒNG HỒ
    // ==========================================

    const [currentTime, setCurrentTime] = useState(Date.now());

    useEffect(() => {
        const timer = setInterval(() => {
            setCurrentTime(Date.now());
        }, 1000);

        return () => clearInterval(timer);
    }, []);

    // ==========================================
    // LẤY DANH SÁCH ĐƠN HÀNG
    // ==========================================

    const fetchOrders = useCallback(async () => {
        if (!businessId || Number.isNaN(businessId)) {
            setError("Không tìm thấy mã quán.");
            setLoading(false);
            return;
        }

        try {
            setError("");

            const response = await orderManagementApi.getOrders({
                businessId
            });

            if (!response.data?.success) {
                throw new Error(
                    response.data?.message ||
                    "Không thể lấy danh sách đơn hàng."
                );
            }

            setOrders(response.data.data || []);
        } catch (err) {
            console.error("Lỗi lấy danh sách đơn hàng:", err);

            setError(
                err.response?.data?.message ||
                err.message ||
                "Không thể tải danh sách đơn hàng."
            );
        } finally {
            setLoading(false);
        }
    }, [businessId]);

    // ==========================================
    // LẤY DANH SÁCH YÊU CẦU XÁC MINH
    // ==========================================

    const fetchVerificationRequests = useCallback(async () => {
        if (!businessId || Number.isNaN(businessId)) {
            setVerificationError("Không tìm thấy mã quán.");
            return;
        }

        try {
            setVerificationLoading(true);
            setVerificationError("");

            const response =
                await supportApi.getBusinessVerifications(businessId);

            if (!response.data?.success) {
                throw new Error(
                    response.data?.message ||
                    "Không thể lấy danh sách yêu cầu xác minh."
                );
            }

            setVerificationRequests(
                normalizeVerificationList(response)
            );
        } catch (err) {
            console.error("Lỗi lấy yêu cầu xác minh:", err);

            setVerificationError(
                err.response?.data?.message ||
                err.message ||
                "Không thể tải yêu cầu xác minh."
            );
        } finally {
            setVerificationLoading(false);
        }
    }, [businessId]);

    // ==========================================
    // TẢI DỮ LIỆU KHI MỞ TRANG
    // ==========================================

    useEffect(() => {
        setLoading(true);

        fetchOrders();
        fetchVerificationRequests();
    }, [fetchOrders, fetchVerificationRequests]);

    // ==========================================
    // LÀM MỚI DỮ LIỆU
    // ==========================================

    const refreshAll = async () => {
        await Promise.all([
            fetchOrders(),
            fetchVerificationRequests()
        ]);
    };

    // ==========================================
    // LÀM MỚI CHI TIẾT ĐƠN ĐANG MỞ
    // ==========================================

    const refreshSelectedOrder = useCallback(async (orderId) => {
        if (!orderId) return;

        try {
            const response =
                await orderManagementApi.getOrderDetail(orderId);

            if (!response.data?.success) return;

            setSelectedOrder((currentOrder) => {
                if (
                    Number(currentOrder?.orderId) !== Number(orderId)
                ) {
                    return currentOrder;
                }

                return response.data.data;
            });
        } catch (err) {
            console.error("Lỗi cập nhật chi tiết đơn hàng:", err);
        }
    }, []);

    // ==========================================
    // NHẬN CẬP NHẬT SOCKET
    // ==========================================

    useEffect(() => {
        if (!businessId || Number.isNaN(businessId)) return;

        const handleNewOrderReceived = (event) => {
            const data = event.detail || {};

            if (Number(data.businessId) !== businessId) return;

            fetchOrders();
        };

        const handleOrderDataUpdated = (event) => {
            const data = event.detail || {};

            if (
                data.businessId &&
                Number(data.businessId) !== businessId
            ) {
                return;
            }

            fetchOrders();

            if (data.orderId) {
                refreshSelectedOrder(data.orderId);
            }
        };

        const handleDeliveryUpdated = (event) => {
            const data = event.detail || {};

            if (
                data.businessId &&
                Number(data.businessId) !== businessId
            ) {
                return;
            }

            fetchOrders();

            if (data.orderId) {
                refreshSelectedOrder(data.orderId);
            }
        };

        window.addEventListener(
            "newOrderReceived",
            handleNewOrderReceived
        );

        window.addEventListener(
            "orderDataUpdated",
            handleOrderDataUpdated
        );

        window.addEventListener(
            "deliveryDataUpdated",
            handleDeliveryUpdated
        );

        return () => {
            window.removeEventListener(
                "newOrderReceived",
                handleNewOrderReceived
            );

            window.removeEventListener(
                "orderDataUpdated",
                handleOrderDataUpdated
            );

            window.removeEventListener(
                "deliveryDataUpdated",
                handleDeliveryUpdated
            );
        };
    }, [businessId, fetchOrders, refreshSelectedOrder]);

    // ==========================================
    // LỌC ĐƠN HÀNG
    // ==========================================

    const filteredOrders = useMemo(() => {
        if (statusFilter === "VERIFICATIONS") return [];

        return orders.filter((order) => {
            const search = keyword.trim().toLowerCase();
                if (order.orderStatus === "PENDING_PAYMENT") {
                return false;
            }

            if (order.orderStatus === "PENDING_PAYMENT") {
                return false;
            }

            const matchKeyword =
                !search ||
                String(order.orderCode || "")
                    .toLowerCase()
                    .includes(search) ||
                String(order.receiverName || "")
                    .toLowerCase()
                    .includes(search) ||
                String(order.receiverPhone || "").includes(search);

            const matchStatus =
                statusFilter === "ALL" ||
                order.orderStatus === statusFilter;

            const matchPayment =
                paymentFilter === "ALL" ||
                order.paymentStatus === paymentFilter;

            return matchKeyword && matchStatus && matchPayment;
        });
    }, [orders, keyword, statusFilter, paymentFilter]);

    // ==========================================
    // LỌC YÊU CẦU XÁC MINH
    // ==========================================

    const filteredVerifications = useMemo(() => {
        if (
            statusFilter !== "ALL" &&
            statusFilter !== "VERIFICATIONS"
        ) {
            return [];
        }

        const search = keyword.trim().toLowerCase();

        return verificationRequests.filter((item) => {
            const order = item.order || {};
            const reporterName = getVerificationReporterName(item);
            const content = getVerificationContent(item);

            const matchKeyword =
                !search ||
                String(order.orderCode || item.orderCode || "")
                    .toLowerCase()
                    .includes(search) ||
                String(item.orderId || "").includes(search) ||
                String(reporterName).toLowerCase().includes(search) ||
                String(item.reporterPhone || "")
                    .toLowerCase()
                    .includes(search) ||
                String(content).toLowerCase().includes(search);

            return matchKeyword;
        });
    }, [verificationRequests, keyword, statusFilter]);

    // ==========================================
    // XEM CHI TIẾT ĐƠN HÀNG
    // ==========================================

    const handleViewDetail = async (orderId) => {
        try {
            setDetailLoading(true);
            setSelectedOrder(null);

            const response =
                await orderManagementApi.getOrderDetail(orderId);

            if (!response.data?.success) {
                throw new Error(
                    response.data?.message ||
                    "Không thể lấy chi tiết đơn hàng."
                );
            }

            setSelectedOrder(response.data.data);
        } catch (err) {
            console.error("Lỗi lấy chi tiết đơn hàng:", err);

            alert(
                err.response?.data?.message ||
                err.message ||
                "Không thể tải chi tiết đơn hàng."
            );
        } finally {
            setDetailLoading(false);
        }
    };

    // ==========================================
    // CẬP NHẬT TRẠNG THÁI ĐƠN HÀNG
    // ==========================================

    const handleUpdateOrderStatus = async (
        orderId,
        newStatus,
        description = ""
    ) => {
        try {
            setSubmitting(true);

            const response =
                await orderManagementApi.updateOrderStatus(orderId, {
                    newStatus,
                    description
                });

            if (!response.data?.success) {
                throw new Error(
                    response.data?.message ||
                    "Không thể cập nhật trạng thái đơn hàng."
                );
            }

            await fetchOrders();
            await refreshSelectedOrder(orderId);

            return true;
        } catch (err) {
            console.error("Lỗi cập nhật đơn hàng:", err);

            alert(
                err.response?.data?.message ||
                err.message ||
                "Cập nhật đơn hàng thất bại."
            );

            return false;
        } finally {
            setSubmitting(false);
        }
    };

    // ==========================================
    // CHẤP NHẬN ĐƠN
    // ==========================================

    const handleAcceptOrder = async (order) => {
        if (order.orderStatus !== "PENDING_CONFIRMATION") {
            alert("Đơn hàng không ở trạng thái chờ xác nhận.");
            return;
        }

        const remainingTime = getRemainingTime(
            order.confirmationDeadline,
            Date.now()
        );

        if (remainingTime === null || remainingTime <= 0) {
            alert(
                "Đơn hàng đã hết thời gian chờ xác nhận. " +
                "Vui lòng chờ hệ thống xử lý hủy và hoàn tiền."
            );

            await fetchOrders();
            return;
        }

        if (
            !window.confirm(
                `Bạn có chắc muốn chấp nhận đơn ${order.orderCode}?`
            )
        ) {
            return;
        }

        const success = await handleUpdateOrderStatus(
            order.orderId,
            "PREPARING",
            "Quán chấp nhận đơn hàng và bắt đầu chuẩn bị"
        );

        if (success) {
            alert("Đã chấp nhận đơn hàng.");
        }
    };

    // ==========================================
    // XÁC NHẬN ĐÃ CHUẨN BỊ XONG
    // ==========================================

    const handleMarkOrderReady = async (order) => {
        if (order.orderStatus !== "PREPARING") {
            alert("Đơn hàng không ở trạng thái đang chuẩn bị.");
            return;
        }

        if (
            !window.confirm(
                `Xác nhận đơn ${order.orderCode} đã chuẩn bị xong?`
            )
        ) {
            return;
        }

        try {
            setSubmitting(true);

            const response =
                await orderManagementApi.markOrderReady(order.orderId);

            if (!response.data?.success) {
                throw new Error(
                    response.data?.message ||
                    "Không thể xác nhận chuẩn bị xong."
                );
            }

            await fetchOrders();
            await refreshSelectedOrder(order.orderId);

            alert("Đã xác nhận chuẩn bị xong đơn hàng.");
        } catch (err) {
            console.error("Lỗi xác nhận chuẩn bị xong:", err);

            alert(
                err.response?.data?.message ||
                err.message ||
                "Không thể cập nhật trạng thái đơn hàng."
            );
        } finally {
            setSubmitting(false);
        }
    };

    // ==========================================
    // TỪ CHỐI ĐƠN HÀNG
    // ==========================================

    const openRejectModal = (order) => {
        setRejectOrderId(order.orderId);
        setRejectReason("");
    };

    const handleRejectOrder = async () => {
        const order = orders.find(
            (item) =>
                Number(item.orderId) === Number(rejectOrderId)
        );

        if (!order) return;

        if (order.orderStatus !== "PENDING_CONFIRMATION") {
            alert("Đơn hàng không ở trạng thái chờ xác nhận.");
            return;
        }

        if (!rejectReason.trim()) {
            alert("Vui lòng nhập lý do từ chối đơn hàng.");
            return;
        }

        const remainingTime = getRemainingTime(
            order.confirmationDeadline,
            Date.now()
        );

        if (remainingTime === null || remainingTime <= 0) {
            alert("Đơn hàng đã hết thời gian xác nhận.");
            setRejectOrderId(null);
            await fetchOrders();
            return;
        }

        if (
            !window.confirm(
                "Khách hàng đã thanh toán PayPal. Bạn có chắc muốn " +
                "từ chối đơn hàng này? Đơn sẽ chuyển sang quy trình hoàn tiền."
            )
        ) {
            return;
        }

        const success = await handleUpdateOrderStatus(
            order.orderId,
            "REJECTED",
            rejectReason.trim()
        );

        if (success) {
            setRejectOrderId(null);
            setRejectReason("");

            alert(
                "Đã từ chối đơn hàng. Đơn hàng đang chờ xử lý hoàn tiền."
            );
        }
    };

    // ==========================================
    // MỞ VÀ ĐÓNG SUPPORTFORM
    // ==========================================

    const openVerificationForm = (item) => {
        setSelectedVerification(item);
    };

    const closeVerificationForm = () => {
        setSelectedVerification(null);
    };

    const handleVerificationSuccess = async () => {
        setSelectedVerification(null);
        await fetchVerificationRequests();
    };

    // ==========================================
    // GỬI PHẢN HỒI YÊU CẦU XÁC MINH
    // ==========================================

    const handleSubmitVerification = useCallback(
        async (verificationId, formData) => {
            if (!businessId || Number.isNaN(businessId)) {
                throw new Error("Không tìm thấy mã quán.");
            }

            if (!verificationId) {
                throw new Error("Không tìm thấy mã yêu cầu xác minh.");
            }

            try {
                const response =
                    await supportApi.submitBusinessVerification(
                        businessId,
                        verificationId,
                        formData
                    );

                if (!response.data?.success) {
                    throw new Error(
                        response.data?.message ||
                        "Quán không thể gửi phản hồi xác minh."
                    );
                }

                return response;
            } catch (err) {
                console.error("Lỗi gửi phản hồi xác minh:", err);

                throw new Error(
                    err.response?.data?.message ||
                    err.message ||
                    "Quán không phản hồi được yêu cầu xác minh."
                );
            }
        },
        [businessId]
    );

    // ==========================================
    // CLASS TRẠNG THÁI
    // ==========================================

    const getStatusClass = (status) => {
        const classes = {
            PENDING_PAYMENT: "pending-payment",
            PENDING_CONFIRMATION: "pending-confirmation",
            PREPARING: "preparing",
            READY: "ready",
            COMPLETED: "completed",
            REJECTED: "rejected",
            REFUNDING: "refunding",
            CANCELLED: "cancelled",
            PAYMENT_FAILED: "payment-failed"
        };

        return classes[status] || "";
    };

    const getPaymentClass = (status) => {
        const classes = {
            UNPAID: "unpaid",
            PAID: "paid",
            FAILED: "payment-failed",
            REFUND_PENDING: "refunding",
            REFUNDED: "refunded"
        };

        return classes[status] || "";
    };

    const closeDetail = () => {
        setSelectedOrder(null);
    };

    // ==========================================
    // RENDER DANH SÁCH YÊU CẦU XÁC MINH
    // ==========================================

    const renderVerificationList = () => {
        if (verificationLoading) {
            return (
                <div className="business-order-empty">
                    <p>Đang tải yêu cầu xác minh...</p>
                </div>
            );
        }

        if (verificationError) {
            return (
                <div className="business-order-empty">
                    <FaExclamationCircle />
                    <h3>Không thể tải yêu cầu xác minh</h3>
                    <p>{verificationError}</p>

                    <button
                        type="button"
                        onClick={fetchVerificationRequests}
                    >
                        Thử lại
                    </button>
                </div>
            );
        }

        if (filteredVerifications.length === 0) {
            return (
                <div className="business-order-empty">
                    <FaClipboardCheck />
                    <h3>Không có yêu cầu xác minh</h3>
                    <p>
                        Hiện tại quán không có yêu cầu nào cần phản hồi.
                    </p>
                </div>
            );
        }

        return (
            <div className="business-verification-items">
                {filteredVerifications.map((item) => {
                    const verificationId = getVerificationId(item);
                    const verification = item.verificationInfo || item;
                    const order = item.order || {};

                    return (
                        <div
                            className="business-verification-card"
                            key={verificationId || item.requestId}
                        >
                            <div className="business-verification-card-header">
                                <div>
                                    <h4>
                                        Yêu cầu xác minh #{verificationId || "--"}
                                    </h4>

                                    <span>
                                        Mã đơn:{" "}
                                        {order.orderCode ||
                                            item.orderCode ||
                                            item.orderId ||
                                            "--"}
                                    </span>
                                </div>

                                <span className="business-verification-status">
                                    Đang chờ phản hồi
                                </span>
                            </div>

                            <div className="business-verification-section">
                                <div className="business-verification-info">
                                    <FaUser />
                                    <span>
                                        Người gửi:{" "}
                                        {getVerificationReporterName(item)}
                                    </span>
                                </div>

                                <div className="business-verification-info">
                                    <FaClock />
                                    <span>
                                        Thời gian gửi:{" "}
                                        {formatDate(
                                            verification.createdAt ||
                                            item.createdAt
                                        )}
                                    </span>
                                </div>

                                <div className="business-verification-info">
                                    <FaClipboardList />
                                    <span>
                                        Nội dung cần xác minh:{" "}
                                        {getVerificationContent(item)}
                                    </span>
                                </div>
                            </div>

                            <div className="business-verification-reply">
                                <button
                                    type="button"
                                    disabled={!verificationId}
                                    onClick={() =>
                                        openVerificationForm(item)
                                    }
                                >
                                    <FaEye />
                                    Phản hồi
                                </button>
                            </div>
                        </div>
                    );
                })}
            </div>
        );
    };

    // ==========================================
    // RENDER
    // ==========================================

    return (
        <div className="business-order-page">

            {/* HEADER */}
            <div className="business-order-header">
                <div>
                    <h2>Quản lý đơn hàng</h2>
                </div>

                <button
                    type="button"
                    onClick={refreshAll}
                    disabled={loading || verificationLoading}
                >
                    <FaSync />
                    Làm mới
                </button>
            </div>

            {/* TAB TRẠNG THÁI */}
            <div className="business-order-status-tabs">
                {orderStatusTabs.map((item) => (
                    <button
                        key={item.value}
                        type="button"
                        className={
                            statusFilter === item.value ? "active" : ""
                        }
                        onClick={() => setStatusFilter(item.value)}
                    >
                        {item.label}

                        {item.value === "VERIFICATIONS" &&
                            verificationRequests.length > 0 && (
                                <span className="business-verification-count">
                                    {verificationRequests.length}
                                </span>
                            )}
                    </button>
                ))}
            </div>

            {/* TÌM KIẾM VÀ LỌC */}
            <div className="business-order-filter">
                <div className="business-order-search">
                    <FaSearch />

                    <input
                        type="text"
                        placeholder={
                            statusFilter === "VERIFICATIONS"
                                ? "Tìm mã đơn, người gửi hoặc nội dung xác minh..."
                                : "Tìm mã đơn, tên hoặc số điện thoại..."
                        }
                        value={keyword}
                        onChange={(event) =>
                            setKeyword(event.target.value)
                        }
                    />
                </div>

                {statusFilter !== "VERIFICATIONS" && (
                    <select
                        value={paymentFilter}
                        onChange={(event) =>
                            setPaymentFilter(event.target.value)
                        }
                    >
                        <option value="ALL">Tất cả thanh toán</option>
                        <option value="PAID">Đã thanh toán</option>
                        <option value="REFUND_PENDING">Chờ hoàn tiền</option>
                        <option value="REFUNDED">Đã hoàn tiền</option>
                    </select>
                )}
            </div>

            {/* DANH SÁCH XÁC MINH */}
            {statusFilter === "VERIFICATIONS" && (
                <div className="business-verification-list">
                    <div className="business-order-list-heading">
                        <div>
                            <h3>Yêu cầu xác minh</h3>
                            <p>
                                Các yêu cầu đang chờ quán cung cấp thông tin
                                xác minh.
                            </p>
                        </div>

                        <div>
                            <span>
                                {filteredVerifications.length} yêu cầu
                            </span>

                            <button
                                type="button"
                                onClick={fetchVerificationRequests}
                                disabled={verificationLoading}
                            >
                                {verificationLoading
                                    ? "Đang tải..."
                                    : "Làm mới"}
                            </button>
                        </div>
                    </div>

                    {renderVerificationList()}
                </div>
            )}

            {/* DANH SÁCH ĐƠN HÀNG */}
            {statusFilter !== "VERIFICATIONS" && (
                <div className="business-order-list">
                    <div className="business-order-list-heading">
                        <h3>Danh sách đơn hàng</h3>
                        <span>{filteredOrders.length} đơn hàng</span>
                    </div>

                    {loading ? (
                        <div className="business-order-empty">
                            <p>Đang tải danh sách đơn hàng...</p>
                        </div>
                    ) : error ? (
                        <div className="business-order-empty">
                            <h3>Không thể tải đơn hàng</h3>
                            <p>{error}</p>

                            <button
                                type="button"
                                onClick={fetchOrders}
                            >
                                Thử lại
                            </button>
                        </div>
                    ) : filteredOrders.length === 0 ? (
                        <div className="business-order-empty">
                            <FaClipboardList />
                            <h3>Không tìm thấy đơn hàng</h3>
                            <p>
                                Thử thay đổi từ khóa hoặc bộ lọc của bạn.
                            </p>
                        </div>
                    ) : (
                        <div className="business-order-table-wrapper">
                            <table className="business-order-table">
                                <thead>
                                    <tr>
                                        <th>Mã đơn hàng</th>
                                        <th>Người nhận</th>
                                        <th>Số món</th>
                                        <th>Tổng tiền</th>
                                        <th>Thanh toán</th>
                                        <th>Trạng thái đơn</th>
                                        <th>Thời gian</th>
                                        <th>Thao tác</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {filteredOrders.map((order) => {
                                        const remainingTime = getRemainingTime(
                                            order.confirmationDeadline,
                                            currentTime
                                        );

                                        return (
                                            <tr key={order.orderId}>
                                                <td>
                                                    <strong className="business-order-code">
                                                        {order.orderCode}
                                                    </strong>
                                                </td>

                                                <td>
                                                    <div className="business-order-customer">
                                                        <strong>
                                                            {order.receiverName || "--"}
                                                        </strong>

                                                        <span>
                                                            {order.receiverPhone || "--"}
                                                        </span>
                                                    </div>
                                                </td>

                                                <td>
                                                    {order.totalItems || 0} món
                                                </td>

                                                <td>
                                                    <strong className="business-order-price">
                                                        {formatMoney(order.totalAmount)}
                                                    </strong>
                                                </td>

                                                <td>
                                                    <span
                                                        className={`business-order-badge ${getPaymentClass(order.paymentStatus)}`}
                                                    >
                                                        {paymentStatusLabels[order.paymentStatus] ||
                                                            order.paymentStatus}
                                                    </span>
                                                </td>

                                                <td>
                                                    <div className="business-order-status-cell">
                                                        <span
                                                            className={`business-order-badge ${getStatusClass(order.orderStatus)}`}
                                                        >
                                                            {orderStatusLabels[order.orderStatus] ||
                                                                order.orderStatus}
                                                        </span>

                                                        {order.orderStatus === "PENDING_CONFIRMATION" && (
                                                            <OrderCountdown
                                                                confirmationDeadline={order.confirmationDeadline}
                                                                currentTime={currentTime}
                                                            />
                                                        )}
                                                    </div>
                                                </td>

                                                <td>
                                                    {formatDate(order.createdAt)}
                                                </td>

                                                <td>
                                                    <div className="business-order-actions">
                                                        <button
                                                            className="business-order-view-btn"
                                                            title="Xem chi tiết"
                                                            onClick={() =>
                                                                handleViewDetail(order.orderId)
                                                            }
                                                        >
                                                            <FaEye />
                                                        </button>

                                                        {order.orderStatus === "PENDING_CONFIRMATION" && (
                                                            <>
                                                                <button
                                                                    className="business-order-accept-btn"
                                                                    title="Chấp nhận đơn"
                                                                    disabled={
                                                                        submitting ||
                                                                        remainingTime === null ||
                                                                        remainingTime <= 0
                                                                    }
                                                                    onClick={() =>
                                                                        handleAcceptOrder(order)
                                                                    }
                                                                >
                                                                    <FaCheck />
                                                                </button>

                                                                <button
                                                                    className="business-order-reject-btn"
                                                                    title="Từ chối đơn"
                                                                    disabled={
                                                                        submitting ||
                                                                        remainingTime === null ||
                                                                        remainingTime <= 0
                                                                    }
                                                                    onClick={() =>
                                                                        openRejectModal(order)
                                                                    }
                                                                >
                                                                    <FaTimes />
                                                                </button>
                                                            </>
                                                        )}

                                                        {order.orderStatus === "PREPARING" && (
                                                            <button
                                                                className="business-order-ready-btn"
                                                                title="Xác nhận đã chuẩn bị xong"
                                                                disabled={submitting}
                                                                onClick={() =>
                                                                    handleMarkOrderReady(order)
                                                                }
                                                            >
                                                                <FaUtensils />
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}

            {/* ĐANG TẢI CHI TIẾT ĐƠN */}
            {detailLoading && (
                <div className="business-order-overlay">
                    <div className="business-order-modal">
                        <div className="business-order-modal-body">
                            Đang tải chi tiết đơn hàng...
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL CHI TIẾT ĐƠN HÀNG */}
            {selectedOrder && (
                <div
                    className="business-order-overlay"
                    onClick={closeDetail}
                >
                    <div
                        className="business-order-modal"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="business-order-modal-header">
                            <div>
                                <h3>Chi tiết đơn hàng</h3>
                                <span>{selectedOrder.orderCode}</span>
                            </div>

                            <button
                                type="button"
                                onClick={closeDetail}
                            >
                                <FaTimes />
                            </button>
                        </div>

                        <div className="business-order-modal-body">

                            {/* TRẠNG THÁI */}
                            <div className="business-order-detail-status">
                                <div>
                                    <span>Trạng thái đơn hàng</span>

                                    <strong
                                        className={`business-order-badge ${getStatusClass(selectedOrder.orderStatus)}`}
                                    >
                                        {orderStatusLabels[selectedOrder.orderStatus] ||
                                            selectedOrder.orderStatus}
                                    </strong>

                                    {selectedOrder.orderStatus === "PENDING_CONFIRMATION" && (
                                        <OrderCountdown
                                            confirmationDeadline={selectedOrder.confirmationDeadline}
                                            currentTime={currentTime}
                                        />
                                    )}
                                </div>

                                <div>
                                    <span>Trạng thái thanh toán</span>

                                    <strong
                                        className={`business-order-badge ${getPaymentClass(selectedOrder.paymentStatus)}`}
                                    >
                                        {paymentStatusLabels[selectedOrder.paymentStatus] ||
                                            selectedOrder.paymentStatus}
                                    </strong>
                                </div>
                            </div>

                            {/* NGƯỜI NHẬN */}
                            <div className="business-order-detail-section">
                                <h4>Thông tin người nhận</h4>

                                <div className="business-order-info-row">
                                    <FaUser />
                                    <span>
                                        {selectedOrder.receiverName || "--"}
                                    </span>
                                </div>

                                <div className="business-order-info-row">
                                    <FaPhone />
                                    <span>
                                        {selectedOrder.receiverPhone || "--"}
                                    </span>
                                </div>

                                <div className="business-order-info-row">
                                    <FaMapMarkerAlt />
                                    <span>
                                        {selectedOrder.deliveryAddress || "--"}
                                    </span>
                                </div>

                                {selectedOrder.deliveryNote && (
                                    <p className="business-order-note">
                                        Ghi chú giao hàng:{" "}
                                        {selectedOrder.deliveryNote}
                                    </p>
                                )}
                            </div>

                            {/* MÓN ĐÃ ĐẶT */}
                            <div className="business-order-detail-section">
                                <h4>
                                    <FaUtensils /> Món đã đặt
                                </h4>

                                <div className="business-order-item-list">
                                    {(selectedOrder.items || []).map((item, index) => (
                                        <div
                                            className="business-order-item"
                                            key={item.orderItemId || index}
                                        >
                                            <div>
                                                <strong>{item.dishName}</strong>

                                                {item.sizeName && (
                                                    <span>
                                                        Kích cỡ: {item.sizeName}
                                                    </span>
                                                )}

                                                {item.note && (
                                                    <small>
                                                        Ghi chú: {item.note}
                                                    </small>
                                                )}

                                                <span>
                                                    {formatMoney(item.price)} x{" "}
                                                    {item.quantity}
                                                </span>
                                            </div>

                                            <strong>
                                                {formatMoney(item.totalPrice)}
                                            </strong>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* THANH TOÁN */}
                            <div className="business-order-detail-section">
                                <h4>Thanh toán</h4>

                                <div className="business-order-money-row">
                                    <span>Tạm tính</span>
                                    <span>
                                        {formatMoney(selectedOrder.subtotal)}
                                    </span>
                                </div>

                                <div className="business-order-money-row">
                                    <span>Phí giao hàng</span>
                                    <span>
                                        {formatMoney(selectedOrder.deliveryFee)}
                                    </span>
                                </div>

                                <div className="business-order-money-row">
                                    <span>Giảm giá</span>
                                    <span>
                                        - {formatMoney(selectedOrder.discountAmount)}
                                    </span>
                                </div>

                                <div className="business-order-money-row total">
                                    <strong>Tổng cộng</strong>
                                    <strong>
                                        {formatMoney(selectedOrder.totalAmount)}
                                    </strong>
                                </div>
                            </div>

                            {/* GIAO HÀNG */}
                            <div className="business-order-detail-section">
                                <h4>
                                    <FaTruck /> Thông tin giao hàng
                                </h4>

                                <div className="business-order-money-row">
                                    <span>Trạng thái giao hàng</span>
                                    <strong>
                                        {deliveryStatusLabels[selectedOrder.deliveryStatus] ||
                                            selectedOrder.deliveryStatus ||
                                            "--"}
                                    </strong>
                                </div>

                                <div className="business-order-money-row">
                                    <span>Mã shipper</span>
                                    <strong>
                                        {selectedOrder.shipperId || "Chưa có"}
                                    </strong>
                                </div>
                            </div>

                            {/* GHI CHÚ */}
                            {selectedOrder.note && (
                                <div className="business-order-detail-section">
                                    <h4>Ghi chú đơn hàng</h4>
                                    <p className="business-order-note">
                                        {selectedOrder.note}
                                    </p>
                                </div>
                            )}

                            {/* LỊCH SỬ */}
                            <div className="business-order-detail-section">
                                <h4>Lịch sử xử lý</h4>

                                {(() => {
                                    const history = getCombinedHistory(selectedOrder);

                                    return history.length > 0 ? (
                                        <div className="business-order-history">
                                            {history.map((item, index) => (
                                                <div
                                                    className={`business-order-history-item ${
                                                        item.historyType === "DELIVERY"
                                                            ? "delivery-history-item"
                                                            : "order-history-item"
                                                    }`}
                                                    key={
                                                        item.historyType +
                                                        "-" +
                                                        (item.historyId ||
                                                            item.deliveryHistoryId ||
                                                            index)
                                                    }
                                                >
                                                    <strong>
                                                        {item.historyType === "DELIVERY" && (
                                                            <FaTruck />
                                                        )}

                                                        {getHistoryLabel({
                                                            newStatus: item.historyStatus
                                                        })}
                                                    </strong>

                                                    {item.historyDescription && (
                                                        <span>
                                                            {item.historyDescription}
                                                        </span>
                                                    )}

                                                    {item.shipperId && (
                                                        <small>
                                                            Shipper: {item.shipperId}
                                                        </small>
                                                    )}

                                                    <small>
                                                        {formatDate(item.createdAt)}
                                                    </small>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="business-order-muted">
                                            Chưa có lịch sử xử lý.
                                        </p>
                                    );
                                })()}
                            </div>
                        </div>

                        {/* FOOTER */}
                        <div className="business-order-modal-footer">
                            {selectedOrder.orderStatus === "PENDING_CONFIRMATION" && (
                                <>
                                    <button
                                        className="business-order-modal-reject"
                                        disabled={
                                            submitting ||
                                            getRemainingTime(
                                                selectedOrder.confirmationDeadline,
                                                currentTime
                                            ) === null ||
                                            getRemainingTime(
                                                selectedOrder.confirmationDeadline,
                                                currentTime
                                            ) <= 0
                                        }
                                        onClick={() => {
                                            openRejectModal(selectedOrder);
                                            setSelectedOrder(null);
                                        }}
                                    >
                                        Từ chối đơn
                                    </button>

                                    <button
                                        className="business-order-modal-accept"
                                        disabled={
                                            submitting ||
                                            getRemainingTime(
                                                selectedOrder.confirmationDeadline,
                                                currentTime
                                            ) === null ||
                                            getRemainingTime(
                                                selectedOrder.confirmationDeadline,
                                                currentTime
                                            ) <= 0
                                        }
                                        onClick={() =>
                                            handleAcceptOrder(selectedOrder)
                                        }
                                    >
                                        <FaCheck /> Chấp nhận đơn
                                    </button>
                                </>
                            )}

                            {selectedOrder.orderStatus === "PREPARING" && (
                                <button
                                    className="business-order-modal-accept"
                                    disabled={submitting}
                                    onClick={() =>
                                        handleMarkOrderReady(selectedOrder)
                                    }
                                >
                                    <FaUtensils /> Đã chuẩn bị xong
                                </button>
                            )}

                            <button
                                className="business-order-modal-close"
                                onClick={closeDetail}
                            >
                                Đóng
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ==========================================
                SUPPORT FORM - PHẢN HỒI XÁC MINH
            ========================================== */}

            {selectedVerification && (
                <SupportForm
                    mode="VERIFICATION"
                    businessId={businessId}
                    orderId={
                        selectedVerification.order?.orderId ||
                        selectedVerification.orderId
                    }
                    verificationId={getVerificationId(selectedVerification)}
                    verification={selectedVerification}
                    onSubmitVerification={handleSubmitVerification}
                    onClose={closeVerificationForm}
                    onSuccess={handleVerificationSuccess}
                />
            )}

            {/* ==========================================
                MODAL NHẬP LÝ DO TỪ CHỐI
            ========================================== */}

            {rejectOrderId !== null && (
                <div
                    className="business-order-overlay"
                    onClick={() => {
                        if (!submitting) {
                            setRejectOrderId(null);
                        }
                    }}
                >
                    <div
                        className="business-order-reject-modal"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="business-order-modal-header">
                            <h3>Từ chối đơn hàng</h3>

                            <button
                                type="button"
                                disabled={submitting}
                                onClick={() => setRejectOrderId(null)}
                            >
                                <FaTimes />
                            </button>
                        </div>

                        <div className="business-order-reject-body">
                            <p>
                                Vui lòng nhập lý do từ chối đơn hàng.
                            </p>

                            <textarea
                                rows="4"
                                placeholder="Nhập lý do từ chối..."
                                value={rejectReason}
                                disabled={submitting}
                                onChange={(event) =>
                                    setRejectReason(event.target.value)
                                }
                            />

                            {orders.find(
                                (order) =>
                                    Number(order.orderId) === Number(rejectOrderId)
                            )?.paymentStatus === "PAID" && (
                                <div className="business-order-refund-warning">
                                    Khách hàng đã thanh toán PayPal. Khi từ chối,
                                    đơn hàng sẽ chuyển sang quy trình hoàn tiền.
                                </div>
                            )}
                        </div>

                        <div className="business-order-modal-footer">
                            <button
                                className="business-order-modal-close"
                                disabled={submitting}
                                onClick={() => setRejectOrderId(null)}
                            >
                                Hủy
                            </button>

                            <button
                                className="business-order-modal-reject"
                                disabled={submitting}
                                onClick={handleRejectOrder}
                            >
                                {submitting
                                    ? "Đang xử lý..."
                                    : "Xác nhận từ chối"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default ManageOrder;
