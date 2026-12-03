
import { useCallback, useEffect, useMemo, useState } from "react";
import {
    FaCalendarAlt,
    FaSearch,
    FaUtensils,
    FaTicketAlt,
    FaEye,
    FaCheck,
    FaTimes,
    FaUsers,
    FaPhone,
    FaFilter,
    FaSyncAlt,
    FaExclamationTriangle,
    FaHistory,
    FaMoneyBillWave
} from "react-icons/fa";

import { useParams } from "react-router-dom";
import bookingApi from "../../../api/bookingApi";
import "./manageBooking.css";

// =====================================================
// TRẠNG THÁI BOOKING
// =====================================================

const statusConfig = {
    pending: { label: "Chờ xác nhận", className: "pending" },
    confirmed: { label: "Đã xác nhận", className: "confirmed" },
    rejected: { label: "Đã từ chối", className: "rejected" },
    cancelled: { label: "Đã hủy", className: "cancelled" },
    completed: { label: "Hoàn thành", className: "completed" }
};

// =====================================================
// TRẠNG THÁI TÀI NGUYÊN
// =====================================================

const resourceStatusConfig = {
    available: { label: "Còn trống", className: "available" },
    pending: { label: "Đang chờ", className: "pending" },
    pending_deposit: { label: "Chờ đặt cọc", className: "pending" },
    confirmed: { label: "Đã đặt", className: "booked" },
    booked: { label: "Đã đặt", className: "booked" },
    inactive: { label: "Ngừng hoạt động", className: "inactive" },
    insufficient_capacity: {
        label: "Không đủ sức chứa",
        className: "insufficient"
    }
};

// =====================================================
// TRẠNG THÁI HOÀN TIỀN
// =====================================================

const refundStatusConfig = {
    PENDING: {
        label: "Chờ xử lý hoàn tiền",
        className: "pending"
    },
    PROCESSING: {
        label: "PayPal đang xử lý",
        className: "processing"
    },
    UNKNOWN: {
        label: "Chưa xác định kết quả",
        className: "unknown"
    },
    COMPLETED: {
        label: "Đã hoàn tiền",
        className: "completed"
    },
    FAILED: {
        label: "Hoàn tiền thất bại",
        className: "failed"
    }
};

// =====================================================
// FORMAT NGÀY
// =====================================================

function formatDate(dateString) {
    if (!dateString) return "";

    const date = String(dateString).slice(0, 10);
    const [year, month, day] = date.split("-");

    if (!year || !month || !day) return "";

    return `${day}/${month}/${year}`;
}

// =====================================================
// FORMAT NGÀY GIỜ
// =====================================================

function formatDateTime(dateString) {
    if (!dateString) return "Chưa có";

    const date = new Date(dateString);

    if (Number.isNaN(date.getTime())) {
        return String(dateString);
    }

    return date.toLocaleString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
    });
}

// =====================================================
// FORMAT TIỀN
// =====================================================

function formatMoney(amount, currency = "VND") {
    const value = Number(amount || 0);

    if (!Number.isFinite(value)) {
        return `0 ${currency}`;
    }

    return `${value.toLocaleString("vi-VN")} ${currency}`;
}

// =====================================================
// TÍNH THỜI GIAN CÒN LẠI
// confirmationExpiresAt do backend trả về (milliseconds)
// =====================================================

function getRemainingSeconds(confirmationExpiresAt, currentTime = Date.now()) {
    if (
        confirmationExpiresAt === null ||
        confirmationExpiresAt === undefined ||
        confirmationExpiresAt === ""
    ) {
        return null;
    }

    const expiresAt = Number(confirmationExpiresAt);

    if (!Number.isFinite(expiresAt) || expiresAt <= 0) {
        return null;
    }

    return Math.max(
        0,
        Math.ceil((expiresAt - currentTime) / 1000)
    );
}

// =====================================================
// KIỂM TRA BOOKING ĐÃ QUÁ HẠN
// =====================================================

function isBookingExpired(booking, currentTime = Date.now()) {
    if (
        !booking ||
        booking.status !== "pending" ||
        booking.paymentStatus !== "PAID"
    ) {
        return false;
    }

    const remainingSeconds = getRemainingSeconds(
        booking.confirmationExpiresAt,
        currentTime
    );

    return remainingSeconds !== null && remainingSeconds <= 0;
}

// =====================================================
// FORMAT ĐẾM NGƯỢC
// =====================================================

function formatCountdown(seconds) {
    if (seconds === null) return "--:--";

    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;

    return (
        `${String(minutes).padStart(2, "0")}:` +
        `${String(remainingSeconds).padStart(2, "0")}`
    );
}

// =====================================================
// ICON DỊCH VỤ
// =====================================================

function getServiceIcon(serviceName = "") {
    const name = String(serviceName).toLowerCase();

    const isFoodService =
        name.includes("bàn") ||
        name.includes("ăn") ||
        name.includes("đặt món") ||
        name.includes("nhà hàng");

    return isFoodService ? <FaUtensils /> : <FaTicketAlt />;
}

// =====================================================
// CHUẨN HÓA DỮ LIỆU BOOKING
// =====================================================

function mapBookingData(item = {}) {
    return {
        ...item,

        bookingId: item.bookingId,

        bookingCode:
            item.bookingCode ||
            `DC${String(item.bookingId).padStart(4, "0")}`,

        customerName: item.customerName || "",
        phone: item.customerPhone || item.phone || "",

        serviceName: item.serviceName || "",

        resourceName:
            item.resourceNames ||
            item.resourceName ||
            "Chưa phân bổ",

        businessName: item.businessName || "",

        bookingDate: String(
            item.bookingDateFormatted || item.bookingDate || ""
        ).slice(0, 10),

        startTime: item.startTime || "",
        endTime: item.endTime || "",

        numberOfPeople: Number(item.numberOfPeople) || 0,

        requestedResourceQuantity:
            Number(
                item.requestedResourceQuantity ??
                item.resourceQuantity ??
                1
            ) || 1,

        resourceUnitName: item.resourceUnitName || "tài nguyên",

        supportsPeople:
            Number(item.supportsPeople) === 1 ||
            item.supportsPeople === true,

        requiresResource:
            Number(item.requiresResource) === 1 ||
            item.requiresResource === true,

        note: item.customerNote || item.note || "",

        status: String(item.status || "pending").toLowerCase(),

        resourceId: item.resourceId || null,

        rejectionReason: item.rejectionReason || "",
        duration: item.duration || null,
        serviceOption: item.serviceOption || "",
        areaPreference: item.areaPreference || "",

        paymentStatus: String(
            item.paymentStatus || ""
        ).toUpperCase(),

        paymentAmount: Number(item.paymentAmount || 0),
        paymentCurrency: item.paymentCurrency || "USD",

        paymentPaidAt:
            item.paymentPaidAt ||
            item.depositPaidAt ||
            item.paidAt ||
            item.payment?.paidAt ||
            null,

        // Backend trả về timestamp milliseconds.
        confirmationExpiresAt:
            item.confirmationExpiresAt !== null &&
            item.confirmationExpiresAt !== undefined
                ? Number(item.confirmationExpiresAt)
                : null,

        refundId: item.refundId || null,

        refundStatus: String(
            item.refundStatus || ""
        ).toUpperCase(),

        refundAmount: Number(item.refundAmount || 0),
        refundAmountVND: Number(item.refundAmountVND || 0),

        refundCurrency: item.refundCurrency || "USD",
        refundReason: item.refundReason || "",
        refundRequestedAt: item.refundRequestedAt || null,
        refundProcessedAt: item.refundProcessedAt || null,

        refundHistory: Array.isArray(item.refundHistory)
            ? item.refundHistory
            : []
    };
}

// =====================================================
// SỨC CHỨA TÀI NGUYÊN
// =====================================================

function getResourceCapacity(resource) {
    const capacity = Number(resource.capacity);

    if (!Number.isFinite(capacity) || capacity <= 0) {
        return 0;
    }

    return capacity;
}

// =====================================================
// COMPONENT
// =====================================================

