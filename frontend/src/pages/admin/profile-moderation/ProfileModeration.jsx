
import { useCallback, useEffect, useMemo, useState } from "react";

import shipperApi from "../../../api/shipperApi";
import businessApi from "../../../api/businessApi";

import {
    FaStore,
    FaSearch,
    FaEye,
    FaTimes,
    FaCheck,
    FaBan,
    FaMapMarkerAlt,
    FaSyncAlt,
    FaExternalLinkAlt,
    FaMotorcycle,

} from "react-icons/fa";

import "./profileModeration.css";

// =====================================================
// HÀM HỖ TRỢ
// =====================================================

const getResponseData = (response) => {
    const data =
        response?.data?.data ??
        response?.data?.result ??
        response?.data;

    if (Array.isArray(data)) return data;

    if (Array.isArray(data?.businesses)) return data.businesses;
    if (Array.isArray(data?.shippers)) return data.shippers;

    return [];
};

const formatDate = (date) => {
    if (!date) return "Chưa cập nhật";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
        return "Chưa cập nhật";
    }

    return parsedDate.toLocaleDateString("vi-VN");
};

const displayValue = (value) => {
    if (
        value === undefined ||
        value === null ||
        value === ""
    ) {
        return "Chưa cập nhật";
    }

    return value;
};

const getOpenStatus = (status) => {
    if (status === "open") return "Đang mở cửa";
    if (status === "closed") return "Đã đóng cửa";

    return displayValue(status);
};

const getBusinessName = (business) => {
    return business?.businessName || "Chưa có tên quán";
};

const getShipperName = (shipper) => {
    return (
        shipper?.shipperName ||
        shipper?.fullname ||
        "Chưa có tên"
    );
};

const getBusinessTypeName = (type) => {
    if (typeof type === "string") return type;

    return (
        type?.typeName ||
        type?.businessTypeName ||
        type?.categoryName ||
        type?.name ||
        "Chưa xác định"
    );
};

// =====================================================
// CHUẨN HÓA TÀI KHOẢN NGÂN HÀNG
// =====================================================

const getPaymentAccount = (profile) => {
    let account =
        profile?.paymentAccount ??
        profile?.paymentAccounts ??
        profile?.businessPaymentAccount ??
        profile?.payment_account ??
        null;

    if (typeof account === "string") {
        try {
            account = JSON.parse(account);
        } catch (error) {
            console.error(
                "Lỗi phân tích tài khoản ngân hàng:",
                error
            );

            return null;
        }
    }

    if (
        account &&
        typeof account === "object" &&
        !Array.isArray(account)
    ) {
        if (account.paymentAccount) {
            account = account.paymentAccount;
        } else if (account.data) {
            account = account.data;
        }
    }

    if (Array.isArray(account)) {
        account = account[0] || null;
    }

    if (
        !account ||
        typeof account !== "object" ||
        Object.keys(account).length === 0
    ) {
        return null;
    }

    return account;
};

// =====================================================
// COMPONENT HIỂN THỊ THÔNG TIN
// =====================================================

function InfoItem({ label, value }) {
    return (
        <div className="mb-info-item">
            <span className="mb-info-label">
                {label}
            </span>

            <strong>
                {displayValue(value)}
            </strong>
        </div>
    );
}

// =====================================================
// HIỂN THỊ ẢNH HỒ SƠ
// =====================================================

function DocumentItem({ title, image }) {
    return (
        <div className="mb-document-item">
            <h4>{title}</h4>

            {image ? (
                <a
                    href={image}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mb-document-link"
                >
                    <img
                        src={image}
                        alt={title}
                    />

                    <span>
                        Xem ảnh
                    </span>
                </a>
            ) : (
                <div className="mb-document-empty">
                    <span>Chưa cung cấp hình ảnh</span>
                </div>
            )}
        </div>
    );
}

// =====================================================
// HIỂN THỊ LOẠI HÌNH KINH DOANH
// =====================================================

function BusinessTypeList({ types }) {
    if (!Array.isArray(types) || types.length === 0) {
        return (
            <p className="mb-no-data">
                Chưa có thông tin loại hình kinh doanh.
            </p>
        );
    }

    return (
        <div className="mb-type-list">
            {types.map((type, index) => (
                <span
                    className="mb-type-item"
                    key={
                        type?.businessTypeId ||
                        type?.typeId ||
                        index
                    }
                >
                    {getBusinessTypeName(type)}
                </span>
            ))}
        </div>
    );
}

