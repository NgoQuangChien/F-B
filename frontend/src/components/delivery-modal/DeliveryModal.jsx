
import { useState } from "react";
import {
    FaTimes,
    FaCamera,
    FaImage,
    FaUpload,
    FaTrash
} from "react-icons/fa";

import "./deliveryModal.css"

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp"
];

function DeliveryModal({
    imageType,
    title,
    images = [],
    maxImages = 2,
    uploading = false,
    onClose,
    onUpload
}) {
    const [selectedFiles, setSelectedFiles] = useState([]);

    const remaining = Math.max(0, maxImages - images.length);

    const handleSelectFiles = (event) => {
        const files = Array.from(event.target.files || []);

        // Cho phép chọn lại cùng một ảnh ở lần tiếp theo
        event.target.value = "";

        if (files.length === 0) return;

        if (selectedFiles.length + files.length > remaining) {
            alert(`Bạn chỉ được chọn thêm tối đa ${remaining} ảnh.`);
            return;
        }

        for (const file of files) {
            if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
                alert("Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP.");
                return;
            }

            if (file.size > MAX_FILE_SIZE) {
                alert("Mỗi ảnh không được vượt quá 5MB.");
                return;
            }
        }

        setSelectedFiles((prev) => [...prev, ...files]);
    };

    const handleRemoveFile = (index) => {
        setSelectedFiles((prev) =>
            prev.filter((_, i) => i !== index)
        );
    };

    const handleUpload = async () => {
        if (selectedFiles.length === 0) {
            alert("Vui lòng chụp hoặc chọn ít nhất một ảnh.");
            return;
        }

        if (typeof onUpload !== "function") return;

        await onUpload(imageType, selectedFiles);
    };

    return (
        <div
            className="delivery-image-modal-overlay"
            onClick={() => {
                if (!uploading) onClose();
            }}
        >
            <div
                className="delivery-image-modal"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="delivery-image-modal-header">
                    <div>
                        <h3>{title}</h3>
                        <p>
                            Tối đa {maxImages} ảnh, mỗi ảnh không quá 5MB
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        disabled={uploading}
                    >
                        <FaTimes />
                    </button>
                </div>

                <div className="delivery-image-modal-body">
                    <div className="delivery-image-modal-info">
                        <FaCamera />
                        <span>
                            Vui lòng chụp hoặc chọn ảnh để xác minh.
                            Ảnh sẽ được lưu vào hồ sơ đơn giao hàng.
                        </span>
                    </div>

                    {/* ẢNH ĐÃ TẢI LÊN */}
                    <div className="delivery-image-modal-existing">
                        <h4>
                            Ảnh đã xác minh ({images.length}/{maxImages})
                        </h4>

                        {images.length > 0 ? (
                            <div className="delivery-image-modal-gallery">
                                {images.map((image) => (
                                    <a
                                        key={image.imageId}
                                        href={image.imageUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                    >
                                        <img
                                            src={image.imageUrl}
                                            alt="Ảnh xác minh"
                                        />
                                    </a>
                                ))}
                            </div>
                        ) : (
                            <p>Chưa có ảnh xác minh.</p>
                        )}
                    </div>

                    {/* CHỌN HOẶC CHỤP ẢNH */}
                    {remaining > 0 && (
                        <div className="delivery-image-modal-actions">
                            <label
                                htmlFor={`delivery-camera-${imageType}`}
                                className="delivery-image-modal-option"
                            >
                                <FaCamera />
                                <span>Chụp ảnh</span>
                                <small>Mở camera thiết bị</small>
                            </label>

                            <input
                                id={`delivery-camera-${imageType}`}
                                type="file"
                                accept="image/*"
                                capture="environment"
                                multiple
                                onChange={handleSelectFiles}
                                disabled={uploading}
                                hidden
                            />

                            <label
                                htmlFor={`delivery-gallery-${imageType}`}
                                className="delivery-image-modal-option"
                            >
                                <FaImage />
                                <span>Chọn ảnh</span>
                                <small>Chọn ảnh có sẵn</small>
                            </label>

                            <input
                                id={`delivery-gallery-${imageType}`}
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                multiple
                                onChange={handleSelectFiles}
                                disabled={uploading}
                                hidden
                            />
                        </div>
                    )}

                    {/* ẢNH ĐANG CHỜ TẢI */}
                    {selectedFiles.length > 0 && (
                        <div className="delivery-image-modal-selected">
                            <h4>Ảnh đã chọn ({selectedFiles.length})</h4>

                            {selectedFiles.map((file, index) => (
                                <div
                                    className="delivery-image-modal-file"
                                    key={`${file.name}-${index}`}
                                >
                                    <FaImage />

                                    <span>{file.name}</span>

                                    <button
                                        type="button"
                                        onClick={() => handleRemoveFile(index)}
                                        disabled={uploading}
                                        title="Xóa ảnh"
                                    >
                                        <FaTrash />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}

                    <p className="delivery-image-modal-limit">
                        Còn được tải thêm {remaining} ảnh.
                    </p>
                </div>

                <div className="delivery-image-modal-footer">
                    <button
                        type="button"
                        className="delivery-close-btn"
                        onClick={onClose}
                        disabled={uploading}
                    >
                        Hủy
                    </button>

                    {remaining > 0 && (
                        <button
                            type="button"
                            className="delivery-image-modal-upload"
                            onClick={handleUpload}
                            disabled={
                                uploading ||
                                selectedFiles.length === 0
                            }
                        >
                            <FaUpload />
                            {uploading
                                ? "Đang tải ảnh..."
                                : "Tải ảnh xác minh"}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}

export default DeliveryModal;