export default function ManageBooking() {
    const { id } = useParams();

    const businessId = id ? Number(id) : null;

    const [bookings, setBookings] = useState([]);

    const [searchTerm, setSearchTerm] = useState("");
    const [typeFilter, setTypeFilter] = useState("all");
    const [statusFilter, setStatusFilter] = useState("all");
    const [dateFilter, setDateFilter] = useState("");

    const [selectedBooking, setSelectedBooking] = useState(null);
    const [loadingDetail, setLoadingDetail] = useState(false);

    const [bookingToConfirm, setBookingToConfirm] = useState(null);

    const [rejectBookingId, setRejectBookingId] = useState(null);
    const [rejectReason, setRejectReason] = useState("");

    const [resources, setResources] = useState([]);
    const [selectedResourceIds, setSelectedResourceIds] = useState([]);

    const [loadingResources, setLoadingResources] = useState(false);
    const [resourceError, setResourceError] = useState("");

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const [processingId, setProcessingId] = useState(null);
    const [refreshingRefund, setRefreshingRefund] = useState(false);

    // Đồng hồ cập nhật mỗi giây để render lại countdown.
    const [currentTime, setCurrentTime] = useState(Date.now());

    // =====================================================
    // 1. ĐỒNG HỒ
    // =====================================================

    useEffect(() => {
        const timer = setInterval(() => {
            setCurrentTime(Date.now());
        }, 1000);

        return () => clearInterval(timer);
    }, []);

    // =====================================================
    // 2. LẤY DANH SÁCH BOOKING
    // =====================================================

    const fetchBookings = useCallback(async () => {
        if (!businessId || !Number.isInteger(businessId)) {
            setBookings([]);
            setError("Không tìm thấy thông tin quán.");
            setLoading(false);
            return;
        }

        try {
            setLoading(true);
            setError("");

            const response =
                await bookingApi.getBookingsByBusiness(businessId);

            const data = response.data?.data;

            if (!Array.isArray(data)) {
                throw new Error(
                    "Dữ liệu danh sách đặt chỗ không hợp lệ."
                );
            }

            const mappedData = data.map(mapBookingData);

            console.log(
                "DỮ LIỆU BOOKING:",
                mappedData.map(item => ({
                    bookingId: item.bookingId,
                    status: item.status,
                    paymentStatus: item.paymentStatus,
                    paymentPaidAt: item.paymentPaidAt,
                    confirmationExpiresAt: item.confirmationExpiresAt,
                    remainingSeconds: getRemainingSeconds(
                        item.confirmationExpiresAt
                    )
                }))
            );

            setBookings(mappedData);

            setSelectedBooking(previous => {
                if (!previous) return null;

                const updated = mappedData.find(
                    item =>
                        Number(item.bookingId) ===
                        Number(previous.bookingId)
                );

                if (!updated) return null;

                return {
                    ...previous,
                    ...updated,

                    refundHistory:
                        updated.refundHistory?.length > 0
                            ? updated.refundHistory
                            : previous.refundHistory
                };
            });

            setBookingToConfirm(previous => {
                if (!previous) return null;

                const updated = mappedData.find(
                    item =>
                        Number(item.bookingId) ===
                        Number(previous.bookingId)
                );

                if (!updated) return null;

                return {
                    ...previous,
                    ...updated
                };
            });
        } catch (err) {
            console.error("Lỗi lấy danh sách đặt chỗ:", err);

            setError(
                err.response?.data?.message ||
                err.message ||
                "Không thể tải danh sách đặt chỗ."
            );
        } finally {
            setLoading(false);
        }
    }, [businessId]);

    useEffect(() => {
        fetchBookings();
    }, [fetchBookings]);

    // =====================================================
    // 3. NHẬN THÔNG BÁO SOCKET
    // SocketListener.jsx chịu trách nhiệm kết nối Socket.
    // =====================================================

    useEffect(() => {
        if (!businessId || !Number.isInteger(businessId)) {
            return;
        }

        const handleNewBooking = event => {
            const data = event.detail || {};

            console.log(
                "[MANAGE BOOKING] Nhận booking mới:",
                data
            );

            if (Number(data.businessId) !== businessId) {
                return;
            }

            fetchBookings();
        };

        const handleBookingUpdated = event => {
            const data = event.detail || {};

            console.log(
                "[MANAGE BOOKING] Booking thay đổi:",
                data
            );

            if (Number(data.businessId) !== businessId) {
                return;
            }

            fetchBookings();
        };

        window.addEventListener(
            "newBookingReceived",
            handleNewBooking
        );

        window.addEventListener(
            "bookingDataUpdated",
            handleBookingUpdated
        );

        return () => {
            window.removeEventListener(
                "newBookingReceived",
                handleNewBooking
            );

            window.removeEventListener(
                "bookingDataUpdated",
                handleBookingUpdated
            );
        };
    }, [businessId, fetchBookings]);

    // =====================================================
    // 4. HIỂN THỊ ĐẾM NGƯỢC
    // =====================================================

    const renderBookingCountdown = booking => {
        if (
            !booking ||
            booking.status !== "pending" ||
            booking.paymentStatus !== "PAID"
        ) {
            return null;
        }

        const remainingSeconds = getRemainingSeconds(
            booking.confirmationExpiresAt,
            currentTime
        );

        if (remainingSeconds === null) {
            return (
                <span className="booking-countdown booking-countdown--unknown">
                    <FaExclamationTriangle />
                    Không xác định được thời hạn xác nhận
                </span>
            );
        }

        if (remainingSeconds <= 0) {
            return (
                <span className="booking-countdown booking-countdown--expired">
                    Đã quá hạn xác nhận
                </span>
            );
        }

        return (
            <span
                className={`booking-countdown ${
                    remainingSeconds <= 60
                        ? "booking-countdown--warning"
                        : ""
                }`}
            >
                Còn {formatCountdown(remainingSeconds)} để xác nhận
            </span>
        );
    };

    // =====================================================
    // 5. LỌC DANH SÁCH
    // =====================================================

    const filteredBookings = useMemo(() => {
        return bookings.filter(booking => {
            const keyword = searchTerm.trim().toLowerCase();

            const matchesSearch =
                String(booking.customerName)
                    .toLowerCase()
                    .includes(keyword) ||
                String(booking.bookingCode)
                    .toLowerCase()
                    .includes(keyword) ||
                String(booking.phone)
                    .includes(searchTerm.trim());

            const serviceName = String(
                booking.serviceName
            ).toLowerCase();

            const isFoodService =
                serviceName.includes("bàn") ||
                serviceName.includes("ăn") ||
                serviceName.includes("đặt món") ||
                serviceName.includes("nhà hàng");

            const matchesType =
                typeFilter === "all" ||
                (typeFilter === "food" && isFoodService) ||
                (typeFilter === "entertainment" && !isFoodService);

            const matchesStatus =
                statusFilter === "all" ||
                booking.status === statusFilter;

            const matchesDate =
                !dateFilter ||
                booking.bookingDate === dateFilter;

            return (
                matchesSearch &&
                matchesType &&
                matchesStatus &&
                matchesDate
            );
        });
    }, [
        bookings,
        searchTerm,
        typeFilter,
        statusFilter,
        dateFilter
    ]);

    // =====================================================
    // 6. XEM CHI TIẾT BOOKING
    // =====================================================

    const handleViewBooking = async booking => {
        if (!businessId || !booking?.bookingId) return;

        try {
            setLoadingDetail(true);

            setSelectedBooking({
                ...booking,
                refundHistory: []
            });

            const response =
                await bookingApi.getBusinessBookingDetail(
                    businessId,
                    booking.bookingId
                );

            const data = response.data?.data;

            if (!data) {
                throw new Error(
                    "Không tìm thấy thông tin đặt chỗ."
                );
            }

            const mapped = mapBookingData(data);

            setSelectedBooking({
                ...booking,
                ...mapped,

                status: mapped.status || booking.status,

                paymentStatus:
                    mapped.paymentStatus || booking.paymentStatus,

                paymentPaidAt:
                    mapped.paymentPaidAt ||
                    booking.paymentPaidAt ||
                    null,

                confirmationExpiresAt:
                    mapped.confirmationExpiresAt ??
                    booking.confirmationExpiresAt ??
                    null,

                refundStatus:
                    mapped.refundStatus ||
                    booking.refundStatus ||
                    "",

                refundAmount: Number(mapped.refundAmount || 0),
                refundAmountVND: Number(mapped.refundAmountVND || 0),

                refundHistory:
                    mapped.refundHistory?.length > 0
                        ? mapped.refundHistory
                        : booking.refundHistory || []
            });
        } catch (err) {
            console.error("Lỗi lấy chi tiết đặt chỗ:", err);

            alert(
                err.response?.data?.message ||
                err.message ||
                "Không thể tải chi tiết đặt chỗ."
            );
        } finally {
            setLoadingDetail(false);
        }
    };

    // =====================================================
    // 7. TẢI LẠI THÔNG TIN HOÀN TIỀN
    // =====================================================

    const handleRefreshRefund = async () => {
        if (!selectedBooking?.bookingId) return;

        try {
            setRefreshingRefund(true);

            const response =
                await bookingApi.getBusinessBookingDetail(
                    businessId,
                    selectedBooking.bookingId
                );

            const data = response.data?.data;

            if (!data) {
                throw new Error(
                    "Không tìm thấy thông tin hoàn tiền."
                );
            }

            const mapped = mapBookingData(data);

            const updatedBooking = {
                ...selectedBooking,
                ...mapped,

                paymentStatus:
                    mapped.paymentStatus ||
                    selectedBooking.paymentStatus,

                paymentPaidAt:
                    mapped.paymentPaidAt ||
                    selectedBooking.paymentPaidAt ||
                    null,

                confirmationExpiresAt:
                    mapped.confirmationExpiresAt ??
                    selectedBooking.confirmationExpiresAt ??
                    null,

                refundStatus:
                    mapped.refundStatus ||
                    selectedBooking.refundStatus ||
                    "",

                refundAmount: Number(mapped.refundAmount || 0),
                refundAmountVND: Number(mapped.refundAmountVND || 0),

                refundHistory:
                    mapped.refundHistory?.length > 0
                        ? mapped.refundHistory
                        : selectedBooking.refundHistory || []
            };

            setSelectedBooking(updatedBooking);

            setBookings(previous =>
                previous.map(item =>
                    Number(item.bookingId) ===
                    Number(updatedBooking.bookingId)
                        ? {
                            ...item,
                            ...mapped,
                            refundHistory:
                                mapped.refundHistory?.length > 0
                                    ? mapped.refundHistory
                                    : item.refundHistory
                        }
                        : item
                )
            );
        } catch (err) {
            console.error("Lỗi tải lại thông tin hoàn tiền:", err);

            alert(
                err.response?.data?.message ||
                err.message ||
                "Không thể tải lại thông tin hoàn tiền."
            );
        } finally {
            setRefreshingRefund(false);
        }
    };

    // =====================================================
    // 8. LẤY TÀI NGUYÊN
    // =====================================================

    const fetchResources = async booking => {
        if (!businessId || !booking?.bookingId) return;

        try {
            setLoadingResources(true);
            setResourceError("");
            setResources([]);
            setSelectedResourceIds([]);

            const response =
                await bookingApi.getResourcesByBooking(
                    businessId,
                    booking.bookingId
                );

            const data = response.data?.data;

            if (!Array.isArray(data)) {
                throw new Error(
                    "Dữ liệu tài nguyên không hợp lệ."
                );
            }

            setResources(data);
        } catch (err) {
            console.error("Lỗi lấy danh sách tài nguyên:", err);

            setResourceError(
                err.response?.data?.message ||
                err.message ||
                "Không thể tải danh sách tài nguyên."
            );
        } finally {
            setLoadingResources(false);
        }
    };

    // =====================================================
    // 9. MỞ MODAL XÁC NHẬN
    // =====================================================

    const handleOpenConfirm = async booking => {
        if (!businessId) {
            alert("Không tìm thấy thông tin quán.");
            return;
        }

        if (booking.status !== "pending") {
            alert(
                "Đặt chỗ này không còn ở trạng thái chờ xác nhận."
            );
            return;
        }

        if (isBookingExpired(booking)) {
            alert(
                "Booking đã quá thời hạn xác nhận. Bạn không thể nhận đơn này."
            );
            return;
        }

        setBookingToConfirm(booking);
        setResources([]);
        setSelectedResourceIds([]);
        setResourceError("");

        if (booking.requiresResource) {
            await fetchResources(booking);
        }
    };

    // =====================================================
    // 10. ĐÓNG MODAL XÁC NHẬN
    // =====================================================

    const handleCloseConfirm = () => {
        if (processingId || loadingResources) return;

        setBookingToConfirm(null);
        setSelectedResourceIds([]);
        setResources([]);
        setResourceError("");
    };

    // =====================================================
    // 11. CHỌN TÀI NGUYÊN
    // =====================================================

    const handleToggleResource = resource => {
        if (resource.availabilityStatus !== "available") {
            return;
        }

        const resourceId = Number(resource.resourceId);

        setSelectedResourceIds(previous => {
            if (previous.includes(resourceId)) {
                return previous.filter(id => id !== resourceId);
            }

            return [...previous, resourceId];
        });
    };

    // =====================================================
    // 12. TÍNH TÀI NGUYÊN ĐÃ CHỌN
    // =====================================================

    const selectedResources = useMemo(() => {
        return resources.filter(resource =>
            selectedResourceIds.includes(
                Number(resource.resourceId)
            )
        );
    }, [resources, selectedResourceIds]);

    const selectedTotalCapacity = useMemo(() => {
        return selectedResources.reduce(
            (total, resource) =>
                total + getResourceCapacity(resource),
            0
        );
    }, [selectedResources]);

    // =====================================================
    // 13. KIỂM TRA PHÂN BỔ
    // =====================================================

    const getAllocationStatus = booking => {
        if (!booking?.requiresResource) {
            return {
                valid: true,
                message: "Dịch vụ không cần phân bổ tài nguyên."
            };
        }

        if (selectedResourceIds.length === 0) {
            return {
                valid: false,
                message: "Vui lòng chọn tài nguyên."
            };
        }

        if (booking.supportsPeople) {
            const people = Number(booking.numberOfPeople);

            if (selectedTotalCapacity < people) {
                return {
                    valid: false,
                    message:
                        `Tổng sức chứa hiện tại là ${selectedTotalCapacity} người, ` +
                        `chưa đủ ${people} người.`
                };
            }
        } else {
            const requiredQuantity = Number(
                booking.requestedResourceQuantity || 1
            );

            if (selectedResourceIds.length !== requiredQuantity) {
                return {
                    valid: false,
                    message:
                        `Khách yêu cầu ${requiredQuantity} ` +
                        `${booking.resourceUnitName}. Bạn đã chọn ` +
                        `${selectedResourceIds.length}/${requiredQuantity}.`
                };
            }
        }

        return {
            valid: true,
            message:
                `Đã chọn đủ ${selectedResourceIds.length} ` +
                `${booking.resourceUnitName}.`
        };
    };

    const allocationStatus = bookingToConfirm
        ? getAllocationStatus(bookingToConfirm)
        : { valid: false, message: "" };

    // =====================================================
    // 14. KIỂM TRA THỜI HẠN XÁC NHẬN
    // =====================================================

    const getBookingConfirmationTimeStatus = booking => {
        if (booking?.paymentStatus !== "PAID") {
            return {
                valid: true,
                remainingSeconds: null,
                message: ""
            };
        }

        const remainingSeconds = getRemainingSeconds(
            booking.confirmationExpiresAt,
            currentTime
        );

        if (remainingSeconds === null) {
            return {
                valid: false,
                remainingSeconds: null,
                message:
                    "Không xác định được thời hạn xác nhận. Vui lòng tải lại thông tin."
            };
        }

        if (remainingSeconds <= 0) {
            return {
                valid: false,
                remainingSeconds: 0,
                message:
                    "Booking đã hết thời gian xác nhận. Không thể tiếp tục thao tác."
            };
        }

        return {
            valid: true,
            remainingSeconds,
            message: ""
        };
    };

    const confirmationTimeStatus = bookingToConfirm
        ? getBookingConfirmationTimeStatus(bookingToConfirm)
        : { valid: false, remainingSeconds: null, message: "" };

    // =====================================================
    // 15. XÁC NHẬN BOOKING
    // =====================================================

    const handleConfirm = async () => {
        if (!businessId || !bookingToConfirm) return;

        if (bookingToConfirm.status !== "pending") {
            alert(
                "Đặt chỗ này không còn ở trạng thái chờ xác nhận."
            );
            return;
        }

        // Kiểm tra lại thời hạn ngay khi nhấn nút.
        const timeStatus =
            getBookingConfirmationTimeStatus(bookingToConfirm);

        if (!timeStatus.valid) {
            alert(timeStatus.message);
            await fetchBookings();
            return;
        }

        if (bookingToConfirm.requiresResource) {
            const allocation =
                getAllocationStatus(bookingToConfirm);

            if (!allocation.valid) {
                alert(allocation.message);
                return;
            }

            const hasInvalidResource = selectedResources.some(
                resource =>
                    resource.availabilityStatus !== "available"
            );

            if (hasInvalidResource) {
                alert(
                    "Có tài nguyên đã thay đổi trạng thái. Vui lòng chọn lại."
                );

                await fetchResources(bookingToConfirm);
                return;
            }
        }

        try {
            setProcessingId(bookingToConfirm.bookingId);

            const resourceIds =
                bookingToConfirm.requiresResource
                    ? selectedResourceIds
                    : [];

            const response =
                await bookingApi.confirmBooking(
                    businessId,
                    bookingToConfirm.bookingId,
                    resourceIds
                );

            if (response.data?.success === false) {
                throw new Error(
                    response.data?.message ||
                    "Không thể xác nhận đặt chỗ."
                );
            }

            alert("Xác nhận đặt chỗ thành công.");

            setBookingToConfirm(null);
            setSelectedResourceIds([]);
            setResources([]);
            setSelectedBooking(null);

            await fetchBookings();
        } catch (err) {
            console.error("Lỗi xác nhận đặt chỗ:", err);

            alert(
                err.response?.data?.message ||
                err.message ||
                "Không thể xác nhận đặt chỗ."
            );

            if (bookingToConfirm.requiresResource) {
                await fetchResources(bookingToConfirm);
            }

            await fetchBookings();
        } finally {
            setProcessingId(null);
        }
    };

    // =====================================================
    // 16. MỞ MODAL TỪ CHỐI
    // =====================================================

    const handleOpenReject = booking => {
        if (!businessId) {
            alert("Không tìm thấy thông tin quán.");
            return;
        }

        if (booking.status !== "pending") {
            alert(
                "Chỉ có thể từ chối đặt chỗ đang chờ xác nhận."
            );
            return;
        }

        if (isBookingExpired(booking)) {
            alert(
                "Booking đã quá thời hạn xác nhận. Bạn không thể thao tác với booking này."
            );
            return;
        }

        setRejectBookingId(booking.bookingId);
        setRejectReason("");
    };

    // =====================================================
    // 17. ĐÓNG MODAL TỪ CHỐI
    // =====================================================

    const handleCloseReject = () => {
        if (processingId !== null) return;

        setRejectBookingId(null);
        setRejectReason("");
    };

    // =====================================================
    // 18. TỪ CHỐI BOOKING
    // =====================================================

    const handleReject = async () => {
        if (!businessId || !rejectBookingId) return;

        const booking = bookings.find(
            item =>
                Number(item.bookingId) ===
                Number(rejectBookingId)
        );

        if (!booking) {
            alert("Không tìm thấy thông tin đặt chỗ.");
            return;
        }

        if (booking.status !== "pending") {
            alert(
                "Đặt chỗ này không còn ở trạng thái chờ xác nhận."
            );

            setRejectBookingId(null);
            setRejectReason("");

            await fetchBookings();
            return;
        }

        // Kiểm tra lại thời hạn trước khi gửi yêu cầu.
        if (isBookingExpired(booking)) {
            alert(
                "Booking đã quá thời hạn xác nhận. Không thể từ chối booking này."
            );

            setRejectBookingId(null);
            setRejectReason("");

            await fetchBookings();
            return;
        }

        const reason = rejectReason.trim();

        if (!reason) {
            alert("Vui lòng nhập lý do từ chối.");
            return;
        }

        try {
            setProcessingId(rejectBookingId);

            const response =
                await bookingApi.rejectBooking(
                    businessId,
                    rejectBookingId,
                    reason
                );

            if (response.data?.success === false) {
                throw new Error(
                    response.data?.message ||
                    "Không thể từ chối đặt chỗ."
                );
            }

            alert(
                "Đã từ chối đặt chỗ. Hệ thống sẽ xử lý hoàn tiền nếu booking có tiền cọc."
            );

            setRejectBookingId(null);
            setRejectReason("");
            setSelectedBooking(null);

            await fetchBookings();
        } catch (err) {
            console.error("Lỗi từ chối đặt chỗ:", err);

            alert(
                err.response?.data?.message ||
                err.message ||
                "Không thể từ chối đặt chỗ."
            );
        } finally {
            setProcessingId(null);
        }
    };

    // =====================================================
    // 19. XÓA BỘ LỌC
    // =====================================================

    const resetFilters = () => {
        setSearchTerm("");
        setTypeFilter("all");
        setStatusFilter("all");
        setDateFilter("");
    };

    // =====================================================
    // 20. HIỂN THỊ SỐ LƯỢNG
    // =====================================================

    const renderBookingQuantity = booking => {
        if (
            booking.supportsPeople &&
            booking.numberOfPeople > 0
        ) {
            return (
                <span className="booking-quantity">
                    <FaUsers />
                    {booking.numberOfPeople} người
                </span>
            );
        }

        if (booking.requiresResource) {
            return (
                <span className="booking-quantity">
                    {booking.requestedResourceQuantity}{" "}
                    {booking.resourceUnitName}
                </span>
            );
        }

        return <span>—</span>;
    };

    // =====================================================
    // 21. HIỂN THỊ TRẠNG THÁI HOÀN TIỀN
    // =====================================================

    const renderRefundStatus = refundStatus => {
        if (!refundStatus) return null;

        const config =
            refundStatusConfig[String(refundStatus).toUpperCase()] || {
                label: "Trạng thái không xác định",
                className: "unknown"
            };

        return (
            <span
                className={`booking-refund-status booking-refund-status--${config.className}`}
            >
                {config.label}
            </span>
        );
    };

    const suitableResources = resources;

    // =====================================================
    // 22. RENDER
    // =====================================================

    return (
        <div className="booking-page">

            {/* DANH SÁCH ĐẶT CHỖ */}
            <section className="booking-panel">
                <div className="booking-panel__header">
                    <h2>Danh sách đặt chỗ</h2>

                    <button
                        type="button"
                        className="booking-refresh-button"
                        onClick={fetchBookings}
                        disabled={loading}
                    >
                        <FaSyncAlt />
                        Làm mới
                    </button>
                </div>

                {/* BỘ LỌC */}
                <div className="booking-filters">
                    <div className="booking-search">
                        <FaSearch />

                        <input
                            type="text"
                            placeholder="Tìm tên khách, mã đặt chỗ, số điện thoại..."
                            value={searchTerm}
                            onChange={event =>
                                setSearchTerm(event.target.value)
                            }
                        />
                    </div>

                    <div className="booking-filter-control">
                        <FaFilter />

                        <select
                            value={typeFilter}
                            onChange={event =>
                                setTypeFilter(event.target.value)
                            }
                        >
                            <option value="all">Tất cả dịch vụ</option>
                            <option value="food">Ăn uống</option>
                            <option value="entertainment">Giải trí</option>
                        </select>
                    </div>

                    <input
                        className="booking-date-filter"
                        type="date"
                        aria-label="Lọc theo ngày sử dụng"
                        value={dateFilter}
                        onChange={event =>
                            setDateFilter(event.target.value)
                        }
                    />

                    <button
                        className="booking-reset-button"
                        type="button"
                        onClick={resetFilters}
                    >
                        Xóa lọc
                    </button>
                </div>

                {/* TRẠNG THÁI */}
                <div className="booking-status-tabs">
                    {[
                        { value: "all", label: "Tất cả" },
                        { value: "pending", label: "Chờ xác nhận" },
                        { value: "confirmed", label: "Đã xác nhận" },
                        { value: "completed", label: "Hoàn thành" },
                        { value: "rejected", label: "Đã từ chối" },
                        { value: "cancelled", label: "Đã hủy" }
                    ].map(item => (
                        <button
                            key={item.value}
                            type="button"
                            className={
                                statusFilter === item.value
                                    ? "active"
                                    : ""
                            }
                            onClick={() =>
                                setStatusFilter(item.value)
                            }
                        >
                            {item.label}
                        </button>
                    ))}
                </div>

                {/* BẢNG */}
                <div className="booking-table-wrapper">
                    <table className="booking-table">
                        <thead>
                            <tr>
                                <th>Mã đặt chỗ</th>
                                <th>Khách hàng</th>
                                <th>Dịch vụ</th>
                                <th>Thời gian</th>
                                <th>Số lượng</th>
                                <th>Trạng thái</th>
                                <th>Thao tác</th>
                            </tr>
                        </thead>

                        <tbody>
                            {loading ? (
                                <tr>
                                    <td colSpan="7">
                                        <div className="booking-empty">
                                            Đang tải danh sách đặt chỗ...
                                        </div>
                                    </td>
                                </tr>
                            ) : error ? (
                                <tr>
                                    <td colSpan="7">
                                        <div className="booking-empty">
                                            <strong>{error}</strong>

                                            <button
                                                type="button"
                                                onClick={fetchBookings}
                                            >
                                                Thử lại
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ) : filteredBookings.length > 0 ? (
                                filteredBookings.map(booking => {
                                    const status =
                                        statusConfig[booking.status] || {
                                            label: booking.status,
                                            className: "default"
                                        };

                                    const isProcessing =
                                        processingId === booking.bookingId;

                                    const expired =
                                        isBookingExpired(booking, currentTime);

                                    return (
                                        <tr
                                            key={booking.bookingId}
                                            className={
                                                expired
                                                    ? "booking-row--expired"
                                                    : ""
                                            }
                                        >
                                            <td>
                                                <strong className="booking-code">
                                                    {booking.bookingCode}
                                                </strong>
                                            </td>

                                            <td>
                                                <div className="booking-customer">
                                                    <div>
                                                        <strong>
                                                            {booking.customerName}
                                                        </strong>

                                                        <span>
                                                            <FaPhone />{" "}
                                                            {booking.phone}
                                                        </span>
                                                    </div>
                                                </div>
                                            </td>

                                            <td>
                                                <div className="booking-service">
                                                    <div className="booking-service__icon">
                                                        {getServiceIcon(
                                                            booking.serviceName
                                                        )}
                                                    </div>

                                                    <div>
                                                        <strong>
                                                            {booking.serviceName}
                                                        </strong>

                                                        <span>
                                                            {booking.resourceName}
                                                        </span>
                                                    </div>
                                                </div>
                                            </td>

                                            <td>
                                                <div className="booking-time">
                                                    <strong>
                                                        {booking.startTime &&
                                                        booking.endTime
                                                            ? `${booking.startTime} - ${booking.endTime}`
                                                            : booking.startTime
                                                                ? `${booking.startTime} - Dự kiến`
                                                                : "Không cố định"}
                                                    </strong>

                                                    <span>
                                                        {formatDate(
                                                            booking.bookingDate
                                                        )}
                                                    </span>
                                                </div>
                                            </td>

                                            <td>
                                                {renderBookingQuantity(booking)}
                                            </td>

                                            <td>
                                                <span
                                                    className={`booking-status booking-status--${status.className}`}
                                                >
                                                    <span className="booking-status__dot" />
                                                    {status.label}
                                                </span>

                                                {renderBookingCountdown(booking)}

                                                
                                                {renderRefundStatus(
                                                    booking.refundStatus
                                                )}
                                            </td>

                                            <td>
                                                <div className="booking-actions">
                                                    <button
                                                        type="button"
                                                        className="booking-action-button view"
                                                        title="Xem chi tiết"
                                                        onClick={() =>
                                                            handleViewBooking(booking)
                                                        }
                                                    >
                                                        <FaEye />
                                                    </button>

                                                    {booking.status === "pending" && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                className={`booking-action-button accept ${
                                                                    expired ? "booking-action--locked" : ""
                                                                }`}
                                                                title={
                                                                    expired
                                                                        ? "Booking đã quá hạn, không thể nhận đơn"
                                                                        : "Nhận đơn"
                                                                }
                                                                disabled={
                                                                    isProcessing || expired
                                                                }
                                                                style={
                                                                    expired
                                                                        ? {
                                                                            opacity: 0.35,
                                                                            cursor: "not-allowed"
                                                                        }
                                                                        : undefined
                                                                }
                                                                onClick={() =>
                                                                    handleOpenConfirm(booking)
                                                                }
                                                            >
                                                                <FaCheck />
                                                            </button>

                                                            <button
                                                                type="button"
                                                                className={`booking-action-button reject ${
                                                                    expired ? "booking-action--locked" : ""
                                                                }`}
                                                                title={
                                                                    expired
                                                                        ? "Booking đã quá hạn, không thể từ chối"
                                                                        : "Từ chối"
                                                                }
                                                                disabled={
                                                                    isProcessing || expired
                                                                }
                                                                style={
                                                                    expired
                                                                        ? {
                                                                            opacity: 0.35,
                                                                            cursor: "not-allowed"
                                                                        }
                                                                        : undefined
                                                                }
                                                                onClick={() =>
                                                                    handleOpenReject(booking)
                                                                }
                                                            >
                                                                <FaTimes />
                                                            </button>
                                                        </>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            ) : (
                                <tr>
                                    <td colSpan="7">
                                        <div className="booking-empty">
                                            <FaCalendarAlt />

                                            <strong>
                                                Không tìm thấy lượt đặt chỗ
                                            </strong>

                                            <span>
                                                Hãy thử thay đổi từ khóa hoặc điều kiện lọc.
                                            </span>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </section>

            {/* =====================================================
                MODAL CHI TIẾT
            ===================================================== */}

            {selectedBooking && (
                <div
                    className="booking-modal-overlay"
                    onMouseDown={event => {
                        if (event.target === event.currentTarget) {
                            setSelectedBooking(null);
                        }
                    }}
                >
                    <section
                        className="booking-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="booking-modal-title"
                    >
                        <div className="booking-modal__header">
                            <div>
                                <span>CHI TIẾT ĐẶT CHỖ</span>

                                <h2 id="booking-modal-title">
                                    {selectedBooking.bookingCode}
                                </h2>
                            </div>

                            <button
                                type="button"
                                onClick={() =>
                                    setSelectedBooking(null)
                                }
                                aria-label="Đóng chi tiết"
                            >
                                <FaTimes />
                            </button>
                        </div>

                        <div className="booking-modal__body">
                            {loadingDetail ? (
                                <div className="booking-empty">
                                    Đang tải chi tiết đặt chỗ...
                                </div>
                            ) : (
                                <>
                                    <div className="booking-modal__status">
                                        <span>Trạng thái hiện tại</span>

                                        <span
                                            className={`booking-status booking-status--${
                                                statusConfig[selectedBooking.status]?.className ||
                                                "default"
                                            }`}
                                        >
                                            <span className="booking-status__dot" />

                                            {statusConfig[selectedBooking.status]?.label ||
                                                selectedBooking.status}
                                        </span>

                                        {renderBookingCountdown(selectedBooking)}

                                        {isBookingExpired(selectedBooking, currentTime) && (
                                            <span className="booking-expired-label">
                                                <FaExclamationTriangle />
                                                Đã quá hạn thao tác
                                            </span>
                                        )}
                                    </div>

                                    <h3>Thông tin khách hàng</h3>

                                    <div className="booking-detail-row">
                                        <span>Họ và tên</span>
                                        <strong>
                                            {selectedBooking.customerName}
                                        </strong>
                                    </div>

                                    <div className="booking-detail-row">
                                        <span>Số điện thoại</span>
                                        <strong>
                                            {selectedBooking.phone}
                                        </strong>
                                    </div>

                                    <h3>Thông tin dịch vụ</h3>

                                    <div className="booking-detail-row">
                                        <span>Loại dịch vụ</span>
                                        <strong>
                                            {selectedBooking.serviceName}
                                        </strong>
                                    </div>

                                    <div className="booking-detail-row">
                                        <span>Tài nguyên</span>
                                        <strong>
                                            {selectedBooking.resourceName ||
                                                "Chưa phân bổ"}
                                        </strong>
                                    </div>

                                    <div className="booking-detail-row">
                                        <span>Quán</span>
                                        <strong>
                                            {selectedBooking.businessName || "—"}
                                        </strong>
                                    </div>

                                    <div className="booking-detail-row">
                                        <span>Ngày sử dụng</span>
                                        <strong>
                                            {formatDate(
                                                selectedBooking.bookingDate
                                            )}
                                        </strong>
                                    </div>

                                    <div className="booking-detail-row">
                                        <span>Thời gian</span>
                                        <strong>
                                            {selectedBooking.startTime &&
                                            selectedBooking.endTime
                                                ? `${selectedBooking.startTime} - ${selectedBooking.endTime}`
                                                : selectedBooking.startTime
                                                    ? `${selectedBooking.startTime} - Dự kiến`
                                                    : "Không cố định"}
                                        </strong>
                                    </div>

                                    <div className="booking-detail-row">
                                        <span>Số lượng</span>
                                        <strong>
                                            {selectedBooking.supportsPeople
                                                ? `${selectedBooking.numberOfPeople} người`
                                                : selectedBooking.requiresResource
                                                    ? `${selectedBooking.requestedResourceQuantity} ${selectedBooking.resourceUnitName}`
                                                    : "—"}
                                        </strong>
                                    </div>

                                    {selectedBooking.serviceOption && (
                                        <div className="booking-detail-row">
                                            <span>Loại dịch vụ</span>
                                            <strong>
                                                {selectedBooking.serviceOption}
                                            </strong>
                                        </div>
                                    )}

                                    {selectedBooking.areaPreference && (
                                        <div className="booking-detail-row">
                                            <span>Không gian</span>
                                            <strong>
                                                {selectedBooking.areaPreference}
                                            </strong>
                                        </div>
                                    )}

                                    {selectedBooking.duration && (
                                        <div className="booking-detail-row">
                                            <span>Thời lượng</span>
                                            <strong>
                                                {selectedBooking.duration} giờ
                                            </strong>
                                        </div>
                                    )}

                                    <div className="booking-detail-note">
                                        <span>Ghi chú của khách</span>
                                        <p>
                                            {selectedBooking.note ||
                                                "Không có ghi chú."}
                                        </p>
                                    </div>

                                    {selectedBooking.rejectionReason && (
                                        <div className="booking-detail-note">
                                            <span>Lý do từ chối</span>
                                            <p>
                                                {selectedBooking.rejectionReason}
                                            </p>
                                        </div>
                                    )}

                                    {/* THÔNG TIN HOÀN TIỀN */}
                                    {(selectedBooking.refundStatus ||
                                        selectedBooking.refundHistory?.length > 0) && (
                                        <section className="booking-refund-detail">
                                            <div className="booking-refund-header">
                                                <h3>
                                                    <FaMoneyBillWave />
                                                    Thông tin hoàn tiền
                                                </h3>

                                                <button
                                                    type="button"
                                                    onClick={handleRefreshRefund}
                                                    disabled={refreshingRefund}
                                                >
                                                    <FaSyncAlt
                                                        className={
                                                            refreshingRefund
                                                                ? "booking-spin"
                                                                : ""
                                                        }
                                                    />

                                                    {refreshingRefund
                                                        ? "Đang tải..."
                                                        : "Kiểm tra lại"}
                                                </button>
                                            </div>

                                            <div className="booking-detail-row">
                                                <span>Trạng thái</span>
                                                {renderRefundStatus(
                                                    selectedBooking.refundStatus
                                                )}
                                            </div>

                                            <div className="booking-detail-row">
                                                <span>Số tiền hoàn gần nhất</span>
                                                <strong>
                                                    {formatMoney(
                                                        selectedBooking.refundAmountVND,
                                                        "VND"
                                                    )}
                                                </strong>
                                            </div>

                                            {selectedBooking.refundReason && (
                                                <div className="booking-detail-note">
                                                    <span>Lý do hoàn tiền</span>
                                                    <p>
                                                        {selectedBooking.refundReason}
                                                    </p>
                                                </div>
                                            )}

                                            {selectedBooking.refundStatus === "FAILED" && (
                                                <div className="booking-refund-warning">
                                                    <FaExclamationTriangle />

                                                    <div>
                                                        <strong>
                                                            Hoàn tiền thất bại
                                                        </strong>

                                                        <p>
                                                            PayPal chưa xác nhận hoàn tiền
                                                            thành công. Quán cần thông báo
                                                            cho bộ phận quản trị để kiểm tra
                                                            và xử lý lại.
                                                        </p>
                                                    </div>
                                                </div>
                                            )}

                                            {selectedBooking.refundStatus === "UNKNOWN" && (
                                                <div className="booking-refund-warning unknown">
                                                    <FaExclamationTriangle />

                                                    <div>
                                                        <strong>
                                                            Chưa xác định được kết quả
                                                        </strong>

                                                        <p>
                                                            Hệ thống chưa nhận được kết quả
                                                            cuối cùng từ PayPal. Không tạo
                                                            yêu cầu hoàn tiền mới khi chưa
                                                            đối soát giao dịch cũ.
                                                        </p>
                                                    </div>
                                                </div>
                                            )}

                                            {selectedBooking.refundStatus === "PROCESSING" && (
                                                <div className="booking-refund-info">
                                                    PayPal đang xử lý yêu cầu hoàn tiền.
                                                    Vui lòng kiểm tra lại sau.
                                                </div>
                                            )}

                                            {selectedBooking.refundStatus === "PENDING" && (
                                                <div className="booking-refund-info">
                                                    Yêu cầu hoàn tiền đang chờ xử lý.
                                                </div>
                                            )}

                                            {selectedBooking.refundStatus === "COMPLETED" && (
                                                <div className="booking-refund-success">
                                                    <FaCheck />
                                                    PayPal đã xác nhận hoàn tiền thành công.
                                                </div>
                                            )}

                                            {/* LỊCH SỬ HOÀN TIỀN */}
                                            <div className="booking-refund-history">
                                                <h4>
                                                    <FaHistory />
                                                    Lịch sử hoàn tiền
                                                </h4>

                                                {selectedBooking.refundHistory?.length > 0 ? (
                                                    <div className="booking-refund-history__list">
                                                        {selectedBooking.refundHistory.map(
                                                            (refund, index) => {
                                                                const refundStatus =
                                                                    String(
                                                                        refund.refundStatus || ""
                                                                    ).toUpperCase();

                                                                const config =
                                                                    refundStatusConfig[refundStatus] ||
                                                                    {
                                                                        label: refundStatus || "Không xác định",
                                                                        className: "unknown"
                                                                    };

                                                                return (
                                                                    <div
                                                                        className="booking-refund-history__item"
                                                                        key={
                                                                            refund.refundId ||
                                                                            index
                                                                        }
                                                                    >
                                                                        <div className="booking-refund-history__top">
                                                                            <strong>
                                                                                Lần hoàn tiền #{refund.refundId}
                                                                            </strong>

                                                                            <span
                                                                                className={`booking-refund-status booking-refund-status--${config.className}`}
                                                                            >
                                                                                {config.label}
                                                                            </span>
                                                                        </div>

                                                                        <div className="booking-detail-row">
                                                                            <span>Số tiền</span>

                                                                            <strong>
                                                                                {formatMoney(
                                                                                    refund.refundAmountVND,
                                                                                    "VND"
                                                                                )}
                                                                            </strong>
                                                                        </div>

                                                                        <div className="booking-detail-row">
                                                                            <span>Thời gian yêu cầu</span>

                                                                            <strong>
                                                                                {formatDateTime(
                                                                                    refund.requestedAt
                                                                                )}
                                                                            </strong>
                                                                        </div>

                                                                        <div className="booking-detail-row">
                                                                            <span>Thời gian xử lý</span>

                                                                            <strong>
                                                                                {formatDateTime(
                                                                                    refund.processedAt
                                                                                )}
                                                                            </strong>
                                                                        </div>

                                                                        {refund.refundReason && (
                                                                            <p className="booking-refund-history__reason">
                                                                                {refund.refundReason}
                                                                            </p>
                                                                        )}
                                                                    </div>
                                                                );
                                                            }
                                                        )}
                                                    </div>
                                                ) : (
                                                    <p className="booking-refund-empty">
                                                        Chưa có lịch sử hoàn tiền.
                                                    </p>
                                                )}
                                            </div>
                                        </section>
                                    )}
                                </>
                            )}
                        </div>

                        <div className="booking-modal__footer">
                            <button
                                type="button"
                                className="booking-modal__close"
                                onClick={() =>
                                    setSelectedBooking(null)
                                }
                            >
                                Đóng
                            </button>

                            {!loadingDetail &&
                                selectedBooking.status === "pending" && (
                                    <>
                                        <button
                                            type="button"
                                            className="booking-modal__reject"
                                            disabled={
                                                processingId === selectedBooking.bookingId ||
                                                isBookingExpired(selectedBooking, currentTime)
                                            }
                                            title={
                                                isBookingExpired(selectedBooking, currentTime)
                                                    ? "Booking đã quá hạn"
                                                    : "Từ chối booking"
                                            }
                                            style={
                                                isBookingExpired(selectedBooking, currentTime)
                                                    ? {
                                                        opacity: 0.35,
                                                        cursor: "not-allowed"
                                                    }
                                                    : undefined
                                            }
                                            onClick={() => {
                                                const booking = selectedBooking;

                                                if (isBookingExpired(booking)) {
                                                    alert("Booking đã quá hạn xác nhận.");
                                                    return;
                                                }

                                                setSelectedBooking(null);
                                                handleOpenReject(booking);
                                            }}
                                        >
                                            <FaTimes /> Từ chối
                                        </button>

                                        <button
                                            type="button"
                                            className="booking-modal__accept"
                                            disabled={
                                                processingId === selectedBooking.bookingId ||
                                                isBookingExpired(selectedBooking, currentTime)
                                            }
                                            title={
                                                isBookingExpired(selectedBooking, currentTime)
                                                    ? "Booking đã quá hạn"
                                                    : "Nhận đơn"
                                            }
                                            style={
                                                isBookingExpired(selectedBooking, currentTime)
                                                    ? {
                                                        opacity: 0.35,
                                                        cursor: "not-allowed"
                                                    }
                                                    : undefined
                                            }
                                            onClick={() => {
                                                const booking = selectedBooking;

                                                if (isBookingExpired(booking)) {
                                                    alert("Booking đã quá hạn xác nhận.");
                                                    return;
                                                }

                                                setSelectedBooking(null);
                                                handleOpenConfirm(booking);
                                            }}
                                        >
                                            <FaCheck /> Nhận đơn
                                        </button>
                                    </>
                                )}
                        </div>
                    </section>
                </div>
            )}

            {/* =====================================================
                MODAL XÁC NHẬN VÀ PHÂN BỔ
            ===================================================== */}

            {bookingToConfirm && (
                <div
                    className="booking-modal-overlay"
                    onMouseDown={event => {
                        if (event.target === event.currentTarget) {
                            handleCloseConfirm();
                        }
                    }}
                >
                    <section
                        className="booking-modal booking-confirm-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="booking-confirm-title"
                    >
                        <div className="booking-modal__header">
                            <div>
                                <span>XÁC NHẬN ĐẶT CHỖ</span>

                                <h2 id="booking-confirm-title">
                                    {bookingToConfirm.bookingCode}
                                </h2>
                            </div>

                            <button
                                type="button"
                                onClick={handleCloseConfirm}
                                aria-label="Đóng form"
                                disabled={
                                    processingId === bookingToConfirm.bookingId
                                }
                            >
                                <FaTimes />
                            </button>
                        </div>

                        <div className="booking-modal__body">
                            <h3>Thông tin khách hàng</h3>

                            <div className="booking-detail-row">
                                <span>Họ và tên</span>
                                <strong>
                                    {bookingToConfirm.customerName}
                                </strong>
                            </div>

                            <div className="booking-detail-row">
                                <span>Số điện thoại</span>
                                <strong>
                                    {bookingToConfirm.phone || "—"}
                                </strong>
                            </div>

                            <h3>Thông tin đặt chỗ</h3>

                            <div className="booking-detail-row">
                                <span>Dịch vụ</span>
                                <strong>
                                    {bookingToConfirm.serviceName}
                                </strong>
                            </div>

                            <div className="booking-detail-row">
                                <span>Ngày sử dụng</span>
                                <strong>
                                    {formatDate(
                                        bookingToConfirm.bookingDate
                                    )}
                                </strong>
                            </div>

                            <div className="booking-detail-row">
                                <span>Thời gian</span>
                                <strong>
                                    {bookingToConfirm.startTime &&
                                    bookingToConfirm.endTime
                                        ? `${bookingToConfirm.startTime} - ${bookingToConfirm.endTime}`
                                        : bookingToConfirm.startTime
                                            ? `${bookingToConfirm.startTime} - Dự kiến`
                                            : "Không cố định"}
                                </strong>
                            </div>

                            <div className="booking-detail-row">
                                <span>Khách yêu cầu</span>
                                <strong>
                                    {bookingToConfirm.supportsPeople
                                        ? `${bookingToConfirm.numberOfPeople} người`
                                        : bookingToConfirm.requiresResource
                                            ? `${bookingToConfirm.requestedResourceQuantity} ${bookingToConfirm.resourceUnitName}`
                                            : "Không yêu cầu số lượng"}
                                </strong>
                            </div>

                            {bookingToConfirm.serviceOption && (
                                <div className="booking-detail-row">
                                    <span>Loại dịch vụ</span>
                                    <strong>
                                        {bookingToConfirm.serviceOption}
                                    </strong>
                                </div>
                            )}

                            {bookingToConfirm.areaPreference && (
                                <div className="booking-detail-row">
                                    <span>Không gian</span>
                                    <strong>
                                        {bookingToConfirm.areaPreference}
                                    </strong>
                                </div>
                            )}

                            {bookingToConfirm.duration && (
                                <div className="booking-detail-row">
                                    <span>Thời lượng</span>
                                    <strong>
                                        {bookingToConfirm.duration} giờ
                                    </strong>
                                </div>
                            )}

                            <div className="booking-detail-note">
                                <span>Ghi chú của khách</span>
                                <p>
                                    {bookingToConfirm.note ||
                                        "Không có ghi chú."}
                                </p>
                            </div>

                            {/* ĐẾM NGƯỢC */}
                            {renderBookingCountdown(bookingToConfirm)}

                            {bookingToConfirm.paymentStatus === "PAID" &&
                                !confirmationTimeStatus.valid && (
                                    <div className="booking-refund-warning">
                                        <FaExclamationTriangle />
                                        <div>
                                            <strong>
                                                Không thể xác nhận booking
                                            </strong>
                                            <p>
                                                {confirmationTimeStatus.message}
                                            </p>
                                        </div>
                                    </div>
                                )}

                            {/* PHÂN BỔ TÀI NGUYÊN */}
                            {bookingToConfirm.requiresResource && (
                                <div className="booking-resource-section">
                                    <h3>Phân bổ tài nguyên</h3>

                                    <div className="booking-resource-requirement">
                                        {bookingToConfirm.supportsPeople ? (
                                            <strong>
                                                Khách đặt cho{" "}
                                                {bookingToConfirm.numberOfPeople} người
                                            </strong>
                                        ) : (
                                            <strong>
                                                Khách yêu cầu{" "}
                                                {bookingToConfirm.requestedResourceQuantity}{" "}
                                                {bookingToConfirm.resourceUnitName}
                                            </strong>
                                        )}
                                    </div>

                                    <div className="booking-resource-legend">
                                        {[
                                            {
                                                key: "available",
                                                label: "Còn trống"
                                            },
                                            {
                                                key: "pending",
                                                label: "Đang chờ"
                                            },
                                            {
                                                key: "booked",
                                                label: "Đã đặt"
                                            },
                                            {
                                                key: "inactive",
                                                label: "Ngừng hoạt động"
                                            },
                                            {
                                                key: "insufficient",
                                                label: "Không đủ sức chứa"
                                            }
                                        ].map(item => (
                                            <span
                                                key={item.key}
                                                className={`booking-resource-legend__item ${item.key}`}
                                            >
                                                <i />
                                                {item.label}
                                            </span>
                                        ))}
                                    </div>

                                    {loadingResources ? (
                                        <div className="booking-resource-message">
                                            Đang tải danh sách tài nguyên...
                                        </div>
                                    ) : resourceError ? (
                                        <div className="booking-resource-error">
                                            <p>{resourceError}</p>

                                            <button
                                                type="button"
                                                onClick={() =>
                                                    fetchResources(
                                                        bookingToConfirm
                                                    )
                                                }
                                            >
                                                Tải lại
                                            </button>
                                        </div>
                                    ) : resources.length > 0 ? (
                                        <>
                                            <div className="booking-resource-list">
                                                {suitableResources.map(resource => {
                                                    const status =
                                                        resourceStatusConfig[
                                                            resource.availabilityStatus
                                                        ] || {
                                                            label: "Không xác định",
                                                            className: "unknown"
                                                        };

                                                    const isAvailable =
                                                        resource.availabilityStatus ===
                                                        "available";

                                                    const isSelected =
                                                        selectedResourceIds.includes(
                                                            Number(resource.resourceId)
                                                        );

                                                    return (
                                                        <button
                                                            key={resource.resourceId}
                                                            type="button"
                                                            className={`booking-resource-card ${
                                                                isSelected ? "selected" : ""
                                                            } ${
                                                                !isAvailable ? "disabled" : ""
                                                            }`}
                                                            disabled={
                                                                !isAvailable ||
                                                                !confirmationTimeStatus.valid
                                                            }
                                                            onClick={() =>
                                                                handleToggleResource(resource)
                                                            }
                                                        >
                                                            <div className="booking-resource-card__header">
                                                                <strong>
                                                                    {resource.resourceName}
                                                                </strong>

                                                                <span
                                                                    className={`booking-resource-status ${status.className}`}
                                                                >
                                                                    {status.label}
                                                                </span>
                                                            </div>

                                                            <div className="booking-resource-card__info">
                                                                <span>
                                                                    Loại:{" "}
                                                                    {resource.resourceType || "—"}
                                                                </span>

                                                                <span>
                                                                    Khu vực:{" "}
                                                                    {resource.areaName || "—"}
                                                                </span>

                                                                <span>
                                                                    Sức chứa:{" "}
                                                                    {resource.capacity ??
                                                                        "Không giới hạn"}{" "}
                                                                    người
                                                                </span>
                                                            </div>

                                                            {resource.description && (
                                                                <p>
                                                                    {resource.description}
                                                                </p>
                                                            )}

                                                            <span className="booking-resource-card__select">
                                                                {isSelected
                                                                    ? "Đã chọn"
                                                                    : "Chọn tài nguyên"}
                                                            </span>
                                                        </button>
                                                    );
                                                })}
                                            </div>

                                            <div className="booking-resource-selected">
                                                <strong>
                                                    Đã chọn {selectedResourceIds.length} tài nguyên
                                                </strong>

                                                {selectedResources.length > 0 && (
                                                    <div className="booking-resource-selected__list">
                                                        {selectedResources
                                                            .map(resource =>
                                                                resource.resourceName
                                                            )
                                                            .join(", ")}
                                                    </div>
                                                )}

                                                {bookingToConfirm.supportsPeople && (
                                                    <span>
                                                        Tổng sức chứa:{" "}
                                                        {selectedTotalCapacity} người
                                                    </span>
                                                )}
                                            </div>

                                            <div
                                                className={`booking-confirm-note ${
                                                    allocationStatus.valid
                                                        ? "success"
                                                        : "warning"
                                                }`}
                                            >
                                                {allocationStatus.message}
                                            </div>

                                            <p className="booking-resource-hint">
                                                Bạn có thể chọn nhiều tài nguyên
                                                cùng lúc. Nhấn lại vào tài nguyên
                                                đã chọn để bỏ chọn.
                                            </p>
                                        </>
                                    ) : (
                                        <div className="booking-resource-error">
                                            Không tìm thấy tài nguyên thuộc dịch vụ này.
                                        </div>
                                    )}
                                </div>
                            )}

                            {!bookingToConfirm.requiresResource && (
                                <div className="booking-confirm-note">
                                    Dịch vụ này không yêu cầu phân bổ tài nguyên.
                                </div>
                            )}
                        </div>

                        <div className="booking-modal__footer">
                            <button
                                type="button"
                                className="booking-modal__close"
                                disabled={
                                    processingId === bookingToConfirm.bookingId ||
                                    loadingResources
                                }
                                onClick={handleCloseConfirm}
                            >
                                Hủy
                            </button>

                            <button
                                type="button"
                                className="booking-modal__accept"
                                disabled={
                                    processingId === bookingToConfirm.bookingId ||
                                    loadingResources ||
                                    !confirmationTimeStatus.valid ||
                                    (
                                        bookingToConfirm.requiresResource &&
                                        (
                                            selectedResourceIds.length === 0 ||
                                            !allocationStatus.valid
                                        )
                                    )
                                }
                                title={
                                    !confirmationTimeStatus.valid
                                        ? "Booking đã quá hạn hoặc không xác định được thời hạn xác nhận"
                                        : "Xác nhận nhận đơn"
                                }
                                style={
                                    !confirmationTimeStatus.valid
                                        ? {
                                            opacity: 0.35,
                                            cursor: "not-allowed"
                                        }
                                        : undefined
                                }
                                onClick={handleConfirm}
                            >
                                <FaCheck />

                                {loadingResources
                                    ? "Đang tải tài nguyên..."
                                    : processingId === bookingToConfirm.bookingId
                                        ? "Đang xử lý..."
                                        : !confirmationTimeStatus.valid
                                            ? "Đã quá hạn xác nhận"
                                            : "Xác nhận nhận đơn"}
                            </button>
                        </div>
                    </section>
                </div>
            )}

            {/* =====================================================
                MODAL TỪ CHỐI
            ===================================================== */}

            {rejectBookingId !== null && (
                <div
                    className="booking-modal-overlay"
                    onMouseDown={event => {
                        if (event.target === event.currentTarget) {
                            handleCloseReject();
                        }
                    }}
                >
                    <section
                        className="booking-modal booking-reject-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="booking-reject-title"
                    >
                        <div className="booking-modal__header">
                            <div>
                                <span>TỪ CHỐI ĐẶT CHỖ</span>

                                <h2 id="booking-reject-title">
                                    {bookings.find(
                                        item =>
                                            Number(item.bookingId) ===
                                            Number(rejectBookingId)
                                    )?.bookingCode || "Đặt chỗ"}
                                </h2>
                            </div>

                            <button
                                type="button"
                                onClick={handleCloseReject}
                                disabled={processingId !== null}
                                aria-label="Đóng modal"
                            >
                                <FaTimes />
                            </button>
                        </div>

                        <div className="booking-modal__body">
                            <label
                                className="booking-reject-label"
                                htmlFor="bookingRejectReason"
                            >
                                Lý do từ chối
                                <span>*</span>
                            </label>

                            <textarea
                                id="bookingRejectReason"
                                className="booking-reject-textarea"
                                rows={5}
                                maxLength={1000}
                                placeholder="Nhập lý do từ chối đặt chỗ..."
                                value={rejectReason}
                                onChange={event =>
                                    setRejectReason(event.target.value)
                                }
                                disabled={processingId !== null}
                            />

                            <div className="booking-reject-count">
                                {rejectReason.length}/1000 ký tự
                            </div>
                        </div>

                        <div className="booking-modal__footer">
                            <button
                                type="button"
                                className="booking-modal__close"
                                onClick={handleCloseReject}
                                disabled={processingId !== null}
                            >
                                Hủy
                            </button>

                            <button
                                type="button"
                                className="booking-modal__reject"
                                onClick={handleReject}
                                disabled={
                                    processingId !== null ||
                                    !rejectReason.trim() ||
                                    isBookingExpired(
                                        bookings.find(
                                            item =>
                                                Number(item.bookingId) ===
                                                Number(rejectBookingId)
                                        ),
                                        currentTime
                                    )
                                }
                                title={
                                    isBookingExpired(
                                        bookings.find(
                                            item =>
                                                Number(item.bookingId) ===
                                                Number(rejectBookingId)
                                        ),
                                        currentTime
                                    )
                                        ? "Booking đã quá hạn"
                                        : "Xác nhận từ chối"
                                }
                                style={
                                    isBookingExpired(
                                        bookings.find(
                                            item =>
                                                Number(item.bookingId) ===
                                                Number(rejectBookingId)
                                        ),
                                        currentTime
                                    )
                                        ? {
                                            opacity: 0.35,
                                            cursor: "not-allowed"
                                        }
                                        : undefined
                                }
                            >
                                <FaTimes />

                                {processingId !== null
                                    ? "Đang xử lý..."
                                    : "Xác nhận từ chối"}
                            </button>
                        </div>
                    </section>
                </div>
            )}
        </div>
    );
}
