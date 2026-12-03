
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { FaTimes } from "react-icons/fa";
import { toast } from "react-toastify";

import businessApi from "../../../api/businessApi";
import "./businessesProfile.css";

// =====================================================
// HÀM LẤY DỮ LIỆU TỪ RESPONSE API
// =====================================================
const getBusinessData = (response) => {
    let data = response?.data;

    if (data?.data) {
        data = data.data;
    }

    if (data?.business) {
        data = data.business;
    }

    return data;
};

// =====================================================
// COMPONENT UPLOAD ẢNH
// Hỗ trợ ảnh mới và ảnh cũ
// =====================================================
function ImageUploadField({
    id,
    label,
    className = "",
    file,
    existingUrl = "",
    onChange,
    onRemoveExisting,
    required = false
}) {
    const [preview, setPreview] = useState("");

    useEffect(() => {
        if (!file) {
            setPreview("");
            return;
        }

        const objectUrl = URL.createObjectURL(file);
        setPreview(objectUrl);

        return () => URL.revokeObjectURL(objectUrl);
    }, [file]);

    const handleChange = (e) => {
        const selectedFile = e.target.files?.[0] || null;

        if (!selectedFile) return;

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowedTypes.includes(selectedFile.type)) {
            toast.error("Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP!");
            e.target.value = "";
            return;
        }

        if (selectedFile.size > 5 * 1024 * 1024) {
            toast.error("Ảnh không được vượt quá 5MB!");
            e.target.value = "";
            return;
        }

        onChange(selectedFile);
    };

    const handleRemove = () => {
        if (file) {
            onChange(null);

            const input = document.getElementById(id);
            if (input) input.value = "";

            return;
        }

        if (existingUrl) {
            onRemoveExisting?.();
        }
    };

    const imageSource = preview || existingUrl;

    return (
        <div className="bus-group-input">
            <label htmlFor={id}>
                {label}
                {required && <span className="bus-required"> *</span>}
            </label>

            <input
                className="bus-input-item bus-file-input"
                type="file"
                id={id}
                accept="image/jpeg,image/png,image/webp"
                onChange={handleChange}
                required={required && !file && !existingUrl}
            />

            {imageSource && (
                <div className={`bus-single-image-preview ${className}`.trim()}>
                    <img src={imageSource} alt={label} />

                    <button
                        type="button"
                        className="bus-remove-image"
                        onClick={handleRemove}
                        title="Xóa ảnh"
                    >
                        <FaTimes />
                    </button>

                    <span className="bus-single-image-name">
                        {file?.name || "Ảnh hiện tại"}
                    </span>
                </div>
            )}
        </div>
    );
}

