
import { useState, useEffect } from "react";
import {
    FaTimes,
    FaCamera,
    FaTrash,
    FaImage
} from "react-icons/fa";

import supportApi from "../../api/supportApi";
import "./supportForm.css";

const REASONS = [
    "Không nhận được món ăn",
    "Đơn hàng bị giao thiếu",
    "Đơn hàng bị giao sai",
    "Chất lượng món ăn không đúng mô tả",
    "Đơn hàng bị hư hỏng",
    "Thái độ phục vụ không phù hợp",
    "Vấn đề về thanh toán",
    "Hủy đơn",
    "Khách không nhận hàng",
    "Khác"
];

const formatMoney = (amount) => {
    if (amount === null || amount === undefined || amount === "") {
        return "Chưa có thông tin";
    }

    return Number(amount).toLocaleString("vi-VN") + "đ";
};

const formatDate = (date) => {
    if (!date) return "Chưa có thông tin";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
        return date;
    }

    return parsedDate.toLocaleString("vi-VN");
};

const getPartyName = (party) => {
    if (!party) return "Chưa có thông tin";

    return (
        party.name ||
        party.customerName ||
        party.businessName ||
        party.shipperName ||
        party.fullName ||
        party.userName ||
        "Chưa có thông tin"
    );
};

const getPartyPhone = (party) => {
    if (!party) return "Chưa có thông tin";

    return (
        party.phone ||
        party.phoneNumber ||
        party.customerPhone ||
        "Chưa có thông tin"
    );
};

