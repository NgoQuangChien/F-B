
import { useEffect, useState } from "react";
import {
    FaSearch,
    FaEye,
    FaTimes,
    FaClipboardList,
    FaPaperPlane,
    FaGavel,
    FaPhone
} from "react-icons/fa";

import supportApi from "../../../api/supportApi";
import "./manageSupport.css";

// =====================================================
// HẰNG SỐ
// =====================================================

const STATUS_OPTIONS = [
    { value: "", label: "Tất cả trạng thái" },
    { value: "PENDING", label: "Chờ xử lý" },
    { value: "VERIFYING", label: "Đang xác minh" },
    { value: "REFUNDING", label: "Đang hoàn tiền" },
    { value: "REFUND_FAILED", label: "Hoàn tiền thất bại" },
    { value: "RESOLVED", label: "Đã giải quyết" },
    { value: "CANCELLED", label: "Đã hủy" }
];

const TYPE_OPTIONS = [
    { value: "CUSTOMER", label: "Khách hàng" },
    { value: "BUSINESS", label: "Quán" },
    { value: "SHIPPER", label: "Shipper" }
];

const RESPONSIBLE_OPTIONS = [
    { value: "PLATFORM", label: "Nền tảng" },
    { value: "BUSINESS", label: "Quán" },
    { value: "CUSTOMER", label: "Khách hàng" },
    { value: "SHIPPER", label: "Shipper" }
];

// =====================================================
// CẤU HÌNH PHƯƠNG THỨC XỬ LÝ
// =====================================================

const RESOLUTION_OPTIONS = [
    {
        value: "FIND_NEW_SHIPPER",
        label: "Tìm shipper mới",
        description:
            "Gỡ shipper hiện tại và đưa đơn giao hàng về trạng thái chờ shipper khác nhận.",
        type: "SHIPPER"
    },
    {
        value: "WAITING_LATER",
        label: "Chuyển sang chờ giao sau",
        description:
            "Giữ shipper hiện tại, chuyển đơn sang trạng thái chờ giao sau và giải phóng lượt nhận đơn mới của shipper.",
        type: "DELIVERY_STATUS",
        deliveryStatus: "WAITING_LATER"
    },
    {
        value: "CANCEL_ORDER_CUSTOMER",
        label: "Hủy đơn hàng",
        description:
            "Hủy đơn hàng do khách hàng không thể hoặc không muốn nhận hàng. Khách hàng chịu trách nhiệm và không được hoàn tiền.",
        type: "CANCEL_ORDER_CUSTOMER",
        responsibleType: "CUSTOMER"
    },
    {
        value: "REFUND",
        label: "Hoàn tiền",
        description:
            "Xác định bên chịu trách nhiệm và thực hiện hoàn tiền qua PayPal.",
        type: "REFUND"
    }
];

const STATUS_LABELS = {
    PENDING: "Chờ xử lý",
    VERIFYING: "Đang xác minh",
    REFUNDING: "Đang hoàn tiền",
    REFUND_FAILED: "Hoàn tiền thất bại",
    RESOLVED: "Đã giải quyết",
    CANCELLED: "Đã hủy"
};

const REFUND_LABELS = {
    NOT_REQUIRED: "Không cần hoàn tiền",
    PENDING: "Đang chờ hoàn tiền",
    PROCESSING: "Đang xử lý hoàn tiền",
    UNKNOWN: "Chưa xác định kết quả",
    SUCCESS: "Đã hoàn tiền",
    COMPLETED: "Đã hoàn tiền",
    FAILED: "Hoàn tiền thất bại",
    CANCELLED: "Đã hủy hoàn tiền",
    DENIED: "PayPal từ chối hoàn tiền"
};

const REASON_LABELS = {
    NO_ORDER: "Không nhận được món ăn / dịch vụ",
    MISSING_ITEM: "Giao thiếu món",
    WRONG_ITEM: "Giao sai món",
    QUALITY: "Chất lượng sản phẩm",
    DAMAGED: "Hàng hóa bị hư hỏng",
    ATTITUDE: "Thái độ phục vụ",
    PAYMENT: "Vấn đề thanh toán",
    OTHER: "Vấn đề khác"
};

// =====================================================
// HÀM HỖ TRỢ
// =====================================================

const getResponseData = (response) => {
    return response?.data?.data ?? response?.data ?? [];
};

const formatDate = (date) => {
    if (!date) return "Chưa có";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
        return "Chưa có";
    }

    return parsedDate.toLocaleString("vi-VN");
};

const formatMoney = (amount) => {
    return Number(amount || 0).toLocaleString("vi-VN") + " đ";
};

const getTypeLabel = (type) => {
    return (
        TYPE_OPTIONS.find(item => item.value === type)?.label ||
        RESPONSIBLE_OPTIONS.find(item => item.value === type)?.label ||
        type ||
        "Không xác định"
    );
};

const getStatusLabel = (status) => {
    return STATUS_LABELS[status] || status || "Không xác định";
};

const getRefundLabel = (status) => {
    return REFUND_LABELS[status] || status || "Chưa có thông tin";
};

const getResolutionConfig = (request) => {
    if (request?.resolutionType) {
        return (
            RESOLUTION_OPTIONS.find(
                item => item.value === request.resolutionType
            ) || null
        );
    }

    // Tương thích dữ liệu cũ.
    if (
        request?.status === "RESOLVED" &&
        request?.responsibleType === "SHIPPER" &&
        request?.refundStatus === "NOT_REQUIRED"
    ) {
        return RESOLUTION_OPTIONS.find(
            item => item.value === "FIND_NEW_SHIPPER"
        );
    }

    // Tương thích quyết định hủy đơn cũ.
    if (
        request?.status === "RESOLVED" &&
        request?.responsibleType === "CUSTOMER" &&
        request?.refundStatus === "NOT_REQUIRED"
    ) {
        return RESOLUTION_OPTIONS.find(
            item => item.value === "CANCEL_ORDER_CUSTOMER"
        );
    }

    if (request?.responsibleType) {
        return RESOLUTION_OPTIONS.find(
            item => item.value === "REFUND"
        );
    }

    return null;
};

const getResolutionLabel = (request) => {
    return getResolutionConfig(request)?.label || "Chưa xác định";
};