// =====================================================
// COMPONENT CHÍNH
// =====================================================
function BusinessesProfile() {
    const { businessId } = useParams();
    const navigate = useNavigate();

    const isEditMode = Boolean(businessId);

    // =====================================================
    // 1. THÔNG TIN CƠ SỞ
    // =====================================================
    const [businessName, setBusinessName] = useState("");
    const [address, setAddress] = useState("");
    const [addressLink, setAddressLink] = useState("");
    const [phoneNumber, setPhoneNumber] = useState("");
    const [email, setEmail] = useState("");
    const [citizenId, setCitizenId] = useState("");
    const [introduce, setIntroduce] = useState("");

    // =====================================================
    // 2. LOẠI HÌNH KINH DOANH
    // =====================================================
    const [businessTypes, setBusinessTypes] = useState([]);
    const [selectedBusinessTypeIds, setSelectedBusinessTypeIds] =
        useState([]);

    const [showOtherType, setShowOtherType] = useState(false);
    const [otherBusinessType, setOtherBusinessType] = useState("");
    const [loadingTypes, setLoadingTypes] = useState(false);

    // =====================================================
    // 3. TÀI KHOẢN NGÂN HÀNG
    // =====================================================
    

    // =====================================================
    // 4. ẢNH HỒ SƠ
    // =====================================================
    const [imageBusiness, setImageBusiness] = useState(null);
    const [businessLicenseImage, setBusinessLicenseImage] = useState(null);
    const [imageCitizenBefore, setImageCitizenBefore] = useState(null);
    const [imageCitizenAfter, setImageCitizenAfter] = useState(null);

    const [existingImages, setExistingImages] = useState({
        imageBusiness: "",
        businessLicenseImage: "",
        imageCitizenBefore: "",
        imageCitizenAfter: ""
    });

    // =====================================================
    // 5. ẢNH THƯ VIỆN
    // =====================================================
    const [galleryImages, setGalleryImages] = useState([]);
    const [galleryPreviews, setGalleryPreviews] = useState([]);
    const [existingGalleryImages, setExistingGalleryImages] = useState([]);

    // =====================================================
    // 6. TRẠNG THÁI
    // =====================================================
    const [loading, setLoading] = useState(false);
    const [loadingDetail, setLoadingDetail] = useState(false);

    // =====================================================
    // 7. LẤY DANH SÁCH LOẠI HÌNH
    // =====================================================
    useEffect(() => {
        const fetchBusinessTypes = async () => {
            try {
                setLoadingTypes(true);

                const response = await businessApi.getAllBusinessTypes();

                const result =
                    response.data?.data ??
                    response.data?.businessTypes ??
                    response.data;

                setBusinessTypes(Array.isArray(result) ? result : []);
            } catch (error) {
                console.error("Lỗi lấy loại hình kinh doanh:", error);

                toast.error(
                    error.response?.data?.message ||
                    "Không thể tải danh sách loại hình kinh doanh!"
                );
            } finally {
                setLoadingTypes(false);
            }
        };

        fetchBusinessTypes();
    }, []);

    // =====================================================
    // 8. LẤY CHI TIẾT HỒ SƠ KHI CHỈNH SỬA
    // =====================================================
    useEffect(() => {
        if (!businessId) return;

        const fetchBusinessDetail = async () => {
            try {
                setLoadingDetail(true);

                const response =
                    await businessApi.getBusinessOwnerById(businessId);

                const business = getBusinessData(response);

                if (
                    !business ||
                    Number(business.businessId) !== Number(businessId)
                ) {
                    toast.error("Không tìm thấy hồ sơ quán!");
                    return;
                }

                // Thông tin cơ bản
                setBusinessName(business.businessName || "");
                setAddress(business.address || "");
                setAddressLink(business.addressLink || "");
                setPhoneNumber(business.phone || business.phoneNumber || "");
                setEmail(business.email || "");
                setCitizenId(business.citizenId || "");
                setIntroduce(business.introduce || "");

                // Loại hình kinh doanh
                const types = business.businessTypes || [];

                setSelectedBusinessTypeIds(
                    types.map((item) =>
                        Number(item.businessTypeId ?? item)
                    )
                );

                // Loại hình khác
                const customType =
                    business.newBusinessTypeName ||
                    business.otherBusinessType ||
                    "";

                setOtherBusinessType(customType);
                setShowOtherType(Boolean(customType));

                
                // Ảnh hồ sơ
                setExistingImages({
                    imageBusiness: business.imageBusiness || "",
                    businessLicenseImage: business.businessLicenseImage || "",
                    imageCitizenBefore: business.imageCitizenBefore || "",
                    imageCitizenAfter: business.imageCitizenAfter || ""
                });

                // Ảnh thư viện
                const images =
                    business.images ||
                    business.businessImages ||
                    [];

                setExistingGalleryImages(
                    Array.isArray(images) ? images : []
                );

            } catch (error) {
                console.error("Lỗi lấy thông tin hồ sơ:", error);

                toast.error(
                    error.response?.data?.message ||
                    "Không thể lấy thông tin hồ sơ quán!"
                );
            } finally {
                setLoadingDetail(false);
            }
        };

        fetchBusinessDetail();
    }, [businessId]);

    // =====================================================
    // 9. TẠO PREVIEW ẢNH THƯ VIỆN MỚI
    // =====================================================
    useEffect(() => {
        const previews = galleryImages.map((image) =>
            URL.createObjectURL(image)
        );

        setGalleryPreviews(previews);

        return () => {
            previews.forEach((url) => URL.revokeObjectURL(url));
        };
    }, [galleryImages]);

    // =====================================================
    // 10. RESET FORM
    // =====================================================
    const resetForm = () => {
        setBusinessName("");
        setAddress("");
        setAddressLink("");
        setPhoneNumber("");
        setEmail("");
        setCitizenId("");
        setIntroduce("");

        setSelectedBusinessTypeIds([]);
        setShowOtherType(false);
        setOtherBusinessType("");


        setImageBusiness(null);
        setBusinessLicenseImage(null);
        setImageCitizenBefore(null);
        setImageCitizenAfter(null);

        setExistingImages({
            imageBusiness: "",
            businessLicenseImage: "",
            imageCitizenBefore: "",
            imageCitizenAfter: ""
        });

        setGalleryImages([]);
        setExistingGalleryImages([]);

        [
            "imageBusiness",
            "businessLicenseImage",
            "imageCitizenBefore",
            "imageCitizenAfter",
            "businessImages"
        ].forEach((id) => {
            const input = document.getElementById(id);
            if (input) input.value = "";
        });
    };

    // =====================================================
    // 11. CHỌN LOẠI HÌNH
    // =====================================================
    const handleBusinessTypeChange = (businessTypeId) => {
        setSelectedBusinessTypeIds((prev) => {
            if (prev.includes(businessTypeId)) {
                return prev.filter((id) => id !== businessTypeId);
            }

            return [...prev, businessTypeId];
        });
    };

    // =====================================================
    // 12. LOẠI HÌNH KHÁC
    // =====================================================
    const handleOtherTypeChange = (checked) => {
        setShowOtherType(checked);

        if (!checked) {
            setOtherBusinessType("");
        }
    };

   

    // =====================================================
    // 14. CHỌN ẢNH THƯ VIỆN MỚI
    // =====================================================
    const handleGalleryChange = (e) => {
        const selectedFiles = Array.from(e.target.files || []);

        const totalImages =
            existingGalleryImages.length +
            galleryImages.length +
            selectedFiles.length;

        if (totalImages > 10) {
            toast.error("Chỉ được lưu tối đa 10 ảnh về quán!");
            e.target.value = "";
            return;
        }

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (selectedFiles.some((file) => !allowedTypes.includes(file.type))) {
            toast.error("Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP!");
            e.target.value = "";
            return;
        }

        if (selectedFiles.some((file) => file.size > 5 * 1024 * 1024)) {
            toast.error("Mỗi ảnh không được vượt quá 5MB!");
            e.target.value = "";
            return;
        }

        setGalleryImages((prev) => [...prev, ...selectedFiles]);
        e.target.value = "";
    };

    // =====================================================
    // 15. XÓA ẢNH THƯ VIỆN CŨ
    // =====================================================
    const handleRemoveExistingGalleryImage = (imageId) => {
        setExistingGalleryImages((prev) =>
            prev.filter((image) => image.imageId !== imageId)
        );
    };

    // =====================================================
    // 16. XÓA ẢNH THƯ VIỆN MỚI
    // =====================================================
    const handleRemoveGalleryImage = (index) => {
        setGalleryImages((prev) =>
            prev.filter((_, i) => i !== index)
        );
    };

    // =====================================================
    // 17. VALIDATE LOẠI HÌNH
    // =====================================================
    const validateBusinessTypes = () => {
        if (
            selectedBusinessTypeIds.length === 0 &&
            !(showOtherType && otherBusinessType.trim())
        ) {
            toast.error("Vui lòng chọn ít nhất một loại hình kinh doanh!");
            return false;
        }

        if (showOtherType) {
            const value = otherBusinessType.trim();

            if (value.length < 2 || value.length > 100) {
                toast.error("Tên loại hình khác phải từ 2 đến 100 ký tự!");
                return false;
            }
        }

        return true;
    };

    

    // =====================================================
    // 19. VALIDATE ẢNH
    // =====================================================
    const validateImages = () => {
        const requiredImages = [
            {
                file: imageBusiness,
                existing: existingImages.imageBusiness,
                label: "ảnh đại diện quán"
            },
            {
                file: businessLicenseImage,
                existing: existingImages.businessLicenseImage,
                label: "ảnh giấy phép kinh doanh"
            },
            {
                file: imageCitizenBefore,
                existing: existingImages.imageCitizenBefore,
                label: "ảnh CCCD mặt trước"
            },
            {
                file: imageCitizenAfter,
                existing: existingImages.imageCitizenAfter,
                label: "ảnh CCCD mặt sau"
            }
        ];

        for (const item of requiredImages) {
            if (!item.file && !item.existing) {
                toast.error(`Vui lòng chọn ${item.label}!`);
                return false;
            }
        }

        return true;
    };

    // =====================================================
    // 20. VALIDATE FORM
    // =====================================================
    const validateForm = () => {
        if (!businessName.trim()) {
            toast.error("Vui lòng nhập tên cơ sở kinh doanh!");
            return false;
        }

        if (!phoneNumber.trim()) {
            toast.error("Vui lòng nhập số điện thoại!");
            return false;
        }

        if (!email.trim()) {
            toast.error("Vui lòng nhập email liên hệ!");
            return false;
        }

        if (!address.trim()) {
            toast.error("Vui lòng nhập địa chỉ!");
            return false;
        }

        if (!addressLink.trim()) {
            toast.error("Vui lòng nhập đường dẫn Google Maps!");
            return false;
        }

        if (!citizenId.trim()) {
            toast.error("Vui lòng nhập số căn cước công dân!");
            return false;
        }

        if (!introduce.trim()) {
            toast.error("Vui lòng nhập thông tin giới thiệu cơ sở kinh doanh!");
            return false;
        }

        if (!validateBusinessTypes()) return false;
        if (!validateImages()) return false;

        return true;
    };

    // =====================================================
    // 21. GỬI FORM
    // =====================================================
    const handleSubmit = async (e) => {
        e.preventDefault();

        if (loading || loadingDetail || !validateForm()) return;

        try {
            setLoading(true);

            const formData = new FormData();

            // Thông tin cơ sở
            formData.append("businessName", businessName.trim());
            formData.append("address", address.trim());
            formData.append("addressLink", addressLink.trim());
            formData.append("phone", phoneNumber.trim());
            formData.append("email", email.trim());
            formData.append("citizenId", citizenId.trim());
            formData.append("introduce", introduce.trim());

            // Không gửi latitude và longitude.
            // Backend tự chuyển địa chỉ thành tọa độ.

            // Loại hình
            formData.append(
                "businessTypeIds",
                JSON.stringify(selectedBusinessTypeIds)
            );

            formData.append(
                "newBusinessTypeName",
                showOtherType ? otherBusinessType.trim() : ""
            );

            

            // Ảnh hồ sơ cũ
            formData.append(
                "existingImages",
                JSON.stringify(existingImages)
            );

            // Ảnh hồ sơ mới
            if (imageBusiness) {
                formData.append("imageBusiness", imageBusiness);
            }

            if (businessLicenseImage) {
                formData.append("businessLicenseImage", businessLicenseImage);
            }

            if (imageCitizenBefore) {
                formData.append("imageCitizenBefore", imageCitizenBefore);
            }

            if (imageCitizenAfter) {
                formData.append("imageCitizenAfter", imageCitizenAfter);
            }

            // Ảnh thư viện cũ được giữ lại
            formData.append(
                "existingGalleryImages",
                JSON.stringify(existingGalleryImages)
            );

            // Ảnh thư viện mới
            galleryImages.forEach((image) => {
                formData.append("businessImages", image);
            });

            if (isEditMode) {
                const response = await businessApi.updateBusiness(
                    businessId,
                    formData
                );

                toast.success(
                    response.data?.message ||
                    "Cập nhật hồ sơ thành công! Hồ sơ đang chờ xét duyệt lại."
                );

                navigate("/quan-cua-toi");
            } else {
                const response = await businessApi.createBusiness(formData);

                toast.success(
                    response.data?.message ||
                    "Đăng ký hồ sơ thành công, đang chờ duyệt!"
                );

                resetForm();
            }
        } catch (error) {
            console.error(
                isEditMode ? "Lỗi cập nhật hồ sơ:" : "Lỗi đăng ký hồ sơ:",
                error
            );

            toast.error(
                error.response?.data?.message ||
                (isEditMode
                    ? "Cập nhật hồ sơ không thành công!"
                    : "Đăng ký hồ sơ không thành công!")
            );
        } finally {
            setLoading(false);
        }
    };

    // =====================================================
    // 22. LOADING CHI TIẾT
    // =====================================================
    if (loadingDetail) {
        return (
            <div className="bus-profile-container">
                <div className="bus-profile-form">
                    <p className="bus-loading-note">
                        Đang tải thông tin hồ sơ quán...
                    </p>
                </div>
            </div>
        );
    }

    // =====================================================
    // 23. GIAO DIỆN
    // =====================================================
    return (
        <form
            className="bus-profile-container"
            onSubmit={handleSubmit}
        >
            <div className="bus-profile-form">
                <p className="bus-title">
                    {isEditMode
                        ? "Cập nhật thông tin cơ sở kinh doanh"
                        : "Đăng ký thông tin cơ sở kinh doanh"}
                </p>

                {isEditMode && (
                    <div className="bus-edit-notice">
                        Bạn đang chỉnh sửa hồ sơ đã đăng ký.
                        Sau khi cập nhật, hồ sơ sẽ được chuyển về trạng thái chờ duyệt.
                    </div>
                )}

                {/* THÔNG TIN CƠ SỞ */}
                <div className="bus-group-input">
                    <label htmlFor="businessName">
                        Tên cơ sở kinh doanh
                    </label>
                    <input
                        className="bus-input-item"
                        type="text"
                        id="businessName"
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        placeholder="Nhập tên cơ sở kinh doanh"
                        required
                    />
                </div>

                <ImageUploadField
                    id="imageBusiness"
                    label="Ảnh đại diện quán"
                    file={imageBusiness}
                    existingUrl={existingImages.imageBusiness}
                    onChange={setImageBusiness}
                    onRemoveExisting={() =>
                        setExistingImages((prev) => ({
                            ...prev,
                            imageBusiness: ""
                        }))
                    }
                    required
                />

                <div className="bus-group-input">
                    <label htmlFor="phoneNumber">Số điện thoại</label>
                    <input
                        className="bus-input-item"
                        type="tel"
                        id="phoneNumber"
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        placeholder="Nhập số điện thoại liên hệ"
                        required
                    />
                </div>

                <div className="bus-group-input">
                    <label htmlFor="email">Email liên hệ</label>
                    <input
                        className="bus-input-item"
                        type="email"
                        id="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Nhập email liên hệ của quán"
                        required
                    />
                </div>

                <div className="bus-group-input">
                    <label htmlFor="address">Địa chỉ</label>
                    <input
                        className="bus-input-item"
                        type="text"
                        id="address"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Ví dụ: Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành phố"
                        required
                    />
                    <small className="bus-image-note">
                        Nhập địa chỉ càng cụ thể càng tốt để hệ thống xác định vị trí quán chính xác hơn.
                    </small>
                </div>

                <div className="bus-group-input">
                    <label htmlFor="addressLink">
                        Đường dẫn địa chỉ Google Maps
                    </label>
                    <input
                        className="bus-input-item"
                        type="url"
                        id="addressLink"
                        value={addressLink}
                        onChange={(e) => setAddressLink(e.target.value)}
                        placeholder="https://maps.app.goo.gl/..."
                    />
                </div>

                <div className="bus-group-input">
                    <label htmlFor="introduce">
                        Giới thiệu cơ sở kinh doanh
                    </label>
                    <textarea
                        className="bus-input-item bus-textarea"
                        id="introduce"
                        value={introduce}
                        onChange={(e) => setIntroduce(e.target.value)}
                        rows="5"
                        placeholder="Giới thiệu về cơ sở kinh doanh..."
                        required
                    />
                </div>

                {/* LOẠI HÌNH */}
                <div className="bus-section-title">
                    Loại hình kinh doanh
                </div>

                {loadingTypes ? (
                    <p className="bus-loading-note">
                        Đang tải danh sách loại hình kinh doanh...
                    </p>
                ) : (
                    <div className="bus-type-list">
                        {businessTypes.map((type) => {
                            const typeId = Number(type.businessTypeId);

                            return (
                                <label
                                    className="bus-checkbox-item"
                                    key={typeId}
                                >
                                    <input
                                        type="checkbox"
                                        checked={selectedBusinessTypeIds.includes(typeId)}
                                        onChange={() =>
                                            handleBusinessTypeChange(typeId)
                                        }
                                    />
                                    <span>{type.businessTypeName}</span>
                                </label>
                            );
                        })}
                    </div>
                )}

                <label className="bus-checkbox-item bus-other-checkbox">
                    <input
                        type="checkbox"
                        checked={showOtherType}
                        onChange={(e) =>
                            handleOtherTypeChange(e.target.checked)
                        }
                    />
                    <span>Khác</span>
                </label>

                {showOtherType && (
                    <div className="bus-group-input bus-other-type-input">
                        <label htmlFor="otherBusinessType">
                            Nhập loại hình kinh doanh khác
                        </label>
                        <input
                            className="bus-input-item"
                            type="text"
                            id="otherBusinessType"
                            value={otherBusinessType}
                            onChange={(e) =>
                                setOtherBusinessType(e.target.value)
                            }
                            placeholder="Ví dụ: Khu vui chơi trẻ em..."
                            required
                        />
                    </div>
                )}

                {/* ẢNH THƯ VIỆN */}
                <div className="bus-section-title">
                    Ảnh về quán
                </div>

                <div className="bus-group-input">
                    <p className="bus-image-note">
                        Có thể lưu tối đa 10 ảnh. Chấp nhận JPG, PNG và WEBP.
                    </p>

                    <input
                        className="bus-input-item bus-file-input"
                        type="file"
                        id="businessImages"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        onChange={handleGalleryChange}
                    />

                    {(existingGalleryImages.length > 0 || galleryImages.length > 0) && (
                        <div className="bus-image-preview">
                            {existingGalleryImages.map((image) => (
                                <div
                                    className="bus-image-item"
                                    key={`old-${image.imageId}`}
                                >
                                    <img
                                        src={image.imageUrl}
                                        alt="Ảnh quán"
                                    />

                                    <button
                                        type="button"
                                        className="bus-remove-image"
                                        onClick={() =>
                                            handleRemoveExistingGalleryImage(image.imageId)
                                        }
                                        title="Xóa ảnh"
                                    >
                                        <FaTimes />
                                    </button>
                                </div>
                            ))}

                            {galleryImages.map((image, index) => (
                                <div
                                    className="bus-image-item"
                                    key={`new-${image.name}-${image.size}-${index}`}
                                >
                                    <img
                                        src={galleryPreviews[index]}
                                        alt={`Ảnh quán ${index + 1}`}
                                    />

                                    <button
                                        type="button"
                                        className="bus-remove-image"
                                        onClick={() =>
                                            handleRemoveGalleryImage(index)
                                        }
                                        title="Xóa ảnh"
                                    >
                                        <FaTimes />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}

                    <p className="bus-image-count">
                        Đã có {existingGalleryImages.length + galleryImages.length}/10 ảnh
                    </p>
                </div>

                {/* CCCD */}
                <div className="bus-section-title">
                    Thông tin xác minh chủ cơ sở kinh doanh
                </div>

                <div className="bus-group-input">
                    <label htmlFor="citizenId">
                        Số căn cước công dân
                    </label>
                    <input
                        className="bus-input-item"
                        type="text"
                        id="citizenId"
                        value={citizenId}
                        onChange={(e) => setCitizenId(e.target.value)}
                        placeholder="Nhập số căn cước công dân"
                        required
                    />
                </div>

                <ImageUploadField
                    id="imageCitizenBefore"
                    label="Ảnh CCCD mặt trước"
                    className="bus-cccd-preview"
                    file={imageCitizenBefore}
                    existingUrl={existingImages.imageCitizenBefore}
                    onChange={setImageCitizenBefore}
                    onRemoveExisting={() =>
                        setExistingImages((prev) => ({
                            ...prev,
                            imageCitizenBefore: ""
                        }))
                    }
                    required
                />

                <ImageUploadField
                    id="imageCitizenAfter"
                    label="Ảnh CCCD mặt sau"
                    className="bus-cccd-preview"
                    file={imageCitizenAfter}
                    existingUrl={existingImages.imageCitizenAfter}
                    onChange={setImageCitizenAfter}
                    onRemoveExisting={() =>
                        setExistingImages((prev) => ({
                            ...prev,
                            imageCitizenAfter: ""
                        }))
                    }
                    required
                />

                <ImageUploadField
                    id="businessLicenseImage"
                    label="Ảnh giấy phép kinh doanh"
                    file={businessLicenseImage}
                    existingUrl={existingImages.businessLicenseImage}
                    onChange={setBusinessLicenseImage}
                    onRemoveExisting={() =>
                        setExistingImages((prev) => ({
                            ...prev,
                            businessLicenseImage: ""
                        }))
                    }
                    required
                />

                {/* SUBMIT */}
                <div className="bus-group-input bus-submit-group">
                    <button
                        className="btn-dk"
                        type="submit"
                        disabled={loading || loadingTypes || loadingDetail}
                    >
                        {loading
                            ? (isEditMode ? "Đang cập nhật..." : "Đang đăng ký...")
                            : (isEditMode ? "Cập nhật hồ sơ" : "Đăng ký hồ sơ")}
                    </button>
                </div>
            </div>
        </form>
    );
}

export default BusinessesProfile;
