
import { useCallback, useEffect, useState } from "react";
import orderApi from "../../../api/orderApi";
import bookingApi from "../../../api/bookingApi";
import supportApi from "../../../api/supportApi";
import SupportForm from "../../../components/support/SupportForm";
import "./myOrder.css";

// =====================================================
// HÀM LẤY DỮ LIỆU TỪ RESPONSE
// =====================================================

const getListData = (response, key) => {
    const data = response?.data;

    const result =
        data?.[key] ||
        data?.data?.[key] ||
        data?.data ||
        data;

    return Array.isArray(result) ? result : [];
};

const getDetailData = (response, key) => {
    const data = response?.data;

    return (
        data?.[key] ||
        data?.data?.[key] ||
        data?.data ||
        data
    );
};

// =====================================================
// COMPONENT
// =====================================================

function MyOrder() {
    // =====================================================
    // STATE
    // =====================================================

    const [activeTab, setActiveTab] = useState("order");

    const [activeOrderFilter, setActiveOrderFilter] = useState("ALL");
    const [activeBookingFilter, setActiveBookingFilter] = useState("ALL");

    const [orders, setOrders] = useState([]);
    const [bookings, setBookings] = useState([]);
    const [verifications, setVerifications] = useState([]);

    const [selectedOrder, setSelectedOrder] = useState(null);
    const [selectedBooking, setSelectedBooking] = useState(null);
    const [selectedVerification, setSelectedVerification] = useState(null);

    const [loading, setLoading] = useState(true);
    const [detailLoading, setDetailLoading] = useState(false);

    const [search, setSearch] = useState("");

    const [showSupportForm, setShowSupportForm] = useState(false);
    const [supportFormMode, setSupportFormMode] = useState("REPORT");

    // =====================================================
    // CHUẨN HÓA TRẠNG THÁI
    // =====================================================

    const normalizeStatus = (status) => {
        return String(status || "")
            .trim()
            .toUpperCase();
    };

    // =====================================================
    // LẤY TRẠNG THÁI GIAO HÀNG
    // =====================================================

    const getDeliveryStatusValue = (order) => {
        return normalizeStatus(
            order?.deliveryStatus ||
            order?.delivery?.deliveryStatus ||
            order?.OrderDelivery?.deliveryStatus ||
            order?.orderDelivery?.deliveryStatus
        );
    };

    // =====================================================
    // LẤY TRẠNG THÁI HIỂN THỊ CỦA ĐƠN HÀNG
    // =====================================================

    const getOrderStatusValue = (order) => {
        const orderStatus = normalizeStatus(
            order?.orderStatus
        );

        const deliveryStatus = getDeliveryStatusValue(order);

        const deliveryStatusMap = {
            ASSIGNED: "ASSIGNED",
            PICKED_UP: "PICKED_UP",
            DELIVERING: "DELIVERING",
            DELIVERED: "DELIVERED",
            FAILED: "DELIVERY_FAILED",

            // Đơn được chuyển sang chờ giao sau
            WAITING_LATER: "WAITING_LATER",

            WAITING: "WAITING_FOR_SHIPPER",
            WAITING_FOR_SHIPPER: "WAITING_FOR_SHIPPER",
            WAITING_SHIPPER: "WAITING_FOR_SHIPPER"
        };

        if (deliveryStatusMap[deliveryStatus]) {
            return deliveryStatusMap[deliveryStatus];
        }

        if (deliveryStatus === "COMPLETED") {
            return "COMPLETED";
        }

        return orderStatus;
    };

    // =====================================================
    // TÊN TRẠNG THÁI ĐƠN HÀNG
    // =====================================================

    const getOrderStatus = (status) => {
        const statuses = {
            PENDING_CONFIRMATION: "Chờ quán xác nhận",
            PREPARING: "Quán đang chuẩn bị",

            READY: "Đang tìm shipper",
            WAITING_FOR_SHIPPER: "Đang tìm shipper",
            WAITING_SHIPPER: "Đang tìm shipper",

            ASSIGNED: "Đã tìm thấy shipper",
            PICKED_UP: "Shipper đã nhận hàng",
            DELIVERING: "Shipper đang giao hàng",

            WAITING_LATER: "Chờ giao sau",

            DELIVERED: "Đã giao hàng",
            COMPLETED: "Hoàn thành",

            DELIVERY_FAILED: "Đơn giao hàng gặp sự cố",
            FAILED: "Đơn giao hàng gặp sự cố",

            REJECTED: "Quán đã từ chối",
            CANCELLED: "Đã hủy",
            REFUNDED: "Đã hoàn tiền do sự cố"
        };

        return statuses[normalizeStatus(status)] ||
            status ||
            "Không xác định";
    };

    // =====================================================
    // LẤY DANH SÁCH ĐƠN HÀNG
    // =====================================================

    const fetchOrders = useCallback(async () => {
        try {
            const response = await orderApi.getMyOrders();
            const result = getListData(response, "orders");

            setOrders(result);
            return result;
        } catch (error) {
            console.error("Lỗi lấy danh sách đơn hàng:", error);
            throw error;
        }
    }, []);

    // =====================================================
    // LẤY DANH SÁCH BOOKING
    // =====================================================

    const fetchBookings = useCallback(async () => {
        try {
            const response = await bookingApi.getMyBookings();
            const result = getListData(response, "bookings");

            setBookings(result);
            return result;
        } catch (error) {
            console.error("Lỗi lấy danh sách booking:", error);
            throw error;
        }
    }, []);

    // =====================================================
    // LẤY DANH SÁCH YÊU CẦU XÁC MINH
    // =====================================================

    const fetchVerifications = useCallback(async () => {
        try {
            const response = await supportApi.getMyVerifications();

            const result = getListData(
                response,
                "verifications"
            );

            setVerifications(result);
            return result;
        } catch (error) {
            console.error("Lỗi lấy yêu cầu xác minh:", error);
            throw error;
        }
    }, []);

    // =====================================================
    // LÀM MỚI TOÀN BỘ DỮ LIỆU
    // =====================================================

    const fetchAllData = useCallback(async () => {
        try {
            setLoading(true);

            await Promise.allSettled([
                fetchOrders(),
                fetchBookings(),
                fetchVerifications()
            ]);
        } finally {
            setLoading(false);
        }
    }, [
        fetchOrders,
        fetchBookings,
        fetchVerifications
    ]);

    // =====================================================
    // TẢI LẠI CHI TIẾT ĐƠN HÀNG ĐANG MỞ
    // =====================================================

    const refreshSelectedOrder = useCallback(async (orderId) => {
        if (orderId === null || orderId === undefined) {
            return;
        }

        try {
            const response = await orderApi.getOrderDetail(orderId);
            const result = getDetailData(response, "order");

            if (!result) return;

            setSelectedOrder((current) => {
                if (
                    current &&
                    String(current.orderId) === String(orderId)
                ) {
                    return result;
                }

                return current;
            });
        } catch (error) {
            console.error("Lỗi cập nhật chi tiết đơn hàng:", error);
        }
    }, []);

    // =====================================================
    // TẢI LẠI CHI TIẾT BOOKING ĐANG MỞ
    // =====================================================

    const refreshSelectedBooking = useCallback(async (bookingId) => {
        if (bookingId === null || bookingId === undefined) {
            return;
        }

        try {
            const response = await bookingApi.getMyBookingDetail(
                bookingId
            );

            const result = getDetailData(response, "booking");

            if (!result) return;

            setSelectedBooking((current) => {
                if (
                    current &&
                    String(current.bookingId) === String(bookingId)
                ) {
                    return result;
                }

                return current;
            });
        } catch (error) {
            console.error("Lỗi cập nhật chi tiết booking:", error);
        }
    }, []);

    // =====================================================
    // TẢI DỮ LIỆU LẦN ĐẦU
    // =====================================================

    useEffect(() => {
        fetchAllData();
    }, [fetchAllData]);

    // =====================================================
    // CẬP NHẬT REALTIME TỪ SOCKETLISTENER
    // =====================================================

    useEffect(() => {
        const handleOrderDataUpdated = async (event) => {
            const data = event.detail || {};
            const orderId = data.orderId;

            await fetchOrders();

            if (orderId !== undefined && orderId !== null) {
                await refreshSelectedOrder(orderId);
            }
        };

        const handleDeliveryDataUpdated = async (event) => {
            const data = event.detail || {};
            const orderId = data.orderId;

            await fetchOrders();

            if (orderId !== undefined && orderId !== null) {
                await refreshSelectedOrder(orderId);
            }
        };

        const handleBookingDataUpdated = async (event) => {
            const data = event.detail || {};
            const bookingId = data.bookingId;

            await fetchBookings();

            if (bookingId !== undefined && bookingId !== null) {
                await refreshSelectedBooking(bookingId);
            }
        };

        const handleVerificationDataUpdated = async () => {
            await fetchVerifications();
        };

        window.addEventListener(
            "orderDataUpdated",
            handleOrderDataUpdated
        );

        window.addEventListener(
            "deliveryDataUpdated",
            handleDeliveryDataUpdated
        );

        window.addEventListener(
            "bookingDataUpdated",
            handleBookingDataUpdated
        );

        window.addEventListener(
            "verificationDataUpdated",
            handleVerificationDataUpdated
        );

        return () => {
            window.removeEventListener(
                "orderDataUpdated",
                handleOrderDataUpdated
            );

            window.removeEventListener(
                "deliveryDataUpdated",
                handleDeliveryDataUpdated
            );

            window.removeEventListener(
                "bookingDataUpdated",
                handleBookingDataUpdated
            );

            window.removeEventListener(
                "verificationDataUpdated",
                handleVerificationDataUpdated
            );
        };
    }, [
        fetchOrders,
        fetchBookings,
        fetchVerifications,
        refreshSelectedOrder,
        refreshSelectedBooking
    ]);

    // =====================================================
    // TÊN TRẠNG THÁI BOOKING
    // =====================================================

    const getBookingStatusValue = (booking) => {
        return normalizeStatus(
            booking.bookingStatus ||
            booking.status
        );
    };

    const getBookingStatus = (status) => {
        const statuses = {
            PENDING_CONFIRMATION: "Chờ quán xác nhận",
            PENDING: "Chờ quán xác nhận",
            CONFIRMED: "Đã xác nhận",
            REJECTED: "Quán từ chối",
            CANCELLED: "Đã hủy",
        };

        return statuses[normalizeStatus(status)] ||
            status ||
            "Không xác định";
    };

    // =====================================================
    // TRẠNG THÁI THANH TOÁN
    // =====================================================

    const getPaymentStatus = (status) => {
        const statuses = {
            CREATED: "Đã tạo thanh toán",
            CAPTURING: "Đang xác nhận thanh toán",
            UNPAID: "Chưa thanh toán",
            PAID: "Đã thanh toán",
            COMPLETED: "Đã thanh toán",
            FAILED: "Thanh toán thất bại",
            PAYMENT_FAILED: "Thanh toán thất bại",
            REFUND_PENDING: "Đang chờ hoàn tiền",
            REFUNDING: "Đang hoàn tiền",
            REFUNDED: "Đã hoàn tiền",
            REFUND_FAILED: "Hoàn tiền thất bại",
            NOT_REQUIRED: "Không cần hoàn tiền"
        };

        return statuses[normalizeStatus(status)] ||
            status ||
            "Không xác định";
    };

    // =====================================================
    // TRẠNG THÁI YÊU CẦU XÁC MINH
    // =====================================================

    const getVerificationStatus = (status) => {
        const statuses = {
            PENDING: "Chờ phản hồi",
            SUBMITTED: "Đã gửi phản hồi",
            CANCELLED: "Đã hủy"
        };

        return statuses[normalizeStatus(status)] ||
            status ||
            "Không xác định";
    };

    // =====================================================
    // KIỂM TRA CÓ THỂ BÁO CÁO SỰ CỐ
    // =====================================================

    const canReportIssue = (order) => {
        const status = getOrderStatusValue(order);

        return [
            "READY",
            "WAITING_FOR_SHIPPER",
            "WAITING_SHIPPER",
            "ASSIGNED",
            "PICKED_UP",
            "DELIVERING",
            "WAITING_LATER"
        ].includes(status);
    };

    // =====================================================
    // KIỂM TRA CÓ THỂ HỦY ĐƠN HÀNG
    // =====================================================

    const canCancelOrder = (order) => {
        const status = normalizeStatus(order?.orderStatus);

        return [
            "PENDING_CONFIRMATION",
            "PENDING_PAYMENT"
        ].includes(status);
    };

    // =====================================================
    // KIỂM TRA CÓ THỂ HỦY BOOKING
    // =====================================================

    const canCancelBooking = (booking) => {
        const status = getBookingStatusValue(booking);

        return [
            "PENDING_CONFIRMATION",
            "PENDING"
        ].includes(status);
    };

    // =====================================================
    // ĐỊNH DẠNG TIỀN
    // =====================================================

    const formatMoney = (amount) => {
        return Number(amount || 0).toLocaleString("vi-VN") + "đ";
    };

    // =====================================================
    // LẤY VÀ HIỂN THỊ TIỀN CỌC BOOKING
    // =====================================================

    const formatBookingDeposit = (booking) => {
        if (!booking) {
            return "Chưa có thông tin tiền cọc";
        }

        const amount =
            booking.depositOriginalAmount ??
            booking.originalAmount ??
            booking.depositAmount ??
            null;

        const currency =
            booking.depositOriginalCurrency ||
            booking.originalCurrency ||
            booking.depositCurrency ||
            null;

        if (amount === null || amount === undefined || !currency) {
            return "Chưa có thông tin tiền cọc";
        }

        return `${Number(amount).toLocaleString("vi-VN")} ${currency}`;
    };

    // =====================================================
    // ĐỊNH DẠNG NGÀY GIỜ
    // =====================================================

    const formatDate = (date) => {
        if (!date) return "Chưa có";

        const value = new Date(date);

        if (Number.isNaN(value.getTime())) {
            return date;
        }

        return value.toLocaleString("vi-VN");
    };

    // =====================================================
    // LẤY TÊN QUÁN
    // =====================================================

    const getBusinessName = (item) => {
        return item.businessName || "Quán";
    };

    // =====================================================
    // MÃ BOOKING
    // =====================================================

    const getBookingCode = (booking) => {
        return (
            booking.bookingCode ||
            booking.bookingId ||
            "Chưa có"
        );
    };

    // =====================================================
    // MỞ FORM BÁO CÁO SỰ CỐ
    // =====================================================

    const handleOpenReportForm = () => {
        setSupportFormMode("REPORT");
        setSelectedVerification(null);
        setShowSupportForm(true);
    };

    // =====================================================
    // MỞ FORM PHẢN HỒI XÁC MINH
    // =====================================================

    const handleOpenVerificationForm = (verification) => {
        setSupportFormMode("VERIFICATION");
        setSelectedVerification(verification);
        setShowSupportForm(true);
    };

    // =====================================================
    // XEM CHI TIẾT ĐƠN HÀNG
    // =====================================================

    const handleViewOrderDetail = async (orderId) => {
        try {
            setDetailLoading(true);
            setSelectedOrder(null);
            setSelectedBooking(null);
            setShowSupportForm(false);

            const response = await orderApi.getOrderDetail(orderId);
            const result = getDetailData(response, "order");

            setSelectedOrder(result);
        } catch (error) {
            console.error("Lỗi lấy chi tiết đơn hàng:", error);

            alert(
                error.response?.data?.message ||
                "Không thể tải chi tiết đơn hàng"
            );
        } finally {
            setDetailLoading(false);
        }
    };

    // =====================================================
    // XEM CHI TIẾT BOOKING
    // =====================================================

    const handleViewBookingDetail = async (bookingId) => {
        try {
            setDetailLoading(true);
            setSelectedOrder(null);
            setSelectedBooking(null);
            setShowSupportForm(false);

            const response = await bookingApi.getMyBookingDetail(
                bookingId
            );

            const result = getDetailData(response, "booking");

            setSelectedBooking(result);
        } catch (error) {
            console.error("Lỗi lấy chi tiết booking:", error);

            alert(
                error.response?.data?.message ||
                "Không thể tải chi tiết đặt chỗ"
            );
        } finally {
            setDetailLoading(false);
        }
    };

    // =====================================================
    // HỦY ĐƠN HÀNG
    // =====================================================

    const handleCancelOrder = async (order) => {
        const orderId = order.orderId;

        const reason = window.prompt(
            "Vui lòng nhập lý do hủy đơn hàng:"
        );

        if (reason === null) return;

        if (!reason.trim()) {
            alert("Vui lòng nhập lý do hủy đơn hàng");
            return;
        }

        if (!window.confirm("Bạn có chắc chắn muốn hủy đơn hàng này?")) {
            return;
        }

        try {
            await orderApi.cancelOrder(orderId, reason.trim());

            alert("Đã gửi yêu cầu hủy đơn hàng");

            if (
                selectedOrder &&
                String(selectedOrder.orderId) === String(orderId)
            ) {
                setSelectedOrder(null);
            }

            await fetchOrders();
        } catch (error) {
            console.error("Lỗi hủy đơn hàng:", error);

            alert(
                error.response?.data?.message ||
                "Không thể hủy đơn hàng"
            );
        }
    };

    // =====================================================
    // HỦY BOOKING
    // =====================================================

    const handleCancelBooking = async (booking) => {
        const bookingId = booking.bookingId;

        if (!window.confirm("Bạn có chắc chắn muốn hủy lượt đặt chỗ này?")) {
            return;
        }

        try {
            await bookingApi.cancelBooking(bookingId);

            alert("Đã gửi yêu cầu hủy đặt chỗ");

            if (
                selectedBooking &&
                String(selectedBooking.bookingId) === String(bookingId)
            ) {
                setSelectedBooking(null);
            }

            await fetchBookings();
        } catch (error) {
            console.error("Lỗi hủy booking:", error);

            alert(
                error.response?.data?.message ||
                "Không thể hủy đặt chỗ"
            );
        }
    };

    // =====================================================
    // BỘ LỌC ĐƠN HÀNG
    // =====================================================

    const orderFilters = [
        { value: "ALL", label: "Tất cả" },
        { value: "PENDING_CONFIRMATION", label: "Chờ quán xác nhận" },
        { value: "PREPARING", label: "Đang chuẩn bị" },
        { value: "READY", label: "Đang tìm shipper" },
        { value: "ASSIGNED", label: "Đã tìm thấy shipper" },
        { value: "PICKED_UP", label: "Shipper đã nhận hàng" },
        { value: "DELIVERING", label: "Đang giao hàng" },
        { value: "WAITING_LATER", label: "Chờ giao sau" },
        { value: "DELIVERED", label: "Đã giao hàng" },
        { value: "COMPLETED", label: "Hoàn thành" },
        { value: "DELIVERY_FAILED", label: "Gặp sự cố" },
        { value: "REJECTED", label: "Quán từ chối" },
        { value: "CANCELLED", label: "Đã hủy" },
    ];

    // =====================================================
    // BỘ LỌC BOOKING
    // =====================================================

    const bookingFilters = [
        { value: "ALL", label: "Tất cả" },
        { value: "PENDING_CONFIRMATION", label: "Chờ quán xác nhận" },
        { value: "CONFIRMED", label: "Đã xác nhận" },
        { value: "REJECTED", label: "Quán từ chối" },
        { value: "CANCELLED", label: "Đã hủy" },
    ];

    // =====================================================
    // LỌC ĐƠN HÀNG
    // =====================================================

    const filteredOrders = orders.filter((order) => {
        const status = getOrderStatusValue(order);
        const keyword = search.trim().toLowerCase();

        const matchStatus =
            activeOrderFilter === "ALL" ||
            status === activeOrderFilter ||
            (
                activeOrderFilter === "READY" &&
                [
                    "WAITING_FOR_SHIPPER",
                    "WAITING_SHIPPER"
                ].includes(status)
            );

        const matchSearch =
            String(order.orderCode || order.orderId || "")
                .toLowerCase()
                .includes(keyword) ||
            getBusinessName(order)
                .toLowerCase()
                .includes(keyword);

        return matchStatus && matchSearch;
    });

    // =====================================================
    // LỌC BOOKING
    // =====================================================

    const filteredBookings = bookings.filter((booking) => {
        const status = getBookingStatusValue(booking);
        const keyword = search.trim().toLowerCase();

        const matchStatus =
            activeBookingFilter === "ALL" ||
            status === activeBookingFilter ||
            (
                activeBookingFilter === "PENDING_CONFIRMATION" &&
                status === "PENDING"
            );

        const matchSearch =
            String(getBookingCode(booking))
                .toLowerCase()
                .includes(keyword) ||
            getBusinessName(booking)
                .toLowerCase()
                .includes(keyword);

        return matchStatus && matchSearch;
    });

    // =====================================================
    // LỌC YÊU CẦU XÁC MINH
    // =====================================================

    const filteredVerifications = verifications.filter((verification) => {
        const keyword = search.trim().toLowerCase();

        const orderCode = String(
            verification.orderCode ||
            verification.orderId ||
            verification.requestId ||
            ""
        ).toLowerCase();

        const requestContent = String(
            verification.requestContent || ""
        ).toLowerCase();

        return (
            orderCode.includes(keyword) ||
            requestContent.includes(keyword)
        );
    });

    // =====================================================
    // ĐẾM ĐƠN HÀNG THEO TRẠNG THÁI
    // =====================================================

    const countOrders = (filterValue) => {
        if (filterValue === "ALL") {
            return orders.length;
        }

        return orders.filter((order) => {
            const status = getOrderStatusValue(order);

            if (filterValue === "READY") {
                return [
                    "READY",
                    "WAITING_FOR_SHIPPER",
                    "WAITING_SHIPPER"
                ].includes(status);
            }

            return status === filterValue;
        }).length;
    };

    // =====================================================
    // ĐẾM BOOKING THEO TRẠNG THÁI
    // =====================================================

    const countBookings = (filterValue) => {
        if (filterValue === "ALL") {
            return bookings.length;
        }

        return bookings.filter((booking) => {
            const status = getBookingStatusValue(booking);

            if (filterValue === "PENDING_CONFIRMATION") {
                return [
                    "PENDING_CONFIRMATION",
                    "PENDING"
                ].includes(status);
            }

            return status === filterValue;
        }).length;
    };

    // =====================================================
    // ĐẾM YÊU CẦU CHỜ PHẢN HỒI
    // =====================================================

    const pendingVerificationCount = verifications.filter(
        (item) => normalizeStatus(item.status) === "PENDING"
    ).length;

    // =====================================================
    // ĐÓNG CHI TIẾT
    // =====================================================

    const closeOrderDetail = () => {
        setShowSupportForm(false);
        setSelectedOrder(null);
        setSelectedBooking(null);
        setSelectedVerification(null);
    };

    // =====================================================
    // ĐÓNG FORM HỖ TRỢ
    // =====================================================

    const closeSupportForm = () => {
        setShowSupportForm(false);
        setSelectedVerification(null);
    };

    // =====================================================
    // GIAO DIỆN
    // =====================================================

    return (
        <div className="my-order-page">

            {/* HEADER */}

            <div className="my-order-header">
                <div>
                    <h1>
                        {activeTab === "order"
                            ? "Đơn hàng của tôi"
                            : activeTab === "booking"
                                ? "Lịch sử đặt chỗ"
                                : "Yêu cầu xác minh"}
                    </h1>
                </div>

                <button
                    className="refresh-order-btn"
                    onClick={fetchAllData}
                    disabled={loading}
                >
                    Làm mới
                </button>
            </div>

            {/* BA TAB CHÍNH */}

            <div className="my-history-tabs">
                <button
                    className={
                        activeTab === "order"
                            ? "my-history-tab active"
                            : "my-history-tab"
                    }
                    onClick={() => {
                        setActiveTab("order");
                        setSearch("");
                    }}
                >
                    Đơn hàng ({orders.length})
                </button>

                <button
                    className={
                        activeTab === "booking"
                            ? "my-history-tab active"
                            : "my-history-tab"
                    }
                    onClick={() => {
                        setActiveTab("booking");
                        setSearch("");
                    }}
                >
                    Lịch sử đặt chỗ ({bookings.length})
                </button>

                <button
                    className={
                        activeTab === "verification"
                            ? "my-history-tab active"
                            : "my-history-tab"
                    }
                    onClick={() => {
                        setActiveTab("verification");
                        setSearch("");
                        fetchVerifications().catch(() => {});
                    }}
                >
                    Yêu cầu xác minh

                    {pendingVerificationCount > 0 && (
                        <span className="verification-count">
                            {pendingVerificationCount}
                        </span>
                    )}
                </button>
            </div>

            {/* TÌM KIẾM */}

            <div className="my-order-search">
                <input
                    type="text"
                    placeholder={
                        activeTab === "order"
                            ? "Tìm theo mã đơn hàng hoặc tên quán..."
                            : activeTab === "booking"
                                ? "Tìm theo mã booking hoặc tên quán..."
                                : "Tìm theo mã đơn hàng hoặc nội dung xác minh..."
                    }
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                />
            </div>

            {/* TAB ĐƠN HÀNG */}

            {activeTab === "order" && (
                <>
                    <div className="my-history-filters">
                        {orderFilters.map((filter) => (
                            <button
                                key={filter.value}
                                className={
                                    activeOrderFilter === filter.value
                                        ? "my-history-filter active"
                                        : "my-history-filter"
                                }
                                onClick={() =>
                                    setActiveOrderFilter(filter.value)
                                }
                            >
                                {filter.label}

                                <span>
                                    {countOrders(filter.value)}
                                </span>
                            </button>
                        ))}
                    </div>

                    {loading ? (
                        <div className="order-message">
                            Đang tải danh sách đơn hàng...
                        </div>
                    ) : filteredOrders.length === 0 ? (
                        <div className="order-message">
                            <h3>Chưa có đơn hàng</h3>
                            <p>
                                Không có đơn hàng thuộc trạng thái này.
                            </p>
                        </div>
                    ) : (
                        <div className="my-order-list">
                            {filteredOrders.map((order) => {
                                const displayStatus =
                                    getOrderStatusValue(order);

                                return (
                                    <div
                                        className="my-order-card"
                                        key={order.orderId}
                                    >
                                        <div className="my-order-card-header">
                                            <div>
                                                <h3>
                                                    {getBusinessName(order)}
                                                </h3>

                                                <span>
                                                    Mã đơn:{" "}
                                                    {order.orderCode || order.orderId}
                                                </span>
                                            </div>

                                            <span
                                                className={`order-status ${displayStatus.toLowerCase()}`}
                                            >
                                                {getOrderStatus(displayStatus)}
                                            </span>
                                        </div>

                                        <div className="my-order-card-info">
                                            <p>
                                                <strong>Ngày đặt:</strong>{" "}
                                                {formatDate(order.createdAt)}
                                            </p>

                                            <p>
                                                <strong>Thanh toán:</strong>{" "}
                                                {getPaymentStatus(order.paymentStatus)}
                                            </p>

                                            <p>
                                                <strong>Tổng tiền:</strong>{" "}
                                                <span className="order-total">
                                                    {formatMoney(order.totalAmount)}
                                                </span>
                                            </p>
                                        </div>

                                        <div className="my-order-card-actions">
                                            <button
                                                className="view-order-btn"
                                                onClick={() =>
                                                    handleViewOrderDetail(order.orderId)
                                                }
                                            >
                                                Xem chi tiết
                                            </button>

                                            {canCancelOrder(order) && (
                                                <button
                                                    className="cancel-order-btn"
                                                    onClick={() =>
                                                        handleCancelOrder(order)
                                                    }
                                                >
                                                    Hủy đơn
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </>
            )}

            {/* TAB BOOKING */}

            {activeTab === "booking" && (
                <>
                    <div className="my-history-filters">
                        {bookingFilters.map((filter) => (
                            <button
                                key={filter.value}
                                className={
                                    activeBookingFilter === filter.value
                                        ? "my-history-filter active"
                                        : "my-history-filter"
                                }
                                onClick={() =>
                                    setActiveBookingFilter(filter.value)
                                }
                            >
                                {filter.label}

                                <span>
                                    {countBookings(filter.value)}
                                </span>
                            </button>
                        ))}
                    </div>

                    {loading ? (
                        <div className="order-message">
                            Đang tải lịch sử đặt chỗ...
                        </div>
                    ) : filteredBookings.length === 0 ? (
                        <div className="order-message">
                            <h3>Chưa có lượt đặt chỗ</h3>
                            <p>
                                Không có booking thuộc trạng thái này.
                            </p>
                        </div>
                    ) : (
                        <div className="my-order-list">
                            {filteredBookings.map((booking) => {
                                const status =
                                    booking.bookingStatus || booking.status;

                                return (
                                    <div
                                        className="my-order-card"
                                        key={booking.bookingId}
                                    >
                                        <div className="my-order-card-header">
                                            <div>
                                                <h3>
                                                    {getBusinessName(booking)}
                                                </h3>

                                                <span>
                                                    Mã booking:{" "}
                                                    {getBookingCode(booking)}
                                                </span>
                                            </div>

                                            <span
                                                className={`order-status ${String(
                                                    status || ""
                                                ).toLowerCase()}`}
                                            >
                                                {getBookingStatus(status)}
                                            </span>
                                        </div>

                                        <div className="my-order-card-info">
                                            <p>
                                                <strong>Ngày đặt:</strong>{" "}
                                                {formatDate(booking.createdAt)}
                                            </p>

                                            <p>
                                                <strong>Ngày sử dụng:</strong>{" "}
                                                {booking.bookingDate
                                                    ? formatDate(booking.bookingDate)
                                                    : "Chưa có"}
                                            </p>

                                            <p>
                                                <strong>Tiền cọc:</strong>{" "}
                                                <span className="order-total">
                                                    {formatBookingDeposit(booking)}
                                                </span>
                                            </p>

                                            <p>
                                                <strong>Thanh toán:</strong>{" "}
                                                {getPaymentStatus(booking.paymentStatus)}
                                            </p>
                                        </div>

                                        <div className="my-order-card-actions">
                                            <button
                                                className="view-order-btn"
                                                onClick={() =>
                                                    handleViewBookingDetail(
                                                        booking.bookingId
                                                    )
                                                }
                                            >
                                                Xem chi tiết
                                            </button>

                                            {canCancelBooking(booking) && (
                                                <button
                                                    className="cancel-order-btn"
                                                    onClick={() =>
                                                        handleCancelBooking(booking)
                                                    }
                                                >
                                                    Hủy đặt chỗ
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </>
            )}

            {/* TAB YÊU CẦU XÁC MINH */}

            {activeTab === "verification" && (
                <>
                    {loading ? (
                        <div className="order-message">
                            Đang tải yêu cầu xác minh...
                        </div>
                    ) : filteredVerifications.length === 0 ? (
                        <div className="order-message">
                            <h3>Không có yêu cầu xác minh</h3>
                            <p>
                                Khi admin yêu cầu bạn cung cấp thông tin,
                                yêu cầu sẽ hiển thị tại đây.
                            </p>
                        </div>
                    ) : (
                        <div className="my-order-list">
                            {filteredVerifications.map((verification) => {
                                const status = normalizeStatus(
                                    verification.status
                                );

                                return (
                                    <div
                                        className="my-order-card verification-card"
                                        key={verification.verificationId}
                                    >
                                        <div className="my-order-card-header">
                                            <div>
                                                <h3>
                                                    Yêu cầu xác minh
                                                    {" #"}
                                                    {verification.verificationId}
                                                </h3>

                                                <span>
                                                    Mã yêu cầu:{" "}
                                                    {verification.requestId || "Chưa có"}
                                                </span>
                                            </div>

                                            <span
                                                className={`order-status ${
                                                    status === "PENDING"
                                                        ? "pending"
                                                        : status.toLowerCase()
                                                }`}
                                            >
                                                {getVerificationStatus(status)}
                                            </span>
                                        </div>

                                        <div className="my-order-card-info">
                                            <p>
                                                <strong>Mã đơn hàng:</strong>{" "}
                                                {verification.orderCode ||
                                                    verification.orderId ||
                                                    "Chưa có"}
                                            </p>

                                            <p>
                                                <strong>Ngày yêu cầu:</strong>{" "}
                                                {formatDate(verification.createdAt)}
                                            </p>
                                        </div>

                                        <div className="verification-request-content">
                                            <strong>Nội dung admin yêu cầu:</strong>

                                            <p>
                                                {verification.requestContent ||
                                                    "Không có nội dung yêu cầu."}
                                            </p>
                                        </div>

                                        {status === "PENDING" && (
                                            <div className="my-order-card-actions">
                                                <button
                                                    type="button"
                                                    className="view-order-btn"
                                                    onClick={() =>
                                                        handleOpenVerificationForm(
                                                            verification
                                                        )
                                                    }
                                                >
                                                    Phản hồi xác minh
                                                </button>
                                            </div>
                                        )}

                                        {status === "SUBMITTED" && (
                                            <div className="verification-submitted">
                                                Bạn đã gửi phản hồi xác minh.
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </>
            )}

            {/* MODAL CHI TIẾT ĐƠN HÀNG / BOOKING */}

            {(detailLoading || selectedOrder || selectedBooking) && (
                <div
                    className="order-detail-overlay"
                    onClick={() => {
                        if (!detailLoading) {
                            closeOrderDetail();
                        }
                    }}
                >
                    <div
                        className="order-detail-modal"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {detailLoading ? (
                            <p>Đang tải chi tiết...</p>
                        ) : selectedOrder ? (
                            <>
                                <div className="order-detail-header">
                                    <h2>Chi tiết đơn hàng</h2>

                                    <button onClick={closeOrderDetail}>
                                        ×
                                    </button>
                                </div>

                                <div className="order-detail-content">
                                    <p>
                                        <strong>Mã đơn hàng:</strong>{" "}
                                        {selectedOrder.orderCode ||
                                            selectedOrder.orderId}
                                    </p>

                                    <p>
                                        <strong>Trạng thái:</strong>{" "}
                                        {getOrderStatus(
                                            getOrderStatusValue(selectedOrder)
                                        )}
                                    </p>

                                    <p>
                                        <strong>Ngày đặt:</strong>{" "}
                                        {formatDate(selectedOrder.createdAt)}
                                    </p>

                                    {getDeliveryStatusValue(selectedOrder) && (
                                        <p>
                                            <strong>Trạng thái giao hàng:</strong>{" "}
                                            {getOrderStatus(
                                                getOrderStatusValue(selectedOrder)
                                            )}
                                        </p>
                                    )}

                                    {getOrderStatusValue(selectedOrder) === "WAITING_LATER" && (
                                        <div className="waiting-later-customer-note">
                                            <strong>Đơn hàng đang chờ giao sau</strong>
                                            <p>
                                                Shipper đã chuyển đơn hàng sang trạng thái chờ giao sau.
                                                Nếu bạn không thể nhận hàng hoặc cần hỗ trợ, hãy gửi báo cáo
                                                để bộ phận hỗ trợ kiểm tra.
                                            </p>
                                        </div>
                                    )}

                                    <hr />

                                    <h3>Thông tin người nhận</h3>

                                    <p>
                                        <strong>Họ tên:</strong>{" "}
                                        {selectedOrder.receiverName || "Chưa có"}
                                    </p>

                                    <p>
                                        <strong>Số điện thoại:</strong>{" "}
                                        {selectedOrder.receiverPhone || "Chưa có"}
                                    </p>

                                    <p>
                                        <strong>Địa chỉ:</strong>{" "}
                                        {selectedOrder.deliveryAddress || "Chưa có"}
                                    </p>

                                    {selectedOrder.deliveryNote && (
                                        <p>
                                            <strong>Ghi chú giao hàng:</strong>{" "}
                                            {selectedOrder.deliveryNote}
                                        </p>
                                    )}

                                    <hr />

                                    <h3>Danh sách món ăn</h3>

                                    {selectedOrder.items?.length > 0 ? (
                                        selectedOrder.items.map((item, index) => (
                                            <div
                                                className="order-detail-item"
                                                key={item.orderItemId || index}
                                            >
                                                <div>
                                                    <strong>
                                                        {item.dishName ||
                                                            item.name ||
                                                            "Món ăn"}
                                                    </strong>

                                                    {item.sizeName && (
                                                        <p>
                                                            Kích cỡ: {item.sizeName}
                                                        </p>
                                                    )}

                                                    <p>
                                                        Số lượng: {item.quantity}
                                                    </p>

                                                    {item.note && (
                                                        <p>
                                                            Ghi chú: {item.note}
                                                        </p>
                                                    )}
                                                </div>

                                                <strong>
                                                    {formatMoney(
                                                        item.totalPrice ??
                                                        Number(item.price || 0) *
                                                        Number(item.quantity || 0)
                                                    )}
                                                </strong>
                                            </div>
                                        ))
                                    ) : (
                                        <p>Không có thông tin món ăn.</p>
                                    )}

                                    <hr />

                                    <p>
                                        <strong>Phương thức thanh toán:</strong>{" "}
                                        {selectedOrder.paymentMethod || "Chưa có"}
                                    </p>

                                    <p>
                                        <strong>Trạng thái thanh toán:</strong>{" "}
                                        {getPaymentStatus(
                                            selectedOrder.paymentStatus
                                        )}
                                    </p>

                                    <div className="order-detail-total">
                                        Tổng tiền:{" "}
                                        {formatMoney(selectedOrder.totalAmount)}
                                    </div>

                                    {canCancelOrder(selectedOrder) && (
                                        <button
                                            className="cancel-order-btn detail-cancel-btn"
                                            onClick={() =>
                                                handleCancelOrder(selectedOrder)
                                            }
                                        >
                                            Hủy đơn hàng
                                        </button>
                                    )}

                                    {canReportIssue(selectedOrder) && (
                                        <button
                                            type="button"
                                            className="report-issue-btn"
                                            onClick={handleOpenReportForm}
                                        >
                                            Báo cáo sự cố
                                        </button>
                                    )}
                                </div>
                            </>
                        ) : selectedBooking ? (
                            <>
                                <div className="order-detail-header">
                                    <h2>Chi tiết đặt chỗ</h2>

                                    <button onClick={closeOrderDetail}>
                                        ×
                                    </button>
                                </div>

                                <div className="order-detail-content">
                                    <p>
                                        <strong>Mã booking:</strong>{" "}
                                        {getBookingCode(selectedBooking)}
                                    </p>

                                    <p>
                                        <strong>Tên quán:</strong>{" "}
                                        {getBusinessName(selectedBooking)}
                                    </p>

                                    <p>
                                        <strong>Trạng thái:</strong>{" "}
                                        {getBookingStatus(
                                            selectedBooking.bookingStatus ||
                                            selectedBooking.status
                                        )}
                                    </p>

                                    <p>
                                        <strong>Ngày tạo:</strong>{" "}
                                        {formatDate(selectedBooking.createdAt)}
                                    </p>

                                    <hr />

                                    <h3>Thông tin khách hàng</h3>

                                    <p>
                                        <strong>Họ tên:</strong>{" "}
                                        {selectedBooking.customerName ||
                                            selectedBooking.fullName ||
                                            "Chưa có"}
                                    </p>

                                    <p>
                                        <strong>Số điện thoại:</strong>{" "}
                                        {selectedBooking.customerPhone ||
                                            selectedBooking.phone ||
                                            "Chưa có"}
                                    </p>

                                    <hr />

                                    <h3>Thông tin đặt chỗ</h3>

                                    <p>
                                        <strong>Dịch vụ:</strong>{" "}
                                        {selectedBooking.serviceName ||
                                            selectedBooking.service?.serviceName ||
                                            "Chưa có"}
                                    </p>

                                    <p>
                                        <strong>Ngày sử dụng:</strong>{" "}
                                        {formatDate(selectedBooking.bookingDate)}
                                    </p>

                                    <p>
                                        <strong>Giờ sử dụng:</strong>{" "}
                                        {selectedBooking.startTime ||
                                            selectedBooking.bookingTime ||
                                            selectedBooking.time ||
                                            "Chưa có"}
                                    </p>

                                    <p>
                                        <strong>Số lượng khách:</strong>{" "}
                                        {selectedBooking.numberOfPeople ??
                                            selectedBooking.guestCount ??
                                            selectedBooking.quantity ??
                                            "Chưa có"}
                                    </p>

                                    <p>
                                        <strong>Tài nguyên:</strong>{" "}
                                        {selectedBooking.resourceName ||
                                            selectedBooking.resource?.resourceName ||
                                            "Chưa có"}
                                    </p>

                                    {selectedBooking.requestedResourceQuantity != null && (
                                        <p>
                                            <strong>Số lượng tài nguyên:</strong>{" "}
                                            {selectedBooking.requestedResourceQuantity}
                                        </p>
                                    )}

                                    {selectedBooking.note && (
                                        <p>
                                            <strong>Ghi chú:</strong>{" "}
                                            {selectedBooking.note}
                                        </p>
                                    )}

                                    {selectedBooking.customerNote && (
                                        <p>
                                            <strong>Ghi chú khách hàng:</strong>{" "}
                                            {selectedBooking.customerNote}
                                        </p>
                                    )}

                                    {selectedBooking.rejectionReason && (
                                        <p>
                                            <strong>Lý do từ chối:</strong>{" "}
                                            {selectedBooking.rejectionReason}
                                        </p>
                                    )}

                                    <hr />

                                    <h3>Thông tin thanh toán</h3>

                                    <p>
                                        <strong>Tiền cọc:</strong>{" "}
                                        <span className="order-total">
                                            {formatBookingDeposit(selectedBooking)}
                                        </span>
                                    </p>

                                    <p>
                                        <strong>Trạng thái thanh toán:</strong>{" "}
                                        {getPaymentStatus(
                                            selectedBooking.paymentStatus
                                        )}
                                    </p>

                                    {selectedBooking.paymentMethod && (
                                        <p>
                                            <strong>Phương thức thanh toán:</strong>{" "}
                                            {selectedBooking.paymentMethod}
                                        </p>
                                    )}

                                    {canCancelBooking(selectedBooking) && (
                                        <button
                                            className="cancel-order-btn detail-cancel-btn"
                                            onClick={() =>
                                                handleCancelBooking(selectedBooking)
                                            }
                                        >
                                            Hủy đặt chỗ
                                        </button>
                                    )}
                                </div>
                            </>
                        ) : null}
                    </div>
                </div>
            )}

            {/* FORM BÁO CÁO SỰ CỐ */}

            {showSupportForm &&
                supportFormMode === "REPORT" &&
                selectedOrder && (
                    <SupportForm
                        mode="REPORT"
                        orderId={selectedOrder.orderId}
                        issueStage={
                            getOrderStatusValue(selectedOrder) === "WAITING_LATER"
                                ? "WAITING_LATER"
                                : "DELIVERING"
                        }
                        onClose={closeSupportForm}
                        onSuccess={async () => {
                            closeSupportForm();

                            await fetchOrders();

                            await refreshSelectedOrder(
                                selectedOrder.orderId
                            );
                        }}
                    />
                )}

            {/* FORM PHẢN HỒI XÁC MINH */}

            {showSupportForm &&
                supportFormMode === "VERIFICATION" &&
                selectedVerification && (
                    <SupportForm
                        mode="VERIFICATION"
                        verificationId={selectedVerification.verificationId}
                        verification={selectedVerification}
                        onClose={closeSupportForm}
                        onSuccess={async () => {
                            closeSupportForm();
                            await fetchVerifications();
                        }}
                    />
                )}
        </div>
    );
}

export default MyOrder;
