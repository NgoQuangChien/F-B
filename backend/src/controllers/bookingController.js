
const bookingModel = require("../models/bookingModel");
const refundModel = require("../models/refundModel");
const { sendNotification } = require("../services/notificationService");




// KIỂM TRA ID 
function isValidId(value) {
    const id = Number(value);
    return Number.isInteger(id) && id > 0;
}

// GỬI THOOGN BÁO KHI THAY ĐỔI TRẠNG THÁI (TẠO ĐƠN MỚI, QUÁN XÁC NHẬN,...)
async function notifyBooking({bookingId,recipient,title,message,notificationType}) {
    try {
        // LẤY THÔNG TIN TỪ DB ĐỂ XÁC ĐỊNH ĐỐI TƯỢNG NHẬN THÔNG BÁO
        const bookingInfo = await bookingModel.getBookingNotificationInfo(bookingId);

        if (!bookingInfo) {
            console.error(
                `Không tìm thấy thông tin booking ${bookingId} để gửi thông báo`
            );
            return null;
        }
        // LƯU ID NGƯỜI NHẬN THÔNG BÁO
        let recipientUserId = null;

        if (recipient === "BUSINESS") {
            recipientUserId = bookingInfo.businessOwnerId;
        } else if (recipient === "CUSTOMER") {
            recipientUserId = bookingInfo.userId;
        }

        if (!isValidId(recipientUserId)) {
            console.error(
                `Không xác định được người nhận thông báo booking ${bookingId}`
            );
            return null;
        }

        // GỬI THÔNG BÁO
        return await sendNotification({
            userId: Number(recipientUserId),
            businessId: bookingInfo.businessId,
            title,
            message:
                typeof message === "function"
                    ? message(bookingInfo)
                    : message,
            notificationType,
            referenceId: bookingInfo.bookingId,
            referenceType: "BOOKING"
        });

    } catch (error) {
        console.error(
            "notifyBooking:",
            error.message
        );

        return null;
    }
}


