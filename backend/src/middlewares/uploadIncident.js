
const multer = require("multer");
const cloudinary = require("../configs/cloudinary");

// ==========================================
// MULTER: Cấu hình nhận ảnh
// ==========================================

const upload = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: 5 * 1024 * 1024, // Mỗi ảnh tối đa 5MB
        files: 10
    },

    fileFilter: (req, file, callback) => {
        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowedTypes.includes(file.mimetype)) {
            return callback(
                new Error("Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP")
            );
        }

        callback(null, true);
    }
});

// ==========================================
// MIDDLEWARE: Nhận ảnh bằng chứng
// ==========================================

const uploadIncidentMiddleware = (req, res, next) => {
    const uploadImages = upload.array("images", 10);

    uploadImages(req, res, (error) => {
        if (!error) {
            return next();
        }

        if (error.code === "LIMIT_FILE_SIZE") {
            return res.status(400).json({
                success: false,
                message: "Mỗi ảnh không được vượt quá 5MB"
            });
        }

        if (error.code === "LIMIT_FILE_COUNT") {
            return res.status(400).json({
                success: false,
                message: "Tổng số ảnh tải lên vượt quá 10 ảnh"
            });
        }

        if (error.code === "LIMIT_UNEXPECTED_FILE") {
            return res.status(400).json({
                success: false,
                message: `Tên trường ảnh không hợp lệ: ${error.field}`
            });
        }

        return res.status(400).json({
            success: false,
            message: error.message || "Ảnh tải lên không hợp lệ"
        });
    });
};

// CLOUDINARY: Upload và xóa ảnh

const uploadIncident = {
    // Upload một ảnh
    uploadImage: (fileBuffer, folder = "incidents") => {
        return new Promise((resolve, reject) => {
            const stream = cloudinary.uploader.upload_stream(
                {
                    folder:"incident",
                    resource_type: "image"
                },
                (error, result) => {
                    if (error) {
                        return reject(error);
                    }

                    resolve({
                        fileUrl: result.secure_url,
                        publicId: result.public_id
                    });
                }
            );

            stream.end(fileBuffer);
        });
    },

    // Xóa ảnh
    deleteImage: async (publicId) => {
        if (!publicId) return null;

        return cloudinary.uploader.destroy(publicId, {
            resource_type: "image"
        });
    }
};

// Gộp middleware Multer và các hàm Cloudinary
Object.assign(uploadIncidentMiddleware, uploadIncident);

module.exports = uploadIncidentMiddleware;
