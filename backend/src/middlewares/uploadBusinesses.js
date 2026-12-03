
const multer = require("multer");

const upload = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: 5 * 1024 * 1024, // Mỗi ảnh tối đa 5MB
        files: 14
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

const uploadBusinesses = (req, res, next) => {
    const uploadFields = upload.fields([
        // Ảnh hồ sơ
        { name: "imageBusiness", maxCount: 1 },
        { name: "businessLicenseImage", maxCount: 1 },
        { name: "imageCitizenBefore", maxCount: 1 },
        { name: "imageCitizenAfter", maxCount: 1 },

        // Ảnh thư viện quán
        { name: "businessImages", maxCount: 10 }
    ]);

    uploadFields(req, res, (error) => {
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
                message: "Tổng số ảnh tải lên vượt quá 14 ảnh"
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

module.exports = uploadBusinesses;
