
const express = require("express");
const router = express.Router();

const BusinessInfoController = require("../controllers/businessInfoController");
const authMiddleware = require("../middlewares/auth");

const {
    uploadAvatar,
    uploadGallery
} = require("../middlewares/uploadBusinessInfo");

// Lấy và cập nhật thông tin chi nhánh
router.get(
    "/:businessId/info",
    authMiddleware,
    BusinessInfoController.getBusinessInfo
);

router.put(
    "/:businessId/info",
    authMiddleware,
    BusinessInfoController.updateBasicInfo
);

// Ảnh đại diện: businesses.imageBusiness
router.put(
    "/:businessId/avatar",
    authMiddleware,
    uploadAvatar,
    BusinessInfoController.uploadAvatar
);

// Ảnh thư viện: businessimages
router.post(
    "/:businessId/gallery",
    authMiddleware,
    uploadGallery,
    BusinessInfoController.uploadGallery
);

// Xóa ảnh thư viện
router.delete(
    "/:businessId/images/:imageId",
    authMiddleware,
    BusinessInfoController.deleteImage
);

// Giờ hoạt động
router.put(
    "/:businessId/hours",
    authMiddleware,
    BusinessInfoController.updateBusinessHours
);

// Dịch vụ
router.post(
    "/:businessId/services",
    authMiddleware,
    BusinessInfoController.createService
);

router.put(
    "/:businessId/services/:serviceId",
    authMiddleware,
    BusinessInfoController.updateService
);

router.delete(
    "/:businessId/services/:serviceId",
    authMiddleware,
    BusinessInfoController.deleteService
);

// Tài nguyên
router.post(
    "/:businessId/services/:serviceId/resources",
    authMiddleware,
    BusinessInfoController.createResource
);

router.put(
    "/:businessId/services/:serviceId/resources/:resourceId",
    authMiddleware,
    BusinessInfoController.updateResource
);

router.delete(
    "/:businessId/services/:serviceId/resources/:resourceId",
    authMiddleware,
    BusinessInfoController.deleteResource
);

module.exports = router;
