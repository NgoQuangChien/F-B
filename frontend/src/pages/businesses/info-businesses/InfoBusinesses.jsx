
import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
    FaCamera,
    FaPlus,
    FaTrash,
    FaEdit,
    FaTimes,
    FaStore,
    FaSave,
    FaCheck
} from "react-icons/fa";

import businessInfoApi from "../../../api/businessInfoApi";
import "./infoBusinesses.css";

// =====================================================
// HẰNG SỐ
// =====================================================

const DAYS = [
    { value: 1, label: "Thứ 2" },
    { value: 2, label: "Thứ 3" },
    { value: 3, label: "Thứ 4" },
    { value: 4, label: "Thứ 5" },
    { value: 5, label: "Thứ 6" },
    { value: 6, label: "Thứ 7" },
    { value: 7, label: "Chủ nhật" }
];

const EMPTY_PROFILE = {
    businessName: "",
    phone: "",
    email: "",
    introduce: ""
};

const EMPTY_SERVICE_FORM = {
    serviceName: "",
    description: "",
    billingType: "slot",
    requiresResource: true,
    supportsPeople: true,
    supportsDuration: false,
    resourceUnitName: "máy",
    depositUnit: "FIXED",
    depositValue: 0
};

const EMPTY_RESOURCE_FORM = {
    resourceName: "",
    resourceType: "table",
    capacity: "",
    areaName: "",
    description: ""
};

const ALLOWED_IMAGE_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp"
];

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const MAX_GALLERY_IMAGES = 10;

const DEPOSIT_UNITS = [
    {
        value: "FIXED",
        label: "Số tiền cố định",
        description: "Khách đặt dịch vụ sẽ đóng một khoản tiền cố định."
    },
    {
        value: "PERSON",
        label: "Theo số người",
        description: "Tiền cọc được tính theo số lượng người đặt."
    },
    {
        value: "HOUR",
        label: "Theo số giờ",
        description: "Tiền cọc được tính theo thời lượng sử dụng."
    },
    {
        value: "RESOURCE",
        label: "Theo số tài nguyên",
        description: "Tiền cọc được tính theo số bàn, phòng hoặc tài nguyên được phân bổ."
    }
];

// =====================================================
// HÀM HỖ TRỢ
// =====================================================

const clone = (data) => JSON.parse(JSON.stringify(data));

const getResponseData = (response) => {
    return response?.data?.data ?? response?.data ?? {};
};

const getImageUrl = (image) => {
    if (typeof image === "string") return image;

    return image?.imageUrl || image?.secure_url || "";
};

const toBoolean = (value) => {
    return (
        value === true ||
        value === 1 ||
        value === "1" ||
        value === "true"
    );
};

const getDayValue = (day) => {
    if (typeof day === "number") return day;

    const value = String(day ?? "").toLowerCase();

    const mapping = {
        "thứ 2": 1,
        "thứ hai": 1,
        monday: 1,
        "thứ 3": 2,
        "thứ ba": 2,
        tuesday: 2,
        "thứ 4": 3,
        "thứ tư": 3,
        wednesday: 3,
        "thứ 5": 4,
        "thứ năm": 4,
        thursday: 4,
        "thứ 6": 5,
        "thứ sáu": 5,
        friday: 5,
        "thứ 7": 6,
        "thứ bảy": 6,
        saturday: 6,
        "chủ nhật": 7,
        sunday: 7
    };

    return mapping[value] || Number(value);
};

// =====================================================
// CHUẨN HÓA GIỜ HOẠT ĐỘNG
// =====================================================

const normalizeHours = (data = []) => {
    return DAYS.map(day => {
        const findShift = (shift) => {
            const item = data.find(hour =>
                getDayValue(hour.dayOfWeek) === day.value &&
                String(hour.shift).toLowerCase() === shift
            );

            return {
                isClosed: item ? toBoolean(item.isClosed) : true,
                openTime: item?.openTime?.slice(0, 5) || "08:00",
                closeTime: item?.closeTime?.slice(0, 5) || "12:00"
            };
        };

        return {
            dayOfWeek: day.value,
            day: day.label,
            morning: findShift("morning"),
            afternoon: findShift("afternoon")
        };
    });
};

const formatHoursForApi = (hours) => {
    return hours.flatMap(item => [
        {
            dayOfWeek: item.dayOfWeek,
            shift: "morning",
            isClosed: item.morning.isClosed,
            openTime: item.morning.isClosed
                ? null
                : item.morning.openTime,
            closeTime: item.morning.isClosed
                ? null
                : item.morning.closeTime
        },
        {
            dayOfWeek: item.dayOfWeek,
            shift: "afternoon",
            isClosed: item.afternoon.isClosed,
            openTime: item.afternoon.isClosed
                ? null
                : item.afternoon.openTime,
            closeTime: item.afternoon.isClosed
                ? null
                : item.afternoon.closeTime
        }
    ]);
};

// =====================================================
// CHUẨN HÓA DỊCH VỤ VÀ TÀI NGUYÊN
// =====================================================

const normalizeServices = (data = []) => {
    return data.map(service => {
        const deposit = service.deposit || {};

        return {
            ...service,

            serviceId: service.serviceId,
            serviceName: service.serviceName || "",
            description: service.description || "",
            billingType: service.billingType || "slot",

            requiresResource: toBoolean(service.requiresResource),
            supportsPeople: toBoolean(service.supportsPeople),
            supportsDuration: toBoolean(service.supportsDuration),

            resourceUnitName: service.resourceUnitName || "máy",

            depositUnit:
                deposit.depositUnit ||
                service.depositUnit ||
                "FIXED",

            depositValue: Number(
                deposit.depositValue ??
                service.depositValue ??
                0
            ),

            resources: (service.resources || []).map(resource => ({
                ...resource,
                resourceId: resource.resourceId,
                resourceName: resource.resourceName || "",
                resourceType: resource.resourceType || "table",
                capacity: resource.capacity ?? "",
                areaName: resource.areaName || "",
                description: resource.description || ""
            }))
        };
    });
};

// =====================================================
// TIỆN ÍCH TIỀN CỌC
// =====================================================

const getDepositUnitLabel = (unit) => {
    return DEPOSIT_UNITS.find(item => item.value === unit)?.label ||
        "Số tiền cố định";
};

const getDepositValueLabel = (unit) => {
    switch (unit) {
        case "PERSON":
            return "Tiền cọc mỗi người";
        case "HOUR":
            return "Tiền cọc mỗi giờ";
        case "RESOURCE":
            return "Tiền cọc mỗi tài nguyên";
        default:
            return "Số tiền cọc";
    }
};

const formatCurrency = (value) => {
    return Number(value || 0).toLocaleString("vi-VN") + " VNĐ";
};

const validateDeposit = (depositValue) => {
    const value = Number(depositValue);
    return Number.isFinite(value) && value >= 0;
};

// =====================================================
// COMPONENT CẤU HÌNH ĐẶT DỊCH VỤ
// =====================================================

