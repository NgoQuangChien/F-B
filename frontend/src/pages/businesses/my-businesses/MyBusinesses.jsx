
import { useEffect, useState } from "react";
import { FaPlus, FaTimes, FaEdit, FaEye, FaStore } from "react-icons/fa";
import { NavLink, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";

import businessApi from "../../../api/businessApi";
import "./myBusinesses.css";

function MyBusinesses() {
    const navigate = useNavigate();

    const [businesses, setBusinesses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedBusiness, setSelectedBusiness] = useState(null);

    // =====================================================
    // LẤY DANH SÁCH QUÁN CỦA TÀI KHOẢN
    // =====================================================
    const fetchMyBusinesses = async () => {
        try {
            setLoading(true);

            const user = JSON.parse(localStorage.getItem("user"));

            if (!user?.userId) {
                toast.error("Vui lòng đăng nhập lại!");
                setBusinesses([]);
                return;
            }

            const result = await businessApi.getBusinessByUserId(
                user.userId
            );

            const data = result.data?.data || [];

            setBusinesses(data);

            // Cập nhật dữ liệu trong modal nếu đang mở
            if (selectedBusiness) {
                const updatedBusiness = data.find(
                    (item) =>
                        item.businessId === selectedBusiness.businessId
                );

                setSelectedBusiness(updatedBusiness || null);
            }

        } catch (error) {
            console.error("Lỗi lấy danh sách quán:", error);

            toast.error(
                error.response?.data?.message ||
                "Không thể tải danh sách quán!"
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchMyBusinesses();
    }, []);

    // =====================================================
    // HIỂN THỊ TRẠNG THÁI
    // =====================================================
    const getStatus = (status) => {
        switch (status) {
            case "approved":
                return "Đã duyệt";

            case "pending":
                return "Chờ duyệt";

            case "rejected":
                return "Bị từ chối";

            default:
                return "Chưa xác định";
        }
    };

    // =====================================================
    // HIỂN THỊ LOẠI HÌNH KINH DOANH
    // =====================================================
    const getBusinessTypes = (business) => {
        if (!business.businessTypes?.length) {
            return "Chưa cập nhật";
        }

        return business.businessTypes
            .map((item) => item.businessTypeName)
            .join(", ");
    };

    // =====================================================
    // MỞ MODAL XEM HỒ SƠ
    // =====================================================
    const handleViewProfile = (business) => {
        setSelectedBusiness(business);
    };

    // =====================================================
    // ĐÓNG MODAL
    // =====================================================
    const handleCloseProfile = () => {
        setSelectedBusiness(null);
    };

    // =====================================================
    // CHUYỂN ĐẾN TRANG CHỈNH SỬA HỒ SƠ
    // =====================================================
    const handleEditProfile = (businessId) => {
        navigate(`/cap-nhat-ho-so-quan/${businessId}`);
        setSelectedBusiness(null);
    };

    // =====================================================
    // ĐỊNH DẠNG NGÀY THÁNG
    // =====================================================
    const formatDate = (date) => {
        if (!date) return "Chưa cập nhật";

        return new Date(date).toLocaleDateString("vi-VN");
    };

    // =====================================================
    // HIỂN THỊ MỘT DÒNG THÔNG TIN
    // =====================================================
    const InfoItem = ({ label, value }) => (
        <div className="mybus-info-item">
            <span className="mybus-info-label">{label}</span>
            <span className="mybus-info-value">
                {value || "Chưa cập nhật"}
            </span>
        </div>
    );

    // =====================================================
    // MODAL XEM HỒ SƠ
    // =====================================================
    const renderProfileModal = () => {
        if (!selectedBusiness) return null;

        const business = selectedBusiness;
        const payment = business.paymentAccount;

        return (
            <div
                className="mybus-modal-overlay"
                onClick={handleCloseProfile}
            >
                <div
                    className="mybus-modal"
                    onClick={(event) => event.stopPropagation()}
                >
                    {/* HEADER */}
                    <div className="mybus-modal-header">
                        <div>
                            <h3>Hồ sơ cơ sở kinh doanh</h3>
                            <p>
                                Thông tin đã khai báo khi đăng ký hồ sơ
                            </p>
                        </div>

                        <button
                            type="button"
                            className="mybus-modal-close"
                            onClick={handleCloseProfile}
                            title="Đóng"
                        >
                            <FaTimes />
                        </button>
                    </div>

                    {/* BODY */}
                    <div className="mybus-modal-body">

                        {/* TRẠNG THÁI HỒ SƠ */}
                        <div className="mybus-profile-status">
                            <div>
                                <span className="mybus-info-label">
                                    Trạng thái hồ sơ
                                </span>

                                <span
                                    className={`mybus-status mybus-status-${business.status}`}
                                >
                                    {getStatus(business.status)}
                                </span>
                            </div>

                            <div>
                                <span className="mybus-info-label">
                                    Ngày đăng ký
                                </span>

                                <span className="mybus-info-value">
                                    {formatDate(business.createdAt)}
                                </span>
                            </div>
                        </div>

                        {/* LÝ DO TỪ CHỐI */}
                        {business.status === "rejected" && (
                            <div className="mybus-rejection-box">
                                <h4>Lý do từ chối hồ sơ</h4>

                                <p>
                                    {business.rejectionReason ||
                                        "Admin chưa cung cấp lý do từ chối."}
                                </p>
                            </div>
                        )}

                        {/* THÔNG TIN CƠ BẢN */}
                        <section className="mybus-detail-section">
                            <h4>1. Thông tin cơ sở kinh doanh</h4>

                            <div className="mybus-info-grid">
                                <InfoItem
                                    label="Tên cơ sở kinh doanh"
                                    value={business.businessName}
                                />

                                <InfoItem
                                    label="Loại hình kinh doanh"
                                    value={getBusinessTypes(business)}
                                />

                                <InfoItem
                                    label="Số điện thoại"
                                    value={business.phone}
                                />

                                <InfoItem
                                    label="Email liên hệ"
                                    value={business.email}
                                />

                                <InfoItem
                                    label="Địa chỉ"
                                    value={business.address}
                                />

                                <InfoItem
                                    label="Trạng thái hoạt động"
                                    value={business.openStatus}
                                />

                                <InfoItem
                                    label="Đường dẫn bản đồ"
                                    value={business.addressLink}
                                />

                                <InfoItem
                                    label="Giới thiệu"
                                    value={business.introduce}
                                />

                                <InfoItem
                                    label="Vĩ độ"
                                    value={business.latitude}
                                />

                                <InfoItem
                                    label="Kinh độ"
                                    value={business.longitude}
                                />
                            </div>
                        </section>

                        {/* GIẤY TỜ */}
                        <section className="mybus-detail-section">
                            <h4>2. Thông tin giấy tờ</h4>

                            <div className="mybus-info-grid">
                                <InfoItem
                                    label="Số CCCD"
                                    value={business.citizenId}
                                />
                            </div>

                            <div className="mybus-document-grid">
                                <div className="mybus-document-item">
                                    <span>Ảnh giấy phép kinh doanh</span>

                                    {business.businessLicenseImage ? (
                                        <a
                                            href={business.businessLicenseImage}
                                            target="_blank"
                                            rel="noreferrer"
                                        >
                                            <img
                                                src={business.businessLicenseImage}
                                                alt="Giấy phép kinh doanh"
                                            />
                                            <span>Xem ảnh đầy đủ</span>
                                        </a>
                                    ) : (
                                        <p>Chưa có ảnh</p>
                                    )}
                                </div>

                                <div className="mybus-document-item">
                                    <span>Ảnh CCCD mặt trước</span>

                                    {business.imageCitizenBefore ? (
                                        <a
                                            href={business.imageCitizenBefore}
                                            target="_blank"
                                            rel="noreferrer"
                                        >
                                            <img
                                                src={business.imageCitizenBefore}
                                                alt="CCCD mặt trước"
                                            />
                                            <span>Xem ảnh đầy đủ</span>
                                        </a>
                                    ) : (
                                        <p>Chưa có ảnh</p>
                                    )}
                                </div>

                                <div className="mybus-document-item">
                                    <span>Ảnh CCCD mặt sau</span>

                                    {business.imageCitizenAfter ? (
                                        <a
                                            href={business.imageCitizenAfter}
                                            target="_blank"
                                            rel="noreferrer"
                                        >
                                            <img
                                                src={business.imageCitizenAfter}
                                                alt="CCCD mặt sau"
                                            />
                                            <span>Xem ảnh đầy đủ</span>
                                        </a>
                                    ) : (
                                        <p>Chưa có ảnh</p>
                                    )}
                                </div>
                            </div>
                        </section>

                        {/* ẢNH ĐẠI DIỆN */}
                        <section className="mybus-detail-section">
                            <h4>3. Hình ảnh cơ sở kinh doanh</h4>

                            {business.imageBusiness ? (
                                <div className="mybus-main-image">
                                    <img
                                        src={business.imageBusiness}
                                        alt={business.businessName}
                                    />
                                </div>
                            ) : (
                                <p className="mybus-empty">
                                    Chưa có ảnh đại diện
                                </p>
                            )}

                            <h5>Ảnh thư viện</h5>

                            {business.images?.length > 0 ? (
                                <div className="mybus-gallery">
                                    {business.images.map((image) => (
                                        <a
                                            key={image.imageId}
                                            href={image.imageUrl}
                                            target="_blank"
                                            rel="noreferrer"
                                        >
                                            <img
                                                src={image.imageUrl}
                                                alt="Ảnh cơ sở kinh doanh"
                                            />
                                        </a>
                                    ))}
                                </div>
                            ) : (
                                <p className="mybus-empty">
                                    Chưa có ảnh thư viện
                                </p>
                            )}
                        </section>

                        
                    </div>

                    {/* FOOTER */}
                    <div className="mybus-modal-footer">
                        <button
                            type="button"
                            className="mybus-btn-cancel"
                            onClick={handleCloseProfile}
                        >
                            Đóng
                        </button>

                        <button
                            type="button"
                            className="mybus-btn-edit"
                            onClick={() =>
                                handleEditProfile(business.businessId)
                            }
                        >
                            <FaEdit />
                            Chỉnh sửa hồ sơ
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="mybus-container">
            <div className="mybus-header">
                <h2 className="mybus-title">Quán của tôi</h2>

                <NavLink
                    to="/dang-ky-ho-so-quan"
                    className="mybus-btn-add"
                >
                    <FaPlus />
                    Đăng ký quán mới
                </NavLink>
            </div>

            <div className="mybus-content">
                <div className="mybus-table-wrapper">
                    <table className="mybus-table">
                        <thead>
                            <tr>
                                <th>STT</th>
                                <th>Tên quán</th>
                                <th>Loại hình</th>
                                <th>Đánh giá</th>
                                <th>Trạng thái hồ sơ</th>
                                <th>Thao tác</th>
                            </tr>
                        </thead>

                        <tbody>
                            {loading ? (
                                <tr>
                                    <td colSpan="7">
                                        Đang tải dữ liệu...
                                    </td>
                                </tr>
                            ) : businesses.length > 0 ? (
                                businesses.map((business, index) => (
                                    <tr key={business.businessId}>
                                        <td>{index + 1}</td>

                                        <td className="mybus-name">
                                            {business.businessName}
                                        </td>

                                        <td>
                                            {getBusinessTypes(business)}
                                        </td>

                                        <td>
                                            {business.rating || 0} ★
                                        </td>

                                        <td>
                                            <span
                                                className={`mybus-status mybus-status-${business.status}`}
                                            >
                                                {getStatus(business.status)}
                                            </span>
                                        </td>

                                        <td>
                                            <div className="mybus-actions">
                                                <button
                                                    type="button"
                                                    className="mybus-btn-view"
                                                    onClick={() =>
                                                        handleViewProfile(business)
                                                    }
                                                >
                                                    <FaEye />
                                                    Xem hồ sơ
                                                </button>

                                                {business.status === "approved" && (
                                                    <NavLink
                                                        to={`/thong-tin-quan/${business.businessId}`}
                                                        className="mybus-btn-manage"
                                                    >
                                                        <FaStore />
                                                        Vào quản lý
                                                    </NavLink>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan="7">
                                        Bạn chưa đăng ký quán nào.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {renderProfileModal()}
        </div>
    );
}

export default MyBusinesses;
