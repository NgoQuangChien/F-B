
const multer = require("multer");
const cloudinary = require("../configs/cloudinary");


// MULTER: CẤU HÌNH NHẬN ẢNH


const upload = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: 5 * 1024 * 1024, // Tối đa 5MB/ảnh
        files: 2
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

// MIDDLEWARE: NHẬN ẢNH XÁC NHẬN

const uploadDeliveryImageMiddleware = (req, res, next) => {
    upload.array("images", 2)(req, res, (error) => {
        if (error) {
            if (error.code === "LIMIT_FILE_SIZE") {
                return res.status(400).json({
                    success: false,
                    message: "Mỗi ảnh không được vượt quá 5MB"
                });
            }

            if (error.code === "LIMIT_FILE_COUNT") {
                return res.status(400).json({
                    success: false,
                    message: "Mỗi lần tải lên tối đa 2 ảnh"
                });
            }

            if (error.code === "LIMIT_UNEXPECTED_FILE") {
                return res.status(400).json({
                    success: false,
                    message: "Tên trường ảnh không hợp lệ"
                });
            }

            return res.status(400).json({
                success: false,
                message: error.message || "Tải ảnh thất bại"
            });
        }

        next();
    });
};



const deliveryImage = {

    // UPLOAD ẢNH

    uploadImage: (fileBuffer, imageType) => {
        return new Promise((resolve, reject) => {

            const type = String(imageType || "").toUpperCase();

            const allowedTypes = [
                "PICKUP",
                "DELIVERY"
            ];

            if (!allowedTypes.includes(type)) {
                return reject(
                    new Error("Loại ảnh chỉ được là PICKUP hoặc DELIVERY")
                );
            }

            const stream = cloudinary.uploader.upload_stream(
                {
                    folder: `delivery/${type.toLowerCase()}`,
                    resource_type: "image"
                },

                (error, result) => {
                    if (error) {
                        return reject(error);
                    }

                    resolve({
                        imageUrl: result.secure_url,
                        publicId: result.public_id
                    });
                }
            );

            stream.end(fileBuffer);
        });
    },

    // --------------------------------------
    // XÓA ẢNH TRÊN CLOUDINARY
    // --------------------------------------

    deleteImage: async (publicId) => {
        if (!publicId) return null;

        return cloudinary.uploader.destroy(publicId, {
            resource_type: "image"
        });
    }
};


Object.assign(
    uploadDeliveryImageMiddleware,
    deliveryImage
);

module.exports = uploadDeliveryImageMiddleware;
