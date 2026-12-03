
const businessReviewModel = require("../models/businessReviewModel");
const cloudinary = require("../configs/cloudinary");
const { Readable } = require("stream");

// =====================================================
// 1. UPLOAD ẢNH LÊN CLOUDINARY
// =====================================================
const uploadBuffer = (buffer, publicId) => {
    return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
            {
                folder: "businessReviews",
                public_id: publicId,
                resource_type: "image",
                overwrite: false,
                type: "upload"
            },
            (error, result) => {
                if (error) {
                    return reject(error);
                }

                resolve(result);
            }
        );

        Readable.from(buffer).pipe(uploadStream);
    });
};

// =====================================================
// 2. XÓA ẢNH CLOUDINARY
// =====================================================
const deleteCloudinaryImage = async (publicId) => {
    if (!publicId) return;

    return cloudinary.uploader.destroy(publicId, {
        resource_type: "image",
        type: "upload"
    });
};

// =====================================================
// 3. XÓA NHIỀU ẢNH CLOUDINARY
// =====================================================
const deleteUploadedImages = async (images = []) => {
    for (const image of images) {
        try {
            if (image.publicId) {
                await deleteCloudinaryImage(image.publicId);
            }
        } catch (error) {
            console.error(
                "Không thể xóa ảnh Cloudinary:",
                image.publicId,
                error
            );
        }
    }
};

// =====================================================
// 4. UPLOAD DANH SÁCH ẢNH
// =====================================================
const uploadReviewImages = async (files = []) => {
    const uploadedImages = [];

    try {
        for (const file of files) {
            const publicId = `review_${Date.now()}_${Math.random()
                .toString(36)
                .slice(2, 10)}`;

            const result = await uploadBuffer(
                file.buffer,
                publicId
            );

            uploadedImages.push({
                imageUrl: result.secure_url,
                publicId: result.public_id
            });
        }

        return uploadedImages;

    } catch (error) {
        // Upload thất bại thì xóa những ảnh đã upload trước đó.
        await deleteUploadedImages(uploadedImages);
        throw error;
    }
};

// =====================================================
// 5. PARSE MẢNG JSON TỪ FORMDATA
// =====================================================
const parseArray = (value, fieldName) => {
    if (Array.isArray(value)) {
        return value;
    }

    if (typeof value !== "string" || !value.trim()) {
        throw new Error(`${fieldName} không hợp lệ`);
    }

    try {
        const parsed = JSON.parse(value);

        if (!Array.isArray(parsed)) {
            throw new Error();
        }

        return parsed;

    } catch (error) {
        throw new Error(`${fieldName} phải là mảng JSON hợp lệ`);
    }
};

// =====================================================
// 6. KIỂM TRA BUSINESS ID
// =====================================================
const validateBusinessId = (value) => {
    if (
        value === undefined ||
        value === null ||
        String(value).trim() === ""
    ) {
        throw new Error("Vui lòng cung cấp mã quán");
    }

    const businessId = Number(value);

    if (
        !Number.isInteger(businessId) ||
        businessId <= 0
    ) {
        throw new Error("Mã quán không hợp lệ");
    }

    return businessId;
};

// =====================================================
// 7. KIỂM TRA REVIEW ID
// =====================================================
const validateReviewId = (value) => {
    const reviewId = Number(value);

    if (
        !Number.isInteger(reviewId) ||
        reviewId <= 0
    ) {
        throw new Error("Mã đánh giá không hợp lệ");
    }

    return reviewId;
};

// =====================================================
// 8. KIỂM TRA NGƯỜI DÙNG ĐĂNG NHẬP
// =====================================================
const getAuthenticatedUserId = (req) => {
    const userId = Number(req.user?.userId);

    if (!Number.isInteger(userId) || userId <= 0) {
        return null;
    }

    return userId;
};