function SupportForm({
    mode = "REPORT",
    orderId,
    verificationId,
    reporterType,
    issueStage: initialIssueStage = "DELIVERING",
    verification = null,
    onClose,
    onSuccess,
    onSubmitVerification
}) {
    const isReport = mode === "REPORT";

    // ==========================================
    // DỮ LIỆU XÁC MINH
    // ==========================================

    const verificationInfo =
        verification?.verificationInfo || verification || {};

    const reportInfo =
        verification?.report || verification?.request || {};

    const orderInfo = verification?.order || {};

    const orderParties =
        verification?.orderParties ||
        verification?.orderParticipants ||
        {};

    const reporterInfo =
        verification?.reporterInfo ||
        reportInfo?.reporterInfo ||
        {};

    const reportAttachments =
        verification?.reportAttachments ||
        reportInfo?.attachments ||
        [];

    const verificationAttachments =
        verification?.verificationAttachments || [];

    const displayOrderId =
        orderId ||
        verification?.orderId ||
        orderInfo?.orderId;

    const displayVerificationId =
        verificationId ||
        verificationInfo?.verificationId ||
        verification?.verificationId;

    const adminRequestContent =
        verificationInfo?.requestContent ||
        verificationInfo?.content ||
        verification?.requestContent ||
        verification?.verificationContent ||
        "";

    const orderTotal =
        verification?.orderTotal ??
        orderInfo?.orderTotal ??
        orderInfo?.totalAmount ??
        orderInfo?.totalPrice;

    const reportReason =
        reportInfo?.reason ||
        verification?.reason ||
        "Chưa có thông tin";

    const reportDescription =
        reportInfo?.description ||
        verification?.description ||
        "Chưa có nội dung báo cáo";

    const reportStage =
        reportInfo?.issueStage ||
        verification?.issueStage;

    const reportCreatedAt =
        reportInfo?.createdAt ||
        verification?.createdAt;

    // ==========================================
    // CÁC BÊN LIÊN QUAN
    // ==========================================

    const customer =
        orderParties?.customer ||
        orderParties?.user ||
        null;

    const business =
        orderParties?.business ||
        null;

    const currentShipper =
        orderParties?.currentShipper ||
        null;

    const verificationShipper =
        orderParties?.verificationShipper ||
        null;

    // ==========================================
    // STATE
    // ==========================================

    const [issueStage, setIssueStage] = useState(initialIssueStage);
    const [reason, setReason] = useState("");
    const [otherReason, setOtherReason] = useState("");
    const [content, setContent] = useState("");
    const [images, setImages] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [imagePreviews, setImagePreviews] = useState([]);

    // ==========================================
    // TẠO VÀ THU HỒI URL ẢNH
    // ==========================================

    useEffect(() => {
        const previews = images.map(image => ({
            name: image.name,
            url: URL.createObjectURL(image)
        }));

        setImagePreviews(previews);

        return () => {
            previews.forEach(item => {
                URL.revokeObjectURL(item.url);
            });
        };
    }, [images]);

    // ==========================================
    // CHỌN ẢNH
    // ==========================================

    const handleImageChange = (e) => {
        const selectedFiles = Array.from(e.target.files || []);

        setError("");

        if (images.length + selectedFiles.length > 10) {
            setError("Chỉ được chọn tối đa 10 ảnh.");
            e.target.value = "";
            return;
        }

        const validFiles = [];

        for (const file of selectedFiles) {
            if (
                !["image/jpeg", "image/png", "image/webp"].includes(file.type)
            ) {
                setError("Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP.");
                continue;
            }

            if (file.size > 5 * 1024 * 1024) {
                setError(`Ảnh ${file.name} vượt quá 5MB.`);
                continue;
            }

            validFiles.push(file);
        }

        setImages(prev => [...prev, ...validFiles]);
        e.target.value = "";
    };

    // ==========================================
    // XÓA ẢNH
    // ==========================================

    const handleRemoveImage = (index) => {
        setImages(prev => prev.filter((_, i) => i !== index));
    };

    // ==========================================
    // CHỌN LÝ DO
    // ==========================================

    const handleReasonChange = (e) => {
        setReason(e.target.value);
        setOtherReason("");
        setError("");
    };

    // ==========================================
    // GỬI FORM
    // ==========================================

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (loading) return;

        setError("");

        if (!content.trim()) {
            setError(
                isReport
                    ? "Vui lòng mô tả sự cố."
                    : "Vui lòng nhập nội dung giải trình."
            );
            return;
        }

        if (isReport && !reason) {
            setError("Vui lòng chọn lý do báo cáo.");
            return;
        }

        if (isReport && reason === "Khác" && !otherReason.trim()) {
            setError("Vui lòng nhập lý do cụ thể.");
            return;
        }

        if (isReport && !displayOrderId) {
            setError("Không tìm thấy mã đơn hàng.");
            return;
        }

        if (!isReport && !displayVerificationId) {
            setError("Không tìm thấy yêu cầu xác minh.");
            return;
        }

        // ======================================
        // TẠO FORMDATA
        // ======================================

        const formData = new FormData();

        if (isReport) {
            formData.append("orderId", displayOrderId);
            formData.append("issueStage", issueStage);

            formData.append(
                "reason",
                reason === "Khác"
                    ? otherReason.trim()
                    : reason
            );

            formData.append("description", content.trim());

            if (reporterType) {
                formData.append("reporterType", reporterType);
            }
        } else {
            const targetType =
                verificationInfo?.targetType ||
                verification?.targetType ||
                verificationInfo?.target?.targetType ||
                verification?.target?.targetType;

            if (!targetType) {
                setError(
                    "Không xác định được vai trò của người nhận yêu cầu xác minh."
                );
                return;
            }

            formData.append(
                "targetType",
                String(targetType).trim().toUpperCase()
            );

            formData.append(
                "responseContent",
                content.trim()
            );
        }

        // Đính kèm ảnh
        images.forEach(image => {
            formData.append("images", image);
        });

        // ======================================
        // GỌI API
        // ======================================

        try {
            setLoading(true);

            let response;

            if (isReport) {
                // Tạo báo cáo sự cố
                response = await supportApi.createRequest(formData);
            } else {
                // Nếu trang cha truyền callback:
                // sử dụng API riêng của quán.
                if (typeof onSubmitVerification === "function") {
                    response = await onSubmitVerification(
                        displayVerificationId,
                        formData
                    );
                } else {
                    // API chung cho khách hàng / shipper
                    response = await supportApi.submitVerification(
                        displayVerificationId,
                        formData
                    );
                }
            }

            alert(
                response?.data?.message ||
                (
                    isReport
                        ? "Gửi báo cáo thành công!"
                        : "Gửi phản hồi xác minh thành công!"
                )
            );

            if (onSuccess) {
                onSuccess(response?.data);
            }

            if (onClose) {
                onClose();
            }
        } catch (err) {
            console.error("Support form submit error:", err);

            setError(
                err.response?.data?.message ||
                err.message ||
                "Không thể gửi thông tin. Vui lòng thử lại."
            );
        } finally {
            setLoading(false);
        }
    };

    // ==========================================
    // HIỂN THỊ ẢNH ĐÃ LƯU
    // ==========================================

    const renderAttachments = (attachments) => {
        if (!Array.isArray(attachments) || attachments.length === 0) {
            return (
                <p className="support-detail-empty">
                    Không có ảnh minh chứng.
                </p>
            );
        }

        return (
            <div className="support-detail-attachments">
                {attachments.map((item, index) => {
                    const imageUrl =
                        typeof item === "string"
                            ? item
                            : item.fileUrl || item.url;

                    if (!imageUrl) return null;

                    return (
                        <a
                            key={item.attachmentId || index}
                            href={imageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="support-detail-attachment"
                        >
                            <img
                                src={imageUrl}
                                alt={`Ảnh minh chứng ${index + 1}`}
                            />
                        </a>
                    );
                })}
            </div>
        );
    };

    // ==========================================
    // GIAO DIỆN
    // ==========================================

    return (
        <div className="support-form-overlay">
            <div className="support-form-modal">

                {/* HEADER */}
                <div className="support-form-header">
                    <div>
                        <h2>
                            {isReport
                                ? "Báo cáo sự cố"
                                : "Phản hồi xác minh"}
                        </h2>

                        <p>
                            Đơn hàng #{displayOrderId || "N/A"}
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        disabled={loading}
                    >
                        <FaTimes />
                    </button>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="support-form-body">

                        {/* THÔNG TIN XÁC MINH */}
                        {!isReport && (
                            <div className="support-verification-details">

                                {/* THÔNG TIN ĐƠN HÀNG */}
                                <section className="support-detail-section">
                                    <h3>Thông tin đơn hàng</h3>

                                    <div className="support-detail-grid">
                                        <div>
                                            <span>Mã đơn hàng</span>
                                            <strong>
                                                #{displayOrderId || "N/A"}
                                            </strong>
                                        </div>

                                        <div>
                                            <span>Mã xác minh</span>
                                            <strong>
                                                #{displayVerificationId || "N/A"}
                                            </strong>
                                        </div>

                                        <div>
                                            <span>Tổng tiền đơn hàng</span>
                                            <strong>
                                                {formatMoney(orderTotal)}
                                            </strong>
                                        </div>

                                        <div>
                                            <span>Ngày tạo đơn</span>
                                            <strong>
                                                {formatDate(orderInfo?.createdAt)}
                                            </strong>
                                        </div>
                                    </div>
                                </section>

                                {/* CÁC BÊN LIÊN QUAN */}
                                <section className="support-detail-section">
                                    <h3>Các bên liên quan</h3>

                                    <div className="support-detail-parties">

                                        <div className="support-detail-party">
                                            <div>
                                                <strong>Khách hàng</strong>
                                                <p>{getPartyName(customer)}</p>
                                                <small>
                                                    {getPartyPhone(customer)}
                                                </small>
                                            </div>
                                        </div>

                                        <div className="support-detail-party">
                                            <div>
                                                <strong>Quán / Cửa hàng</strong>
                                                <p>{getPartyName(business)}</p>
                                                <small>
                                                    {getPartyPhone(business)}
                                                </small>
                                            </div>
                                        </div>

                                        <div className="support-detail-party">
                                            <div>
                                                <strong>Shipper hiện tại</strong>
                                                <p>{getPartyName(currentShipper)}</p>
                                                <small>
                                                    {getPartyPhone(currentShipper)}
                                                </small>
                                            </div>
                                        </div>

                                        {verificationShipper && (
                                            <div className="support-detail-party">
                                                <div>
                                                    <strong>
                                                        Shipper được yêu cầu xác minh
                                                    </strong>
                                                    <p>
                                                        {getPartyName(verificationShipper)}
                                                    </p>
                                                    <small>
                                                        {getPartyPhone(verificationShipper)}
                                                    </small>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </section>

                                {/* BÁO CÁO BAN ĐẦU */}
                                <section className="support-detail-section">
                                    <h3>
                                        Nội dung báo cáo sự cố ban đầu
                                    </h3>

                                    <div className="support-detail-grid">
                                        <div>
                                            <span>Người báo cáo</span>
                                            <strong>
                                                {reporterInfo?.name ||
                                                    reporterInfo?.reporterName ||
                                                    reportInfo?.reporterName ||
                                                    "Chưa có thông tin"}
                                            </strong>
                                        </div>

                                        <div>
                                            <span>Loại người báo cáo</span>
                                            <strong>
                                                {{
                                                    CUSTOMER: "Khách hàng",
                                                    BUSINESS: "Chủ cửa hàng",
                                                    SHIPPER: "Shipper"
                                                }[
                                                    String(
                                                        reportInfo?.reporterType ||
                                                        verification?.reporterType ||
                                                        ""
                                                    ).toUpperCase()
                                                ] || "Chưa có thông tin"}
                                            </strong>
                                        </div>

                                        <div>
                                            <span>Giai đoạn sự cố</span>
                                            <strong>
                                                {reportStage === "DELIVERING"
                                                    ? "Đang giao hàng"
                                                    : reportStage === "COMPLETED"
                                                        ? "Đã hoàn thành"
                                                        : reportStage || "Chưa có thông tin"}
                                            </strong>
                                        </div>

                                        <div>
                                            <span>Thời gian báo cáo</span>
                                            <strong>
                                                {formatDate(reportCreatedAt)}
                                            </strong>
                                        </div>
                                    </div>

                                    <div className="support-detail-report">
                                        <span>Lý do báo cáo</span>
                                        <strong>{reportReason}</strong>

                                        <span>Nội dung mô tả</span>
                                        <p>{reportDescription}</p>
                                    </div>

                                    <div className="support-detail-image-group">
                                        <h4>
                                            Ảnh minh chứng của người báo cáo
                                        </h4>

                                        {renderAttachments(reportAttachments)}
                                    </div>
                                </section>

                                {/* YÊU CẦU ADMIN */}
                                <section className="support-detail-section support-detail-admin">
                                    <h3>
                                        Yêu cầu xác minh từ Admin
                                    </h3>

                                    <div className="support-detail-admin-content">
                                        {adminRequestContent ||
                                            "Admin chưa cung cấp nội dung yêu cầu xác minh."}
                                    </div>

                                    {verificationAttachments.length > 0 && (
                                        <div className="support-detail-image-group">
                                            <h4>
                                                <FaImage />
                                                Ảnh đính kèm yêu cầu xác minh
                                            </h4>

                                            {renderAttachments(
                                                verificationAttachments
                                            )}
                                        </div>
                                    )}
                                </section>
                            </div>
                        )}

                        {/* THÔNG BÁO */}
                        <div className="support-form-notice">
                            <span>
                                {isReport
                                    ? "Vui lòng mô tả chính xác sự cố và cung cấp hình ảnh minh chứng nếu có."
                                    : "Vui lòng cung cấp thông tin giải trình theo yêu cầu xác minh của Admin."}
                            </span>
                        </div>

                        {/* FORM BÁO CÁO */}
                        {isReport && (
                            <>
                                <div className="support-form-group">
                                    <label>Giai đoạn xảy ra sự cố</label>

                                    <select
                                        value={issueStage}
                                        onChange={e => setIssueStage(e.target.value)}
                                    >
                                        <option value="DELIVERING">
                                            Đang giao hàng
                                        </option>

                                        <option value="COMPLETED">
                                            Đã hoàn thành
                                        </option>
                                    </select>
                                </div>

                                <div className="support-form-group">
                                    <label>Lý do báo cáo</label>

                                    <select
                                        value={reason}
                                        onChange={handleReasonChange}
                                    >
                                        <option value="">
                                            -- Chọn lý do --
                                        </option>

                                        {REASONS.map((item, index) => (
                                            <option key={index} value={item}>
                                                {item}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                {reason === "Khác" && (
                                    <div className="support-form-group">
                                        <label>Nhập lý do cụ thể</label>

                                        <input
                                            type="text"
                                            maxLength={100}
                                            value={otherReason}
                                            onChange={e => setOtherReason(e.target.value)}
                                            placeholder="Nhập lý do bạn muốn báo cáo..."
                                        />
                                    </div>
                                )}
                            </>
                        )}

                        {/* NỘI DUNG GIẢI TRÌNH */}
                        <div className="support-form-group">
                            <label>
                                {isReport
                                    ? "Mô tả chi tiết sự cố"
                                    : "Nội dung giải trình"}
                            </label>

                            <textarea
                                rows="5"
                                maxLength={2000}
                                value={content}
                                onChange={e => setContent(e.target.value)}
                                placeholder={
                                    isReport
                                        ? "Hãy mô tả chi tiết sự cố bạn gặp phải..."
                                        : "Hãy nhập nội dung giải trình theo yêu cầu của Admin..."
                                }
                            />

                            <small>
                                {content.length}/2000 ký tự
                            </small>
                        </div>

                        {/* UPLOAD ẢNH */}
                        <div className="support-form-group">
                            <label>Ảnh minh chứng bổ sung</label>

                            <div className="support-form-upload">
                                <input
                                    type="file"
                                    id={`support-images-${mode}`}
                                    accept="image/jpeg,image/png,image/webp"
                                    multiple
                                    onChange={handleImageChange}
                                />

                                <label htmlFor={`support-images-${mode}`}>
                                    <FaCamera />
                                    <span>Chọn hình ảnh</span>
                                    <small>
                                        JPG, PNG, WEBP - Tối đa 5MB/ảnh
                                    </small>
                                </label>
                            </div>

                            {images.length > 0 && (
                                <div className="support-form-images">
                                    {images.map((image, index) => (
                                        <div
                                            key={`${image.name}-${index}`}
                                            className="support-form-image"
                                        >
                                            <img
                                                src={imagePreviews[index]?.url}
                                                alt={image.name}
                                            />

                                            <button
                                                type="button"
                                                onClick={() => handleRemoveImage(index)}
                                                disabled={loading}
                                            >
                                                <FaTrash />
                                            </button>

                                            <small>{image.name}</small>
                                        </div>
                                    ))}
                                </div>
                            )}

                            <small>{images.length}/10 ảnh</small>
                        </div>

                        {/* LỖI */}
                        {error && (
                            <div className="support-form-error">
                                {error}
                            </div>
                        )}
                    </div>

                    {/* FOOTER */}
                    <div className="support-form-footer">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={loading}
                        >
                            Hủy
                        </button>

                        <button type="submit" disabled={loading}>
                            {loading
                                ? "Đang gửi..."
                                : isReport
                                    ? "Gửi báo cáo"
                                    : "Gửi phản hồi"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

export default SupportForm;