// =====================================================
// HIỂN THỊ TÀI KHOẢN NGÂN HÀNG
// =====================================================

function PaymentAccountList({ profile }) {
    const account = getPaymentAccount(profile);

    if (!account) {
        return (
            <p className="mb-no-data">
                Chưa đăng ký tài khoản ngân hàng.
            </p>
        );
    }

    return (
        <div className="mb-payment-list">
            <div className="mb-payment-item">

                <div className="mb-payment-header">
                    <strong>
                        {displayValue(account.bankName)}
                    </strong>

                    <span className="mb-default-account">
                        Tài khoản nhận tiền
                    </span>
                </div>

                <div className="mb-payment-info">
                    <p>
                        <span>Mã ngân hàng</span>
                        <strong>
                            {displayValue(account.bankCode)}
                        </strong>
                    </p>

                    <p>
                        <span>Số tài khoản</span>
                        <strong>
                            {displayValue(account.accountNumber)}
                        </strong>
                    </p>

                    <p>
                        <span>Chủ tài khoản</span>
                        <strong>
                            {displayValue(account.accountHolder)}
                        </strong>
                    </p>

                    {account.bankBranch && (
                        <p>
                            <span>Chi nhánh ngân hàng</span>
                            <strong>
                                {account.bankBranch}
                            </strong>
                        </p>
                    )}
                </div>
            </div>
        </div>
    );
}

// =====================================================
// HIỂN THỊ ẢNH THƯ VIỆN
// =====================================================