function ServiceBookingConfig({ service, onChange }) {
    const supportsPeople = Boolean(service.supportsPeople);
    const requiresResource = Boolean(service.requiresResource);

    return (
        <div className="service-booking-config">

            <div className="management-subheading">
                <h4>Cấu hình thông tin khách cần cung cấp</h4>
            </div>

            <div className="service-config-options">

                <label className="service-config-option">
                    <input
                        type="checkbox"
                        checked={supportsPeople}
                        onChange={e => onChange(
                            "supportsPeople",
                            e.target.checked
                        )}
                    />

                    <span>Cho phép khách nhập số lượng người</span>
                </label>

                <label className="service-config-option">
                    <input
                        type="checkbox"
                        checked={requiresResource}
                        onChange={e => onChange(
                            "requiresResource",
                            e.target.checked
                        )}
                    />

                    <span>Dịch vụ cần phân bổ tài nguyên</span>
                </label>

                <label className="service-config-option">
                    <input
                        type="checkbox"
                        checked={Boolean(service.supportsDuration)}
                        onChange={e => onChange(
                            "supportsDuration",
                            e.target.checked
                        )}
                    />

                    <span>Cho phép khách chọn thời lượng sử dụng</span>
                </label>

            </div>

            {requiresResource && !supportsPeople && (
                <div className="form-group resource-unit-config">

                    <label>Đơn vị số lượng tài nguyên</label>

                    <input
                        value={service.resourceUnitName || ""}
                        onChange={e => onChange(
                            "resourceUnitName",
                            e.target.value
                        )}
                        placeholder="Ví dụ: máy, sân, phòng..."
                    />

                    <small>
                        Khách nhập số lượng theo đơn vị này.
                        Quán sẽ tự phân bổ tài nguyên cụ thể khi xác nhận.
                    </small>

                </div>
            )}

            {supportsPeople && requiresResource && (
                <p className="service-config-note">
                    Khách nhập số người. Quán tự chọn bàn, phòng, sân
                    hoặc tài nguyên phù hợp với số lượng khách.
                </p>
            )}

            {!supportsPeople && !requiresResource && (
                <p className="service-config-note">
                    Khách không cần nhập số người hoặc số lượng tài nguyên.
                </p>
            )}

        </div>
    );
}

// =====================================================
// COMPONENT CẤU HÌNH TIỀN CỌC
// =====================================================

