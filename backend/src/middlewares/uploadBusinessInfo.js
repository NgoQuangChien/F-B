
const multer = require("multer");


// 1. CẤU HÌNH MULTER


const upload = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: 5 * 1024 * 1024, // Tối đa 5MB/ảnh
        files: 10 // Tối đa 10 ảnh trong một lần upload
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


const handleUpload = (middleware) => {
    return (req, res, next) => {
        middleware(req, res, (error) => {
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
                    message: "Số lượng ảnh tải lên vượt quá giới hạn"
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
};


const uploadAvatar = handleUpload(
    upload.single("avatar")
);


const uploadGallery = handleUpload(
    upload.array("gallery", 10)
);


module.exports = {
    uploadAvatar,
    uploadGallery
};
