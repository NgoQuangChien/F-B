
const express = require("express");
const router = express.Router();

const bookingController = require("../controllers/bookingController");
const authMiddleware = require("../middlewares/auth");

// =====================================================
// 1. DỊCH VỤ CỦA QUÁN
// =====================================================

// Lấy danh sách dịch vụ theo quán
router.get(
    "/services/:businessId",
    bookingController.getServicesByBusiness
);

// =====================================================
// 2. KHÁCH HÀNG
// =====================================================

// Tạo yêu cầu đặt chỗ
router.post(
    "/createBooking",
    authMiddleware,
    bookingController.createBooking
);


// Lấy danh sách đặt chỗ của khách hàng
router.get(
    "/myBookings",
    authMiddleware,
    bookingController.getMyBookings
);

// Lấy chi tiết một lượt đặt chỗ
router.get(
    "/myBookings/:bookingId",
    authMiddleware,
    bookingController.getMyBookingDetail
);

// Hủy lượt đặt chỗ
router.put(
    "/cancelBooking/:bookingId",
    authMiddleware,
    bookingController.cancelBooking
);

// =====================================================
// 3. QUÁN QUẢN LÝ ĐẶT CHỖ
// =====================================================

// Lấy danh sách đặt chỗ của quán
router.get(
    "/business/:businessId",
    authMiddleware,
    bookingController.getBookingsByBusiness
);

// Lấy chi tiết lượt đặt chỗ
router.get(
    "/business/:businessId/:bookingId",
    authMiddleware,
    bookingController.getBusinessBookingDetail
);

// Lấy danh sách tài nguyên và trạng thái theo khung giờ
router.get(
    "/business/:businessId/booking/:bookingId/resources",
    authMiddleware,
    bookingController.getResourcesByBooking
);

// Xác nhận đặt chỗ và phân bổ tài nguyên
router.put(
    "/business/:businessId/confirm/:bookingId",
    authMiddleware,
    bookingController.confirmBooking
);

// Từ chối yêu cầu đặt chỗ
router.put(
    "/business/:businessId/reject/:bookingId",
    authMiddleware,
    bookingController.rejectBooking
);

// =====================================================
// 4. TIỀN CỌC
// =====================================================

// Khách hàng xem số tiền cọc của lượt đặt chỗ
router.get(
    "/:bookingId/deposit",
    authMiddleware,
    bookingController.calculateBookingDeposit
);

module.exports = router;