const isFindNewShipperDecision = (request) => {
    return getResolutionConfig(request)?.value === "FIND_NEW_SHIPPER";
};

const isWaitingLaterDecision = (request) => {
    return getResolutionConfig(request)?.value === "WAITING_LATER";
};

const isCancelOrderDecision = (request) => {
    return getResolutionConfig(request)?.value === "CANCEL_ORDER_CUSTOMER";
};

const isNoRefundDecision = (request) => {
    const config = getResolutionConfig(request);

    return (
        config?.type === "SHIPPER" ||
        config?.type === "DELIVERY_STATUS" ||
        config?.type === "CANCEL_ORDER_CUSTOMER"
    );
};

const getImageUrl = (image) => {
    if (typeof image === "string") return image;

    if (!image || typeof image !== "object") return "";

    return (
        image.fileUrl ||
        image.imageUrl ||
        image.image ||
        image.attachmentUrl ||
        image.filePath ||
        image.imagePath ||
        image.url ||
        ""
    );
};

const getImageList = (data) => {
    if (Array.isArray(data)) return data;

    if (typeof data === "string" && data.trim()) {
        return [data];
    }

    return [];
};

const getOrderAmount = (request) => {
    const order = request?.order || {};

    const amount =
        request?.orderTotal ??
        request?.totalAmount ??
        request?.totalPrice ??
        request?.orderAmount ??
        request?.finalAmount ??
        request?.amount ??
        order?.orderTotal ??
        order?.totalAmount ??
        order?.totalPrice ??
        order?.finalAmount ??
        order?.amount;

    return Number(amount || 0);
};

// =====================================================
// THÔNG TIN NGƯỜI BÁO CÁO
// =====================================================

const getReporterName = (request) => {
    return (
        request?.reporterInfo?.name ||
        request?.reporterInfo?.fullname ||
        request?.reporterInfo?.fullName ||
        request?.reporterName ||
        request?.reporterFullname ||
        request?.reporter?.name ||
        request?.reporter?.fullname ||
        request?.fullname ||
        request?.fullName ||
        request?.businessName ||
        request?.shipperName ||
        "Chưa có thông tin"
    );
};

const getReporterPhone = (request) => {
    return (
        request?.reporterInfo?.phone ||
        request?.reporterInfo?.phoneNumber ||
        request?.reporterPhone ||
        request?.reporter?.phone ||
        request?.reporter?.phoneNumber ||
        request?.businessPhone ||
        request?.shipperPhone ||
        request?.phone ||
        request?.phoneNumber ||
        "Chưa có thông tin"
    );
};

// =====================================================
// THÔNG TIN CÁC BÊN LIÊN QUAN
// =====================================================

const getOrderParticipant = (request, type) => {
    const key = String(type || "").toLowerCase();

    const participants = request?.orderParticipants || {};
    const parties = request?.orderParties || {};

    const person = {
        ...(parties[key] || {}),
        ...(participants[key] || {})
    };

    if (type === "CUSTOMER") {
        return {
            id:
                person.id ??
                person.userId ??
                request?.orderUserId ??
                request?.customerId ??
                request?.userId ??
                null,

            name:
                person.name ||
                person.fullname ||
                person.fullName ||
                person.customerName ||
                request?.customerName ||
                "",

            phone:
                person.phone ||
                person.receiverPhone ||
                person.customerPhone ||
                request?.receiverPhone ||
                request?.customerPhone ||
                ""
        };
    }

    if (type === "BUSINESS") {
        return {
            id:
                person.id ??
                person.businessId ??
                request?.orderBusinessId ??
                request?.businessId ??
                null,

            name:
                person.name ||
                person.businessName ||
                request?.businessName ||
                "",

            phone:
                person.phone ||
                person.businessPhone ||
                request?.businessPhone ||
                ""
        };
    }

    if (type === "SHIPPER") {
        return {
            id:
                person.id ??
                person.shipperId ??
                request?.orderShipperId ??
                request?.shipperId ??
                null,

            name:
                person.name ||
                person.shipperName ||
                request?.shipperName ||
                "",

            phone:
                person.phone ||
                person.shipperPhone ||
                request?.shipperPhone ||
                ""
        };
    }

    return {
        id: null,
        name: "",
        phone: ""
    };
};

const getParticipantDescription = (request, type) => {
    const person = getOrderParticipant(request, type);

    return {
        ...person,
        type,
        label: getTypeLabel(type)
    };
};

// =====================================================
// ẢNH XÁC MINH
// =====================================================

const getVerificationImages = (request, verification) => {
    const verificationId = Number(verification?.verificationId);

    const directImages = [
        ...getImageList(verification?.attachments),
        ...getImageList(verification?.images),
        ...getImageList(verification?.verificationAttachments)
    ];

    const relatedImages = getImageList(request?.attachments).filter(image => {
        return (
            Number(image?.verificationId) === verificationId &&
            verificationId > 0
        );
    });

    const allImages = [...directImages, ...relatedImages];

    return allImages.filter((image, index, self) => {
        const imageUrl = getImageUrl(image);

        if (!imageUrl) return false;

        return (
            self.findIndex(item => getImageUrl(item) === imageUrl) === index
        );
    });
};

// =====================================================
// COMPONENT
// =====================================================