function DepositConfig({ service, onChange }) {
    return (
        <div className="service-deposit-form">

            <div className="management-subheading">
                <h4>Cấu hình tiền đặt cọc</h4>
            </div>

            <div className="service-form-row">

                <div className="form-group">
                    <label>Đơn vị tính tiền cọc</label>

                    <select
                        value={service.depositUnit || "FIXED"}
                        onChange={e => onChange(
                            "depositUnit",
                            e.target.value
                        )}
                    >
                        {DEPOSIT_UNITS.map(unit => (
                            <option key={unit.value} value={unit.value}>
                                {unit.label}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="form-group">
                    <label>
                        {getDepositValueLabel(service.depositUnit)}
                        {" (VNĐ)"}
                    </label>

                    <input
                        type="number"
                        min="0"
                        step="any"
                        value={service.depositValue ?? 0}
                        onChange={e => onChange(
                            "depositValue",
                            e.target.value
                        )}
                        placeholder="Nhập số tiền..."
                    />
                </div>

            </div>

            <p className="deposit-form-note">
                {DEPOSIT_UNITS.find(
                    item => item.value === service.depositUnit
                )?.description}
            </p>

        </div>
    );
}

// =====================================================
// COMPONENT CHÍNH
// =====================================================

function InfoBusinesses() {
    const params = useParams();
    const businessId = params.businessId || params.id;

    // -------------------------------------------------
    // TRẠNG THÁI CHUNG
    // -------------------------------------------------

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState({});
    const [editing, setEditing] = useState({});
    const [saved, setSaved] = useState({});

    const [profile, setProfile] = useState(EMPTY_PROFILE);
    const [originalProfile, setOriginalProfile] = useState(EMPTY_PROFILE);

    const [avatar, setAvatar] = useState("");
    const [avatarFile, setAvatarFile] = useState(null);

    const [gallery, setGallery] = useState([]);
    const [newGalleryFiles, setNewGalleryFiles] = useState([]);
    const [removedGalleryIds, setRemovedGalleryIds] = useState([]);

    const [hours, setHours] = useState(() => normalizeHours());
    const [originalHours, setOriginalHours] = useState(() => normalizeHours());

    const [services, setServices] = useState([]);
    const [originalServices, setOriginalServices] = useState([]);

    const [serviceForm, setServiceForm] = useState({
        ...EMPTY_SERVICE_FORM
    });

    const [resourceForms, setResourceForms] = useState({});
    const [activeServiceId, setActiveServiceId] = useState(null);
    const [selectedServiceId, setSelectedServiceId] = useState(null);
    const [showServiceForm, setShowServiceForm] = useState(false);
    const [editingServiceId, setEditingServiceId] = useState(null);
    const [editingResourceId, setEditingResourceId] = useState(null);

    // =================================================
    // LẤY DỮ LIỆU QUÁN
    // =================================================

    const fetchBusinessInfo = useCallback(async (showLoading = true) => {
        if (!businessId) {
            alert("Không tìm thấy mã quán!");
            setLoading(false);
            return;
        }

        try {
            if (showLoading) setLoading(true);

            const response = await businessInfoApi.getBusinessInfo(businessId);
            const data = getResponseData(response);

            // Thông tin cơ bản
            const business = data.business || data.businessInfo || data;

            const profileData = {
                businessName: business.businessName || "",
                phone: business.phone || "",
                email: business.email || "",
                introduce: business.introduce || ""
            };

            setProfile(profileData);
            setOriginalProfile(clone(profileData));

            // Ảnh đại diện
            setAvatar(
                business.imageBusiness ||
                data.avatar ||
                ""
            );

            setAvatarFile(null);

            // Thư viện ảnh
            const images = data.images || data.gallery || [];

            const normalizedImages = images.map(image => ({
                ...image,
                id: `existing-${image.imageId}`,
                preview: getImageUrl(image),
                isExisting: true
            }));

            setGallery(normalizedImages);
            setNewGalleryFiles([]);
            setRemovedGalleryIds([]);

            // Giờ hoạt động
            const normalizedHours = normalizeHours(
                data.hours || data.businessHours || []
            );

            setHours(normalizedHours);
            setOriginalHours(clone(normalizedHours));

            // Dịch vụ và tài nguyên
            const normalizedServices = normalizeServices(
                data.services || []
            );

            setServices(normalizedServices);
            setOriginalServices(clone(normalizedServices));

        } catch (error) {
            console.error("Lỗi lấy thông tin quán:", error);

            alert(
                error.response?.data?.message ||
                "Không thể tải thông tin quán!"
            );
        } finally {
            if (showLoading) setLoading(false);
        }
    }, [businessId]);

    useEffect(() => {
        fetchBusinessInfo();
    }, [fetchBusinessInfo]);

    // =================================================
    // HÀM HỖ TRỢ CHỈNH SỬA
    // =================================================

    const startEdit = (section) => {
        setEditing(prev => ({
            ...prev,
            [section]: true
        }));

        setSaved(prev => ({
            ...prev,
            [section]: false
        }));
    };

    const cancelEdit = (section) => {
        setEditing(prev => ({
            ...prev,
            [section]: false
        }));
    };

    const setSavingSection = (section, value) => {
        setSaving(prev => ({
            ...prev,
            [section]: value
        }));
    };

    const markSaved = (section) => {
        setSaved(prev => ({
            ...prev,
            [section]: true
        }));

        cancelEdit(section);
    };

    const handleError = (error, defaultMessage) => {
        console.error(error);

        alert(
            error.response?.data?.message ||
            defaultMessage
        );
    };

    const renderSectionActions = (section) => {
        if (editing[section]) return null;

        return (
            <div className="section-header-actions">

                {saved[section] && (
                    <span className="section-saved">
                        <FaCheck /> Đã lưu
                    </span>
                )}

                <button
                    type="button"
                    className="section-edit-btn"
                    onClick={() => startEdit(section)}
                >
                    <FaEdit /> Chỉnh sửa
                </button>

            </div>
        );
    };

    // =================================================
    // 1. THÔNG TIN CƠ BẢN
    // =================================================

    const updateProfile = (field, value) => {
        setProfile(prev => ({
            ...prev,
            [field]: value
        }));
    };

    const saveProfile = async () => {
        try {
            setSavingSection("profile", true);

            await businessInfoApi.updateBasicInfo(
                businessId,
                profile
            );

            setOriginalProfile(clone(profile));
            markSaved("profile");

            alert("Cập nhật thông tin cơ bản thành công!");
        } catch (error) {
            handleError(error, "Không thể cập nhật thông tin quán!");
        } finally {
            setSavingSection("profile", false);
        }
    };

    const cancelProfile = () => {
        setProfile(clone(originalProfile));
        cancelEdit("profile");
    };

    // =================================================
    // 2. ẢNH ĐẠI DIỆN
    // =================================================

    const handleAvatarChange = (e) => {
        const file = e.target.files?.[0];

        if (!file) return;

        if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
            alert("Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP!");
            e.target.value = "";
            return;
        }

        if (file.size > MAX_IMAGE_SIZE) {
            alert("Ảnh không được vượt quá 5MB!");
            e.target.value = "";
            return;
        }

        setAvatar(prev => {
            if (prev?.startsWith("blob:")) {
                URL.revokeObjectURL(prev);
            }

            return URL.createObjectURL(file);
        });

        setAvatarFile(file);
        e.target.value = "";
    };

    const saveAvatar = async () => {
        if (!avatarFile) {
            alert("Bạn chưa chọn ảnh đại diện mới!");
            return;
        }

        try {
            setSavingSection("avatar", true);

            const formData = new FormData();
            formData.append("avatar", avatarFile);

            await businessInfoApi.uploadAvatar(
                businessId,
                formData
            );

            await fetchBusinessInfo(false);
            markSaved("avatar");

            alert("Cập nhật ảnh đại diện thành công!");
        } catch (error) {
            handleError(error, "Không thể cập nhật ảnh đại diện!");
        } finally {
            setSavingSection("avatar", false);
        }
    };

    const cancelAvatar = () => {
        if (avatar?.startsWith("blob:")) {
            URL.revokeObjectURL(avatar);
        }

        setAvatarFile(null);
        fetchBusinessInfo(false);
        cancelEdit("avatar");
    };

    // =================================================
    // 3. THƯ VIỆN ẢNH
    // =================================================

    const handleGalleryChange = (e) => {
        const files = Array.from(e.target.files || []);

        if (files.length === 0) return;

        const validFiles = files.filter(file =>
            ALLOWED_IMAGE_TYPES.includes(file.type) &&
            file.size <= MAX_IMAGE_SIZE
        );

        if (validFiles.length !== files.length) {
            alert("Một số ảnh không hợp lệ hoặc vượt quá 5MB!");
        }

        const remainingCount = MAX_GALLERY_IMAGES - gallery.length;

        if (remainingCount <= 0) {
            alert("Thư viện chỉ được phép có tối đa 10 ảnh!");
            e.target.value = "";
            return;
        }

        const selectedFiles = validFiles.slice(0, remainingCount);

        if (selectedFiles.length < validFiles.length) {
            alert(`Bạn chỉ có thể thêm tối đa ${remainingCount} ảnh nữa!`);
        }

        const newImages = selectedFiles.map(file => ({
            id: `new-${Date.now()}-${Math.random()}`,
            file,
            preview: URL.createObjectURL(file),
            isExisting: false
        }));

        setGallery(prev => [...prev, ...newImages]);
        setNewGalleryFiles(prev => [...prev, ...selectedFiles]);

        e.target.value = "";
    };

    const removeGalleryImage = (image) => {
        if (image.isExisting) {
            setRemovedGalleryIds(prev => {
                if (prev.includes(image.imageId)) return prev;
                return [...prev, image.imageId];
            });
        } else {
            setNewGalleryFiles(prev =>
                prev.filter(file => file !== image.file)
            );

            if (image.preview?.startsWith("blob:")) {
                URL.revokeObjectURL(image.preview);
            }
        }

        setGallery(prev =>
            prev.filter(item => item.id !== image.id)
        );
    };

    const saveGallery = async () => {
        try {
            setSavingSection("gallery", true);

            if (newGalleryFiles.length > 0) {
                const formData = new FormData();

                newGalleryFiles.forEach(file => {
                    formData.append("gallery", file);
                });

                await businessInfoApi.uploadGallery(
                    businessId,
                    formData
                );
            }

            for (const imageId of removedGalleryIds) {
                await businessInfoApi.deleteImage(
                    businessId,
                    imageId
                );
            }

            await fetchBusinessInfo(false);
            markSaved("gallery");

            alert("Cập nhật thư viện ảnh thành công!");
        } catch (error) {
            handleError(error, "Không thể cập nhật thư viện ảnh!");
            await fetchBusinessInfo(false);
        } finally {
            setSavingSection("gallery", false);
        }
    };

    const cancelGallery = () => {
        gallery.forEach(image => {
            if (
                !image.isExisting &&
                image.preview?.startsWith("blob:")
            ) {
                URL.revokeObjectURL(image.preview);
            }
        });

        setNewGalleryFiles([]);
        setRemovedGalleryIds([]);

        fetchBusinessInfo(false);
        cancelEdit("gallery");
    };

    // =================================================
    // 4. GIỜ HOẠT ĐỘNG
    // =================================================

    const updateHour = (index, shift, field, value) => {
        setHours(prev =>
            prev.map((item, i) => {
                if (i !== index) return item;

                return {
                    ...item,
                    [shift]: {
                        ...item[shift],
                        [field]: value
                    }
                };
            })
        );
    };

    const saveHours = async () => {
        try {
            for (const item of hours) {
                for (const shift of ["morning", "afternoon"]) {
                    const value = item[shift];

                    if (value.isClosed) continue;

                    if (!value.openTime || !value.closeTime) {
                        alert(`Vui lòng nhập giờ hoạt động ${item.day}!`);
                        return;
                    }

                    if (value.openTime >= value.closeTime) {
                        alert(
                            `Giờ đóng cửa phải sau giờ mở cửa (${item.day})!`
                        );
                        return;
                    }
                }
            }

            setSavingSection("hours", true);

            await businessInfoApi.updateBusinessHours(
                businessId,
                formatHoursForApi(hours)
            );

            setOriginalHours(clone(hours));
            markSaved("hours");

            alert("Cập nhật giờ hoạt động thành công!");
        } catch (error) {
            handleError(error, "Không thể cập nhật giờ hoạt động!");
        } finally {
            setSavingSection("hours", false);
        }
    };

    const cancelHours = () => {
        setHours(clone(originalHours));
        cancelEdit("hours");
    };

    const renderShift = (index, shift, title) => {
        const data = hours[index][shift];

        return (
            <div className="business-shift">

                <label className="business-shift-title">
                    <input
                        type="checkbox"
                        checked={!data.isClosed}
                        disabled={!editing.hours}
                        onChange={e => updateHour(
                            index,
                            shift,
                            "isClosed",
                            !e.target.checked
                        )}
                    />

                    <strong>{title}</strong>
                </label>

                {data.isClosed ? (
                    <span className="closed-label">
                        Nghỉ ca này
                    </span>
                ) : (
                    <div className="business-time-inputs">

                        <input
                            type="time"
                            value={data.openTime}
                            disabled={!editing.hours}
                            onChange={e => updateHour(
                                index,
                                shift,
                                "openTime",
                                e.target.value
                            )}
                        />

                        <span>đến</span>

                        <input
                            type="time"
                            value={data.closeTime}
                            disabled={!editing.hours}
                            onChange={e => updateHour(
                                index,
                                shift,
                                "closeTime",
                                e.target.value
                            )}
                        />

                    </div>
                )}

            </div>
        );
    };

    // =================================================
    // 5. DỊCH VỤ VÀ TÀI NGUYÊN
    // =================================================

    const updateServiceField = (serviceId, field, value) => {
        setServices(prev =>
            prev.map(service =>
                String(service.serviceId) === String(serviceId)
                    ? { ...service, [field]: value }
                    : service
            )
        );
    };

    const updateNewServiceField = (field, value) => {
        setServiceForm(prev => ({
            ...prev,
            [field]: value
        }));
    };

    // =================================================
    // THÊM DỊCH VỤ
    // =================================================

    const addService = async () => {
        if (!serviceForm.serviceName.trim()) {
            alert("Vui lòng nhập tên dịch vụ!");
            return;
        }

        if (!validateDeposit(serviceForm.depositValue)) {
            alert("Số tiền cọc phải là số hợp lệ và lớn hơn hoặc bằng 0!");
            return;
        }

        if (
            serviceForm.requiresResource &&
            !serviceForm.supportsPeople &&
            !serviceForm.resourceUnitName.trim()
        ) {
            alert("Vui lòng nhập đơn vị tài nguyên!");
            return;
        }

        try {
            setSavingSection("services", true);

            const payload = {
                ...serviceForm,

                serviceName: serviceForm.serviceName.trim(),
                description: serviceForm.description.trim(),

                requiresResource: serviceForm.requiresResource,
                supportsPeople: serviceForm.supportsPeople,
                supportsDuration: serviceForm.supportsDuration,

                resourceUnitName:
                    serviceForm.requiresResource &&
                    !serviceForm.supportsPeople
                        ? serviceForm.resourceUnitName.trim()
                        : null,

                depositUnit: serviceForm.depositUnit,
                depositValue: Number(serviceForm.depositValue)
            };

            await businessInfoApi.createService(
                businessId,
                payload
            );

            setServiceForm({ ...EMPTY_SERVICE_FORM });
            setShowServiceForm(false);

            await fetchBusinessInfo(false);

            alert("Thêm dịch vụ thành công!");
        } catch (error) {
            handleError(error, "Không thể thêm dịch vụ!");
        } finally {
            setSavingSection("services", false);
        }
    };

    // =================================================
    // XÓA DỊCH VỤ
    // =================================================

    const deleteService = async (serviceId) => {
        if (!window.confirm("Bạn có chắc chắn muốn xóa dịch vụ này?")) {
            return;
        }

        try {
            setSavingSection(`service-${serviceId}`, true);

            await businessInfoApi.deleteService(
                businessId,
                serviceId
            );

            await fetchBusinessInfo(false);

            if (String(selectedServiceId) === String(serviceId)) {
                setSelectedServiceId(null);
            }

            if (String(editingServiceId) === String(serviceId)) {
                setEditingServiceId(null);
            }

            setActiveServiceId(null);
            setEditingResourceId(null);

            alert("Xóa dịch vụ thành công!");
        } catch (error) {
            handleError(error, "Không thể xóa dịch vụ!");
        } finally {
            setSavingSection(`service-${serviceId}`, false);
        }
    };

    // =================================================
    // TÀI NGUYÊN
    // =================================================

    const updateResourceForm = (serviceId, field, value) => {
        setResourceForms(prev => ({
            ...prev,
            [serviceId]: {
                ...EMPTY_RESOURCE_FORM,
                ...prev[serviceId],
                [field]: value
            }
        }));
    };

    const addResource = (serviceId) => {
        const form = {
            ...EMPTY_RESOURCE_FORM,
            ...resourceForms[serviceId]
        };

        if (!form.resourceName.trim()) {
            alert("Vui lòng nhập tên tài nguyên!");
            return;
        }

        if (
            form.capacity !== "" &&
            (!Number.isInteger(Number(form.capacity)) ||
                Number(form.capacity) < 1)
        ) {
            alert("Sức chứa phải là số nguyên lớn hơn 0!");
            return;
        }

        const newResource = {
            ...form,
            resourceId: `new-${Date.now()}`,
            capacity: form.capacity === ""
                ? null
                : Number(form.capacity)
        };

        setServices(prev => prev.map(service => (
            String(service.serviceId) === String(serviceId)
                ? {
                    ...service,
                    resources: [
                        ...service.resources,
                        newResource
                    ]
                }
                : service
        )));

        cancelResourceForm(serviceId);
    };

    const startEditResource = (serviceId, resource) => {
        setActiveServiceId(serviceId);
        setEditingResourceId(resource.resourceId);

        setResourceForms(prev => ({
            ...prev,
            [serviceId]: {
                resourceName: resource.resourceName || "",
                resourceType: resource.resourceType || "table",
                capacity: resource.capacity ?? "",
                areaName: resource.areaName || "",
                description: resource.description || ""
            }
        }));
    };

    const saveResource = (serviceId) => {
        const form = {
            ...EMPTY_RESOURCE_FORM,
            ...resourceForms[serviceId]
        };

        if (!form.resourceName.trim()) {
            alert("Vui lòng nhập tên tài nguyên!");
            return;
        }

        if (
            form.capacity !== "" &&
            (!Number.isInteger(Number(form.capacity)) ||
                Number(form.capacity) < 1)
        ) {
            alert("Sức chứa phải là số nguyên lớn hơn 0!");
            return;
        }

        setServices(prev => prev.map(service => {
            if (String(service.serviceId) !== String(serviceId)) {
                return service;
            }

            return {
                ...service,
                resources: service.resources.map(resource => (
                    String(resource.resourceId) === String(editingResourceId)
                        ? {
                            ...resource,
                            ...form,
                            resourceName: form.resourceName.trim(),
                            capacity: form.capacity === ""
                                ? null
                                : Number(form.capacity)
                        }
                        : resource
                ))
            };
        }));

        cancelResourceForm(serviceId);
    };

    const cancelResourceForm = (serviceId) => {
        setEditingResourceId(null);
        setActiveServiceId(null);

        setResourceForms(prev => ({
            ...prev,
            [serviceId]: {
                ...EMPTY_RESOURCE_FORM
            }
        }));
    };

    const deleteResource = (serviceId, resourceId) => {
        if (!window.confirm("Bạn muốn xóa tài nguyên này khỏi dịch vụ?")) {
            return;
        }

        setServices(prev => prev.map(service => (
            String(service.serviceId) === String(serviceId)
                ? {
                    ...service,
                    resources: service.resources.filter(
                        resource =>
                            String(resource.resourceId) !== String(resourceId)
                    )
                }
                : service
        )));
    };

    // =================================================
    // LƯU DỊCH VỤ, TIỀN CỌC VÀ TÀI NGUYÊN
    // =================================================

    const saveServiceManagement = async (service) => {
        if (!service.serviceName.trim()) {
            alert("Vui lòng nhập tên dịch vụ!");
            return;
        }

        if (!validateDeposit(service.depositValue)) {
            alert("Số tiền cọc phải là số hợp lệ và lớn hơn hoặc bằng 0!");
            return;
        }

        if (
            service.requiresResource &&
            !service.supportsPeople &&
            !service.resourceUnitName?.trim()
        ) {
            alert("Vui lòng nhập đơn vị tài nguyên!");
            return;
        }

        const oldService = originalServices.find(
            item => String(item.serviceId) === String(service.serviceId)
        );

        if (!oldService) {
            alert("Không tìm thấy dữ liệu dịch vụ ban đầu!");
            return;
        }

        try {
            setSavingSection(`service-${service.serviceId}`, true);

            // Kiểm tra thay đổi thông tin dịch vụ
            const serviceChanged = (
                oldService.serviceName !== service.serviceName ||
                oldService.description !== service.description ||
                oldService.billingType !== service.billingType ||
                oldService.requiresResource !== service.requiresResource ||
                oldService.supportsPeople !== service.supportsPeople ||
                oldService.supportsDuration !== service.supportsDuration ||
                oldService.resourceUnitName !== service.resourceUnitName ||
                oldService.depositUnit !== service.depositUnit ||
                Number(oldService.depositValue) !== Number(service.depositValue)
            );

            // Cập nhật dịch vụ và tiền cọc
            if (serviceChanged) {
                await businessInfoApi.updateService(
                    businessId,
                    service.serviceId,
                    {
                        serviceName: service.serviceName.trim(),
                        description: service.description.trim(),
                        billingType: service.billingType,

                        requiresResource: service.requiresResource,
                        supportsPeople: service.supportsPeople,
                        supportsDuration: service.supportsDuration,

                        resourceUnitName:
                            service.requiresResource && !service.supportsPeople
                                ? service.resourceUnitName.trim()
                                : null,

                        depositUnit: service.depositUnit,
                        depositValue: Number(service.depositValue)
                    }
                );
            }

            // Xử lý tài nguyên
            const oldResources = oldService.resources || [];
            const currentResources = service.resources || [];

            // Xóa tài nguyên
            for (const oldResource of oldResources) {
                const stillExists = currentResources.some(
                    item =>
                        String(item.resourceId) === String(oldResource.resourceId)
                );

                if (!stillExists) {
                    await businessInfoApi.deleteResource(
                        businessId,
                        service.serviceId,
                        oldResource.resourceId
                    );
                }
            }

            // Thêm mới hoặc cập nhật tài nguyên
            for (const resource of currentResources) {
                const isNew = String(resource.resourceId).startsWith("new-");

                const resourceData = {
                    resourceName: resource.resourceName.trim(),
                    resourceType: resource.resourceType,
                    capacity: resource.capacity === ""
                        ? null
                        : Number(resource.capacity),
                    areaName: resource.areaName,
                    description: resource.description
                };

                if (isNew) {
                    await businessInfoApi.createResource(
                        businessId,
                        service.serviceId,
                        resourceData
                    );

                    continue;
                }

                const oldResource = oldResources.find(
                    item =>
                        String(item.resourceId) === String(resource.resourceId)
                );

                if (!oldResource) continue;

                const resourceChanged = (
                    oldResource.resourceName !== resource.resourceName ||
                    oldResource.resourceType !== resource.resourceType ||
                    String(oldResource.capacity ?? "") !==
                        String(resource.capacity ?? "") ||
                    oldResource.areaName !== resource.areaName ||
                    oldResource.description !== resource.description
                );

                if (resourceChanged) {
                    await businessInfoApi.updateResource(
                        businessId,
                        service.serviceId,
                        resource.resourceId,
                        resourceData
                    );
                }
            }

            await fetchBusinessInfo(false);

            setEditingServiceId(null);
            setSelectedServiceId(null);
            setActiveServiceId(null);
            setEditingResourceId(null);

            alert("Lưu thông tin dịch vụ, tiền cọc và tài nguyên thành công!");

        } catch (error) {
            handleError(
                error,
                "Không thể lưu thông tin dịch vụ. Vui lòng kiểm tra lại!"
            );

            await fetchBusinessInfo(false);
        } finally {
            setSavingSection(`service-${service.serviceId}`, false);
        }
    };

    // =================================================
    // GIAO DIỆN LOADING
    // =================================================

    if (loading) {
        return (
            <div className="info-businesses-loading">
                Đang tải thông tin quán...
            </div>
        );
    }

    // =================================================
    // GIAO DIỆN CHÍNH
    // =================================================

    return (
        <div className="info-businesses">

            <div className="info-businesses-header">
                <div>
                    <h1>Thông tin quán</h1>
                </div>
            </div>

            <div className="info-businesses-content">

                {/* =====================================
                    1. THÔNG TIN CƠ BẢN
                ===================================== */}

                <section className="info-section">

                    <div className="info-section-title">
                        <div>
                            <h3>Thông tin cơ bản</h3>
                        </div>

                        {renderSectionActions("profile")}
                    </div>

                    <div className="profile-fields">

                        <div className="form-group">
                            <label>Tên quán</label>

                            {editing.profile ? (
                                <input
                                    value={profile.businessName}
                                    onChange={e => updateProfile(
                                        "businessName",
                                        e.target.value
                                    )}
                                    placeholder="Nhập tên quán..."
                                />
                            ) : (
                                <p>{profile.businessName || "Chưa cập nhật"}</p>
                            )}
                        </div>

                        <div className="form-group">
                            <label>Số điện thoại liên hệ</label>

                            {editing.profile ? (
                                <input
                                    value={profile.phone}
                                    onChange={e => updateProfile(
                                        "phone",
                                        e.target.value
                                    )}
                                    placeholder="Nhập số điện thoại..."
                                />
                            ) : (
                                <p>{profile.phone || "Chưa cập nhật"}</p>
                            )}
                        </div>

                        <div className="form-group">
                            <label>Email liên hệ</label>

                            {editing.profile ? (
                                <input
                                    type="email"
                                    value={profile.email}
                                    onChange={e => updateProfile(
                                        "email",
                                        e.target.value
                                    )}
                                    placeholder="Nhập email..."
                                />
                            ) : (
                                <p>{profile.email || "Chưa cập nhật"}</p>
                            )}
                        </div>

                        <div className="form-group">
                            <label>Giới thiệu về quán</label>

                            {editing.profile ? (
                                <textarea
                                    rows={4}
                                    value={profile.introduce}
                                    onChange={e => updateProfile(
                                        "introduce",
                                        e.target.value
                                    )}
                                    placeholder="Giới thiệu về quán..."
                                />
                            ) : (
                                <p>{profile.introduce || "Chưa cập nhật"}</p>
                            )}
                        </div>

                    </div>

                    {editing.profile && (
                        <div className="section-actions">

                            <button
                                type="button"
                                className="section-cancel-btn"
                                onClick={cancelProfile}
                                disabled={saving.profile}
                            >
                                <FaTimes /> Hủy
                            </button>

                            <button
                                type="button"
                                className="section-save-btn"
                                onClick={saveProfile}
                                disabled={saving.profile}
                            >
                                <FaSave />
                                {saving.profile ? "Đang lưu..." : "Lưu thông tin"}
                            </button>

                        </div>
                    )}

                </section>

                {/* =====================================
                    2. ẢNH ĐẠI DIỆN
                ===================================== */}

                <section className="info-section">

                    <div className="info-section-title">
                        <div>
                            <h3>Ảnh đại diện quán</h3>
                        </div>

                        {renderSectionActions("avatar")}
                    </div>

                    <div className="business-avatar-upload">

                        <div className="business-avatar-preview">
                            {avatar ? (
                                <img src={avatar} alt="Ảnh đại diện quán" />
                            ) : (
                                <FaStore />
                            )}
                        </div>

                        {editing.avatar && (
                            <div className="avatar-upload-content">

                                <label className="upload-btn">
                                    <FaCamera /> Chọn ảnh đại diện

                                    <input
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        hidden
                                        onChange={handleAvatarChange}
                                    />
                                </label>

                                <p>
                                    Ảnh JPG, PNG hoặc WEBP, tối đa 5MB.
                                </p>

                            </div>
                        )}

                    </div>

                    {editing.avatar && (
                        <div className="section-actions">

                            <button
                                type="button"
                                className="section-cancel-btn"
                                onClick={cancelAvatar}
                                disabled={saving.avatar}
                            >
                                <FaTimes /> Hủy
                            </button>

                            <button
                                type="button"
                                className="section-save-btn"
                                onClick={saveAvatar}
                                disabled={saving.avatar || !avatarFile}
                            >
                                <FaSave />
                                {saving.avatar
                                    ? "Đang lưu..."
                                    : "Lưu ảnh đại diện"}
                            </button>

                        </div>
                    )}

                </section>

                {/* =====================================
                    3. THƯ VIỆN ẢNH
                ===================================== */}

                <section className="info-section">

                    <div className="info-section-title">
                        <div>
                            <h3>Thư viện hình ảnh</h3>
                        </div>

                        {renderSectionActions("gallery")}
                    </div>

                    <div className="business-gallery">

                        {gallery.map(image => (
                            <div className="gallery-item" key={image.id}>

                                <img src={image.preview} alt="Ảnh quán" />

                                {editing.gallery && (
                                    <button
                                        type="button"
                                        onClick={() => removeGalleryImage(image)}
                                        title="Xóa ảnh"
                                    >
                                        <FaTimes />
                                    </button>
                                )}

                            </div>
                        ))}

                        {editing.gallery &&
                            gallery.length < MAX_GALLERY_IMAGES && (
                                <label className="gallery-add">
                                    <FaPlus />
                                    <span>Thêm ảnh</span>

                                    <input
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        multiple
                                        hidden
                                        onChange={handleGalleryChange}
                                    />
                                </label>
                            )}

                        {gallery.length === 0 && !editing.gallery && (
                            <p>Chưa có hình ảnh về quán.</p>
                        )}

                    </div>

                    {editing.gallery && (
                        <div className="section-actions">

                            <button
                                type="button"
                                className="section-cancel-btn"
                                onClick={cancelGallery}
                                disabled={saving.gallery}
                            >
                                <FaTimes /> Hủy
                            </button>

                            <button
                                type="button"
                                className="section-save-btn"
                                onClick={saveGallery}
                                disabled={saving.gallery}
                            >
                                <FaSave />
                                {saving.gallery
                                    ? "Đang lưu..."
                                    : "Lưu thư viện ảnh"}
                            </button>

                        </div>
                    )}

                </section>

                {/* =====================================
                    4. GIỜ HOẠT ĐỘNG
                ===================================== */}

                <section className="info-section">

                    <div className="info-section-title">
                        <div>
                            <h3>Giờ hoạt động</h3>
                        </div>

                        {renderSectionActions("hours")}
                    </div>

                    <div className="business-hours">

                        {hours.map((item, index) => (
                            <div
                                className="business-hour-row"
                                key={item.dayOfWeek}
                            >

                                <strong className="business-day">
                                    {item.day}
                                </strong>

                                <div className="business-day-shifts">
                                    {renderShift(index, "morning", "Ca sáng")}
                                    {renderShift(index, "afternoon", "Ca chiều")}
                                </div>

                            </div>
                        ))}

                    </div>

                    {editing.hours && (
                        <div className="section-actions">

                            <button
                                type="button"
                                className="section-cancel-btn"
                                onClick={cancelHours}
                                disabled={saving.hours}
                            >
                                <FaTimes /> Hủy
                            </button>

                            <button
                                type="button"
                                className="section-save-btn"
                                onClick={saveHours}
                                disabled={saving.hours}
                            >
                                <FaSave />
                                {saving.hours
                                    ? "Đang lưu..."
                                    : "Lưu giờ hoạt động"}
                            </button>

                        </div>
                    )}

                </section>

                {/* =====================================
                    5. DỊCH VỤ VÀ TÀI NGUYÊN
                ===================================== */}

                <section className="info-section services-management-section">

                    <div className="info-section-title">
                        <div>
                            <h3>Quản lý dịch vụ và tài nguyên</h3>
                        </div>
                    </div>

                    {/* TIÊU ĐỀ DANH SÁCH DỊCH VỤ */}

                    <div className="management-list-heading">

                        <div>
                            <h4>Danh sách dịch vụ của quán</h4>
                        </div>

                        {!showServiceForm && (
                            <button
                                type="button"
                                className="service-add-btn heading-add-service-btn"
                                onClick={() => setShowServiceForm(true)}
                            >
                                <FaPlus /> Thêm dịch vụ
                            </button>
                        )}

                    </div>

                    {/* =================================
                        FORM THÊM DỊCH VỤ
                    ================================= */}

                    {showServiceForm && (
                        <div className="service-create-form">

                            <div className="management-subheading">
                                <h4>Thêm dịch vụ mới</h4>
                            </div>

                            <div className="service-form-row">

                                <div className="form-group">
                                    <label>Tên dịch vụ</label>

                                    <input
                                        placeholder="Ví dụ: Đặt bàn, Karaoke, Thuê sân..."
                                        value={serviceForm.serviceName}
                                        onChange={e => updateNewServiceField(
                                            "serviceName",
                                            e.target.value
                                        )}
                                    />
                                </div>

                                <div className="form-group">
                                    <label>Mô tả dịch vụ</label>

                                    <textarea
                                        placeholder="Mô tả ngắn (không bắt buộc)"
                                        value={serviceForm.description}
                                        onChange={e => updateNewServiceField(
                                            "description",
                                            e.target.value
                                        )}
                                    />
                                </div>

                                <div className="form-group">
                                    <label>Hình thức tính phí</label>

                                    <select
                                        value={serviceForm.billingType}
                                        onChange={e => updateNewServiceField(
                                            "billingType",
                                            e.target.value
                                        )}
                                    >
                                        <option value="slot">
                                            Theo lượt / khung giờ
                                        </option>

                                        <option value="hourly">
                                            Theo giờ
                                        </option>

                                        <option value="ticket">
                                            Vé
                                        </option>
                                    </select>
                                </div>

                            </div>

                            <ServiceBookingConfig
                                service={serviceForm}
                                onChange={updateNewServiceField}
                            />

                            <DepositConfig
                                service={serviceForm}
                                onChange={updateNewServiceField}
                            />

                            <div className="management-form-actions">

                                <button
                                    type="button"
                                    className="section-cancel-btn"
                                    onClick={() => {
                                        setServiceForm({ ...EMPTY_SERVICE_FORM });
                                        setShowServiceForm(false);
                                    }}
                                    disabled={saving.services}
                                >
                                    <FaTimes /> Hủy
                                </button>

                                <button
                                    type="button"
                                    className="service-add-btn"
                                    onClick={addService}
                                    disabled={saving.services}
                                >
                                    <FaPlus />
                                    {saving.services
                                        ? "Đang thêm..."
                                        : "Lưu dịch vụ mới"}
                                </button>

                            </div>

                        </div>
                    )}

                    {/* =================================
                        DANH SÁCH DỊCH VỤ
                    ================================= */}

                    {services.length === 0 ? (
                        <div className="empty-services">
                            Quán chưa có dịch vụ. Nhấn “Thêm dịch vụ” để bắt đầu.
                        </div>
                    ) : (
                        <div className="business-services-list">

                            {services.map((service, index) => {
                                const isSelected =
                                    String(selectedServiceId) ===
                                    String(service.serviceId);

                                const isEditing =
                                    String(editingServiceId) ===
                                    String(service.serviceId);

                                return (
                                    <article
                                        className="business-service-card"
                                        key={service.serviceId}
                                    >

                                        {/* HEADER DỊCH VỤ */}

                                        <div className="business-service-header">

                                            <div className="service-info">

                                                {isEditing ? (
                                                    <div className="service-edit-form">

                                                        <div className="form-group">
                                                            <label>Tên dịch vụ</label>

                                                            <input
                                                                value={service.serviceName}
                                                                onChange={e => updateServiceField(
                                                                    service.serviceId,
                                                                    "serviceName",
                                                                    e.target.value
                                                                )}
                                                            />
                                                        </div>

                                                        <div className="form-group">
                                                            <label>Mô tả</label>

                                                            <textarea
                                                                rows={2}
                                                                value={service.description}
                                                                onChange={e => updateServiceField(
                                                                    service.serviceId,
                                                                    "description",
                                                                    e.target.value
                                                                )}
                                                            />
                                                        </div>

                                                        <div className="form-group">
                                                            <label>Hình thức tính phí</label>

                                                            <select
                                                                value={service.billingType}
                                                                onChange={e => updateServiceField(
                                                                    service.serviceId,
                                                                    "billingType",
                                                                    e.target.value
                                                                )}
                                                            >
                                                                <option value="slot">
                                                                    Theo lượt / khung giờ
                                                                </option>

                                                                <option value="hourly">
                                                                    Theo giờ
                                                                </option>

                                                                <option value="ticket">
                                                                    Vé
                                                                </option>
                                                            </select>
                                                        </div>

                                                        <ServiceBookingConfig
                                                            service={service}
                                                            onChange={(field, value) =>
                                                                updateServiceField(
                                                                    service.serviceId,
                                                                    field,
                                                                    value
                                                                )
                                                            }
                                                        />

                                                        <DepositConfig
                                                            service={service}
                                                            onChange={(field, value) =>
                                                                updateServiceField(
                                                                    service.serviceId,
                                                                    field,
                                                                    value
                                                                )
                                                            }
                                                        />

                                                    </div>
                                                ) : (
                                                    <>
                                                        <button
                                                            type="button"
                                                            className={`service-name-select ${
                                                                isSelected ? "is-selected" : ""
                                                            }`}
                                                            onClick={() => {
                                                                setSelectedServiceId(
                                                                    isSelected
                                                                        ? null
                                                                        : service.serviceId
                                                                );

                                                                setEditingServiceId(null);
                                                                setActiveServiceId(null);
                                                                setEditingResourceId(null);
                                                            }}
                                                        >
                                                            {index + 1}. {service.serviceName}
                                                        </button>

                                                        <small>
                                                            {service.description || "Chưa có mô tả"}
                                                        </small>

                                                        <div className="service-meta-list">

                                                            <span>
                                                                {service.billingType === "hourly"
                                                                    ? "Tính theo giờ"
                                                                    : service.billingType === "ticket"
                                                                        ? "Dịch vụ vé"
                                                                        : "Theo lượt / khung giờ"}
                                                            </span>

                                                            <span>
                                                                {getDepositUnitLabel(service.depositUnit)}
                                                            </span>

                                                            <span>
                                                                {formatCurrency(service.depositValue)}
                                                            </span>

                                                            <span>
                                                                {service.supportsPeople
                                                                    ? "Khách nhập số người"
                                                                    : service.requiresResource
                                                                        ? `Khách nhập số lượng ${service.resourceUnitName || "tài nguyên"}`
                                                                        : "Không yêu cầu số lượng"}
                                                            </span>

                                                        </div>
                                                    </>
                                                )}

                                            </div>

                                            {!isEditing && (
                                                <div className="service-card-header-actions">

                                                    <button
                                                        type="button"
                                                        className="service-card-edit-btn"
                                                        onClick={() => {
                                                            setSelectedServiceId(service.serviceId);
                                                            setEditingServiceId(service.serviceId);
                                                            setActiveServiceId(null);
                                                            setEditingResourceId(null);
                                                        }}
                                                        title="Chỉnh sửa dịch vụ"
                                                    >
                                                        <FaEdit /> Sửa
                                                    </button>

                                                </div>
                                            )}

                                        </div>

                                        {/* =================================
                                            CHI TIẾT TÀI NGUYÊN
                                        ================================= */}

                                        {isSelected && (
                                            <div className="service-resources">

                                                <div className="resource-section-heading">

                                                    <div>
                                                        <h5>Quản lý tài nguyên</h5>
                                                    </div>

                                                    <button
                                                        type="button"
                                                        className="resource-add-toggle"
                                                        onClick={() => {
                                                            setActiveServiceId(service.serviceId);
                                                            setEditingResourceId(null);

                                                            setResourceForms(prev => ({
                                                                ...prev,
                                                                [service.serviceId]: {
                                                                    ...EMPTY_RESOURCE_FORM
                                                                }
                                                            }));
                                                        }}
                                                    >
                                                        <FaPlus /> Thêm tài nguyên
                                                    </button>

                                                </div>

                                                {service.resources.length === 0 ? (
                                                    <div className="empty-resources">
                                                        Chưa có bàn, phòng, sân hoặc tài nguyên nào cho dịch vụ này.
                                                    </div>
                                                ) : (
                                                    <div className="resource-list">

                                                        {service.resources.map(resource => (
                                                            <div
                                                                className="resource-row"
                                                                key={resource.resourceId}
                                                            >

                                                                <div className="resource-main">

                                                                    <strong>
                                                                        {resource.resourceName}
                                                                    </strong>

                                                                    <div className="resource-details">

                                                                        <span>
                                                                            {({
                                                                                table: "Bàn",
                                                                                room: "Phòng",
                                                                                court: "Sân",
                                                                                machine: "Máy",
                                                                                area: "Khu vực"
                                                                            })[resource.resourceType] || "Tài nguyên"}
                                                                        </span>

                                                                        {resource.capacity !== "" &&
                                                                            resource.capacity != null && (
                                                                                <span>
                                                                                    Sức chứa: {resource.capacity} người
                                                                                </span>
                                                                            )}

                                                                        {resource.areaName && (
                                                                            <span>{resource.areaName}</span>
                                                                        )}

                                                                    </div>

                                                                    {resource.description && (
                                                                        <small>{resource.description}</small>
                                                                    )}

                                                                </div>

                                                                <div className="resource-row-actions">

                                                                    <button
                                                                        type="button"
                                                                        onClick={() => startEditResource(
                                                                            service.serviceId,
                                                                            resource
                                                                        )}
                                                                    >
                                                                        <FaEdit /> Sửa
                                                                    </button>

                                                                    <button
                                                                        type="button"
                                                                        className="action-delete"
                                                                        onClick={() => deleteResource(
                                                                            service.serviceId,
                                                                            resource.resourceId
                                                                        )}
                                                                    >
                                                                        <FaTrash /> Xóa
                                                                    </button>

                                                                </div>

                                                            </div>
                                                        ))}

                                                    </div>
                                                )}

                                                {/* NÚT LƯU QUẢN LÝ DỊCH VỤ */}

                                                <div className="service-management-actions">

                                                    <button
                                                        type="button"
                                                        className="section-cancel-btn"
                                                        onClick={async () => {
                                                            setActiveServiceId(null);
                                                            setEditingResourceId(null);
                                                            setEditingServiceId(null);
                                                            setSelectedServiceId(null);

                                                            await fetchBusinessInfo(false);
                                                        }}
                                                    >
                                                        <FaTimes /> Hủy
                                                    </button>

                                                    <button
                                                        type="button"
                                                        className="action-delete"
                                                        onClick={() => deleteService(service.serviceId)}
                                                        disabled={saving[`service-${service.serviceId}`]}
                                                    >
                                                        <FaTrash /> Xóa dịch vụ
                                                    </button>

                                                    <button
                                                        type="button"
                                                        className="action-save"
                                                        onClick={() => saveServiceManagement(service)}
                                                        disabled={saving[`service-${service.serviceId}`]}
                                                    >
                                                        <FaSave />

                                                        {saving[`service-${service.serviceId}`]
                                                            ? "Đang lưu..."
                                                            : "Lưu quản lý dịch vụ"}
                                                    </button>

                                                </div>

                                            </div>
                                        )}

                                        {/* =================================
                                            MODAL THÊM / SỬA TÀI NGUYÊN
                                        ================================= */}

                                        {isSelected &&
                                            activeServiceId === service.serviceId && (
                                                <div className="resource-modal-backdrop">

                                                    <div
                                                        className="resource-modal"
                                                        role="dialog"
                                                        aria-modal="true"
                                                        aria-labelledby="resource-modal-title"
                                                    >

                                                        <div className="resource-modal-header">

                                                            <div>
                                                                <h4 id="resource-modal-title">
                                                                    {editingResourceId
                                                                        ? "Chỉnh sửa tài nguyên"
                                                                        : "Thêm tài nguyên mới"}
                                                                </h4>
                                                            </div>

                                                            <button
                                                                type="button"
                                                                className="resource-modal-close"
                                                                onClick={() => cancelResourceForm(service.serviceId)}
                                                                aria-label="Đóng"
                                                            >
                                                                <FaTimes />
                                                            </button>

                                                        </div>

                                                        <div className="resource-form-grid">

                                                            <div className="form-group">
                                                                <label>Tên bàn / phòng / sân / máy</label>

                                                                <input
                                                                    placeholder="Ví dụ: Phòng VIP 01"
                                                                    value={
                                                                        resourceForms[service.serviceId]?.resourceName || ""
                                                                    }
                                                                    onChange={e => updateResourceForm(
                                                                        service.serviceId,
                                                                        "resourceName",
                                                                        e.target.value
                                                                    )}
                                                                />
                                                            </div>

                                                            <div className="form-group">
                                                                <label>Loại tài nguyên</label>

                                                                <select
                                                                    value={
                                                                        resourceForms[service.serviceId]?.resourceType || "table"
                                                                    }
                                                                    onChange={e => updateResourceForm(
                                                                        service.serviceId,
                                                                        "resourceType",
                                                                        e.target.value
                                                                    )}
                                                                >
                                                                    <option value="table">Bàn</option>
                                                                    <option value="room">Phòng</option>
                                                                    <option value="court">Sân</option>
                                                                    <option value="machine">Máy</option>
                                                                    <option value="area">Khu vực</option>
                                                                </select>
                                                            </div>

                                                            <div className="form-group">
                                                                <label>Sức chứa (người)</label>

                                                                <input
                                                                    type="number"
                                                                    min="1"
                                                                    placeholder="Ví dụ: 4"
                                                                    value={
                                                                        resourceForms[service.serviceId]?.capacity ?? ""
                                                                    }
                                                                    onChange={e => updateResourceForm(
                                                                        service.serviceId,
                                                                        "capacity",
                                                                        e.target.value
                                                                    )}
                                                                />
                                                            </div>

                                                            <div className="form-group">
                                                                <label>Khu vực</label>

                                                                <input
                                                                    placeholder="Ví dụ: Tầng 2"
                                                                    value={
                                                                        resourceForms[service.serviceId]?.areaName || ""
                                                                    }
                                                                    onChange={e => updateResourceForm(
                                                                        service.serviceId,
                                                                        "areaName",
                                                                        e.target.value
                                                                    )}
                                                                />
                                                            </div>

                                                            <div className="form-group resource-description-field">
                                                                <label>Mô tả</label>

                                                                <input
                                                                    placeholder="Ghi chú thêm (không bắt buộc)"
                                                                    value={
                                                                        resourceForms[service.serviceId]?.description || ""
                                                                    }
                                                                    onChange={e => updateResourceForm(
                                                                        service.serviceId,
                                                                        "description",
                                                                        e.target.value
                                                                    )}
                                                                />
                                                            </div>

                                                        </div>

                                                        <div className="management-form-actions">

                                                            <button
                                                                type="button"
                                                                className="section-cancel-btn"
                                                                onClick={() => cancelResourceForm(service.serviceId)}
                                                            >
                                                                <FaTimes /> Hủy
                                                            </button>

                                                            <button
                                                                type="button"
                                                                className="section-save-btn"
                                                                onClick={() => editingResourceId
                                                                    ? saveResource(service.serviceId)
                                                                    : addResource(service.serviceId)}
                                                            >
                                                                <FaSave /> Lưu tài nguyên
                                                            </button>

                                                        </div>

                                                    </div>

                                                </div>
                                            )}

                                    </article>
                                );
                            })}

                        </div>
                    )}

                </section>

            </div>
        </div>
    );
}

export default InfoBusinesses;
