// src/middlewares/uploadBusinessReview.js

const multer = require("multer");

// =====================================================
// CẤU HÌNH LƯU FILE TẠM TRONG RAM
// =====================================================

const storage = multer.memoryStorage();

// =====================================================
// KIỂM TRA ĐỊNH DẠNG ẢNH
// =====================================================

const fileFilter = (req, file, callback) => {
    const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp",
    ];

    if (!allowedTypes.includes(file.mimetype)) {
        return callback(
            new Error("Chỉ chấp nhận ảnh JPG, JPEG, PNG hoặc WEBP")
        );
    }

    callback(null, true);
};

// =====================================================
// CẤU HÌNH MULTER
// =====================================================

const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: 5 * 1024 * 1024, // Tối đa 5MB mỗi ảnh
        files: 5,                  // Tối đa 5 ảnh
    },
});

// =====================================================
// MIDDLEWARE UPLOAD ẢNH ĐÁNH GIÁ
// =====================================================

const uploadBusinessReview = (req, res, next) => {
    upload.array("images", 5)(req, res, (error) => {
        if (error) {
            return res.status(400).json({
                success: false,
                message: error.message || "Không thể tải ảnh đánh giá",
            });
        }

        next();
    });
};

module.exports = uploadBusinessReview;