
const multer = require("multer");
const cloudinary = require("../configs/cloudinary");

// =====================================================
// 1. MULTER: NHẬN ẢNH TỪ CLIENT
// =====================================================

const upload = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: 5 * 1024 * 1024,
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


// =====================================================
// 2. CLOUDINARY: UPLOAD MỘT ẢNH
// =====================================================

const uploadSupport = {

    uploadImage: (fileBuffer, folder = "support") => {
        return new Promise((resolve, reject) => {

            const stream = cloudinary.uploader.upload_stream(
                {
                    folder: `support/${folder}`,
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


    // =================================================
    // 3. CLOUDINARY: XÓA MỘT ẢNH
    // =================================================

    deleteImage: async (publicId) => {
        if (!publicId) {
            return null;
        }

        return cloudinary.uploader.destroy(publicId, {
            resource_type: "image"
        });
    },


    // =================================================
    // 4. CLOUDINARY: XÓA NHIỀU ẢNH
    // =================================================

    deleteImages: async (publicIds = []) => {
        const validIds = publicIds.filter(Boolean);

        if (validIds.length === 0) {
            return [];
        }

        return Promise.all(
            validIds.map(publicId =>
                uploadSupport.deleteImage(publicId)
            )
        );
    }
};


// =====================================================
// 5. MIDDLEWARE: UPLOAD ẢNH BÁO CÁO / KHIẾU NẠI
// =====================================================

const uploadSupportMiddleware = (folder = "reports") => {

    return (req, res, next) => {

        const uploadImages = upload.array("images", 10);

        uploadImages(req, res, async (error) => {

            // -----------------------------------------
            // XỬ LÝ LỖI MULTER
            // -----------------------------------------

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
            }

            // -----------------------------------------
            // KHÔNG CÓ ẢNH
            // -----------------------------------------

            if (!req.files || req.files.length === 0) {
                req.uploadedImages = [];
                return next();
            }

            // -----------------------------------------
            // UPLOAD ẢNH LÊN CLOUDINARY
            // -----------------------------------------

            const uploadedImages = [];

            try {

                for (const file of req.files) {

                    const result = await uploadSupport.uploadImage(
                        file.buffer,
                        folder
                    );

                    uploadedImages.push({
                        fileUrl: result.fileUrl,
                        publicId: result.publicId,
                        fileName: file.originalname,
                        fileType: file.mimetype,
                        fileSize: file.size
                    });
                }

                // Gắn danh sách ảnh đã upload vào request
                req.uploadedImages = uploadedImages;

                next();

            } catch (uploadError) {

                // Nếu upload thất bại giữa chừng,
                // xóa những ảnh đã upload thành công
                try {
                    await uploadSupport.deleteImages(
                        uploadedImages.map(image => image.publicId)
                    );
                } catch (deleteError) {
                    console.error(
                        "Delete uploaded images error:",
                        deleteError
                    );
                }

                console.error(
                    "Cloudinary upload error:",
                    uploadError
                );

                return res.status(500).json({
                    success: false,
                    message: "Không thể tải ảnh lên hệ thống"
                });
            }
        });
    };
};


// =====================================================
// 6. EXPORT
// =====================================================

module.exports = {
    uploadSupportMiddleware,
    uploadSupport
};