// =====================================================
// 9. CONTROLLER
// =====================================================
const businessReviewController = {

    // =================================================
    // 1. LẤY DANH SÁCH CÂU HỎI ĐÁNH GIÁ
    // =================================================
    getQuestions: async (req, res) => {
        try {
            const questions = await businessReviewModel.getQuestions();

            return res.status(200).json({
                success: true,
                data: questions
            });

        } catch (error) {
            console.error("Lỗi lấy câu hỏi đánh giá:", error);

            return res.status(500).json({
                success: false,
                message: "Không thể lấy danh sách câu hỏi đánh giá"
            });
        }
    },

    // =================================================
    // 2. TẠO ĐÁNH GIÁ QUÁN
    // =================================================
    createReview: async (req, res) => {
        let uploadedImages = [];

        try {
            const userId = getAuthenticatedUserId(req);

            if (!userId) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập để đánh giá"
                });
            }

            const businessId = validateBusinessId(
                req.body.businessId
            );

            const content =
                typeof req.body.content === "string"
                    ? req.body.content.trim()
                    : "";

            const ratings = parseArray(
                req.body.ratings,
                "ratings"
            );

            const files = req.files || [];

            if (files.length > 5) {
                return res.status(400).json({
                    success: false,
                    message: "Mỗi đánh giá chỉ được tải lên tối đa 5 ảnh"
                });
            }

            // Upload ảnh lên Cloudinary.
            uploadedImages = await uploadReviewImages(files);

            // Lưu đánh giá vào database.
            const result = await businessReviewModel.createReview({
                userId,
                businessId,
                content,
                ratings,
                images: uploadedImages
            });

            return res.status(201).json({
                success: true,
                message: "Đánh giá quán thành công",
                data: result
            });

        } catch (error) {
            // Nếu database thất bại thì xóa ảnh vừa upload.
            await deleteUploadedImages(uploadedImages);

            console.error("Lỗi tạo đánh giá:", error);

            if (error.code === "ER_DUP_ENTRY") {
                return res.status(409).json({
                    success: false,
                    message: "Bạn đã đánh giá quán này rồi"
                });
            }

            if (error.code === "ER_NO_REFERENCED_ROW_2") {
                return res.status(404).json({
                    success: false,
                    message: "Quán hoặc người dùng không tồn tại"
                });
            }

            return res.status(400).json({
                success: false,
                message: error.message || "Không thể tạo đánh giá"
            });
        }
    },

    // =================================================
    // 3. LẤY TẤT CẢ ĐÁNH GIÁ CỦA QUÁN
    // =================================================
    getReviewsByBusinessId: async (req, res) => {
        try {
            const businessId = validateBusinessId(
                req.params.businessId
            );

            const page = Math.max(
                Number.parseInt(req.query.page, 10) || 1,
                1
            );

            const limit = Math.min(
                Math.max(
                    Number.parseInt(req.query.limit, 10) || 10,
                    1
                ),
                100
            );

            const offset = (page - 1) * limit;

            const reviews =
                await businessReviewModel.getReviewsByBusinessId(
                    businessId,
                    limit,
                    offset
                );

            const totalReviews =
                await businessReviewModel.countReviewsByBusinessId(
                    businessId
                );

            return res.status(200).json({
                success: true,
                data: reviews,
                pagination: {
                    page,
                    limit,
                    totalReviews,
                    totalPages: Math.ceil(totalReviews / limit)
                }
            });

        } catch (error) {
            console.error("Lỗi lấy đánh giá quán:", error);

            return res.status(400).json({
                success: false,
                message: error.message || "Không thể lấy danh sách đánh giá"
            });
        }
    },

    // =================================================
    // 4. LẤY THỐNG KÊ ĐÁNH GIÁ CỦA QUÁN
    // =================================================
    getReviewSummary: async (req, res) => {
        try {
            const businessId = validateBusinessId(
                req.params.businessId
            );

            const summary =
                await businessReviewModel.getReviewSummary(
                    businessId
                );

            return res.status(200).json({
                success: true,
                data: summary
            });

        } catch (error) {
            console.error("Lỗi thống kê đánh giá:", error);

            return res.status(400).json({
                success: false,
                message: error.message || "Không thể lấy thống kê đánh giá"
            });
        }
    },

    // =================================================
    // 5. SỬA ĐÁNH GIÁ
    // =================================================
    updateReview: async (req, res) => {
        let uploadedImages = [];

        try {
            const userId = getAuthenticatedUserId(req);

            if (!userId) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập"
                });
            }

            const reviewId = validateReviewId(
                req.params.reviewId
            );

            const content =
                typeof req.body.content === "string"
                    ? req.body.content.trim()
                    : "";

            const ratings = parseArray(
                req.body.ratings,
                "ratings"
            );

            const deleteImageIds = req.body.deleteImageIds
                ? parseArray(
                    req.body.deleteImageIds,
                    "deleteImageIds"
                )
                : [];

            const files = req.files || [];

            if (files.length > 5) {
                return res.status(400).json({
                    success: false,
                    message: "Mỗi đánh giá chỉ được tải lên tối đa 5 ảnh"
                });
            }

            // Upload ảnh mới trước.
            uploadedImages = await uploadReviewImages(files);

            // Model kiểm tra quyền sở hữu đánh giá,
            // cập nhật nội dung, điểm và danh sách ảnh.
            const result = await businessReviewModel.updateReview({
                reviewId,
                userId,
                content,
                ratings,
                images: uploadedImages,
                deleteImageIds
            });

            // Chỉ xóa ảnh cũ sau khi database cập nhật thành công.
            await deleteUploadedImages(result.deletedImages || []);

            return res.status(200).json({
                success: true,
                message: "Cập nhật đánh giá thành công",
                data: result
            });

        } catch (error) {
            // Nếu cập nhật thất bại, xóa ảnh mới vừa upload.
            await deleteUploadedImages(uploadedImages);

            console.error("Lỗi sửa đánh giá:", error);

            if (
                typeof error.message === "string" &&
                error.message.includes("Không tìm thấy đánh giá")
            ) {
                return res.status(404).json({
                    success: false,
                    message: error.message
                });
            }

            if (
                typeof error.message === "string" &&
                error.message.includes("không có quyền")
            ) {
                return res.status(403).json({
                    success: false,
                    message: error.message
                });
            }

            return res.status(400).json({
                success: false,
                message: error.message || "Không thể sửa đánh giá"
            });
        }
    },

    // =================================================
    // 6. CHỦ QUÁN / NHÂN VIÊN TRẢ LỜI ĐÁNH GIÁ
    // =================================================
    replyReview: async (req, res) => {
        try {
            const userId = getAuthenticatedUserId(req);

            if (!userId) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập"
                });
            }

            const reviewId = validateReviewId(
                req.params.reviewId
            );

            const content = req.body.content;

            if (
                typeof content !== "string" ||
                !content.trim()
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Nội dung phản hồi không được để trống"
                });
            }

            const result = await businessReviewModel.replyReview({
                reviewId,
                userId,
                content: content.trim()
            });

            return res.status(200).json({
                success: true,
                message: "Phản hồi đánh giá thành công",
                data: result
            });

        } catch (error) {
            console.error("Lỗi phản hồi đánh giá:", error);

            if (
                typeof error.message === "string" &&
                error.message.includes("Không tìm thấy")
            ) {
                return res.status(404).json({
                    success: false,
                    message: error.message
                });
            }

            if (
                typeof error.message === "string" &&
                error.message.includes("không có quyền")
            ) {
                return res.status(403).json({
                    success: false,
                    message: error.message
                });
            }

            return res.status(400).json({
                success: false,
                message: error.message || "Không thể phản hồi đánh giá"
            });
        }
    },

    
};

module.exports = businessReviewController;
