
const { pool } = require("../configs/database");

const businessReviewModel = {

    // =====================================================
    // 1. LẤY DANH SÁCH CÂU HỎI ĐÁNH GIÁ
    // =====================================================
    getQuestions: async () => {
        const [rows] = await pool.query(
            `SELECT questionId, questionName, sortOrder
             FROM BusinessReviewQuestions
             WHERE isActive = 1
             ORDER BY sortOrder ASC`
        );

        return rows;
    },


    // =====================================================
    // 2. KIỂM TRA ĐIỂM ĐÁNH GIÁ
    // =====================================================
    validateRatings: async (connection, ratings) => {
        if (!Array.isArray(ratings) || ratings.length === 0) {
            throw new Error("Vui lòng đánh giá đầy đủ các tiêu chí");
        }

        const [questions] = await connection.query(
            `SELECT questionId
             FROM BusinessReviewQuestions
             WHERE isActive = 1`
        );

        const questionIds = questions.map(item =>
            Number(item.questionId)
        );

        const receivedIds = ratings.map(item =>
            Number(item.questionId)
        );

        if (ratings.length !== questionIds.length) {
            throw new Error("Vui lòng đánh giá đầy đủ các tiêu chí");
        }

        if (new Set(receivedIds).size !== receivedIds.length) {
            throw new Error("Không được đánh giá trùng tiêu chí");
        }

        if (!receivedIds.every(id => questionIds.includes(id))) {
            throw new Error("Tiêu chí đánh giá không hợp lệ");
        }

        for (const item of ratings) {
            const rating = Number(item.rating);

            if (
                !Number.isInteger(rating) ||
                rating < 1 ||
                rating > 5
            ) {
                throw new Error("Điểm đánh giá phải từ 1 đến 5 sao");
            }
        }

        return ratings.map(item => ({
            questionId: Number(item.questionId),
            rating: Number(item.rating)
        }));
    },


    // =====================================================
    // 3. KIỂM TRA DANH SÁCH ẢNH
    // =====================================================
    validateImages: (images) => {
        if (!Array.isArray(images)) {
            throw new Error("Danh sách ảnh không hợp lệ");
        }

        if (images.length > 5) {
            throw new Error("Mỗi đánh giá chỉ được có tối đa 5 ảnh");
        }

        for (const image of images) {
            if (
                !image ||
                typeof image.imageUrl !== "string" ||
                !image.imageUrl.trim() ||
                typeof image.publicId !== "string" ||
                !image.publicId.trim()
            ) {
                throw new Error("Thông tin ảnh đánh giá không hợp lệ");
            }
        }
    },


    // =====================================================
    // 4. THÊM ĐIỂM ĐÁNH GIÁ CHI TIẾT
    // =====================================================
    insertReviewDetails: async (connection, reviewId, ratings) => {
        for (const item of ratings) {
            await connection.query(
                `INSERT INTO BusinessReviewDetails
                    (reviewId, questionId, rating)
                 VALUES (?, ?, ?)`,
                [
                    reviewId,
                    item.questionId,
                    item.rating
                ]
            );
        }
    },


    // =====================================================
    // 5. CẬP NHẬT ĐIỂM TRUNG BÌNH VÀ SỐ LƯỢT ĐÁNH GIÁ
    // =====================================================
    updateBusinessRating: async (connection, businessId) => {

        await connection.query(
            `UPDATE Businesses b

             LEFT JOIN (
                SELECT
                    br.businessId,
                    ROUND(AVG(rd.rating), 2) AS averageRating,
                    COUNT(DISTINCT br.reviewId) AS totalReviews

                FROM BusinessReviews br

                LEFT JOIN BusinessReviewDetails rd
                    ON br.reviewId = rd.reviewId

                WHERE br.status = 'active'

                GROUP BY br.businessId
             ) stats
                ON b.businessId = stats.businessId

             SET
                b.rating = COALESCE(stats.averageRating, 0),
                b.reviewCount = COALESCE(stats.totalReviews, 0)

             WHERE b.businessId = ?`,
            [businessId]
        );
    },


    

    // =====================================================
    // 7. KIỂM TRA QUYỀN CHỦ QUÁN / NHÂN VIÊN QUẢN LÝ
    // =====================================================
    checkBusinessManagerPermission: async (
        connection,
        userId,
        businessId
    ) => {

        const [businesses] = await connection.query(
            `SELECT businessId
             FROM Businesses
             WHERE businessId = ?
               AND userId = ?
             LIMIT 1`,
            [businessId, userId]
        );

        if (businesses.length > 0) {
            return true;
        }

        const [managers] = await connection.query(
            `SELECT ur.userId
             FROM userroles ur
             JOIN roles r
                ON ur.roleId = r.roleId
             WHERE ur.userId = ?
               AND LOWER(r.roleName) = 'manager'
             LIMIT 1`,
            [userId]
        );

        return managers.length > 0;
    },


    // =====================================================
    // 8. TẠO ĐÁNH GIÁ
    // =====================================================
    createReview: async (data) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const {
                userId,
                businessId,
                content,
                ratings,
                images = []
            } = data;

            // Kiểm tra ảnh.
            businessReviewModel.validateImages(images);

            // Kiểm tra quán tồn tại.
            const [businesses] = await connection.query(
                `SELECT businessId
                 FROM Businesses
                 WHERE businessId = ?
                 LIMIT 1
                 FOR UPDATE`,
                [businessId]
            );

            if (businesses.length === 0) {
                throw new Error("Quán không tồn tại");
            }

            // Kiểm tra điểm.
            const validRatings =
                await businessReviewModel.validateRatings(
                    connection,
                    ratings
                );

            // Kiểm tra đánh giá trùng.
            const [existingReviews] = await connection.query(
                `SELECT reviewId
                 FROM BusinessReviews
                 WHERE userId = ?
                   AND businessId = ?
                 LIMIT 1`,
                [userId, businessId]
            );

            if (existingReviews.length > 0) {
                throw new Error("Bạn đã đánh giá quán này rồi");
            }

            // Tạo đánh giá.
            const [result] = await connection.query(
                `INSERT INTO BusinessReviews
                    (userId, businessId, content)
                 VALUES (?, ?, ?)`,
                [
                    userId,
                    businessId,
                    content?.trim() || null
                ]
            );

            const reviewId = result.insertId;

            // Lưu điểm chi tiết.
            await businessReviewModel.insertReviewDetails(
                connection,
                reviewId,
                validRatings
            );

            // Lưu ảnh.
            for (let index = 0; index < images.length; index++) {
                const image = images[index];

                await connection.query(
                    `INSERT INTO BusinessReviewImages
                        (reviewId, imageUrl, publicId, sortOrder)
                     VALUES (?, ?, ?, ?)`,
                    [
                        reviewId,
                        image.imageUrl.trim(),
                        image.publicId.trim(),
                        index + 1
                    ]
                );
            }

            // CẬP NHẬT ĐIỂM VÀ SỐ LƯỢT ĐÁNH GIÁ CỦA QUÁN.
            await businessReviewModel.updateBusinessRating(
                connection,
                businessId
            );

            await connection.commit();

            return {
                reviewId,
                userId,
                businessId,
                content: content?.trim() || null,
                ratings: validRatings,
                images
            };

        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },


    // =====================================================
    // 9. LẤY DANH SÁCH ĐÁNH GIÁ CỦA QUÁN
    // =====================================================
    getReviewsByBusinessId: async (
        businessId,
        limit,
        offset
    ) => {

        const [reviews] = await pool.query(
            `SELECT
                br.reviewId,
                br.userId,
                br.businessId,
                br.content,
                br.status,
                br.replyContent,
                br.repliedBy,
                br.repliedAt,
                br.createdAt,
                br.updatedAt,

                u.fullname AS fullname,
                u.avatar AS avatar,

                ru.fullname AS replyFullname,
                ru.avatar AS replyAvatar

             FROM BusinessReviews br

             LEFT JOIN users u
                ON br.userId = u.userId

             LEFT JOIN users ru
                ON br.repliedBy = ru.userId

             WHERE br.businessId = ?
               AND br.status = 'active'

             ORDER BY br.createdAt DESC
             LIMIT ? OFFSET ?`,
            [businessId, limit, offset]
        );

        if (reviews.length === 0) {
            return [];
        }

        const reviewIds = reviews.map(item => item.reviewId);
        const placeholders = reviewIds.map(() => "?").join(",");

        const [details] = await pool.query(
            `SELECT
                rd.reviewId,
                rd.questionId,
                q.questionName,
                rd.rating

             FROM BusinessReviewDetails rd

             JOIN BusinessReviewQuestions q
                ON rd.questionId = q.questionId

             WHERE rd.reviewId IN (${placeholders})

             ORDER BY q.sortOrder ASC`,
            reviewIds
        );

        const [images] = await pool.query(
            `SELECT
                reviewImageId,
                reviewId,
                imageUrl,
                publicId,
                sortOrder

             FROM BusinessReviewImages

             WHERE reviewId IN (${placeholders})

             ORDER BY sortOrder ASC`,
            reviewIds
        );

        const ratingMap = {};
        const imageMap = {};

        for (const item of details) {
            if (!ratingMap[item.reviewId]) {
                ratingMap[item.reviewId] = [];
            }

            ratingMap[item.reviewId].push({
                questionId: item.questionId,
                questionName: item.questionName,
                rating: Number(item.rating)
            });
        }

        for (const item of images) {
            if (!imageMap[item.reviewId]) {
                imageMap[item.reviewId] = [];
            }

            imageMap[item.reviewId].push(item);
        }

        return reviews.map(review => {
            const ratings = ratingMap[review.reviewId] || [];

            const averageRating = ratings.length
                ? Number(
                    (
                        ratings.reduce(
                            (total, item) => total + item.rating,
                            0
                        ) / ratings.length
                    ).toFixed(2)
                )
                : 0;

            const reply = review.replyContent
                ? {
                    reviewId: review.reviewId,
                    userId: review.repliedBy,
                    fullname: review.replyFullname,
                    avatar: review.replyAvatar,
                    content: review.replyContent,
                    updatedAt: review.repliedAt
                }
                : null;

            return {
                ...review,
                averageRating,
                ratings,
                details: ratings,
                images: imageMap[review.reviewId] || [],
                reply
            };
        });
    },


    // =====================================================
    // 10. ĐẾM ĐÁNH GIÁ CỦA QUÁN
    // =====================================================
    countReviewsByBusinessId: async (businessId) => {
        const [rows] = await pool.query(
            `SELECT COUNT(*) AS totalReviews
             FROM BusinessReviews
             WHERE businessId = ?
               AND status = 'active'`,
            [businessId]
        );

        return Number(rows[0].totalReviews);
    },


    // =====================================================
    // 11. THỐNG KÊ ĐÁNH GIÁ CỦA QUÁN
    // =====================================================
    getReviewSummary: async (businessId) => {

        const [overallRows] = await pool.query(
            `SELECT
                ROUND(AVG(rd.rating), 2) AS averageRating,
                COUNT(DISTINCT br.reviewId) AS totalReviews

             FROM BusinessReviews br

             LEFT JOIN BusinessReviewDetails rd
                ON br.reviewId = rd.reviewId

             WHERE br.businessId = ?
               AND br.status = 'active'`,
            [businessId]
        );

        const [questionRows] = await pool.query(
            `SELECT
                q.questionId,
                q.questionName,

                ROUND(AVG(rd.rating), 2) AS averageRating,

                COUNT(rd.reviewDetailId) AS totalRatings

             FROM BusinessReviewQuestions q

             LEFT JOIN BusinessReviewDetails rd
                ON q.questionId = rd.questionId

             LEFT JOIN BusinessReviews br
                ON rd.reviewId = br.reviewId
                AND br.businessId = ?
                AND br.status = 'active'

             WHERE q.isActive = 1

             GROUP BY
                q.questionId,
                q.questionName,
                q.sortOrder

             ORDER BY q.sortOrder ASC`,
            [businessId]
        );

        return {
            averageRating: Number(overallRows[0].averageRating) || 0,
            totalReviews: Number(overallRows[0].totalReviews) || 0,

            questions: questionRows.map(item => ({
                questionId: item.questionId,
                questionName: item.questionName,
                averageRating: Number(item.averageRating) || 0,
                totalRatings: Number(item.totalRatings) || 0
            }))
        };
    },


    // =====================================================
    // 12. SỬA ĐÁNH GIÁ
    // =====================================================
    updateReview: async (data) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const {
                reviewId,
                userId,
                content,
                ratings,
                images = [],
                deleteImageIds = []
            } = data;

            businessReviewModel.validateImages(images);

            if (!Array.isArray(deleteImageIds)) {
                throw new Error("Danh sách ảnh cần xóa không hợp lệ");
            }

            // Khóa đánh giá và lấy businessId.
            const [reviews] = await connection.query(
                `SELECT reviewId, businessId
                 FROM BusinessReviews
                 WHERE reviewId = ?
                   AND userId = ?
                 FOR UPDATE`,
                [reviewId, userId]
            );

            if (reviews.length === 0) {
                throw new Error(
                    "Không tìm thấy đánh giá hoặc bạn không có quyền sửa"
                );
            }

            const businessId = reviews[0].businessId;

            // Kiểm tra điểm mới.
            const validRatings =
                await businessReviewModel.validateRatings(
                    connection,
                    ratings
                );

            // Cập nhật nội dung.
            await connection.query(
                `UPDATE BusinessReviews
                 SET content = ?,
                     updatedAt = CURRENT_TIMESTAMP
                 WHERE reviewId = ?
                   AND userId = ?`,
                [
                    content?.trim() || null,
                    reviewId,
                    userId
                ]
            );

            // Xóa điểm cũ.
            await connection.query(
                `DELETE FROM BusinessReviewDetails
                 WHERE reviewId = ?`,
                [reviewId]
            );

            // Lưu điểm mới.
            await businessReviewModel.insertReviewDetails(
                connection,
                reviewId,
                validRatings
            );

            // Xóa ảnh được chọn.
            let deletedImages = [];

            const ids = [
                ...new Set(
                    deleteImageIds
                        .map(Number)
                        .filter(id =>
                            Number.isInteger(id) && id > 0
                        )
                )
            ];

            if (ids.length > 0) {
                const placeholders = ids.map(() => "?").join(",");

                const [foundImages] = await connection.query(
                    `SELECT reviewImageId, publicId
                     FROM BusinessReviewImages
                     WHERE reviewId = ?
                       AND reviewImageId IN (${placeholders})`,
                    [reviewId, ...ids]
                );

                deletedImages = foundImages;

                await connection.query(
                    `DELETE FROM BusinessReviewImages
                     WHERE reviewId = ?
                       AND reviewImageId IN (${placeholders})`,
                    [reviewId, ...ids]
                );
            }

            // Kiểm tra số ảnh còn lại.
            const [remainingImages] = await connection.query(
                `SELECT
                    COUNT(*) AS total,
                    COALESCE(MAX(sortOrder), 0) AS maxSortOrder
                 FROM BusinessReviewImages
                 WHERE reviewId = ?`,
                [reviewId]
            );

            const currentImageCount = Number(
                remainingImages[0].total
            );

            if (currentImageCount + images.length > 5) {
                throw new Error("Mỗi đánh giá chỉ được có tối đa 5 ảnh");
            }

            let nextSortOrder =
                Number(remainingImages[0].maxSortOrder) + 1;

            // Thêm ảnh mới.
            for (const image of images) {
                await connection.query(
                    `INSERT INTO BusinessReviewImages
                        (reviewId, imageUrl, publicId, sortOrder)
                     VALUES (?, ?, ?, ?)`,
                    [
                        reviewId,
                        image.imageUrl.trim(),
                        image.publicId.trim(),
                        nextSortOrder++
                    ]
                );
            }

            // CẬP NHẬT LẠI ĐIỂM TRUNG BÌNH CỦA QUÁN.
            await businessReviewModel.updateBusinessRating(
                connection,
                businessId
            );

            await connection.commit();

            return {
                reviewId,
                businessId,
                content: content?.trim() || null,
                ratings: validRatings,
                deletedImages,
                images
            };

        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },


    // =====================================================
    // 13. TRẢ LỜI HOẶC CẬP NHẬT PHẢN HỒI ĐÁNH GIÁ
    // =====================================================
    replyReview: async (data) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const {
                reviewId,
                userId,
                content
            } = data;

            if (!content || !content.trim()) {
                throw new Error("Vui lòng nhập nội dung trả lời");
            }

            const [reviews] = await connection.query(
                `SELECT reviewId, businessId
                 FROM BusinessReviews
                 WHERE reviewId = ?
                   AND status = 'active'
                 FOR UPDATE`,
                [reviewId]
            );

            if (reviews.length === 0) {
                throw new Error("Không tìm thấy đánh giá");
            }

            const businessId = reviews[0].businessId;

            const hasPermission =
                await businessReviewModel.checkBusinessManagerPermission(
                    connection,
                    userId,
                    businessId
                );

            if (!hasPermission) {
                throw new Error(
                    "Bạn không có quyền trả lời đánh giá của quán này"
                );
            }

            await connection.query(
                `UPDATE BusinessReviews
                 SET
                    replyContent = ?,
                    repliedBy = ?,
                    repliedAt = CURRENT_TIMESTAMP
                 WHERE reviewId = ?`,
                [
                    content.trim(),
                    userId,
                    reviewId
                ]
            );

            const [result] = await connection.query(
                `SELECT
                    br.reviewId,
                    br.repliedBy AS userId,
                    u.fullname,
                    u.avatar,
                    br.replyContent AS content,
                    br.repliedAt AS updatedAt

                 FROM BusinessReviews br

                 LEFT JOIN users u
                    ON br.repliedBy = u.userId

                 WHERE br.reviewId = ?`,
                [reviewId]
            );

            await connection.commit();

            return result[0];

        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    }

};

module.exports = businessReviewModel;
