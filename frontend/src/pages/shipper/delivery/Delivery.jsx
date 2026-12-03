
import { useEffect, useMemo, useState } from "react";

import {
    FaSearch,
    FaEye,
    FaMapMarkerAlt,
    FaUtensils,
    FaClock,
    FaClipboardList,
    FaTimes,
    FaCheck,
    FaSyncAlt,
    FaUser,
    FaPhone,
    FaExclamationTriangle,
    FaTruck,
    FaCamera,
    FaFileAlt
} from "react-icons/fa";

import { toast } from "react-toastify";

import deliveryApi from "../../../api/deliveryApi";
import supportApi from "../../../api/supportApi";

import DeliveryImageModal from "../../../components/delivery-modal/DeliveryModal";
import SupportForm from "../../../components/support/SupportForm";

import "./delivery.css";

// ==========================================
// CẤU HÌNH TAB
// ==========================================

const deliveryTabs = [
    { value: "AVAILABLE", label: "Đơn chờ nhận" },
    { value: "ACTIVE", label: "Đang giao" },
    { value: "WAITING_LATER", label: "Chờ giao sau" },
    { value: "FAILED", label: "Gặp sự cố" },
    { value: "COMPLETED", label: "Hoàn thành" },
    { value: "VERIFICATIONS", label: "Yêu cầu xác minh" }
];

// ==========================================
// HÀM ĐỊNH DẠNG
// ==========================================

const formatMoney = (value) => {
    return Number(value || 0).toLocaleString("vi-VN") + " đ";
};

const formatDistance = (value) => {
    if (value === null || value === undefined || value === "") {
        return "--";
    }

    const distance = Number(value);

    if (!Number.isFinite(distance)) {
        return "--";
    }

    return `${distance.toFixed(2)} km`;
};

const getShippingFee = (delivery) => {
    return Number(
        delivery?.shippingFee ??
        delivery?.deliveryFee ??
        0
    );
};

const getShippingDistance = (delivery) => {
    return (
        delivery?.deliveryDistance ??
        delivery?.distance ??
        null
    );
};

const formatDate = (value) => {
    if (!value) return "--";

    const normalizedValue =
        typeof value === "string" &&
        value.includes(" ") &&
        !value.includes("T")
            ? value.replace(" ", "T")
            : value;

    const date = new Date(normalizedValue);

    if (Number.isNaN(date.getTime())) return "--";

    return date.toLocaleString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
};

const getDeliveryStatus = (delivery) => {
    return String(
        delivery?.deliveryStatus ||
        delivery?.status ||
        ""
    ).toUpperCase();
};

const getDeliveryStatusLabel = (status) => {
    const statuses = {
        WAITING: "Chờ shipper",
        ASSIGNED: "Đã nhận đơn",
        PICKED_UP: "Đã lấy hàng",
        DELIVERING: "Đang giao",
        WAITING_LATER: "Chờ giao sau",
        DELIVERED: "Đã giao thành công",
        FAILED: "Giao hàng gặp sự cố",
        CANCELLED: "Đã hủy giao hàng"
    };

    return statuses[String(status || "").toUpperCase()] ||
        status ||
        "--";
};

const getOrderStatusLabel = (status) => {
    const statuses = {
        PREPARING: "Quán đang chuẩn bị",
        READY: "Đã chuẩn bị xong",
        COMPLETED: "Hoàn thành"
    };

    return statuses[String(status || "").toUpperCase()] ||
        status ||
        "--";
};

const getPaymentStatusLabel = (status) => {
    const statuses = {
        PAID: "Đã thanh toán",
        UNPAID: "Chưa thanh toán",
        FAILED: "Thanh toán thất bại",
        REFUNDED: "Đã hoàn tiền",
        REFUND_PENDING: "Đang chờ hoàn tiền"
    };

    return statuses[String(status || "").toUpperCase()] ||
        status ||
        "--";
};

const getVerificationStatusLabel = (status) => {
    const statuses = {
        PENDING: "Chờ phản hồi",
        SUBMITTED: "Đã phản hồi",
        CANCELLED: "Đã hủy"
    };

    return statuses[String(status || "").toUpperCase()] ||
        status ||
        "--";
};

// ==========================================
// MỞ GOOGLE MAPS
// ==========================================

const openGoogleMaps = (address) => {
    if (!address || !String(address).trim()) {
        toast.warning("Không tìm thấy địa chỉ để chỉ đường.");
        return;
    }

    const destination = encodeURIComponent(
        String(address).trim()
    );

    const googleMapsUrl =
        `https://www.google.com/maps/dir/?api=1&destination=${destination}&travelmode=driving`;

    window.open(
        googleMapsUrl,
        "_blank",
        "noopener,noreferrer"
    );
};

// ==========================================
// COMPONENT DELIVERY
// ==========================================