//BOOKING CONTROLLER
const bookingController = {

    // LẤY DANH SÁCH DỊCH VỤ CỦA QUÁN
    getServicesByBusiness: async (req, res) => {
        try {
            const businessId = Number(req.params.businessId);

            if (!isValidId(businessId)) {
                return res.status(400).json({
                    success: false,
                    message: "Mã quán không hợp lệ"
                });
            }

            const data = await bookingModel.getServicesByBusinessId(businessId);

            return res.status(200).json({
                success: true,
                message: "Lấy danh sách dịch vụ thành công",
                data
            });

        } catch (error) {
            console.error("getServicesByBusiness:", error);

            return res.status(500).json({
                success: false,
                message: "Không thể lấy danh sách dịch vụ"
            });
        }
    },

    // KHÁCH HÀNG TẠO YÊU CẦU ĐẶT CHỖ
    createBooking: async (req, res) => {
        // LẤY ID ĐƠN ĐỂ DỦNG ĐƯỢC TRONG CACTH
        let bookingId = null;
        // LẤY USER ĐANG ĐĂNG NHẬP
        const userId = req.user?.userId;

        try {
            if (!isValidId(userId)) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập"
                });
            }

            // LẤY DỮ LIỆU FRONTEND GỬI
            const {
                businessId,
                serviceId,
                customerName,
                customerPhone,
                bookingDate,
                startTime,
                endTime,
                duration,
                numberOfPeople,
                requestedResourceQuantity,
                serviceOption,
                areaPreference,
                customerNote
            } = req.body;

            // KIỂM TRA CÁC THÔNG TIN BẮT BUỘC
            if (!businessId || !serviceId || !customerName?.trim() || !customerPhone?.trim() || !bookingDate) {
                return res.status(400).json({
                    success: false,
                    message: "Vui lòng nhập đầy đủ thông tin đặt chỗ"
                });
            }

            // CHUYỂN MÃ QUÁN VÀ DỊCH VỤ THÀNH SỐ
            const parsedBusinessId = Number(businessId);
            const parsedServiceId = Number(serviceId);

            if (
                !isValidId(parsedBusinessId) ||
                !isValidId(parsedServiceId)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Mã quán hoặc mã dịch vụ không hợp lệ"
                });
            }

            // KIỂM TRA SỐ NGƯỜI TRONG ĐƠN
            let parsedNumberOfPeople = null;

            if (numberOfPeople !== undefined && numberOfPeople !== null && numberOfPeople !== "") {
                parsedNumberOfPeople = Number(numberOfPeople);

                if (
                    !Number.isInteger(parsedNumberOfPeople) ||
                    parsedNumberOfPeople < 1
                ) {
                    return res.status(400).json({
                        success: false,
                        message: "Số lượng người không hợp lệ"
                    });
                }
            }

            // KIỂM TRA SỐ LƯỢNG TÀI NGUYÊN KHÁCH YÊU CẦU (BÀN, PHÒNG,...)
            let parsedResourceQuantity = 1;

            if (requestedResourceQuantity !== undefined && requestedResourceQuantity !== null && requestedResourceQuantity !== "") {
                parsedResourceQuantity = Number(requestedResourceQuantity);

                if (
                    !Number.isInteger(parsedResourceQuantity) ||
                    parsedResourceQuantity < 1
                ) {
                    return res.status(400).json({
                        success: false,
                        message: "Số lượng tài nguyên yêu cầu không hợp lệ"
                    });
                }
            }

            // KIỂM TRA THỜI LƯỢNG
            let parsedDuration = null;

            if (duration !== undefined &&  duration !== null && duration !== "") {
                parsedDuration = Number(duration);

                if (
                    !Number.isInteger(parsedDuration) ||
                    parsedDuration <= 0
                ) {
                    return res.status(400).json({
                        success: false,
                        message: "Thời lượng sử dụng không hợp lệ"
                    });
                }
            }

            // TẠO ĐƠN
            const booking = await bookingModel.createBooking({
                userId,
                businessId: parsedBusinessId,
                serviceId: parsedServiceId,
                customerName: customerName.trim(),
                customerPhone: customerPhone.trim(),
                bookingDate,
                startTime: startTime,
                endTime: endTime || null,
                duration: parsedDuration,
                numberOfPeople: parsedNumberOfPeople,
                requestedResourceQuantity: parsedResourceQuantity,
                serviceOption: serviceOption || null,
                areaPreference: areaPreference || null,
                customerNote: customerNote || null
            });

            // LẤY ID ĐƠN VỪA TẠO
            bookingId = booking.bookingId;

            // Tính tiền cọc
            const deposit = await bookingModel.calculateBookingDeposit(bookingId);

            // LẤY SỐ TIỀN CỌC TRẢ VỀ CHUYỂN THÀNH SỐ
            const depositAmount = Number(deposit.amount || 0);

            // KIỂM TRA TIỀN CỌC PHÀI LÀ SỐ HỮU HẠN
            if (!Number.isFinite(depositAmount) || depositAmount < 0) {
                throw new Error("Số tiền đặt cọc không hợp lệ");
            }

            // TRƯỜNG HỢP KHÔNG CẦN CỌC
            if (depositAmount === 0) {await bookingModel.markBookingPaid(bookingId);

                // Booking đã chuyển sang PENDING.
                // Thông báo cho chủ quán.
                await notifyBooking({
                    bookingId,
                    recipient: "BUSINESS",
                    title: "Có yêu cầu đặt chỗ mới",
                    message: info =>
                        `Khách hàng ${info.customerName} vừa gửi yêu cầu đặt dịch vụ ${info.serviceName}. Vui lòng kiểm tra và xác nhận.`,
                    notificationType: "NEW_BOOKING"
                });

                return res.status(201).json({
                    success: true,
                    requiresPayment: false,
                    message: "Tạo yêu cầu đặt chỗ thành công",
                    data: {
                        bookingId,
                        status: "PENDING",
                        deposit
                    }
                });
            }

            // TRƯỜNG HỢP CẦN THANH TOÁN TIỀN CỌC
            // Chỉ thông báo sau khi PayPal Capture thành công.
            return res.status(201).json({
                success: true,
                requiresPayment: true,
                message: "Tạo yêu cầu thành công. Vui lòng thanh toán tiền cọc",
                data: {
                    bookingId,
                    status: "PENDING_PAYMENT",
                    deposit,
                    amount: depositAmount
                }
            });

        } catch (error) {
            console.error("createBooking:", error);

            // Nếu đã tạo booking nhưng tính tiền cọc thất bại,
            // hủy booking chưa thanh toán.
            if (bookingId) {
                try {
                    await bookingModel.cancelBooking(
                        bookingId,
                        userId
                    );
                } catch (cancelError) {
                    console.error(
                        "Hủy booking khi tạo thất bại:",
                        cancelError
                    );
                }
            }

            return res.status(400).json({
                success: false,
                message:
                    error.message ||
                    "Không thể tạo yêu cầu đặt chỗ"
            });
        }
    },


    // KHÁCH HÀNG XEM DANH SÁCH BOOKING CỦA MÌNH
    getMyBookings: async (req, res) => {
        try {
            const userId = req.user?.userId;

            if (!isValidId(userId)) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập"
                });
            }

            const data = await bookingModel.getBookingsByUserId(userId);

            return res.status(200).json({
                success: true,
                message: "Lấy danh sách đặt chỗ thành công",
                data
            });

        } catch (error) {
            console.error("getMyBookings:", error);

            return res.status(500).json({
                success: false,
                message: "Không thể lấy danh sách đặt chỗ"
            });
        }
    },


    // KHÁCH HÀNG XEM CHI TIẾT BOOKING
    getMyBookingDetail: async (req, res) => {
        try {
            const userId = req.user?.userId;
            const bookingId = Number(req.params.bookingId);

            if (!isValidId(userId)) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập"
                });
            }

            if (!isValidId(bookingId)) {
                return res.status(400).json({
                    success: false,
                    message: "Mã đặt chỗ không hợp lệ"
                });
            }

            const data = await bookingModel.getBookingByUser(
                bookingId,
                userId
            );

            if (!data) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy yêu cầu đặt chỗ"
                });
            }

            return res.status(200).json({
                success: true,
                message: "Lấy thông tin đặt chỗ thành công",
                data
            });

        } catch (error) {
            console.error("getMyBookingDetail:", error);

            return res.status(500).json({
                success: false,
                message: "Không thể lấy thông tin đặt chỗ"
            });
        }
    },


    //QUÁN XEM DANH SÁCH BOOKING
    getBookingsByBusiness: async (req, res) => {
        try {
            const businessId = Number(req.params.businessId);
            const { status } = req.query;

            if (!isValidId(businessId)) {
                return res.status(400).json({
                    success: false,
                    message: "Mã quán không hợp lệ"
                });
            }

            // DANH SÁCH CÁC TRẠNG THÁI CỦA ĐƠN
            const validStatuses = [
                "PENDING",
                "CONFIRMED",
                "REJECTED",
                "CANCELLED",
                "COMPLETED"
            ];

            let parsedStatus;
            if (status) {
                parsedStatus = String(status).toUpperCase();
            } else {
                parsedStatus = null;
            }

            if (
                parsedStatus &&
                !validStatuses.includes(parsedStatus)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Trạng thái đặt chỗ không hợp lệ"
                });
            }

            // LẤY DANH SÁCH ĐƠN CỦA QUÁN.
            const data = await bookingModel.getBookingsByBusinessId(
                businessId,
                parsedStatus
            );

            return res.status(200).json({
                success: true,
                message: "Lấy danh sách đặt chỗ của quán thành công",
                data
            });

        } catch (error) {
            console.error("getBookingsByBusiness:", error);

            return res.status(500).json({
                success: false,
                message: "Không thể lấy danh sách đặt chỗ của quán"
            });
        }
    },


    //  QUÁN XEM CHI TIẾT BOOKING

    getBusinessBookingDetail: async (req, res) => {
        try {
            const businessId = Number(req.params.businessId);
            const bookingId = Number(req.params.bookingId);

            if (!isValidId(businessId) || !isValidId(bookingId)) {
                return res.status(400).json({
                    success: false,
                    message: "Mã quán hoặc mã đặt chỗ không hợp lệ"
                });
            }

            // LẤY THÔNG TIN CHI TIẾT ĐƠN.
            const data = await bookingModel.getBookingByBusiness(
                bookingId,
                businessId
            );

            if (!data) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy yêu cầu đặt chỗ"
                });
            }

            return res.status(200).json({
                success: true,
                message: "Lấy chi tiết đặt chỗ thành công",
                data
            });

        } catch (error) {
            console.error("getBusinessBookingDetail:", error);

            return res.status(500).json({
                success: false,
                message: "Không thể lấy chi tiết đặt chỗ"
            });
        }
    },

    // QUÁN XÁC NHẬN BOOKING
    confirmBooking: async (req, res) => {
        try {

            // LẤY ID NGƯỜI THỰC HIỆN NHẬN
            const handledBy = req.user?.userId;
            const businessId = Number(req.params.businessId);
            const bookingId = Number(req.params.bookingId);

            // DANH SÁCH TÀI NGUYÊN QUÁN PHÂN BỔ
            const { resourceIds } = req.body;

            if (!isValidId(handledBy)) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập"
                });
            }

            if (!isValidId(businessId) || !isValidId(bookingId)) {
                return res.status(400).json({
                    success: false,
                    message: "Mã quán hoặc mã đặt chỗ không hợp lệ"
                });
            }

            let parsedResourceIds;

            if (resourceIds !== null && resourceIds !== undefined) {
                parsedResourceIds = resourceIds;
            } else {
                parsedResourceIds = [];
            }

            if (!Array.isArray(parsedResourceIds)) {
                return res.status(400).json({
                    success: false,
                    message: "Danh sách tài nguyên phải là một mảng"
                });
            }
            
            // CHUYỂN ID TÀI NGUYÊN THÀNH SỐ
            const resourceIdList = parsedResourceIds.map(Number);

            if (resourceIdList.some(id => !isValidId(id))) {
                return res.status(400).json({
                    success: false,
                    message: "Có mã tài nguyên không hợp lệ"
                });
            }

            // KHÔNG CHO PHÉP TRÙNG TÀI NGUYÊN THÔNG QUA ĐỐI TƯỢNG SET
            const uniqueResourceIds = [...new Set(resourceIdList)];

            if ( uniqueResourceIds.length !== resourceIdList.length) {
                return res.status(400).json({
                    success: false,
                    message: "Không được chọn trùng tài nguyên"
                });
            }

            // XÁC NHẬN ĐƠN
            const data = await bookingModel.confirmBooking({
                bookingId,
                businessId,
                resourceIds: uniqueResourceIds,
                handledBy
            });

            // Xác nhận thành công thì thông báo khách.
            await notifyBooking({
                bookingId,
                recipient: "CUSTOMER",
                title: "Yêu cầu đặt chỗ đã được xác nhận",
                message: info =>
                    `Quán ${info.businessName} đã xác nhận yêu cầu đặt dịch vụ ${info.serviceName} của bạn.`,
                notificationType: "BOOKING_CONFIRMED"
            });

            return res.status(200).json({
                success: true,
                message: "Xác nhận đặt chỗ và phân bổ tài nguyên thành công",
                data
            });

        } catch (error) {
            console.error("confirmBooking:", error);

            return res.status(400).json({
                success: false,
                message:
                    error.message ||
                    "Không thể xác nhận đặt chỗ"
            });
        }
    },


    // QUÁN TỪ CHỐI BOOKING VÀ HOÀN TIỀN
    rejectBooking: async (req, res) => {
        try {
            const handledBy = req.user?.userId;
            const businessId = Number(req.params.businessId);
            const bookingId = Number(req.params.bookingId);

            // LÝ DO TỪ CHỐI
            const { rejectionReason } = req.body;

            if (!isValidId(handledBy)) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập"
                });
            }

            if (!isValidId(businessId) || !isValidId(bookingId)) {
                return res.status(400).json({
                    success: false,
                    message: "Mã quán hoặc mã đặt chỗ không hợp lệ"
                });
            }

            if ( rejectionReason !== undefined && rejectionReason !== null && typeof rejectionReason !== "string") {
                return res.status(400).json({
                    success: false,
                    message: "Lý do từ chối không hợp lệ"
                });
            }

            // CHUYỂN TRẠNG THÁI THÀNH REJECTED.
            await bookingModel.rejectBooking({
                bookingId,
                businessId,
                handledBy,
                rejectionReason:
                    rejectionReason?.trim() || null
            });

            // THÔNG BÁO CHO KHÁCH
            await notifyBooking({
                bookingId,
                recipient: "CUSTOMER",
                title: "Yêu cầu đặt chỗ bị từ chối",
                message: info =>
                    `Quán ${info.businessName} đã từ chối yêu cầu đặt dịch vụ ${info.serviceName} của bạn.`,
                notificationType: "BOOKING_REJECTED"
            });

            // THỰC HIỆN HOÀN TIỀN
            try {
                const refund = await refundModel.refundBooking({
                    bookingId,
                    trigger: "BUSINESS_REJECT",
                    requestedBy: handledBy
                });

                // Chỉ thông báo hoàn tiền thành công
                // khi PayPal trả về COMPLETED.
                if (refund.refundStatus === "COMPLETED") {
                    await notifyBooking({
                        bookingId,
                        recipient: "CUSTOMER",
                        title: "Hoàn tiền đặt chỗ thành công",
                        message: info =>
                            `Tiền cọc của yêu cầu đặt dịch vụ ${info.serviceName} tại ${info.businessName} đã được hoàn thành công.`,
                        notificationType: "BOOKING_REFUNDED"
                    });
                }

                return res.status(200).json({
                    success: true,
                    message: "Đã từ chối yêu cầu và xử lý hoàn tiền cọc",
                    data: {
                        bookingId,
                        refund
                    }
                });

            } catch (refundError) {
                console.error(
                    "Hoàn tiền khi quán từ chối:",
                    refundError
                );

                return res.status(200).json({
                    success: true,
                    message:
                        "Đã từ chối yêu cầu. Việc hoàn tiền cọc chưa hoàn tất và cần được xử lý tiếp.",
                    data: {
                        bookingId,
                        refundCompleted: false,
                        refundInfo: refundError.refundInfo || null,
                        refundError: refundError.message
                    }
                });
            }

        } catch (error) {
            console.error("rejectBooking:", error);

            return res.status(400).json({
                success: false,
                message:
                    error.message ||
                    "Không thể từ chối đặt chỗ"
            });
        }
    },

    
    // KHÁCH HÀNG HỦY BOOKING
    cancelBooking: async (req, res) => {
        try {
            const userId = req.user?.userId;
            const bookingId = Number(req.params.bookingId);

            if (!isValidId(userId)) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập"
                });
            }

            if (!isValidId(bookingId)) {
                return res.status(400).json({
                    success: false,
                    message: "Mã đặt chỗ không hợp lệ"
                });
            }

            // Kiểm tra booking có thuộc khách hàng không.
            const booking = await bookingModel.getBookingByUser(
                bookingId,
                userId
            );

            if (!booking) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy yêu cầu đặt chỗ"
                });
            }

            // LẤY TRẠNG THÁI HIỆN TẠI
            const currentStatus = String(booking.status).toUpperCase();

            // Booking chưa thanh toán.
            if (currentStatus === "PENDING_PAYMENT") {
                await bookingModel.cancelBooking(
                    bookingId,
                    userId
                );

                return res.status(200).json({
                    success: true,
                    message: "Hủy đặt chỗ chưa thanh toán thành công",
                    data: {
                        bookingId,
                        refundRequired: false
                    }
                });
            }

            // Booking đã thanh toán hoặc đã được quán xác nhận.
            if (currentStatus === "PENDING" ||  currentStatus === "CONFIRMED") {
                try {
                    const refund = await refundModel.refundBooking({
                        bookingId,
                        trigger: "CUSTOMER_CANCEL",
                        userId,
                        requestedBy: userId
                    });

                    // Booking đã được cập nhật CANCELLED
                    await notifyBooking({
                        bookingId,
                        recipient: "BUSINESS",
                        title: "Khách hàng đã hủy đặt chỗ",
                        message: info =>
                            `Khách hàng ${info.customerName} đã hủy yêu cầu đặt dịch vụ ${info.serviceName}.`,
                        notificationType: "BOOKING_CANCELLED"
                    });

                    if (refund.refundStatus === "COMPLETED") {
                        await notifyBooking({
                            bookingId,
                            recipient: "CUSTOMER",
                            title: "Hoàn tiền đặt chỗ thành công",
                            message: info =>
                                `Tiền cọc của yêu cầu đặt dịch vụ ${info.serviceName} tại ${info.businessName} đã được hoàn thành công.`,
                            notificationType: "BOOKING_REFUNDED"
                        });
                    }

                    return res.status(200).json({
                        success: true,
                        message: "Đã tiếp nhận yêu cầu hủy và xử lý hoàn tiền cọc",
                        data: {
                            bookingId,
                            refund
                        }
                    });

                } catch (refundError) {
                   
                    if (refundError.refundInfo) {
                        await notifyBooking({
                            bookingId,
                            recipient: "BUSINESS",
                            title: "Khách hàng đã hủy đặt chỗ",
                            message: info =>
                                `Khách hàng ${info.customerName} đã hủy yêu cầu đặt dịch vụ ${info.serviceName}.`,
                            notificationType: "BOOKING_CANCELLED"
                        });
                    }

                    throw refundError;
                }
            }

            return res.status(400).json({
                success: false,
                message: "Booking ở trạng thái hiện tại không thể hủy"
            });

        } catch (error) {
            console.error("cancelBooking:", error);

            return res.status(error.statusCode || 400).json({
                success: false,
                message:
                    error.message ||
                    "Không thể hủy đặt chỗ",
                refundInfo: error.refundInfo || null
            });
        }
    },


    // LẤY DANH SÁCH TÀI NGUYÊN VÀ TRẠNG THÁI
    getResourcesByBooking: async (req, res) => {
        try {
            const businessId = Number(req.params.businessId);
            const bookingId = Number(req.params.bookingId);

            if (!isValidId(businessId) ||  !isValidId(bookingId)) {
                return res.status(400).json({
                    success: false,
                    message: "Mã quán hoặc mã đặt chỗ không hợp lệ"
                });
            }

            // LẤY DANH SÁCH TÀI NGUYÊN
            const resources = await bookingModel.getResourcesByBooking(
                    businessId,
                    bookingId
                );

            return res.status(200).json({
                success: true,
                message: "Lấy danh sách tài nguyên thành công",
                data: resources
            });

        } catch (error) {
            console.error("getResourcesByBooking:", error);

            return res.status(400).json({
                success: false,
                message:
                    error.message ||
                    "Không thể lấy danh sách tài nguyên"
            });
        }
    },


    // TÍNH TIỀN CỌC BOOKING
    calculateBookingDeposit: async (req, res) => {
        try {
            const userId = req.user?.userId;
            const bookingId = Number(req.params.bookingId);

            if (!isValidId(userId)) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập"
                });
            }

            if (!isValidId(bookingId)) {
                return res.status(400).json({
                    success: false,
                    message: "Mã đặt chỗ không hợp lệ"
                });
            }

            // Kiểm tra booking thuộc khách hàng đăng nhập.
            const booking = await bookingModel.getBookingByUser(
                bookingId,
                userId
            );

            if (!booking) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy yêu cầu đặt chỗ"
                });
            }


            // TÍNH TIỀN CỌC
            const deposit = await bookingModel.calculateBookingDeposit(bookingId);

            return res.status(200).json({
                success: true,
                message: "Tính tiền cọc thành công",
                data: deposit
            });

        } catch (error) {
            console.error("calculateBookingDeposit:", error);

            return res.status(400).json({
                success: false,
                message:
                    error.message ||
                    "Không thể tính tiền cọc"
            });
        }
    }

};

module.exports = bookingController;