function BusinessGallery({ images }) {
    if (!Array.isArray(images) || images.length === 0) {
        return (
            <p className="mb-no-data">
                Chưa có ảnh thư viện.
            </p>
        );
    }

    return (
        <div className="mb-gallery-grid">
            {images.map((image, index) => {
                const imageUrl =
                    typeof image === "string"
                        ? image
                        : image?.imageUrl;

                if (!imageUrl) return null;

                return (
                    <a
                        key={image?.imageId || index}
                        href={imageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mb-gallery-item"
                    >
                        <img
                            src={imageUrl}
                            alt={`Ảnh quán ${index + 1}`}
                        />
                    </a>
                );
            })}
        </div>
    );
}

// =====================================================
// COMPONENT CHÍNH
// =====================================================

function ProfileModeration() {
    const [activeTab, setActiveTab] = useState("business");

    const [businesses, setBusinesses] = useState([]);
    const [shippers, setShippers] = useState([]);

    const [loading, setLoading] = useState(false);
    const [processing, setProcessing] = useState(false);

    const [searchTerm, setSearchTerm] = useState("");

    const [selectedBusiness, setSelectedBusiness] = useState(null);
    const [selectedShipper, setSelectedShipper] = useState(null);

    const [showRejectForm, setShowRejectForm] = useState(false);
    const [rejectionReason, setRejectionReason] = useState("");

    const [error, setError] = useState("");

    // =================================================
    // LẤY DANH SÁCH HỒ SƠ CHỜ DUYỆT
    // =================================================

    const fetchPendingProfiles = useCallback(async () => {
        setLoading(true);
        setError("");

        try {
            const [businessResult, shipperResult] =
                await Promise.allSettled([
                    businessApi.getPendingBusinesses(),
                    shipperApi.getPendingShippers()
                ]);

            const errors = [];

            if (businessResult.status === "fulfilled") {
                const businessData = getResponseData(
                    businessResult.value
                );

                console.log(
                    "DANH SÁCH HỒ SƠ QUÁN:",
                    businessData
                );

                setBusinesses(businessData);
            } else {
                setBusinesses([]);

                errors.push(
                    "Không thể tải danh sách hồ sơ quán."
                );

                console.error(
                    "Lỗi lấy danh sách hồ sơ quán:",
                    businessResult.reason
                );
            }

            if (shipperResult.status === "fulfilled") {
                setShippers(
                    getResponseData(shipperResult.value)
                );
            } else {
                setShippers([]);

                errors.push(
                    "Không thể tải danh sách hồ sơ shipper."
                );

                console.error(
                    "Lỗi lấy danh sách hồ sơ shipper:",
                    shipperResult.reason
                );
            }

            if (errors.length > 0) {
                setError(errors.join(" "));
            }
        } catch (error) {
            console.error(
                "Lỗi tải danh sách hồ sơ:",
                error
            );

            setError(
                "Đã xảy ra lỗi khi tải danh sách hồ sơ."
            );
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchPendingProfiles();
    }, [fetchPendingProfiles]);

    // =================================================
    // TÌM KIẾM HỒ SƠ QUÁN
    // =================================================

    const filteredBusinesses = useMemo(() => {
        const keyword = searchTerm.trim().toLowerCase();

        if (!keyword) return businesses;

        return businesses.filter((business) => {
            const searchData = [
                business.businessName,
                business.fullname,
                business.accountEmail,
                business.email,
                business.phone,
                business.address,
                business.citizenId
            ];

            return searchData.some((value) =>
                String(value || "")
                    .toLowerCase()
                    .includes(keyword)
            );
        });
    }, [businesses, searchTerm]);

    // =================================================
    // TÌM KIẾM HỒ SƠ SHIPPER
    // =================================================

    const filteredShippers = useMemo(() => {
        const keyword = searchTerm.trim().toLowerCase();

        if (!keyword) return shippers;

        return shippers.filter((shipper) => {
            const searchData = [
                shipper.shipperName,
                shipper.fullname,
                shipper.phone,
                shipper.email,
                shipper.accountEmail,
                shipper.citizenId,
                shipper.licensePlate,
                shipper.vehicleType
            ];

            return searchData.some((value) =>
                String(value || "")
                    .toLowerCase()
                    .includes(keyword)
            );
        });
    }, [shippers, searchTerm]);

    // =================================================
    // MỞ / ĐÓNG CHI TIẾT
    // =================================================

    const resetReviewForm = () => {
        setShowRejectForm(false);
        setRejectionReason("");
    };

    const openBusinessDetail = (business) => {
        setSelectedShipper(null);
        setSelectedBusiness(business);
        resetReviewForm();
    };

    const openShipperDetail = (shipper) => {
        setSelectedBusiness(null);
        setSelectedShipper(shipper);
        resetReviewForm();
    };

    const closeDetail = () => {
        if (processing) return;

        setSelectedBusiness(null);
        setSelectedShipper(null);
        resetReviewForm();
    };

    // =================================================
    // DUYỆT / TỪ CHỐI HỒ SƠ QUÁN
    // =================================================

    const handleReviewBusiness = async (status) => {
        if (!selectedBusiness || processing) return;

        const businessId = selectedBusiness.businessId;

        if (!businessId) {
            alert("Không tìm thấy mã hồ sơ quán.");
            return;
        }

        if (
            status === "rejected" &&
            !rejectionReason.trim()
        ) {
            alert("Vui lòng nhập lý do từ chối hồ sơ.");
            return;
        }

        const confirmMessage =
            status === "approved"
                ? "Bạn có chắc chắn muốn duyệt hồ sơ quán này?"
                : "Bạn có chắc chắn muốn từ chối hồ sơ quán này?";

        if (!window.confirm(confirmMessage)) return;

        setProcessing(true);

        try {
            await businessApi.reviewBusiness(businessId, {
                status,
                rejectionReason:
                    status === "rejected"
                        ? rejectionReason.trim()
                        : null
            });

            setBusinesses((prev) =>
                prev.filter(
                    (item) => item.businessId !== businessId
                )
            );

            alert(
                status === "approved"
                    ? "Duyệt hồ sơ quán thành công!"
                    : "Đã từ chối hồ sơ quán!"
            );

            setSelectedBusiness(null);
            setSelectedShipper(null);
            resetReviewForm();
        } catch (error) {
            console.error(
                "Lỗi duyệt hồ sơ quán:",
                error
            );

            alert(
                error.response?.data?.message ||
                "Không thể xử lý hồ sơ quán. Vui lòng thử lại."
            );
        } finally {
            setProcessing(false);
        }
    };

    // =================================================
    // DUYỆT / TỪ CHỐI HỒ SƠ SHIPPER
    // =================================================

    const handleReviewShipper = async (status) => {
        if (!selectedShipper || processing) return;

        const shipperId = selectedShipper.shipperId;

        if (!shipperId) {
            alert("Không tìm thấy mã hồ sơ shipper.");
            return;
        }

        if (
            status === "rejected" &&
            !rejectionReason.trim()
        ) {
            alert("Vui lòng nhập lý do từ chối hồ sơ.");
            return;
        }

        const confirmMessage =
            status === "approved"
                ? "Bạn có chắc chắn muốn duyệt hồ sơ shipper này?"
                : "Bạn có chắc chắn muốn từ chối hồ sơ shipper này?";

        if (!window.confirm(confirmMessage)) return;

        setProcessing(true);

        try {
            await shipperApi.reviewShipper(shipperId, {
                status,
                rejectionReason:
                    status === "rejected"
                        ? rejectionReason.trim()
                        : null
            });

            setShippers((prev) =>
                prev.filter(
                    (item) => item.shipperId !== shipperId
                )
            );

            alert(
                status === "approved"
                    ? "Duyệt hồ sơ shipper thành công!"
                    : "Đã từ chối hồ sơ shipper!"
            );

            setSelectedBusiness(null);
            setSelectedShipper(null);
            resetReviewForm();
        } catch (error) {
            console.error(
                "Lỗi duyệt hồ sơ shipper:",
                error
            );

            alert(
                error.response?.data?.message ||
                "Không thể xử lý hồ sơ shipper. Vui lòng thử lại."
            );
        } finally {
            setProcessing(false);
        }
    };

    // =================================================
    // XỬ LÝ THEO LOẠI HỒ SƠ ĐANG CHỌN
    // =================================================

    const handleReview = (status) => {
        if (selectedBusiness) {
            handleReviewBusiness(status);
        } else if (selectedShipper) {
            handleReviewShipper(status);
        }
    };

    // =================================================
    // MODAL CHI TIẾT HỒ SƠ
    // =================================================

    const renderDetailModal = () => {
        if (!selectedBusiness && !selectedShipper) {
            return null;
        }

        const isBusiness = Boolean(selectedBusiness);

        const profile =
            selectedBusiness || selectedShipper;

        return (
            <div
                className="mb-modal-overlay"
                onClick={closeDetail}
            >
                <div
                    className="mb-detail-modal"
                    onClick={(event) =>
                        event.stopPropagation()
                    }
                >
                    {/* HEADER */}
                    <div className="mb-modal-header">
                        <div>
                            <h3>
                                {isBusiness
                                    ? "Chi tiết hồ sơ quán"
                                    : "Chi tiết hồ sơ shipper"}
                            </h3>

                            <p>
                                Kiểm tra thông tin trước khi xét duyệt
                            </p>
                        </div>

                        <button
                            type="button"
                            className="mb-close-btn"
                            onClick={closeDetail}
                            disabled={processing}
                            aria-label="Đóng"
                        >
                            <FaTimes />
                        </button>
                    </div>

                    <div className="mb-modal-content">

                        {/* =================================
                            1. THÔNG TIN CƠ BẢN
                        ================================= */}

                        <div className="mb-detail-section">
                            <h4>Thông tin cơ bản</h4>

                            <div className="mb-info-grid">
                                <InfoItem
                                    label={
                                        isBusiness
                                            ? "Tên quán"
                                            : "Họ và tên"
                                    }
                                    value={
                                        isBusiness
                                            ? getBusinessName(profile)
                                            : getShipperName(profile)
                                    }
                                />

                                <InfoItem
                                    label="Số điện thoại"
                                    value={profile.phone}
                                />

                                <InfoItem
                                    label="Email hồ sơ"
                                    value={profile.email}
                                />

                                <InfoItem
                                    label="Email tài khoản"
                                    value={profile.accountEmail}
                                />

                                <InfoItem
                                    label="Ngày đăng ký"
                                    value={formatDate(profile.createdAt)}
                                />

                                {isBusiness ? (
                                    <>
                                        <InfoItem
                                            label="Người đại diện"
                                            value={profile.fullname}
                                        />

                                        <InfoItem
                                            label="Địa chỉ"
                                            value={profile.address}
                                        />


                                        <InfoItem
                                            label="Số CCCD"
                                            value={profile.citizenId}
                                        />

                                        <InfoItem
                                            label="Mã hồ sơ quán"
                                            value={profile.businessId}
                                        />
                                    </>
                                ) : (
                                    <>
                                        <InfoItem
                                            label="Số CCCD"
                                            value={profile.citizenId}
                                        />

                                        <InfoItem
                                            label="Loại phương tiện"
                                            value={profile.vehicleType}
                                        />

                                        <InfoItem
                                            label="Biển số xe"
                                            value={profile.licensePlate}
                                        />

                                        <InfoItem
                                            label="Mã hồ sơ shipper"
                                            value={profile.shipperId}
                                        />
                                    </>
                                )}
                            </div>

                            {/* ĐỊA CHỈ BẢN ĐỒ */}
                            {isBusiness && profile.addressLink && (
                                <a
                                    href={profile.addressLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="mb-map-link"
                                >
                                    <FaMapMarkerAlt />
                                    Xem vị trí trên bản đồ
                                    <FaExternalLinkAlt />
                                </a>
                            )}

                            {/* GIỚI THIỆU QUÁN */}
                            {isBusiness && (
                                <div className="mb-introduce">
                                    <span>Giới thiệu</span>

                                    <p>
                                        {displayValue(profile.introduce)}
                                    </p>
                                </div>
                            )}

                            {/* THÔNG TIN PHƯƠNG TIỆN SHIPPER */}
                            {!isBusiness && (
                                <div className="mb-introduce">
                                    <span>Thông tin phương tiện</span>

                                    <p>
                                        Loại phương tiện:{" "}
                                        {displayValue(profile.vehicleType)}
                                    </p>

                                    <p>
                                        Biển số xe:{" "}
                                        {displayValue(profile.licensePlate)}
                                    </p>
                                </div>
                            )}
                        </div>

                        {/* =================================
                            2. LOẠI HÌNH KINH DOANH
                        ================================= */}

                        {isBusiness && (
                            <div className="mb-detail-section">
                                <h4>Loại hình kinh doanh</h4>

                                <BusinessTypeList
                                    types={
                                        profile.businessTypes ||
                                        profile.businessTypesList ||
                                        []
                                    }
                                />
                            </div>
                        )}

                        {/* =================================
                            3. HÌNH ẢNH HỒ SƠ XÁC MINH
                        ================================= */}

                        <div className="mb-detail-section">
                            <h4>Hình ảnh hồ sơ xác minh</h4>

                            <div className="mb-document-grid">
                                {isBusiness ? (
                                    <>
                                        <DocumentItem
                                            title="Ảnh đại diện quán"
                                            image={profile.imageBusiness}
                                        />

                                        <DocumentItem
                                            title="Giấy phép kinh doanh"
                                            image={profile.businessLicenseImage}
                                        />

                                        <DocumentItem
                                            title="CCCD mặt trước"
                                            image={profile.imageCitizenBefore}
                                        />

                                        <DocumentItem
                                            title="CCCD mặt sau"
                                            image={profile.imageCitizenAfter}
                                        />
                                    </>
                                ) : (
                                    <>
                                        <DocumentItem
                                            title="CCCD mặt trước"
                                            image={profile.imageCitizenIdBefore}
                                        />

                                        <DocumentItem
                                            title="CCCD mặt sau"
                                            image={profile.imageCitizenIdAfter}
                                        />

                                        <DocumentItem
                                            title="Giấy phép lái xe"
                                            image={profile.imageDrivingLicense}
                                        />
                                    </>
                                )}
                            </div>
                        </div>

                        {/* =================================
                            4. TÀI KHOẢN NGÂN HÀNG
                        ================================= */}

                        {isBusiness && (
                            <div className="mb-detail-section">
                                <h4>Thông tin tài khoản ngân hàng</h4>

                                <PaymentAccountList
                                    profile={profile}
                                />
                            </div>
                        )}

                        {/* =================================
                            5. ẢNH THƯ VIỆN QUÁN
                        ================================= */}

                        {isBusiness && (
                            <div className="mb-detail-section">
                                <h4>Hình ảnh thư viện quán</h4>

                                <BusinessGallery
                                    images={
                                        profile.images ||
                                        profile.businessImages ||
                                        []
                                    }
                                />
                            </div>
                        )}

                        {/* =================================
                            6. LÝ DO TỪ CHỐI
                        ================================= */}

                        {showRejectForm && (
                            <div className="mb-reject-section">
                                <h4>Lý do từ chối hồ sơ</h4>

                                <textarea
                                    value={rejectionReason}
                                    onChange={(event) =>
                                        setRejectionReason(
                                            event.target.value
                                        )
                                    }
                                    placeholder="Nhập lý do từ chối hồ sơ..."
                                    rows={4}
                                    disabled={processing}
                                />

                                <p>
                                    Vui lòng ghi rõ lý do để người đăng ký
                                    biết và có thể chỉnh sửa hồ sơ.
                                </p>
                            </div>
                        )}
                    </div>

                    {/* FOOTER */}
                    <div className="mb-modal-footer">
                        <button
                            type="button"
                            className="mb-reject-btn"
                            onClick={() => {
                                if (showRejectForm) {
                                    handleReview("rejected");
                                } else {
                                    setShowRejectForm(true);
                                }
                            }}
                            disabled={processing}
                        >
                            <FaBan />

                            {processing
                                ? "Đang xử lý..."
                                : showRejectForm
                                    ? "Xác nhận từ chối"
                                    : "Từ chối"}
                        </button>

                        <button
                            type="button"
                            className="mb-approve-btn"
                            onClick={() =>
                                handleReview("approved")
                            }
                            disabled={
                                processing || showRejectForm
                            }
                        >
                            <FaCheck />

                            {processing
                                ? "Đang xử lý..."
                                : "Duyệt hồ sơ"}
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    // =================================================
    // GIAO DIỆN CHÍNH
    // =================================================

    return (
        <div className="manage-business">

            {/* TIÊU ĐỀ */}
            <div className="mb-page-header">
                <div>
                    <h2>Kiểm duyệt hồ sơ</h2>
                </div>

                <button
                    type="button"
                    className="mb-refresh-btn"
                    onClick={fetchPendingProfiles}
                    disabled={loading}
                >
                    <FaSyncAlt
                        className={
                            loading ? "mb-spinning" : ""
                        }
                    />
                    Làm mới
                </button>
            </div>

            {/* TAB */}
            <div className="mb-tabs">
                <button
                    type="button"
                    className={
                        activeTab === "business"
                            ? "mb-tab active"
                            : "mb-tab"
                    }
                    onClick={() => {
                        setActiveTab("business");
                        setSearchTerm("");
                    }}
                >
                    <FaStore />
                    Hồ sơ quán
                    <span>{businesses.length}</span>
                </button>

                <button
                    type="button"
                    className={
                        activeTab === "shipper"
                            ? "mb-tab active"
                            : "mb-tab"
                    }
                    onClick={() => {
                        setActiveTab("shipper");
                        setSearchTerm("");
                    }}
                >
                    <FaMotorcycle />
                    Hồ sơ shipper
                    <span>{shippers.length}</span>
                </button>
            </div>

            {/* DANH SÁCH */}
            <div className="mb-list-container">
                <div className="mb-list-header">
                    <div>
                        <h3>
                            {activeTab === "business"
                                ? "Danh sách hồ sơ quán"
                                : "Danh sách hồ sơ shipper"}
                        </h3>

                        <p>
                            {activeTab === "business"
                                ? "Các hồ sơ đăng ký kinh doanh đang chờ xét duyệt."
                                : "Các hồ sơ đăng ký làm người giao hàng đang chờ xét duyệt."}
                        </p>
                    </div>

                    <div className="mb-search-box">
                        <FaSearch />

                        <input
                            type="text"
                            placeholder="Tìm kiếm hồ sơ..."
                            value={searchTerm}
                            onChange={(event) =>
                                setSearchTerm(event.target.value)
                            }
                        />
                    </div>
                </div>

                {error && (
                    <div className="mb-error-message">
                        {error}
                    </div>
                )}

                {loading ? (
                    <div className="mb-empty-state">
                        Đang tải danh sách hồ sơ...
                    </div>
                ) : activeTab === "business" ? (
                    <div className="mb-table-wrapper">
                        <table className="mb-table">
                            <thead>
                                <tr>
                                    <th>STT</th>
                                    <th>Tên quán</th>
                                    <th>Người đại diện</th>
                                    <th>Số điện thoại</th>
                                    <th>Địa chỉ</th>
                                    <th>Ngày đăng ký</th>
                                    <th>Trạng thái</th>
                                    <th>Thao tác</th>
                                </tr>
                            </thead>

                            <tbody>
                                {filteredBusinesses.length > 0 ? (
                                    filteredBusinesses.map(
                                        (business, index) => (
                                            <tr
                                                key={
                                                    business.businessId ||
                                                    index
                                                }
                                            >
                                                <td>{index + 1}</td>

                                                <td>
                                                    <strong>
                                                        {getBusinessName(business)}
                                                    </strong>
                                                </td>

                                                <td>
                                                    {displayValue(
                                                        business.fullname
                                                    )}
                                                </td>

                                                <td>
                                                    {displayValue(
                                                        business.phone
                                                    )}
                                                </td>

                                                <td className="mb-address-cell">
                                                    {displayValue(
                                                        business.address
                                                    )}
                                                </td>

                                                <td>
                                                    {formatDate(
                                                        business.createdAt
                                                    )}
                                                </td>

                                                <td>
                                                    <span className="mb-status pending">
                                                        Chờ duyệt
                                                    </span>
                                                </td>

                                                <td>
                                                    <button
                                                        type="button"
                                                        className="mb-view-btn"
                                                        onClick={() =>
                                                            openBusinessDetail(
                                                                business
                                                            )
                                                        }
                                                    >
                                                        <FaEye />
                                                        Chi tiết
                                                    </button>
                                                </td>
                                            </tr>
                                        )
                                    )
                                ) : (
                                    <tr>
                                        <td colSpan="8">
                                            <div className="mb-empty-state">
                                                Không tìm thấy hồ sơ quán nào.
                                            </div>
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="mb-table-wrapper">
                        <table className="mb-table">
                            <thead>
                                <tr>
                                    <th>STT</th>
                                    <th>Họ và tên</th>
                                    <th>Số điện thoại</th>
                                    <th>Số CCCD</th>
                                    <th>Loại xe</th>
                                    <th>Biển số xe</th>
                                    <th>Ngày đăng ký</th>
                                    <th>Trạng thái</th>
                                    <th>Thao tác</th>
                                </tr>
                            </thead>

                            <tbody>
                                {filteredShippers.length > 0 ? (
                                    filteredShippers.map(
                                        (shipper, index) => (
                                            <tr
                                                key={
                                                    shipper.shipperId ||
                                                    index
                                                }
                                            >
                                                <td>{index + 1}</td>

                                                <td>
                                                    <strong>
                                                        {getShipperName(shipper)}
                                                    </strong>
                                                </td>

                                                <td>
                                                    {displayValue(
                                                        shipper.phone
                                                    )}
                                                </td>

                                                <td>
                                                    {displayValue(
                                                        shipper.citizenId
                                                    )}
                                                </td>

                                                <td>
                                                    {displayValue(
                                                        shipper.vehicleType
                                                    )}
                                                </td>

                                                <td>
                                                    {displayValue(
                                                        shipper.licensePlate
                                                    )}
                                                </td>

                                                <td>
                                                    {formatDate(
                                                        shipper.createdAt
                                                    )}
                                                </td>

                                                <td>
                                                    <span className="mb-status pending">
                                                        Chờ duyệt
                                                    </span>
                                                </td>

                                                <td>
                                                    <button
                                                        type="button"
                                                        className="mb-view-btn"
                                                        onClick={() =>
                                                            openShipperDetail(
                                                                shipper
                                                            )
                                                        }
                                                    >
                                                        <FaEye />
                                                        Chi tiết
                                                    </button>
                                                </td>
                                            </tr>
                                        )
                                    )
                                ) : (
                                    <tr>
                                        <td colSpan="9">
                                            <div className="mb-empty-state">
                                                Không tìm thấy hồ sơ shipper nào.
                                            </div>
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* MODAL CHI TIẾT */}
            {renderDetailModal()}
        </div>
    );
}

export default ProfileModeration;