function ManageSupport() {
    const [requests, setRequests] = useState([]);
    const [selectedRequest, setSelectedRequest] = useState(null);

    const [loading, setLoading] = useState(false);
    const [detailLoading, setDetailLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const [statusFilter, setStatusFilter] = useState("");
    const [search, setSearch] = useState("");

    const [showDetail, setShowDetail] = useState(false);
    const [showVerificationForm, setShowVerificationForm] = useState(false);
    const [showDecisionForm, setShowDecisionForm] = useState(false);

    const [verificationForm, setVerificationForm] = useState({
        targetType: "CUSTOMER",
        requestContent: ""
    });

    const [decisionForm, setDecisionForm] = useState({
        resolutionType: "REFUND",
        responsibleType: "BUSINESS",
        decisionReason: ""
    });

    // =================================================
    // LẤY DANH SÁCH BÁO CÁO
    // =================================================

    const fetchRequests = async () => {
        try {
            setLoading(true);

            const response = await supportApi.getAllRequests(
                statusFilter || null
            );

            const data = getResponseData(response);

            setRequests(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error("Lỗi lấy danh sách báo cáo:", error);

            alert(
                error.response?.data?.message ||
                "Không thể tải danh sách báo cáo"
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchRequests();
    }, [statusFilter]);

    // =================================================
    // XEM CHI TIẾT BÁO CÁO
    // =================================================

    const handleViewDetail = async (requestId) => {
        try {
            setDetailLoading(true);
            setShowDetail(true);
            setSelectedRequest(null);

            const response = await supportApi.getRequestById(requestId);
            const data = getResponseData(response);

            setSelectedRequest(data);
        } catch (error) {
            console.error("Lỗi xem chi tiết:", error);

            alert(
                error.response?.data?.message ||
                "Không thể tải chi tiết báo cáo"
            );

            setShowDetail(false);
        } finally {
            setDetailLoading(false);
        }
    };

    // =================================================
    // FORM XÁC MINH
    // =================================================

    const openVerificationForm = () => {
        setVerificationForm({
            targetType: "CUSTOMER",
            requestContent: ""
        });

        setShowVerificationForm(true);
    };

    const selectedVerificationPerson = selectedRequest
        ? getParticipantDescription(
            selectedRequest,
            verificationForm.targetType
        )
        : null;

    const handleCreateVerification = async (e) => {
        e.preventDefault();

        if (!selectedRequest) return;

        const person = getOrderParticipant(
            selectedRequest,
            verificationForm.targetType
        );

        if (
            person.id === null ||
            person.id === undefined ||
            !Number.isInteger(Number(person.id))
        ) {
            alert(
                `Không tìm thấy ID ${getTypeLabel(
                    verificationForm.targetType
                )} trong đơn hàng`
            );
            return;
        }

        if (!verificationForm.requestContent.trim()) {
            alert("Vui lòng nhập nội dung yêu cầu xác minh");
            return;
        }

        try {
            setSubmitting(true);

            await supportApi.createVerification(
                selectedRequest.requestId,
                {
                    targetType: verificationForm.targetType,
                    targetId: Number(person.id),
                    requestContent: verificationForm.requestContent.trim()
                }
            );

            alert("Đã gửi yêu cầu xác minh");

            setShowVerificationForm(false);

            await handleViewDetail(selectedRequest.requestId);
            await fetchRequests();
        } catch (error) {
            console.error("Lỗi tạo yêu cầu xác minh:", error);
            console.error("Backend trả về:", error.response?.data);

            alert(
                error.response?.data?.message ||
                "Không thể gửi yêu cầu xác minh"
            );
        } finally {
            setSubmitting(false);
        }
    };

    // =================================================
    // FORM QUYẾT ĐỊNH
    // =================================================

    const openDecisionForm = () => {
        setDecisionForm({
            resolutionType: "REFUND",
            responsibleType: "BUSINESS",
            decisionReason: ""
        });

        setShowDecisionForm(true);
    };

    const handleResponsibleChange = (responsibleType) => {
        setDecisionForm(prev => ({
            ...prev,
            responsibleType
        }));
    };

    const selectedResponsiblePerson =
        selectedRequest &&
        decisionForm.responsibleType !== "PLATFORM"
            ? getParticipantDescription(
                selectedRequest,
                decisionForm.responsibleType
            )
            : null;

    const selectedResolution = RESOLUTION_OPTIONS.find(
        item => item.value === decisionForm.resolutionType
    );

    const isRefundResolution =
        selectedResolution?.type === "REFUND";

    const isDeliveryStatusResolution =
        selectedResolution?.type === "DELIVERY_STATUS";

    const isCancelOrderResolution =
        selectedResolution?.type === "CANCEL_ORDER_CUSTOMER";

    // =================================================
    // ADMIN ĐƯA RA QUYẾT ĐỊNH
    // =================================================

    const handleMakeDecision = async (e) => {
        e.preventDefault();

        if (!selectedRequest) return;

        const {
            resolutionType,
            responsibleType,
            decisionReason
        } = decisionForm;

        if (!decisionReason.trim()) {
            alert("Vui lòng nhập lý do quyết định");
            return;
        }

        const config = RESOLUTION_OPTIONS.find(
            item => item.value === resolutionType
        );

        if (!config) {
            alert("Phương thức xử lý không hợp lệ.");
            return;
        }

        let payload = {
            resolutionType: config.value,
            decisionReason: decisionReason.trim()
        };

        let confirmMessage = "";

        // =============================================
        // 1. TÌM SHIPPER MỚI
        // =============================================

        if (config.type === "SHIPPER") {
            confirmMessage =
                `Bạn có chắc muốn tìm shipper mới cho đơn hàng ${selectedRequest.orderCode}?\n\n`
        }

        // =============================================
        // 2. CHỜ GIAO SAU
        // =============================================

        else if (config.type === "DELIVERY_STATUS") {
            payload = {
                ...payload,
                deliveryStatus: config.deliveryStatus
            };

            confirmMessage =
                `Bạn có chắc muốn chuyển đơn hàng ${selectedRequest.orderCode} sang chờ giao sau?\n\n`
        }

        // =============================================
        // 3. HỦY ĐƠN DO KHÁCH HÀNG
        // =============================================

        else if (config.type === "CANCEL_ORDER_CUSTOMER") {
            const person = getOrderParticipant(
                selectedRequest,
                "CUSTOMER"
            );

            if (
                person.id === null ||
                person.id === undefined ||
                !Number.isInteger(Number(person.id)) ||
                Number(person.id) <= 0
            ) {
                alert("Không tìm thấy ID khách hàng hợp lệ trong đơn hàng.");
                return;
            }

            payload = {
                ...payload,
                responsibleType: "CUSTOMER",
                responsibleId: Number(person.id)
            };

            confirmMessage =
                `Bạn có chắc muốn hủy đơn hàng ${selectedRequest.orderCode}?\n\n`
        }

        // =============================================
        // 4. HOÀN TIỀN
        // =============================================

        else if (config.type === "REFUND") {
            const orderAmount = getOrderAmount(selectedRequest);

            if (
                responsibleType !== "CUSTOMER" &&
                orderAmount <= 0
            ) {
                alert(
                    "Không lấy được tổng tiền đơn hàng. Vui lòng kiểm tra dữ liệu API chi tiết đơn hàng."
                );
                return;
            }

            let responsibleId = null;

            if (responsibleType !== "PLATFORM") {
                const person = getOrderParticipant(
                    selectedRequest,
                    responsibleType
                );

                if (
                    person.id === null ||
                    person.id === undefined ||
                    !Number.isInteger(Number(person.id)) ||
                    Number(person.id) <= 0
                ) {
                    alert(
                        `Không tìm thấy ID ${getTypeLabel(responsibleType)} hợp lệ trong đơn hàng.`
                    );
                    return;
                }

                responsibleId = Number(person.id);
            }

            payload = {
                ...payload,
                responsibleType,
                responsibleId
            };

            confirmMessage =
                responsibleType === "CUSTOMER"
                    ? "Khách hàng chịu trách nhiệm. Hệ thống không thực hiện hoàn tiền. Bạn có chắc muốn tiếp tục?"
                    : `Hệ thống sẽ thực hiện hoàn tiền PayPal cho khách hàng. Số tiền dự kiến: ${formatMoney(orderAmount)}. Bạn có chắc muốn tiếp tục?`;
        }

        console.log("Payload quyết định gửi lên:", payload);

        if (!window.confirm(confirmMessage)) {
            return;
        }

        // =============================================
        // GỬI QUYẾT ĐỊNH ĐẾN BACKEND
        // =============================================

        try {
            setSubmitting(true);

            const response = await supportApi.makeDecision(
                selectedRequest.requestId,
                payload
            );

            const result = getResponseData(response);

            setShowDecisionForm(false);

            if (config.type === "REFUND") {
                if (
                    result?.refundStatus === "SUCCESS" ||
                    result?.refundStatus === "COMPLETED"
                ) {
                    alert("PayPal đã hoàn tiền thành công.");
                } else if (
                    ["PENDING", "PROCESSING", "UNKNOWN"].includes(
                        result?.refundStatus
                    ) ||
                    result?.status === "REFUNDING"
                ) {
                    alert("Yêu cầu hoàn tiền đang được xử lý.");
                } else if (result?.refundStatus === "NOT_REQUIRED") {
                    alert("Đã lưu quyết định. Không cần thực hiện hoàn tiền.");
                } else {
                    alert(
                        result?.message ||
                        response?.data?.message ||
                        "Đã gửi quyết định xử lý."
                    );
                }
            } else {
                alert(
                    result?.message ||
                    response?.data?.message ||
                    "Đã cập nhật trạng thái đơn hàng."
                );
            }

            await handleViewDetail(selectedRequest.requestId);
            await fetchRequests();

        } catch (error) {
            console.error("Lỗi đưa ra quyết định:", error);
            console.error("Payload đã gửi:", payload);
            console.error("Backend trả về:", error.response?.data);

            const responseData = error.response?.data;

            const refundState = responseData?.data?.refundStatus;
            const supportState = responseData?.data?.status;

            if (
                config.type === "REFUND" &&
                (
                    refundState === "PENDING" ||
                    refundState === "PROCESSING" ||
                    refundState === "UNKNOWN" ||
                    supportState === "REFUNDING"
                )
            ) {
                alert(
                    "PayPal chưa trả về kết quả cuối cùng. Yêu cầu vẫn đang được xử lý, không nên gửi lại quyết định để tránh hoàn tiền trùng."
                );
            } else {
                alert(
                    responseData?.message ||
                    responseData?.error ||
                    "Không thể thực hiện quyết định."
                );
            }

            await handleViewDetail(selectedRequest.requestId);
            await fetchRequests();

        } finally {
            setSubmitting(false);
        }
    };

    // =================================================
    // LỌC DANH SÁCH
    // =================================================

    const filteredRequests = requests.filter(request => {
        const keyword = search.toLowerCase().trim();

        if (!keyword) return true;

        const searchableContent = [
            request.requestId,
            request.orderCode,
            getReporterName(request),
            getReporterPhone(request),
            request.description,
            request.reason
        ].join(" ").toLowerCase();

        return searchableContent.includes(keyword);
    });

    // =================================================
    // KIỂM TRA TRẠNG THÁI
    // =================================================

    const canCreateVerification = (request) => {
        return request &&
            !["RESOLVED", "CANCELLED", "REFUNDING"].includes(request.status);
    };

    const hasPendingVerification = (request) => {
        return request?.verifications?.some(
            item => item.status === "PENDING"
        );
    };

    const canMakeDecision = (request) => {
        return request &&
            !["RESOLVED", "CANCELLED", "REFUNDING"].includes(request.status) &&
            !hasPendingVerification(request);
    };

    // =================================================
    // RENDER
    // =================================================

    return (
        <div className="manage-support">

            {/* HEADER */}
            <div className="manage-support__header">
                <div>
                    <h2>Quản lý báo cáo sự cố</h2>
                </div>

                <button
                    className="manage-support__refresh"
                    onClick={fetchRequests}
                    disabled={loading}
                >
                    <FaClipboardList />
                    Làm mới
                </button>
            </div>

            {/* BỘ LỌC */}
            <div className="manage-support__filter">
                <div className="manage-support__search">
                    <FaSearch />
                    <input
                        type="text"
                        placeholder="Tìm mã báo cáo, mã đơn, tên, số điện thoại..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>

                <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                >
                    {STATUS_OPTIONS.map(item => (
                        <option key={item.value} value={item.value}>
                            {item.label}
                        </option>
                    ))}
                </select>
            </div>

            {/* DANH SÁCH BÁO CÁO */}
            <div className="manage-support__table-wrapper">
                <table className="manage-support__table">
                    <thead>
                        <tr>
                            <th>Mã báo cáo</th>
                            <th>Mã đơn hàng</th>
                            <th>Người báo cáo</th>
                            <th>Lý do</th>
                            <th>Giai đoạn</th>
                            <th>Ngày báo cáo</th>
                            <th>Trạng thái</th>
                            <th>Chi tiết</th>
                        </tr>
                    </thead>

                    <tbody>
                        {loading ? (
                            <tr>
                                <td colSpan="8" className="manage-support__empty">
                                    Đang tải dữ liệu...
                                </td>
                            </tr>
                        ) : filteredRequests.length === 0 ? (
                            <tr>
                                <td colSpan="8" className="manage-support__empty">
                                    Không có báo cáo nào
                                </td>
                            </tr>
                        ) : (
                            filteredRequests.map(request => (
                                <tr key={request.requestId}>
                                    <td>
                                        <strong>#{request.requestId}</strong>
                                    </td>

                                    <td>{request.orderCode}</td>

                                    <td>
                                        <div className="manage-support__reporter">
                                            <strong>
                                                {getReporterName(request)}
                                            </strong>

                                            <span>
                                                {getTypeLabel(request.reporterType)}
                                            </span>

                                            <small>
                                                <FaPhone />{" "}
                                                {getReporterPhone(request)}
                                            </small>
                                        </div>
                                    </td>

                                    <td>
                                        {REASON_LABELS[request.reason] ||
                                            request.reason}
                                    </td>

                                    <td>
                                        {request.issueStage === "DELIVERING"
                                            ? "Đang giao"
                                            : "Đã hoàn thành"}
                                    </td>

                                    <td>{formatDate(request.createdAt)}</td>

                                    <td>
                                        <span
                                            className={`manage-support__status manage-support__status--${String(
                                                request.status || ""
                                            ).toLowerCase()}`}
                                        >
                                            {getStatusLabel(request.status)}
                                        </span>
                                    </td>

                                    <td>
                                        <button
                                            className="manage-support__view-btn"
                                            onClick={() =>
                                                handleViewDetail(request.requestId)
                                            }
                                        >
                                            <FaEye />
                                            Xem
                                        </button>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {/* MODAL CHI TIẾT */}
            {showDetail && (
                <div
                    className="manage-support__overlay"
                    onClick={() => {
                        if (!detailLoading) setShowDetail(false);
                    }}
                >
                    <div
                        className="manage-support__modal"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="manage-support__modal-header">
                            <h3>
                                Chi tiết báo cáo
                                {selectedRequest &&
                                    ` #${selectedRequest.requestId}`}
                            </h3>

                            <button onClick={() => setShowDetail(false)}>
                                <FaTimes />
                            </button>
                        </div>

                        {detailLoading || !selectedRequest ? (
                            <div className="manage-support__empty">
                                Đang tải chi tiết...
                            </div>
                        ) : (
                            <div className="manage-support__modal-body">

                                {/* THÔNG TIN BÁO CÁO */}
                                <section className="manage-support__section">
                                    <h4>Thông tin báo cáo</h4>

                                    <div className="manage-support__info-grid">
                                        <div>
                                            <label>Mã báo cáo</label>
                                            <strong>#{selectedRequest.requestId}</strong>
                                        </div>

                                        <div>
                                            <label>Mã đơn hàng</label>
                                            <strong>{selectedRequest.orderCode}</strong>
                                        </div>

                                        <div>
                                            <label>Người báo cáo</label>
                                            <strong>{getReporterName(selectedRequest)}</strong>
                                        </div>

                                        <div>
                                            <label>Loại tài khoản</label>
                                            <strong>{getTypeLabel(selectedRequest.reporterType)}</strong>
                                        </div>

                                        <div>
                                            <label>Số điện thoại</label>
                                            <strong>{getReporterPhone(selectedRequest)}</strong>
                                        </div>

                                        <div>
                                            <label>Lý do</label>
                                            <strong>
                                                {REASON_LABELS[selectedRequest.reason] ||
                                                    selectedRequest.reason}
                                            </strong>
                                        </div>

                                        <div>
                                            <label>Giai đoạn</label>
                                            <strong>
                                                {selectedRequest.issueStage === "DELIVERING"
                                                    ? "Đang giao hàng"
                                                    : "Đã hoàn thành"}
                                            </strong>
                                        </div>

                                        <div>
                                            <label>Ngày báo cáo</label>
                                            <strong>{formatDate(selectedRequest.createdAt)}</strong>
                                        </div>

                                        <div>
                                            <label>Trạng thái</label>
                                            <strong>{getStatusLabel(selectedRequest.status)}</strong>
                                        </div>

                                        <div>
                                            <label>Tổng tiền đơn hàng</label>
                                            <strong>
                                                {formatMoney(getOrderAmount(selectedRequest))}
                                            </strong>
                                        </div>
                                    </div>

                                    <label className="manage-support__field-label">
                                        Nội dung báo cáo
                                    </label>

                                    <div className="manage-support__content">
                                        {selectedRequest.description}
                                    </div>

                                    <h4>Ảnh bằng chứng ban đầu</h4>

                                    <div className="manage-support__images">
                                        {getImageList(selectedRequest.attachments)
                                            .filter(item => !item?.verificationId)
                                            .map((image, index) => {
                                                const imageUrl = getImageUrl(image);

                                                if (!imageUrl) return null;

                                                return (
                                                    <a
                                                        key={image.attachmentId || index}
                                                        href={imageUrl}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                    >
                                                        <img
                                                            src={imageUrl}
                                                            alt={`Bằng chứng ${index + 1}`}
                                                        />
                                                    </a>
                                                );
                                            })}

                                        {getImageList(selectedRequest.attachments)
                                            .filter(item => !item?.verificationId)
                                            .length === 0 && (
                                                <span>Không có ảnh bằng chứng</span>
                                            )}
                                    </div>
                                </section>

                                {/* CÁC BÊN LIÊN QUAN */}
                                <section className="manage-support__section">
                                    <h4>Thông tin các bên liên quan đến đơn hàng</h4>

                                    <div className="manage-support__info-grid">
                                        {TYPE_OPTIONS.map(type => {
                                            const person = getParticipantDescription(
                                                selectedRequest,
                                                type.value
                                            );

                                            return (
                                                <div key={type.value}>
                                                    <label>{type.label}</label>

                                                    <strong>
                                                        {person.name || "Chưa có thông tin"}
                                                    </strong>

                                                    <small>
                                                        SĐT: {person.phone || "Chưa có"}
                                                    </small>

                                                    <small>
                                                        ID: {person.id ?? "Chưa có"}
                                                    </small>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </section>

                                {/* QUÁ TRÌNH XÁC MINH */}
                                <section className="manage-support__section">
                                    <div className="manage-support__section-heading">
                                        <h4>Quá trình xác minh</h4>

                                        {canCreateVerification(selectedRequest) && (
                                            <button
                                                className="manage-support__primary-btn"
                                                onClick={openVerificationForm}
                                            >
                                                <FaPaperPlane />
                                                Yêu cầu xác minh
                                            </button>
                                        )}
                                    </div>

                                    {(selectedRequest.verifications || []).length === 0 ? (
                                        <p className="manage-support__muted">
                                            Chưa có yêu cầu xác minh nào
                                        </p>
                                    ) : (
                                        selectedRequest.verifications.map(verification => {
                                            const verificationImages =
                                                getVerificationImages(
                                                    selectedRequest,
                                                    verification
                                                );

                                            const targetPerson = getParticipantDescription(
                                                selectedRequest,
                                                verification.targetType
                                            );

                                            return (
                                                <div
                                                    className="manage-support__verification"
                                                    key={verification.verificationId}
                                                >
                                                    <div className="manage-support__verification-heading">
                                                        <strong>
                                                            Yêu cầu #{verification.verificationId}
                                                        </strong>

                                                        <span
                                                            className={`manage-support__status manage-support__status--${String(
                                                                verification.status
                                                            ).toLowerCase()}`}
                                                        >
                                                            {verification.status === "PENDING"
                                                                ? "Chờ phản hồi"
                                                                : verification.status === "SUBMITTED"
                                                                    ? "Đã phản hồi"
                                                                    : "Đã hủy"}
                                                        </span>
                                                    </div>

                                                    <p>
                                                        <strong>Người được yêu cầu:</strong>{" "}
                                                        {getTypeLabel(verification.targetType)}
                                                    </p>

                                                    <p>
                                                        <strong>Họ tên:</strong>{" "}
                                                        {targetPerson.name || "Chưa có thông tin"}
                                                    </p>

                                                    <p>
                                                        <strong>Số điện thoại:</strong>{" "}
                                                        {targetPerson.phone || "Chưa có thông tin"}
                                                    </p>

                                                    <p>
                                                        <strong>ID:</strong>{" "}
                                                        {verification.targetId}
                                                    </p>

                                                    <p><strong>Nội dung yêu cầu:</strong></p>

                                                    <div className="manage-support__content">
                                                        {verification.requestContent}
                                                    </div>

                                                    <p><strong>Nội dung giải trình:</strong></p>

                                                    <div className="manage-support__content">
                                                        {verification.responseContent ||
                                                            "Chưa có nội dung phản hồi"}
                                                    </div>

                                                    {verification.respondedAt && (
                                                        <small>
                                                            Thời gian phản hồi:{" "}
                                                            {formatDate(verification.respondedAt)}
                                                        </small>
                                                    )}

                                                    <p>
                                                        <strong>Ảnh đính kèm phản hồi:</strong>
                                                    </p>

                                                    <div className="manage-support__images">
                                                        {verificationImages.length > 0 ? (
                                                            verificationImages.map((image, index) => {
                                                                const imageUrl = getImageUrl(image);

                                                                return (
                                                                    <a
                                                                        key={image.attachmentId || index}
                                                                        href={imageUrl}
                                                                        target="_blank"
                                                                        rel="noreferrer"
                                                                    >
                                                                        <img
                                                                            src={imageUrl}
                                                                            alt={`Ảnh giải trình ${index + 1}`}
                                                                            onError={(e) => {
                                                                                console.error(
                                                                                    "Không tải được ảnh:",
                                                                                    imageUrl
                                                                                );

                                                                                e.target.style.display = "none";
                                                                            }}
                                                                        />
                                                                    </a>
                                                                );
                                                            })
                                                        ) : (
                                                            <span>Chưa có ảnh giải trình</span>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })
                                    )}
                                </section>

                                {/* QUYẾT ĐỊNH */}
                                <section className="manage-support__section">
                                    <h4>Quyết định xử lý</h4>

                                    {selectedRequest.responsibleType ||
                                    selectedRequest.resolutionType ? (
                                        <div className="manage-support__decision">
                                            <p>
                                                <strong>Phương thức xử lý:</strong>{" "}
                                                {getResolutionLabel(selectedRequest)}
                                            </p>

                                            {selectedRequest.responsibleType && (
                                                <p>
                                                    <strong>Bên chịu trách nhiệm:</strong>{" "}
                                                    {getTypeLabel(selectedRequest.responsibleType)}
                                                </p>
                                            )}

                                            {selectedRequest.responsibleType &&
                                                selectedRequest.responsibleType !== "PLATFORM" && (
                                                    <>
                                                        <p>
                                                            <strong>Người chịu trách nhiệm:</strong>{" "}
                                                            {getParticipantDescription(
                                                                selectedRequest,
                                                                selectedRequest.responsibleType
                                                            ).name ||
                                                                (isFindNewShipperDecision(selectedRequest)
                                                                    ? "Shipper được phân công trước đó"
                                                                    : "Chưa có thông tin")}
                                                        </p>

                                                        <p>
                                                            <strong>Số điện thoại:</strong>{" "}
                                                            {getParticipantDescription(
                                                                selectedRequest,
                                                                selectedRequest.responsibleType
                                                            ).phone || "Chưa có thông tin"}
                                                        </p>

                                                        <p>
                                                            <strong>ID:</strong>{" "}
                                                            {selectedRequest.responsibleId ?? "Chưa có"}
                                                        </p>
                                                    </>
                                                )}

                                            {isFindNewShipperDecision(selectedRequest) ? (
                                                <>
                                                    <p>
                                                        <strong>Trạng thái giao hàng sau xử lý:</strong>{" "}
                                                        Chờ shipper mới nhận đơn (WAITING)
                                                    </p>

                                                    <p>
                                                        <strong>Hoàn tiền:</strong>{" "}
                                                        Không thực hiện
                                                    </p>
                                                </>
                                            ) : isWaitingLaterDecision(selectedRequest) ? (
                                                <>
                                                    <p>
                                                        <strong>Trạng thái giao hàng sau xử lý:</strong>{" "}
                                                        Chờ giao sau (WAITING_LATER)
                                                    </p>

                                                    <p>
                                                        <strong>Hoàn tiền:</strong>{" "}
                                                        Không thực hiện
                                                    </p>
                                                </>
                                            ) : isCancelOrderDecision(selectedRequest) ? (
                                                <>
                                                    <p>
                                                        <strong>Trạng thái đơn hàng sau xử lý:</strong>{" "}
                                                        Đã hủy (CANCELLED)
                                                    </p>

                                                    <p>
                                                        <strong>Trạng thái giao hàng:</strong>{" "}
                                                        Thất bại (FAILED)
                                                    </p>

                                                    <p>
                                                        <strong>Hoàn tiền:</strong>{" "}
                                                        Không thực hiện
                                                    </p>
                                                </>
                                            ) : (
                                                <>
                                                    <p>
                                                        <strong>Số tiền hoàn:</strong>{" "}
                                                        {formatMoney(selectedRequest.refundAmount)}
                                                    </p>

                                                    <p>
                                                        <strong>Trạng thái hoàn tiền:</strong>{" "}
                                                        {getRefundLabel(selectedRequest.refundStatus)}
                                                    </p>
                                                </>
                                            )}

                                            <p>
                                                <strong>Lý do quyết định:</strong>
                                            </p>

                                            <div className="manage-support__content">
                                                {selectedRequest.decisionReason || "Chưa có"}
                                            </div>
                                        </div>
                                    ) : (
                                        <p className="manage-support__muted">
                                            Admin chưa đưa ra quyết định
                                        </p>
                                    )}

                                    {canMakeDecision(selectedRequest) && (
                                        <button
                                            className="manage-support__decision-btn"
                                            onClick={openDecisionForm}
                                        >
                                            <FaGavel />
                                            Đưa ra quyết định
                                        </button>
                                    )}
                                </section>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* MODAL YÊU CẦU XÁC MINH */}
            {showVerificationForm && (
                <div
                    className="manage-support__overlay"
                    onClick={() => {
                        if (!submitting) setShowVerificationForm(false);
                    }}
                >
                    <form
                        className="manage-support__form-modal"
                        onClick={(e) => e.stopPropagation()}
                        onSubmit={handleCreateVerification}
                    >
                        <div className="manage-support__modal-header">
                            <h3>Yêu cầu xác minh</h3>

                            <button
                                type="button"
                                onClick={() => setShowVerificationForm(false)}
                                disabled={submitting}
                            >
                                <FaTimes />
                            </button>
                        </div>

                        <div className="manage-support__form-body">
                            <label>Chọn bên cần xác minh</label>

                            <select
                                value={verificationForm.targetType}
                                onChange={(e) =>
                                    setVerificationForm({
                                        ...verificationForm,
                                        targetType: e.target.value
                                    })
                                }
                            >
                                {TYPE_OPTIONS.map(item => (
                                    <option key={item.value} value={item.value}>
                                        {item.label}
                                    </option>
                                ))}
                            </select>

                            <div className="manage-support__content">
                                <p>
                                    <strong>Họ tên:</strong>{" "}
                                    {selectedVerificationPerson?.name ||
                                        "Không tìm thấy thông tin"}
                                </p>

                                <p>
                                    <strong>Số điện thoại:</strong>{" "}
                                    {selectedVerificationPerson?.phone ||
                                        "Không tìm thấy thông tin"}
                                </p>

                                <p>
                                    <strong>ID:</strong>{" "}
                                    {selectedVerificationPerson?.id ?? "Không tìm thấy ID"}
                                </p>
                            </div>

                            {!selectedVerificationPerson?.id && (
                                <small>
                                    Không tìm thấy người này trong đơn hàng.
                                    Vui lòng kiểm tra lại dữ liệu đơn hàng.
                                </small>
                            )}

                            <label>Nội dung yêu cầu</label>

                            <textarea
                                rows="5"
                                value={verificationForm.requestContent}
                                onChange={(e) =>
                                    setVerificationForm({
                                        ...verificationForm,
                                        requestContent: e.target.value
                                    })
                                }
                                placeholder="Nhập nội dung cần người này giải trình..."
                                required
                            />

                            <button
                                type="submit"
                                className="manage-support__primary-btn"
                                disabled={
                                    submitting ||
                                    !selectedVerificationPerson?.id
                                }
                            >
                                <FaPaperPlane />
                                {submitting ? "Đang gửi..." : "Gửi yêu cầu"}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* MODAL QUYẾT ĐỊNH */}
            {showDecisionForm && (
                <div
                    className="manage-support__overlay"
                    onClick={() => {
                        if (!submitting) setShowDecisionForm(false);
                    }}
                >
                    <form
                        className="manage-support__form-modal"
                        onClick={(e) => e.stopPropagation()}
                        onSubmit={handleMakeDecision}
                    >
                        <div className="manage-support__modal-header">
                            <h3>Quyết định xử lý báo cáo</h3>

                            <button
                                type="button"
                                onClick={() => setShowDecisionForm(false)}
                                disabled={submitting}
                            >
                                <FaTimes />
                            </button>
                        </div>

                        <div className="manage-support__form-body">

                            <label>Phương thức xử lý</label>

                            <select
                                value={decisionForm.resolutionType}
                                onChange={(e) =>
                                    setDecisionForm(prev => ({
                                        ...prev,
                                        resolutionType: e.target.value
                                    }))
                                }
                            >
                                {RESOLUTION_OPTIONS.map(item => (
                                    <option key={item.value} value={item.value}>
                                        {item.label}
                                    </option>
                                ))}
                            </select>

                            <small>
                                {selectedResolution?.description}
                            </small>

                            {/* FORM HOÀN TIỀN */}
                            {isRefundResolution && (
                                <>
                                    <label>Bên chịu trách nhiệm</label>

                                    <select
                                        value={decisionForm.responsibleType}
                                        onChange={(e) =>
                                            handleResponsibleChange(e.target.value)
                                        }
                                    >
                                        {RESPONSIBLE_OPTIONS.map(item => (
                                            <option
                                                key={item.value}
                                                value={item.value}
                                            >
                                                {item.label}
                                            </option>
                                        ))}
                                    </select>

                                    {decisionForm.responsibleType === "PLATFORM" ? (
                                        <div className="manage-support__content">
                                            Nền tảng chịu trách nhiệm. Không cần chọn
                                            tài khoản cụ thể.
                                        </div>
                                    ) : (
                                        <div className="manage-support__content">
                                            <p>
                                                <strong>Họ tên:</strong>{" "}
                                                {selectedResponsiblePerson?.name ||
                                                    "Không tìm thấy thông tin"}
                                            </p>

                                            <p>
                                                <strong>Số điện thoại:</strong>{" "}
                                                {selectedResponsiblePerson?.phone ||
                                                    "Không tìm thấy thông tin"}
                                            </p>

                                            <p>
                                                <strong>ID:</strong>{" "}
                                                {selectedResponsiblePerson?.id ??
                                                    "Không tìm thấy ID"}
                                            </p>
                                        </div>
                                    )}

                                    {decisionForm.responsibleType !== "PLATFORM" &&
                                        !selectedResponsiblePerson?.id && (
                                            <small>
                                                Không tìm thấy bên này trong đơn hàng.
                                                Không thể lưu quyết định cho đến khi
                                                có ID hợp lệ.
                                            </small>
                                        )}

                                    <label>Số tiền hoàn cho khách hàng (VNĐ)</label>

                                    <input
                                        type="text"
                                        value={formatMoney(
                                            decisionForm.responsibleType === "CUSTOMER"
                                                ? 0
                                                : getOrderAmount(selectedRequest)
                                        )}
                                        readOnly
                                    />

                                    <small>
                                        {decisionForm.responsibleType === "CUSTOMER"
                                            ? "Khách hàng chịu trách nhiệm nên không hoàn tiền."
                                            : "Số tiền dự kiến được tính theo giao dịch thanh toán của đơn hàng. Backend sẽ xác định số tiền thực tế có thể hoàn qua PayPal."}
                                    </small>
                                </>
                            )}

                            {/* THÔNG TIN CHỜ GIAO SAU */}
                            {isDeliveryStatusResolution && (
                                <div className="manage-support__content">
                                    <p>
                                        <strong>Đơn hàng:</strong>{" "}
                                        {selectedRequest?.orderCode}
                                    </p>

                                    <p>
                                        <strong>Trạng thái giao hàng:</strong>{" "}
                                        {selectedResolution.deliveryStatus}
                                    </p>

                                    <p>
                                        Giữ shipper hiện tại. Shipper có thể tiếp tục nhận đơn khác.
                                    </p>

                                    <p>
                                        <strong>Hoàn tiền:</strong>{" "}
                                        Không thực hiện
                                    </p>
                                </div>
                            )}

                            {/* THÔNG TIN HỦY ĐƠN */}
                            {isCancelOrderResolution && (
                                <div className="manage-support__content">
                                    <p>
                                        <strong>Đơn hàng:</strong>{" "}
                                        {selectedRequest?.orderCode}
                                    </p>

                                    <p>
                                        <strong>Khách hàng:</strong>{" "}
                                        {getOrderParticipant(
                                            selectedRequest,
                                            "CUSTOMER"
                                        ).name || "Chưa có thông tin"}
                                    </p>

                                    <p>
                                        <strong>ID khách hàng:</strong>{" "}
                                        {getOrderParticipant(
                                            selectedRequest,
                                            "CUSTOMER"
                                        ).id ?? "Chưa có ID"}
                                    </p>

                                    <p>
                                        <strong>Trạng thái đơn hàng:</strong>{" "}
                                        CANCELLED
                                    </p>

                                    <p>
                                        <strong>Trạng thái giao hàng:</strong>{" "}
                                        FAILED
                                    </p>

                                    <p>
                                        <strong>Hoàn tiền:</strong>{" "}
                                        Không thực hiện
                                    </p>
                                </div>
                            )}

                            {/* THÔNG TIN TÌM SHIPPER MỚI */}
                            {decisionForm.resolutionType === "FIND_NEW_SHIPPER" && (
                                <div className="manage-support__content">
                                    <p>
                                        <strong>Đơn hàng:</strong>{" "}
                                        {selectedRequest?.orderCode}
                                    </p>

                                    <p>
                                        Hệ thống sẽ gỡ shipper đang được phân công để shipper khác có thể nhận đơn.
                                    </p>
                                </div>
                            )}

                            <label>Lý do quyết định</label>

                            <textarea
                                rows="5"
                                value={decisionForm.decisionReason}
                                onChange={(e) =>
                                    setDecisionForm(prev => ({
                                        ...prev,
                                        decisionReason: e.target.value
                                    }))
                                }
                                placeholder="Nhập căn cứ và lý do đưa ra quyết định..."
                                required
                            />

                            <button
                                type="submit"
                                className="manage-support__decision-btn"
                                disabled={
                                    submitting ||
                                    !decisionForm.decisionReason.trim() ||
                                    (
                                        isRefundResolution &&
                                        decisionForm.responsibleType !== "PLATFORM" &&
                                        !selectedResponsiblePerson?.id
                                    ) ||
                                    (
                                        isRefundResolution &&
                                        decisionForm.responsibleType !== "CUSTOMER" &&
                                        getOrderAmount(selectedRequest) <= 0
                                    ) ||
                                    (
                                        isCancelOrderResolution &&
                                        !getOrderParticipant(
                                            selectedRequest,
                                            "CUSTOMER"
                                        ).id
                                    )
                                }
                            >
                                <FaGavel />
                                {submitting
                                    ? "Đang xử lý..."
                                    : selectedResolution?.type === "SHIPPER"
                                        ? "Xác nhận tìm shipper mới"
                                        : selectedResolution?.value === "WAITING_LATER"
                                            ? "Xác nhận chờ giao sau"
                                            : isCancelOrderResolution
                                                ? "Xác nhận hủy đơn"
                                                : selectedResolution?.type === "REFUND"
                                                    ? "Xác nhận hoàn tiền"
                                                    : "Xác nhận quyết định"}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}

export default ManageSupport;
