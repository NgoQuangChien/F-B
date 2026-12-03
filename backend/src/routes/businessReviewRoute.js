// src/routes/businessReviewRoute.js

const express = require("express");
const router = express.Router();

const businessReviewController = require("../controllers/businessReviewController");
const authMiddleware = require("../middlewares/auth");
const uploadBusinessReview = require("../middlewares/uploadBusinessReview");

// =====================================================
// LẤY CÂU HỎI ĐÁNH GIÁ
// =====================================================

router.get(
    "/questions",
    businessReviewController.getQuestions
);

// =====================================================
// TẠO ĐÁNH GIÁ
// =====================================================

router.post(
    "/create",
    authMiddleware,
    uploadBusinessReview,
    businessReviewController.createReview
);

// =====================================================
// LẤY TẤT CẢ ĐÁNH GIÁ CỦA CHI NHÁNH
// =====================================================

router.get(
    "/business/:businessId",
    businessReviewController.getReviewsByBusinessId
);

// =====================================================
// LẤY THỐNG KÊ ĐÁNH GIÁ
// =====================================================

router.get(
    "/business/:businessId/summary",
    businessReviewController.getReviewSummary
);

// =====================================================
// SỬA ĐÁNH GIÁ
// =====================================================

router.put(
    "/update/:reviewId",
    authMiddleware,
    uploadBusinessReview,
    businessReviewController.updateReview
);

// =====================================================
// TRẢ LỜI ĐÁNH GIÁ
// =====================================================

router.post(
    "/reply/:reviewId",
    authMiddleware,
    businessReviewController.replyReview
);


module.exports = router;