function Delivery() {
    // ==========================================
    // STATE
    // ==========================================

    const [activeTab, setActiveTab] = useState("AVAILABLE");

    const [availableDeliveries, setAvailableDeliveries] = useState([]);
    const [myDeliveries, setMyDeliveries] = useState([]);

    const [myVerifications, setMyVerifications] = useState([]);

    const [keyword, setKeyword] = useState("");

    const [selectedDelivery, setSelectedDelivery] = useState(null);
    const [selectedDeliveryMode, setSelectedDeliveryMode] =
        useState("AVAILABLE");

    const [selectedVerification, setSelectedVerification] =
        useState(null);

    const [showVerificationForm, setShowVerificationForm] =
        useState(false);

    const [showSupportForm, setShowSupportForm] = useState(false);

    const [loading, setLoading] = useState(true);
    const [detailLoading, setDetailLoading] = useState(false);

    const [acceptingId, setAcceptingId] = useState(null);
    const [updatingStatus, setUpdatingStatus] = useState(false);

    const [showFailureModal, setShowFailureModal] = useState(false);
    const [failureReason, setFailureReason] = useState("");
    const [failureDescription, setFailureDescription] = useState("");

    const [imageModalType, setImageModalType] = useState(null);
    const [uploadingImages, setUploadingImages] = useState(false);

    const [error, setError] = useState("");

    // ==========================================
    // LẤY DANH SÁCH ĐƠN CHỜ NHẬN
    // ==========================================

    const fetchAvailableDeliveries = async () => {
        const response = await deliveryApi.getAvailableDeliveries();

        if (!response.data?.success) {
            throw new Error(
                response.data?.message ||
                "Không thể lấy danh sách đơn chờ nhận"
            );
        }

        setAvailableDeliveries(
            Array.isArray(response.data.data)
                ? response.data.data
                : []
        );
    };

    // ==========================================
    // LẤY DANH SÁCH ĐƠN CỦA SHIPPER
    // ==========================================

    const fetchMyDeliveries = async () => {
        const response = await deliveryApi.getMyDeliveries();

        if (!response.data?.success) {
            throw new Error(
                response.data?.message ||
                "Không thể lấy danh sách đơn đã nhận"
            );
        }

        setMyDeliveries(
            Array.isArray(response.data.data)
                ? response.data.data
                : []
        );
    };

    // ==========================================
    // LẤY YÊU CẦU XÁC MINH CỦA SHIPPER
    // ==========================================

    const fetchMyVerifications = async () => {
        const response = await supportApi.getMyVerifications();

        if (!response.data?.success) {
            throw new Error(
                response.data?.message ||
                "Không thể lấy danh sách yêu cầu xác minh"
            );
        }

        const data =
            response.data.data?.verifications ||
            response.data.data?.data ||
            response.data.data;

        setMyVerifications(
            Array.isArray(data) ? data : []
        );
    };

    // ==========================================
    // LẤY DANH SÁCH THEO TAB
    // ==========================================

    const fetchDeliveries = async () => {
        try {
            setLoading(true);
            setError("");

            if (activeTab === "AVAILABLE") {
                await fetchAvailableDeliveries();
            } else if (activeTab === "VERIFICATIONS") {
                await fetchMyVerifications();
            } else {
                await fetchMyDeliveries();
            }
        } catch (err) {
            console.error("Lỗi lấy dữ liệu:", err);

            const message =
                err.response?.data?.message ||
                err.message ||
                "Không thể tải dữ liệu";

            setError(message);
            toast.error(message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchDeliveries();
    }, [activeTab]);

    // ==========================================
    // LỌC ĐƠN THEO TAB
    // ==========================================

    const tabDeliveries = useMemo(() => {
        if (activeTab === "AVAILABLE") {
            return availableDeliveries;
        }

        if (activeTab === "ACTIVE") {
            return myDeliveries.filter((delivery) =>
                ["ASSIGNED", "PICKED_UP", "DELIVERING"].includes(
                    getDeliveryStatus(delivery)
                )
            );
        }

        if (activeTab === "WAITING_LATER") {
            return myDeliveries.filter(
                (delivery) =>
                    getDeliveryStatus(delivery) === "WAITING_LATER"
            );
        }

        if (activeTab === "FAILED") {
            return myDeliveries.filter(
                (delivery) =>
                    getDeliveryStatus(delivery) === "FAILED"
            );
        }

        if (activeTab === "COMPLETED") {
            return myDeliveries.filter(
                (delivery) =>
                    getDeliveryStatus(delivery) === "DELIVERED"
            );
        }

        return [];
    }, [
        activeTab,
        availableDeliveries,
        myDeliveries
    ]);

    // ==========================================
    // TÌM KIẾM ĐƠN HÀNG
    // ==========================================

    const filteredDeliveries = useMemo(() => {
        const search = keyword.trim().toLowerCase();

        if (!search) return tabDeliveries;

        return tabDeliveries.filter((delivery) =>
            String(delivery.orderCode || "")
                .toLowerCase()
                .includes(search) ||
            String(delivery.businessName || "")
                .toLowerCase()
                .includes(search)
        );
    }, [tabDeliveries, keyword]);

    // ==========================================
    // TÌM KIẾM YÊU CẦU XÁC MINH
    // ==========================================

    const filteredVerifications = useMemo(() => {
        const search = keyword.trim().toLowerCase();

        if (!search) return myVerifications;

        return myVerifications.filter((item) =>
            String(item.requestId || "")
                .toLowerCase()
                .includes(search) ||
            String(item.orderId || "")
                .toLowerCase()
                .includes(search) ||
            String(item.requestContent || "")
                .toLowerCase()
                .includes(search) ||
            String(item.orderCode || "")
                .toLowerCase()
                .includes(search)
        );
    }, [myVerifications, keyword]);

    // ==========================================
    // ĐỔI TAB
    // ==========================================

    const handleChangeTab = (tab) => {
        if (activeTab === tab) return;

        if (
            uploadingImages ||
            updatingStatus ||
            acceptingId !== null
        ) {
            return;
        }

        setActiveTab(tab);
        setKeyword("");

        setSelectedDelivery(null);
        setSelectedVerification(null);

        setShowSupportForm(false);
        setShowVerificationForm(false);

        setImageModalType(null);
        setShowFailureModal(false);

        setFailureReason("");
        setFailureDescription("");

        setError("");
    };

    // ==========================================
    // THỜI GIAN HIỂN THỊ TRÊN CARD
    // ==========================================

    const getDeliveryTime = (delivery) => {
        if (activeTab === "AVAILABLE") {
            return delivery.createdAt;
        }

        if (activeTab === "ACTIVE") {
            return delivery.assignedAt;
        }

        if (activeTab === "WAITING_LATER") {
            return (
                delivery.waitingLaterAt ||
                delivery.updatedAt ||
                delivery.assignedAt ||
                delivery.createdAt
            );
        }

        if (activeTab === "FAILED") {
            return delivery.failedAt;
        }

        if (activeTab === "COMPLETED") {
            return delivery.deliveredAt;
        }

        return null;
    };

    const getDeliveryTimeLabel = () => {
        switch (activeTab) {
            case "AVAILABLE":
                return "Thời gian tạo đơn";
            case "ACTIVE":
                return "Thời gian nhận đơn";
            case "WAITING_LATER":
                return "Thời gian chuyển sang chờ giao sau";
            case "FAILED":
                return "Thời gian gặp sự cố";
            case "COMPLETED":
                return "Thời gian hoàn thành";
            default:
                return "Thời gian";
        }
    };

    // ==========================================
    // LẤY ẢNH THEO LOẠI
    // ==========================================

    const getDeliveryImages = (imageType) => {
        return (selectedDelivery?.images || []).filter(
            (image) =>
                String(image.imageType || "").toUpperCase() ===
                imageType
        );
    };

    const pickupImages = getDeliveryImages("PICKUP");
    const deliveryImages = getDeliveryImages("DELIVERY");

    // ==========================================
    // MỞ / ĐÓNG MODAL ẢNH
    // ==========================================

    const openImageModal = (imageType) => {
        if (!selectedDelivery || uploadingImages) return;

        setImageModalType(imageType);
    };

    const closeImageModal = () => {
        if (uploadingImages) return;

        setImageModalType(null);
    };

    // ==========================================
    // TẢI ẢNH XÁC MINH GIAO HÀNG
    // ==========================================

    const handleUploadDeliveryImages = async (imageType, files) => {
        if (!selectedDelivery || uploadingImages) return;

        if (!files || files.length === 0) {
            toast.warning("Vui lòng chụp hoặc chọn ít nhất một ảnh.");
            return;
        }

        const deliveryId = selectedDelivery.deliveryId;

        const currentImages = (
            selectedDelivery.images || []
        ).filter(
            (image) =>
                String(image.imageType || "").toUpperCase() ===
                imageType
        );

        if (currentImages.length + files.length > 2) {
            toast.warning(
                `Mỗi đơn chỉ được có tối đa 2 ảnh ${imageType}.`
            );
            return;
        }

        try {
            setUploadingImages(true);

            const formData = new FormData();

            formData.append("imageType", imageType);

            files.forEach((file) => {
                formData.append("images", file);
            });

            const response = await deliveryApi.uploadDeliveryImages(
                deliveryId,
                formData
            );

            if (!response.data?.success) {
                throw new Error(
                    response.data?.message || "Tải ảnh thất bại"
                );
            }

            const detailResponse =
                await deliveryApi.getDeliveryDetail(deliveryId);

            if (!detailResponse.data?.success) {
                throw new Error(
                    "Tải ảnh thành công nhưng không thể làm mới thông tin đơn hàng."
                );
            }

            setSelectedDelivery(detailResponse.data.data);
            setImageModalType(null);

            toast.success(
                imageType === "PICKUP"
                    ? "Đã tải ảnh xác minh nhận hàng thành công!"
                    : "Đã tải ảnh xác minh giao hàng thành công!"
            );
        } catch (err) {
            console.error("Lỗi tải ảnh xác minh:", err);

            toast.error(
                err.response?.data?.message ||
                err.message ||
                "Không thể tải ảnh xác minh"
            );
        } finally {
            setUploadingImages(false);
        }
    };

    // ==========================================
    // HIỂN THỊ ẢNH ĐÃ TẢI
    // ==========================================

    const renderImageGallery = (images, title) => {
        return (
            <div className="delivery-image-group">
                <h5>
                    {title} ({images.length}/2)
                </h5>

                {images.length > 0 ? (
                    <div className="delivery-image-gallery">
                        {images.map((image) => (
                            <a
                                key={image.imageId}
                                href={image.imageUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="delivery-image-item"
                            >
                                <img
                                    src={image.imageUrl}
                                    alt={title}
                                />
                            </a>
                        ))}
                    </div>
                ) : (
                    <p className="delivery-no-image">
                        Chưa có ảnh xác nhận.
                    </p>
                )}
            </div>
        );
    };

    // ==========================================
    // XEM CHI TIẾT ĐƠN
    // ==========================================

    const handleViewDetail = async (delivery) => {
        try {
            setDetailLoading(true);
            setSelectedDelivery(null);
            setImageModalType(null);

            const isAvailable = activeTab === "AVAILABLE";

            const response = isAvailable
                ? await deliveryApi.getAvailableDeliveryDetail(
                    delivery.deliveryId
                )
                : await deliveryApi.getDeliveryDetail(
                    delivery.deliveryId
                );

            if (!response.data?.success) {
                throw new Error(
                    response.data?.message ||
                    "Không thể lấy chi tiết đơn hàng"
                );
            }

            setSelectedDelivery(response.data.data);

            setSelectedDeliveryMode(
                isAvailable ? "AVAILABLE" : "MY_DELIVERY"
            );
        } catch (err) {
            console.error("Lỗi xem chi tiết đơn:", err);

            toast.error(
                err.response?.data?.message ||
                err.message ||
                "Không thể tải chi tiết đơn hàng"
            );

            await fetchDeliveries();
        } finally {
            setDetailLoading(false);
        }
    };

    // ==========================================
    // NHẬN ĐƠN
    // ==========================================

    const handleAcceptDelivery = async (delivery) => {
        if (acceptingId !== null) return;

        const confirmed = window.confirm(
            `Bạn có chắc muốn nhận giao đơn ${
                delivery.orderCode || delivery.orderId
            }?`
        );

        if (!confirmed) return;

        try {
            setAcceptingId(delivery.deliveryId);

            const response = await deliveryApi.acceptDelivery(
                delivery.deliveryId
            );

            if (!response.data?.success) {
                throw new Error(
                    response.data?.message || "Không thể nhận đơn"
                );
            }

            toast.success("Nhận đơn giao hàng thành công!");

            setSelectedDelivery(null);
            setImageModalType(null);

            await fetchAvailableDeliveries();
        } catch (err) {
            console.error("Lỗi nhận đơn:", err);

            toast.error(
                err.response?.data?.message ||
                err.message ||
                "Nhận đơn thất bại. Có thể shipper khác đã nhận đơn này."
            );

            await fetchAvailableDeliveries();
        } finally {
            setAcceptingId(null);
        }
    };

    // ==========================================
    // CẬP NHẬT TRẠNG THÁI GIAO HÀNG
    // ==========================================

    const handleUpdateDeliveryStatus = async (
        newStatus,
        reason = ""
    ) => {
        if (!selectedDelivery || updatingStatus) return;

        const deliveryId = selectedDelivery.deliveryId;

        if (
            newStatus === "PICKED_UP" &&
            pickupImages.length === 0
        ) {
            toast.warning(
                "Bạn cần tải ít nhất 1 ảnh xác minh nhận hàng trước."
            );
            return;
        }

        if (
            newStatus === "DELIVERED" &&
            deliveryImages.length === 0
        ) {
            toast.warning(
                "Bạn cần tải ít nhất 1 ảnh xác minh giao hàng trước."
            );
            return;
        }

        const statusMessages = {
            PICKED_UP: "Xác nhận bạn đã lấy hàng từ quán?",
            DELIVERING: "Xác nhận bắt đầu giao hàng cho khách?",
            DELIVERED: "Xác nhận bạn đã giao hàng thành công cho khách?"
        };

        if (newStatus !== "FAILED") {
            const confirmed = window.confirm(
                statusMessages[newStatus] ||
                "Bạn có chắc muốn cập nhật trạng thái?"
            );

            if (!confirmed) return;
        }

        try {
            setUpdatingStatus(true);

            const response =
                await deliveryApi.updateDeliveryStatus(
                    deliveryId,
                    {
                        newStatus,
                        ...(newStatus === "FAILED"
                            ? { failureReason: reason }
                            : {})
                    }
                );

            if (!response.data?.success) {
                throw new Error(
                    response.data?.message ||
                    "Không thể cập nhật trạng thái giao hàng"
                );
            }

            await fetchMyDeliveries();

            const detailResponse =
                await deliveryApi.getDeliveryDetail(deliveryId);

            if (detailResponse.data?.success) {
                setSelectedDelivery(detailResponse.data.data);
                setSelectedDeliveryMode("MY_DELIVERY");
            }

            setShowFailureModal(false);
            setFailureReason("");
            setFailureDescription("");

            if (newStatus === "PICKED_UP") {
                toast.success("Đã xác nhận lấy hàng thành công!");
            } else if (newStatus === "DELIVERING") {
                toast.success("Đã xác nhận bắt đầu giao hàng!");
            } else if (newStatus === "DELIVERED") {
                toast.success("Đơn hàng đã được hoàn thành!");
            } else if (newStatus === "FAILED") {
                toast.success("Đã cập nhật sự cố giao hàng!");
            }
        } catch (err) {
            console.error(
                "Lỗi cập nhật trạng thái giao hàng:",
                err
            );

            toast.error(
                err.response?.data?.message ||
                err.message ||
                "Cập nhật trạng thái thất bại"
            );

            try {
                await fetchMyDeliveries();
            } catch (refreshError) {
                console.error(
                    "Lỗi tải lại danh sách:",
                    refreshError
                );
            }
        } finally {
            setUpdatingStatus(false);
        }
    };

    // ==========================================
    // GỬI BÁO CÁO SỰ CỐ GIAO HÀNG
    // ==========================================

    const handleSubmitFailure = async () => {
        if (!failureReason) {
            toast.warning("Vui lòng chọn lý do gặp sự cố.");
            return;
        }

        let reason = failureReason;

        if (failureReason === "Lý do khác") {
            reason = failureDescription.trim();

            if (!reason) {
                toast.warning("Vui lòng nhập lý do cụ thể.");
                return;
            }
        } else if (failureDescription.trim()) {
            reason += ": " + failureDescription.trim();
        }

        await handleUpdateDeliveryStatus("FAILED", reason);
    };

    // ==========================================
    // ĐÓNG MODAL CHI TIẾT
    // ==========================================

    const closeDetail = () => {
        if (
            acceptingId !== null ||
            updatingStatus ||
            uploadingImages
        ) {
            return;
        }

        setSelectedDelivery(null);
        setImageModalType(null);
        setShowFailureModal(false);
    };

    // ==========================================
    // TRẠNG THÁI HIỂN THỊ TRÊN CARD
    // ==========================================

    const getCardStatus = (delivery) => {
        if (activeTab === "AVAILABLE") {
            return "Chờ nhận";
        }

        return getDeliveryStatusLabel(
            getDeliveryStatus(delivery)
        );
    };

    const currentStatus = getDeliveryStatus(selectedDelivery);

    const canReportFailure = [
        "ASSIGNED",
        "PICKED_UP",
        "DELIVERING"
    ].includes(currentStatus);

    // ==========================================
    // ĐỊA CHỈ QUÁN VÀ KHÁCH
    // ==========================================

    const businessAddress = selectedDelivery?.businessAddress;

    const customerAddress =
        selectedDelivery?.deliveryAddress ||
        selectedDelivery?.receiverAddress;

    // ==========================================
    // MỞ FORM BÁO CÁO SỰ CỐ HỖ TRỢ
    // ==========================================

    const handleOpenSupportForm = () => {
        if (!selectedDelivery?.orderId) {
            toast.error("Không tìm thấy mã đơn hàng.");
            return;
        }

        setShowSupportForm(true);
    };

    // ==========================================
    // MỞ FORM PHẢN HỒI XÁC MINH
    // ==========================================

    const handleOpenVerification = (verification) => {
        if (
            String(verification.status || "").toUpperCase() !==
            "PENDING"
        ) {
            toast.info("Yêu cầu xác minh này đã được phản hồi hoặc đã hủy.");
            return;
        }

        setSelectedVerification(verification);
        setShowVerificationForm(true);
    };

    // ==========================================
    // LÀM MỚI SAU KHI GỬI BÁO CÁO
    // ==========================================

    const handleSupportSuccess = async () => {
        setShowSupportForm(false);

        await Promise.all([
            fetchMyDeliveries(),
            fetchMyVerifications()
        ]);

        toast.success("Đã gửi báo cáo sự cố thành công.");
    };

    // ==========================================
    // LÀM MỚI SAU KHI PHẢN HỒI XÁC MINH
    // ==========================================

    const handleVerificationSuccess = async () => {
        setShowVerificationForm(false);
        setSelectedVerification(null);

        await fetchMyVerifications();

        toast.success("Đã gửi phản hồi xác minh thành công.");
    };

    // ==========================================
    // GIAO DIỆN
    // ==========================================

    return (
        <div className="delivery-page">

            {/* HEADER */}

            <div className="delivery-header">
                <div>
                    <h2>Quản lý giao hàng</h2>
                </div>

                <button
                    className="delivery-refresh-btn"
                    onClick={fetchDeliveries}
                    disabled={loading || updatingStatus}
                >
                    <FaSyncAlt />
                    Làm mới
                </button>
            </div>

            {/* TÌM KIẾM */}

            <div className="delivery-toolbar">
                <div className="delivery-search">
                    <FaSearch />

                    <input
                        type="text"
                        placeholder={
                            activeTab === "VERIFICATIONS"
                                ? "Tìm theo mã yêu cầu hoặc nội dung..."
                                : "Tìm theo mã đơn hoặc tên quán..."
                        }
                        value={keyword}
                        onChange={(event) =>
                            setKeyword(event.target.value)
                        }
                    />
                </div>

                <div className="delivery-count">
                    {activeTab === "VERIFICATIONS"
                        ? `${filteredVerifications.length} yêu cầu`
                        : `${filteredDeliveries.length} đơn hàng`}
                </div>
            </div>

            {/* TABS */}

            <div className="delivery-status-tabs">
                {deliveryTabs.map((tab) => (
                    <button
                        key={tab.value}
                        className={
                            activeTab === tab.value ? "active" : ""
                        }
                        onClick={() => handleChangeTab(tab.value)}
                        disabled={
                            uploadingImages ||
                            updatingStatus ||
                            acceptingId !== null
                        }
                    >
                        {tab.label}

                        {tab.value === "VERIFICATIONS" &&
                            myVerifications.filter(
                                (item) =>
                                    String(item.status || "").toUpperCase() ===
                                    "PENDING"
                            ).length > 0 && (
                                <span className="verification-count">
                                    {
                                        myVerifications.filter(
                                            (item) =>
                                                String(item.status || "").toUpperCase() ===
                                                "PENDING"
                                        ).length
                                    }
                                </span>
                            )}
                    </button>
                ))}
            </div>

            {/* DANH SÁCH YÊU CẦU XÁC MINH */}

            {activeTab === "VERIFICATIONS" ? (
                <div className="delivery-list">
                    {loading ? (
                        <div className="delivery-empty">
                            <p>Đang tải yêu cầu xác minh...</p>
                        </div>
                    ) : error ? (
                        <div className="delivery-empty">
                            <h3>Không thể tải dữ liệu</h3>
                            <p>{error}</p>

                            <button onClick={fetchDeliveries}>
                                Thử lại
                            </button>
                        </div>
                    ) : filteredVerifications.length === 0 ? (
                        <div className="delivery-empty">
                            <FaClipboardList />

                            <h3>Không có yêu cầu xác minh</h3>

                            <p>
                                Khi quản trị viên yêu cầu bạn cung cấp
                                thông tin về một sự cố, yêu cầu sẽ xuất hiện tại đây.
                            </p>
                        </div>
                    ) : (
                        <div className="delivery-grid">
                            {filteredVerifications.map((verification) => {
                                const status = String(
                                    verification.status || ""
                                ).toUpperCase();

                                return (
                                    <div
                                        className="delivery-card"
                                        key={verification.verificationId}
                                    >
                                        <div className="delivery-card-main">
                                            <div className="delivery-card-header">
                                                <div>
                                                    <span className="delivery-card-label">
                                                        Yêu cầu xác minh
                                                    </span>

                                                    <strong>
                                                        #{verification.verificationId}
                                                    </strong>
                                                </div>
                                            </div>

                                            <div className="delivery-card-info">
                                                <div className="delivery-info-row">
                                                    <FaClipboardList />

                                                    <span>
                                                        Mã báo cáo:{" "}
                                                        {verification.requestId || "--"}
                                                    </span>
                                                </div>

                                                <div className="delivery-info-row">
                                                    <FaTruck />

                                                    <span>
                                                        Mã đơn hàng:{" "}
                                                        {verification.orderCode ||
                                                            verification.orderId ||
                                                            "--"}
                                                    </span>
                                                </div>

                                                <div className="delivery-info-row">
                                                    <FaClock />

                                                    <span>
                                                        Ngày yêu cầu:{" "}
                                                        {formatDate(verification.createdAt)}
                                                    </span>
                                                </div>

                                                <div className="delivery-info-row">
                                                    <FaFileAlt />

                                                    <span>
                                                        {verification.requestContent ||
                                                            "Quản trị viên yêu cầu bạn cung cấp thông tin xác minh."}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="delivery-card-side">
                                            <div className="delivery-order-status">
                                                <strong
                                                    className={
                                                        status === "PENDING"
                                                            ? "status-delivering"
                                                            : status === "SUBMITTED"
                                                                ? "status-delivered"
                                                                : "status-failed"
                                                    }
                                                >
                                                    {getVerificationStatusLabel(status)}
                                                </strong>
                                            </div>

                                            <div className="delivery-card-actions">
                                                <button
                                                    className="delivery-detail-btn"
                                                    onClick={() =>
                                                        handleOpenVerification(verification)
                                                    }
                                                    disabled={status !== "PENDING"}
                                                >
                                                    <FaEye />
                                                    {status === "PENDING"
                                                        ? "Phản hồi xác minh"
                                                        : "Đã phản hồi"}
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            ) : (
                /* DANH SÁCH ĐƠN GIAO HÀNG */

                <div className="delivery-list">
                    {loading ? (
                        <div className="delivery-empty">
                            <p>Đang tải danh sách đơn hàng...</p>
                        </div>
                    ) : error ? (
                        <div className="delivery-empty">
                            <h3>Không thể tải dữ liệu</h3>
                            <p>{error}</p>

                            <button onClick={fetchDeliveries}>
                                Thử lại
                            </button>
                        </div>
                    ) : filteredDeliveries.length === 0 ? (
                        <div className="delivery-empty">
                            <FaClipboardList />

                            <h3>
                                {activeTab === "AVAILABLE"
                                    ? "Hiện chưa có đơn chờ nhận"
                                    : activeTab === "ACTIVE"
                                        ? "Bạn chưa có đơn đang giao"
                                        : activeTab === "WAITING_LATER"
                                            ? "Bạn chưa có đơn chờ giao sau"
                                            : activeTab === "FAILED"
                                                ? "Không có đơn gặp sự cố"
                                                : "Chưa có đơn hoàn thành"}
                            </h3>

                            <p>
                                Các đơn hàng thuộc trạng thái này
                                sẽ được hiển thị tại đây.
                            </p>
                        </div>
                    ) : (
                        <div className="delivery-grid">
                            {filteredDeliveries.map((delivery) => (
                                <div
                                    className="delivery-card"
                                    key={delivery.deliveryId}
                                >
                                    <div className="delivery-card-main">
                                        <div className="delivery-card-header">
                                            <div>
                                                <span className="delivery-card-label">
                                                    Mã đơn hàng
                                                </span>

                                                <strong>
                                                    {delivery.orderCode ||
                                                        `#${delivery.orderId}`}
                                                </strong>
                                            </div>
                                        </div>

                                        <div className="delivery-card-info">
                                            <div className="delivery-info-row">
                                                <FaUtensils />

                                                <span>
                                                    {delivery.businessName || "--"}
                                                </span>
                                            </div>

                                            <div className="delivery-info-row">
                                                <FaMapMarkerAlt />

                                                <span>
                                                    {delivery.businessAddress || "--"}
                                                </span>
                                            </div>

                                            <div className="delivery-info-row delivery-shipping-row">
                                                <FaTruck />

                                                <span>
                                                    Khoảng cách:{" "}
                                                    <strong>
                                                        {formatDistance(
                                                            getShippingDistance(delivery)
                                                        )}
                                                    </strong>
                                                </span>
                                            </div>

                                            <div className="delivery-info-row delivery-shipping-row">
                                                <FaMapMarkerAlt />

                                                <span>
                                                    Tiền ship:{" "}
                                                    <strong className="delivery-shipping-fee">
                                                        {formatMoney(
                                                            getShippingFee(delivery)
                                                        )}
                                                    </strong>
                                                </span>
                                            </div>

                                            <div className="delivery-info-row">
                                                <FaClock />

                                                <span>
                                                    {getDeliveryTimeLabel()}:{" "}
                                                    {formatDate(
                                                        getDeliveryTime(delivery)
                                                    )}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="delivery-card-side">
                                        <div className="delivery-order-status">
                                            <strong
                                                className={`status-${getDeliveryStatus(delivery).toLowerCase() || "waiting"}`}
                                            >
                                                {getCardStatus(delivery)}
                                            </strong>
                                        </div>

                                        <div className="delivery-card-actions">
                                            <button
                                                className="delivery-detail-btn"
                                                onClick={() =>
                                                    handleViewDetail(delivery)
                                                }
                                                disabled={detailLoading}
                                            >
                                                <FaEye />
                                                Xem chi tiết
                                            </button>

                                            {activeTab === "AVAILABLE" && (
                                                <button
                                                    className="delivery-accept-btn"
                                                    onClick={() =>
                                                        handleAcceptDelivery(delivery)
                                                    }
                                                    disabled={acceptingId !== null}
                                                >
                                                    <FaCheck />

                                                    {acceptingId === delivery.deliveryId
                                                        ? "Đang nhận..."
                                                        : "Nhận đơn"}
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* LOADING CHI TIẾT */}

            {detailLoading && (
                <div className="delivery-overlay">
                    <div className="delivery-loading-modal">
                        Đang tải chi tiết đơn hàng...
                    </div>
                </div>
            )}

            {/* MODAL CHI TIẾT ĐƠN HÀNG */}

            {selectedDelivery && (
                <div
                    className="delivery-overlay"
                    onClick={closeDetail}
                >
                    <div
                        className="delivery-modal"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="delivery-modal-header">
                            <div>
                                <h3>Chi tiết đơn hàng</h3>

                                <span>
                                    {selectedDelivery.orderCode ||
                                        `#${selectedDelivery.orderId}`}
                                </span>
                            </div>

                            <button
                                onClick={closeDetail}
                                disabled={
                                    acceptingId !== null ||
                                    updatingStatus ||
                                    uploadingImages
                                }
                            >
                                <FaTimes />
                            </button>
                        </div>

                        <div className="delivery-modal-body">

                            {/* THÔNG TIN ĐƠN HÀNG */}

                            <div className="delivery-detail-section">
                                <h4>Thông tin đơn hàng</h4>

                                <div className="delivery-detail-row">
                                    <span>Thời gian đặt</span>

                                    <strong>
                                        {formatDate(selectedDelivery.createdAt)}
                                    </strong>
                                </div>

                                <div className="delivery-detail-row">
                                    <span>Trạng thái đơn hàng</span>

                                    <strong>
                                        {getOrderStatusLabel(
                                            selectedDelivery.orderStatus
                                        )}
                                    </strong>
                                </div>

                                <div className="delivery-detail-row">
                                    <span>Trạng thái giao hàng</span>

                                    <strong>
                                        {getDeliveryStatusLabel(currentStatus)}
                                    </strong>
                                </div>

                                <div className="delivery-detail-row">
                                    <span>Trạng thái thanh toán</span>

                                    <strong>
                                        {getPaymentStatusLabel(
                                            selectedDelivery.paymentStatus
                                        )}
                                    </strong>
                                </div>
                            </div>

                            {/* THÔNG TIN QUÁN */}

                            <div className="delivery-detail-section">
                                <h4>Thông tin quán</h4>

                                <div className="delivery-detail-info">
                                    <FaUtensils />

                                    <span>
                                        {selectedDelivery.businessName || "--"}
                                    </span>
                                </div>

                                <div className="delivery-detail-info delivery-address-row">
                                    <FaMapMarkerAlt />

                                    <span className="delivery-address-text">
                                        {businessAddress || "--"}
                                    </span>

                                    <button
                                        type="button"
                                        className="delivery-direction-btn"
                                        onClick={() =>
                                            openGoogleMaps(businessAddress)
                                        }
                                        disabled={!businessAddress}
                                        title="Chỉ đường đến quán"
                                    >
                                        <FaMapMarkerAlt />
                                        Chỉ đường
                                    </button>
                                </div>
                            </div>

                            {/* THÔNG TIN NGƯỜI NHẬN */}

                            {selectedDeliveryMode === "MY_DELIVERY" && (
                                <div className="delivery-detail-section">
                                    <h4>Thông tin người nhận</h4>

                                    <div className="delivery-detail-info">
                                        <FaUser />

                                        <span>
                                            {selectedDelivery.receiverName ||
                                                selectedDelivery.customerName ||
                                                "--"}
                                        </span>
                                    </div>

                                    <div className="delivery-detail-info">
                                        <FaPhone />

                                        <span>
                                            {selectedDelivery.receiverPhone ||
                                                selectedDelivery.customerPhone ||
                                                "--"}
                                        </span>
                                    </div>

                                    <div className="delivery-detail-info delivery-address-row">
                                        <FaMapMarkerAlt />

                                        <span className="delivery-address-text">
                                            {customerAddress || "--"}
                                        </span>

                                        <button
                                            type="button"
                                            className="delivery-direction-btn"
                                            onClick={() =>
                                                openGoogleMaps(customerAddress)
                                            }
                                            disabled={!customerAddress}
                                            title="Chỉ đường đến khách"
                                        >
                                            <FaMapMarkerAlt />
                                            Chỉ đường
                                        </button>
                                    </div>

                                    {selectedDelivery.deliveryNote && (
                                        <div className="delivery-detail-info">
                                            <span>
                                                Ghi chú giao hàng:{" "}
                                                {selectedDelivery.deliveryNote}
                                            </span>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* DANH SÁCH MÓN */}

                            <div className="delivery-detail-section">
                                <h4>
                                    <FaUtensils /> Danh sách món
                                </h4>

                                {(selectedDelivery.items || []).length > 0 ? (
                                    <div className="delivery-item-list">
                                        {selectedDelivery.items.map(
                                            (item, index) => (
                                                <div
                                                    className="delivery-item"
                                                    key={
                                                        item.orderItemId || index
                                                    }
                                                >
                                                    {item.image && (
                                                        <img
                                                            src={item.image}
                                                            alt={
                                                                item.dishName ||
                                                                "Món ăn"
                                                            }
                                                            className="delivery-item-image"
                                                        />
                                                    )}

                                                    <div className="delivery-item-content">
                                                        <strong>
                                                            {item.dishName || "--"}
                                                        </strong>

                                                        {item.sizeName && (
                                                            <span>
                                                                Size: {item.sizeName}
                                                            </span>
                                                        )}

                                                        <span>
                                                            {formatMoney(item.price)}
                                                            {" x "}
                                                            {item.quantity}
                                                        </span>

                                                        {item.note && (
                                                            <small>
                                                                Ghi chú: {item.note}
                                                            </small>
                                                        )}
                                                    </div>

                                                    <strong className="delivery-item-price">
                                                        {formatMoney(
                                                            item.totalPrice
                                                        )}
                                                    </strong>
                                                </div>
                                            )
                                        )}
                                    </div>
                                ) : (
                                    <p>Không có thông tin món hàng.</p>
                                )}
                            </div>

                            {/* THÔNG TIN THANH TOÁN */}

                            <div className="delivery-detail-section">
                                <h4>Thông tin thanh toán</h4>

                                <div className="delivery-detail-row">
                                    <span>Tiền hàng</span>

                                    <strong>
                                        {formatMoney(
                                            selectedDelivery.subtotal
                                        )}
                                    </strong>
                                </div>

                                <div className="delivery-detail-row">
                                    <span>Khoảng cách giao hàng</span>

                                    <strong>
                                        {formatDistance(
                                            getShippingDistance(selectedDelivery)
                                        )}
                                    </strong>
                                </div>

                                <div className="delivery-detail-row">
                                    <span>Phí giao hàng</span>

                                    <strong className="delivery-shipping-fee">
                                        {formatMoney(
                                            getShippingFee(selectedDelivery)
                                        )}
                                    </strong>
                                </div>

                                <div className="delivery-detail-row">
                                    <span>Giảm giá</span>

                                    <strong>
                                        {formatMoney(
                                            selectedDelivery.discountAmount
                                        )}
                                    </strong>
                                </div>

                                <div className="delivery-detail-row">
                                    <span>Tổng cộng</span>

                                    <strong className="delivery-detail-price">
                                        {formatMoney(
                                            selectedDelivery.totalAmount
                                        )}
                                    </strong>
                                </div>
                            </div>

                            {/* ẢNH XÁC NHẬN */}

                            {selectedDeliveryMode === "MY_DELIVERY" && (
                                <div className="delivery-detail-section">
                                    <h4>
                                        <FaCamera /> Ảnh xác nhận giao hàng
                                    </h4>

                                    {renderImageGallery(
                                        pickupImages,
                                        "Ảnh nhận hàng tại quán"
                                    )}

                                    {renderImageGallery(
                                        deliveryImages,
                                        "Ảnh giao hàng cho khách"
                                    )}
                                </div>
                            )}

                            {/* THÔNG TIN SỰ CỐ GIAO HÀNG */}

                            {currentStatus === "FAILED" && (
                                <div className="delivery-detail-note delivery-failed-note">
                                    <strong>
                                        <FaExclamationTriangle /> Đơn hàng gặp sự cố
                                    </strong>

                                    <p>
                                        {selectedDelivery.failureReason ||
                                            "Chưa có thông tin lý do sự cố."}
                                    </p>

                                    {selectedDelivery.failedAt && (
                                        <small>
                                            Thời gian:{" "}
                                            {formatDate(
                                                selectedDelivery.failedAt
                                            )}
                                        </small>
                                    )}
                                </div>
                            )}

                            {/* ĐƠN CHỜ GIAO SAU */}

                            {currentStatus === "WAITING_LATER" && (
                                <div className="delivery-detail-note delivery-waiting-later-note">
                                    <strong>
                                        <FaClock /> Đơn hàng đang chờ giao sau
                                    </strong>

                                    <p>
                                        Đơn hàng hiện đang tạm dừng giao theo quyết định xử lý của quản trị viên.
                                    </p>

                                    <p>
                                        Bạn vui lòng chờ hướng dẫn tiếp theo trước khi tiếp tục giao hàng.
                                    </p>

                                    {(
                                        selectedDelivery.waitingLaterAt ||
                                        selectedDelivery.updatedAt
                                    ) && (
                                        <small>
                                            Thời gian cập nhật:{" "}
                                            {formatDate(
                                                selectedDelivery.waitingLaterAt ||
                                                selectedDelivery.updatedAt
                                            )}
                                        </small>
                                    )}
                                </div>
                            )}

                            {selectedDeliveryMode === "AVAILABLE" && (
                                <div className="delivery-detail-note">
                                    Thông tin người nhận và địa chỉ giao hàng
                                    sẽ được cung cấp sau khi bạn nhận đơn thành công.
                                </div>
                            )}
                        </div>

                        {/* FOOTER */}

                        <div className="delivery-modal-footer">

                            <button
                                className="delivery-close-btn"
                                onClick={closeDetail}
                                disabled={
                                    acceptingId !== null ||
                                    updatingStatus ||
                                    uploadingImages
                                }
                            >
                                Đóng
                            </button>

                            {selectedDeliveryMode === "AVAILABLE" && (
                                <button
                                    className="delivery-accept-btn"
                                    disabled={acceptingId !== null}
                                    onClick={() =>
                                        handleAcceptDelivery(selectedDelivery)
                                    }
                                >
                                    <FaCheck />

                                    {acceptingId === selectedDelivery.deliveryId
                                        ? "Đang nhận..."
                                        : "Nhận giao đơn này"}
                                </button>
                            )}

                            {selectedDeliveryMode === "MY_DELIVERY" &&
                                currentStatus === "ASSIGNED" &&
                                pickupImages.length === 0 && (
                                    <button
                                        className="delivery-action-btn delivery-pickup-btn"
                                        disabled={
                                            updatingStatus || uploadingImages
                                        }
                                        onClick={() =>
                                            openImageModal("PICKUP")
                                        }
                                    >
                                        <FaCamera />
                                        Xác minh nhận hàng
                                    </button>
                                )}

                            {selectedDeliveryMode === "MY_DELIVERY" &&
                                currentStatus === "ASSIGNED" &&
                                pickupImages.length > 0 && (
                                    <button
                                        className="delivery-action-btn delivery-pickup-btn"
                                        disabled={
                                            updatingStatus || uploadingImages
                                        }
                                        onClick={() =>
                                            handleUpdateDeliveryStatus(
                                                "PICKED_UP"
                                            )
                                        }
                                    >
                                        <FaCheck />

                                        {updatingStatus
                                            ? "Đang cập nhật..."
                                            : "Xác nhận đã lấy hàng"}
                                    </button>
                                )}

                            {selectedDeliveryMode === "MY_DELIVERY" &&
                                currentStatus === "PICKED_UP" && (
                                    <button
                                        className="delivery-action-btn delivery-start-btn"
                                        disabled={updatingStatus}
                                        onClick={() =>
                                            handleUpdateDeliveryStatus(
                                                "DELIVERING"
                                            )
                                        }
                                    >
                                        <FaTruck />

                                        {updatingStatus
                                            ? "Đang cập nhật..."
                                            : "Bắt đầu giao hàng"}
                                    </button>
                                )}

                            {selectedDeliveryMode === "MY_DELIVERY" &&
                                currentStatus === "DELIVERING" &&
                                deliveryImages.length === 0 && (
                                    <button
                                        className="delivery-action-btn delivery-complete-btn"
                                        disabled={
                                            updatingStatus || uploadingImages
                                        }
                                        onClick={() =>
                                            openImageModal("DELIVERY")
                                        }
                                    >
                                        <FaCamera />
                                        Xác minh giao hàng
                                    </button>
                                )}

                            {selectedDeliveryMode === "MY_DELIVERY" &&
                                currentStatus === "DELIVERING" &&
                                deliveryImages.length > 0 && (
                                    <button
                                        className="delivery-action-btn delivery-complete-btn"
                                        disabled={
                                            updatingStatus || uploadingImages
                                        }
                                        onClick={() =>
                                            handleUpdateDeliveryStatus(
                                                "DELIVERED"
                                            )
                                        }
                                    >
                                        <FaCheck />

                                        {updatingStatus
                                            ? "Đang cập nhật..."
                                            : "Hoàn thành đơn hàng"}
                                    </button>
                                )}

                            {selectedDeliveryMode === "MY_DELIVERY" &&
                                currentStatus === "DELIVERED" && (
                                    <span className="delivery-completed-label">
                                        <FaCheck />
                                        Đơn hàng đã hoàn thành
                                    </span>
                                )}

                            {/* BÁO CÁO SỰ CỐ HỖ TRỢ */}

                            {selectedDeliveryMode === "MY_DELIVERY" &&
                            (
                                canReportFailure ||
                                currentStatus === "WAITING_LATER"
                            ) && (
                                <button
                                    className="delivery-action-btn delivery-support-btn"
                                    disabled={
                                        updatingStatus ||
                                        uploadingImages
                                    }
                                    onClick={handleOpenSupportForm}
                                >
                                    <FaFileAlt />
                                    Báo cáo sự cố
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL ẢNH XÁC MINH GIAO HÀNG */}

            {imageModalType && selectedDelivery && (
                <DeliveryImageModal
                    imageType={imageModalType}
                    orderCode={
                        selectedDelivery.orderCode ||
                        `#${selectedDelivery.orderId}`
                    }
                    images={getDeliveryImages(imageModalType)}
                    maxImages={2}
                    uploading={uploadingImages}
                    onClose={closeImageModal}
                    onUpload={handleUploadDeliveryImages}
                />
            )}

            {/* FORM BÁO CÁO SỰ CỐ HỖ TRỢ */}

            {showSupportForm && selectedDelivery && (
                <SupportForm
                    mode="REPORT"
                    orderId={selectedDelivery.orderId}
                    issueStage={
                        currentStatus === "WAITING_LATER"
                            ? "WAITING_LATER"
                            : "DELIVERING"
                    }
                    onClose={() => setShowSupportForm(false)}
                    onSuccess={handleSupportSuccess}
                />
            )}

            {/* FORM PHẢN HỒI YÊU CẦU XÁC MINH */}

            {showVerificationForm && selectedVerification && (
                <SupportForm
                    mode="VERIFICATION"
                    verificationId={selectedVerification.verificationId}
                    verification={selectedVerification}
                    onClose={() => {
                        setShowVerificationForm(false);
                        setSelectedVerification(null);
                    }}
                    onSuccess={handleVerificationSuccess}
                />
            )}
        </div>
    );
}

export default Delivery;
