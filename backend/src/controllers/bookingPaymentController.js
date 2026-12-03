
const axios = require("axios");

const bookingPaymentModel = require("../models/bookingPaymentModel");
const paypal = require("../configs/paypal");

// =====================================================
// HÀM HỖ TRỢ
// =====================================================

// Kiểm tra ID hợp lệ
const isValidId = (id) => {
    return (
        id !== undefined &&
        id !== null &&
        Number.isInteger(Number(id)) &&
        Number(id) > 0
    );
};

// Lấy thông báo lỗi
const getErrorMessage = (error) => {
    return (
        error.response?.data?.message ||
        error.message ||
        "Đã xảy ra lỗi"
    );
};

// Gửi yêu cầu đến PayPal
const paypalRequest = async (method, url, data = null, headers = {}) => {
    if (!paypal.BASE_URL) {
        throw new Error("Thiếu PAYPAL_BASE_URL trong file .env");
    }

    const accessToken = await paypal.getAccessToken();

    return axios({
        method,
        url: `${paypal.BASE_URL}${url}`,
        data,
        headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
            ...headers
        },
        timeout: 30000
    });
};

// =====================================================
// BOOKING PAYMENT CONTROLLER
// =====================================================

const bookingPaymentController = {

    // =====================================================
    // 1. TẠO PAYPAL ORDER THANH TOÁN TIỀN CỌC
    // =====================================================
    createPayment: async (req, res) => {
        try {
            const userId = req.user.userId;
            const { bookingId } = req.body;

            if (!isValidId(bookingId)) {
                return res.status(400).json({
                    success: false,
                    message: "Booking ID không hợp lệ"
                });
            }

            // Tạo hoặc lấy lại giao dịch thanh toán
            const payment = await bookingPaymentModel.createPaymentAttempt(
                Number(bookingId),
                userId
            );

            if (!payment) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy giao dịch thanh toán"
                });
            }

            // Nếu đã có PayPal Order thì kiểm tra và sử dụng lại
            if (payment.paypalOrderId) {
                const response = await paypalRequest(
                    "GET",
                    `/v2/checkout/orders/${payment.paypalOrderId}`
                );

                const paypalOrder = response.data;

                // Nếu PayPal đã hoàn tất thì không tạo giao dịch mới
                if (paypalOrder.status === "COMPLETED") {
                    return res.status(200).json({
                        success: true,
                        message: "PayPal đã hoàn tất giao dịch. Cần xác nhận kết quả thanh toán.",
                        data: {
                            paymentId: payment.paymentId,
                            bookingId: Number(bookingId),
                            paypalOrderId: payment.paypalOrderId,
                            paymentStatus: payment.paymentStatus,
                            shouldCapture: true,
                            approveUrl: null
                        }
                    });
                }

                const approveLink = paypalOrder.links?.find(
                    item => item.rel === "approve"
                );

                // Đã duyệt trên PayPal, frontend có thể gọi API Capture
                if (paypalOrder.status === "APPROVED") {
                    return res.status(200).json({
                        success: true,
                        message: "PayPal Order đã được chấp thuận",
                        data: {
                            paymentId: payment.paymentId,
                            bookingId: Number(bookingId),
                            paypalOrderId: payment.paypalOrderId,
                            amount: payment.amount,
                            currency: payment.currency,
                            paymentStatus: payment.paymentStatus,
                            shouldCapture: true,
                            approveUrl: null
                        }
                    });
                }

                // Chưa duyệt, trả về đường dẫn thanh toán
                if (approveLink) {
                    return res.status(200).json({
                        success: true,
                        message: "Đã tìm thấy giao dịch thanh toán",
                        data: {
                            paymentId: payment.paymentId,
                            bookingId: Number(bookingId),
                            paypalOrderId: payment.paypalOrderId,
                            amount: payment.amount,
                            currency: payment.currency,
                            originalAmount: payment.originalAmount,
                            originalCurrency: payment.originalCurrency,
                            paymentStatus: payment.paymentStatus,
                            approveUrl: approveLink.href
                        }
                    });
                }

                return res.status(409).json({
                    success: false,
                    message: "PayPal Order hiện không thể tiếp tục thanh toán. Cần kiểm tra giao dịch."
                });
            }

            // Chỉ tạo PayPal Order khi giao dịch đang CREATED
            if (payment.paymentStatus !== "CREATED") {
                return res.status(409).json({
                    success: false,
                    message: "Giao dịch không thể tạo PayPal Order"
                });
            }

            if (!payment.requestId) {
                throw new Error("Giao dịch chưa có requestId");
            }

            const clientUrl = process.env.CLIENT_URL;

            if (!clientUrl) {
                throw new Error("Chưa cấu hình CLIENT_URL");
            }

            // Tạo PayPal Order
            const response = await paypalRequest(
                "POST",
                "/v2/checkout/orders",
                {
                    intent: "CAPTURE",

                    purchase_units: [
                        {
                            reference_id: String(payment.paymentId),

                            custom_id:
                                `BOOKING_${bookingId}_PAYMENT_${payment.paymentId}`,

                            description: `Tien coc booking #${bookingId}`,

                            // Tài khoản PayPal nhận tiền
                            payee: {
                                merchant_id: paypal.PARTNER_MERCHANT_ID
                            },

                            amount: {
                                currency_code: payment.currency,
                                value: Number(payment.amount).toFixed(2)
                            }
                        }
                    ],

                    application_context: {
                        brand_name: "Website Dat Dich Vu",
                        user_action: "PAY_NOW",

                        return_url:
                            `${clientUrl}/booking/payment/success?paymentId=${payment.paymentId}`,

                        cancel_url:
                            `${clientUrl}/booking/payment/cancel?paymentId=${payment.paymentId}`
                    }
                },
                {
                    "PayPal-Request-Id": payment.requestId,
                    Prefer: "return=representation"
                }
            );

            const paypalOrderId = response.data.id;

            if (!paypalOrderId) {
                throw new Error("PayPal không trả về Order ID");
            }

            // Lưu PayPal Order ID
            await bookingPaymentModel.updatePaypalOrder(
                payment.paymentId,
                paypalOrderId
            );

            const approveLink = response.data.links?.find(
                item => item.rel === "approve"
            );

            if (!approveLink) {
                throw new Error("PayPal không trả về đường dẫn thanh toán");
            }

            return res.status(200).json({
                success: true,
                message: "Tạo thanh toán PayPal thành công",
                data: {
                    paymentId: payment.paymentId,
                    bookingId: Number(bookingId),
                    paypalOrderId,
                    amount: payment.amount,
                    currency: payment.currency,
                    originalAmount: payment.originalAmount,
                    originalCurrency: payment.originalCurrency,
                    paymentStatus: "CREATED",
                    approveUrl: approveLink.href
                }
            });

        } catch (error) {
            console.error(
                "createBookingPayment:",
                error.response?.data || error.message
            );

            return res.status(500).json({
                success: false,
                message: "Không thể tạo thanh toán PayPal",
                error: getErrorMessage(error)
            });
        }
    },

    // =====================================================
    // 2. CAPTURE PAYPAL ORDER
    // =====================================================
    capturePayment: async (req, res) => {
        try {
            const userId = req.user.userId;
            const { paymentId } = req.body;

            if (!isValidId(paymentId)) {
                return res.status(400).json({
                    success: false,
                    message: "Payment ID không hợp lệ"
                });
            }

            // Kiểm tra giao dịch thuộc khách hàng
            const payment = await bookingPaymentModel.getPaymentById(
                Number(paymentId),
                userId
            );

            if (!payment) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy giao dịch thanh toán"
                });
            }

            // Đã thanh toán thì không xử lý lại
            if (payment.paymentStatus === "PAID") {
                return res.status(200).json({
                    success: true,
                    message: "Booking đã thanh toán thành công",
                    data: {
                        paymentId: payment.paymentId,
                        bookingId: payment.bookingId,
                        paymentStatus: "PAID"
                    }
                });
            }

            if (!payment.paypalOrderId) {
                return res.status(400).json({
                    success: false,
                    message: "Giao dịch chưa có PayPal Order ID"
                });
            }

            // Đánh dấu đang Capture và lấy mã yêu cầu
            const captureInfo = await bookingPaymentModel.markCapturing(
                Number(paymentId)
            );

            if (captureInfo.alreadyPaid) {
                return res.status(200).json({
                    success: true,
                    message: "Booking đã thanh toán thành công",
                    data: {
                        paymentId: Number(paymentId),
                        paymentStatus: "PAID"
                    }
                });
            }

            if (
                !captureInfo.paypalOrderId ||
                !captureInfo.captureRequestId
            ) {
                throw new Error("Thiếu thông tin PayPal Capture");
            }

            /*
             * Kiểm tra trạng thái PayPal Order trước.
             * Nếu PayPal đã Capture thành công nhưng lần trước
             * bị mất kết nối, có thể lấy lại kết quả ở đây.
             */
            const orderResponse = await paypalRequest(
                "GET",
                `/v2/checkout/orders/${captureInfo.paypalOrderId}`
            );

            let paypalOrder = orderResponse.data;

            // Nếu chưa được khách hàng chấp thuận
            if (paypalOrder.status === "CREATED") {
                await bookingPaymentModel.updatePaymentStatus(
                    Number(paymentId),
                    "CREATED"
                );

                return res.status(409).json({
                    success: false,
                    message: "Khách hàng chưa chấp thuận thanh toán trên PayPal"
                });
            }

            // Nếu PayPal chưa hoàn tất, thực hiện Capture
            if (paypalOrder.status === "APPROVED") {
                try {
                    const captureResponse = await paypalRequest(
                        "POST",
                        `/v2/checkout/orders/${captureInfo.paypalOrderId}/capture`,
                        {},
                        {
                            "PayPal-Request-Id": captureInfo.captureRequestId,
                            Prefer: "return=representation"
                        }
                    );

                    paypalOrder = captureResponse.data;

                } catch (error) {
                    // Không kết luận thất bại khi chưa rõ kết quả
                    await bookingPaymentModel.updatePaymentStatus(
                        Number(paymentId),
                        "CAPTURE_UNKNOWN"
                    );

                    console.error(
                        "PayPal Capture error:",
                        error.response?.data || error.message
                    );

                    return res.status(202).json({
                        success: false,
                        pending: true,
                        message: "Chưa xác định được kết quả thanh toán. Hệ thống cần kiểm tra lại giao dịch."
                    });
                }
            }

            // PayPal phải xác nhận hoàn tất
            if (paypalOrder.status !== "COMPLETED") {
                await bookingPaymentModel.updatePaymentStatus(
                    Number(paymentId),
                    "CAPTURE_UNKNOWN"
                );

                return res.status(202).json({
                    success: false,
                    pending: true,
                    message: "PayPal chưa xác nhận hoàn tất thanh toán"
                });
            }

            // Lấy Purchase Unit tương ứng với Payment
            const purchaseUnits = paypalOrder.purchase_units || [];

            const expectedCustomId =
                `BOOKING_${payment.bookingId}_PAYMENT_${payment.paymentId}`;

            const purchaseUnit = purchaseUnits.find(
                item => item.custom_id === expectedCustomId
            );

            if (!purchaseUnit) {
                await bookingPaymentModel.updatePaymentStatus(
                    Number(paymentId),
                    "CAPTURE_UNKNOWN"
                );

                return res.status(409).json({
                    success: false,
                    message: "Thông tin Booking không khớp với PayPal Order"
                });
            }

            // Lấy Capture đã hoàn tất
            const captures = purchaseUnit.payments?.captures || [];

            const completedCapture = captures.find(
                item => item.status === "COMPLETED"
            );

            if (!completedCapture || !completedCapture.id) {
                await bookingPaymentModel.updatePaymentStatus(
                    Number(paymentId),
                    "CAPTURE_UNKNOWN"
                );

                return res.status(202).json({
                    success: false,
                    pending: true,
                    message: "Không tìm thấy giao dịch Capture hoàn tất"
                });
            }

            // Kiểm tra số tiền và loại tiền
            const paypalAmount = completedCapture.amount?.value;
            const paypalCurrency = completedCapture.amount?.currency_code;

            const expectedAmount = Number(payment.amount).toFixed(2);

            if (
                Number(paypalAmount).toFixed(2) !== expectedAmount ||
                paypalCurrency !== payment.currency
            ) {
                await bookingPaymentModel.updatePaymentStatus(
                    Number(paymentId),
                    "CAPTURE_UNKNOWN"
                );

                console.error("PayPal amount mismatch:", {
                    paymentId,
                    expectedAmount,
                    expectedCurrency: payment.currency,
                    paypalAmount,
                    paypalCurrency
                });

                return res.status(409).json({
                    success: false,
                    message: "Số tiền hoặc loại tiền PayPal không khớp. Cần kiểm tra giao dịch."
                });
            }

            // Cập nhật Payment và Booking trong Model
            await bookingPaymentModel.completePayment({
                paymentId: Number(paymentId),
                captureId: completedCapture.id
            });

            return res.status(200).json({
                success: true,
                message: "Thanh toán tiền cọc thành công",
                data: {
                    paymentId: Number(paymentId),
                    bookingId: payment.bookingId,
                    captureId: completedCapture.id,
                    amount: expectedAmount,
                    currency: payment.currency,
                    paymentStatus: "PAID",
                    bookingStatus: "pending"
                }
            });

        } catch (error) {
            console.error(
                "captureBookingPayment:",
                error.response?.data || error.message
            );

            return res.status(500).json({
                success: false,
                message: "Không thể xác nhận thanh toán",
                error: getErrorMessage(error)
            });
        }
    },

    // =====================================================
    // 3. KHÁCH HÀNG XEM TRẠNG THÁI THANH TOÁN
    // =====================================================
    getPayment: async (req, res) => {
        try {
            const userId = req.user.userId;
            const { paymentId } = req.params;

            if (!isValidId(paymentId)) {
                return res.status(400).json({
                    success: false,
                    message: "Payment ID không hợp lệ"
                });
            }

            const payment = await bookingPaymentModel.getPaymentById(
                Number(paymentId),
                userId
            );

            if (!payment) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy giao dịch"
                });
            }

            return res.status(200).json({
                success: true,
                data: {
                    paymentId: payment.paymentId,
                    bookingId: payment.bookingId,
                    paypalOrderId: payment.paypalOrderId,
                    amount: payment.amount,
                    currency: payment.currency,
                    originalAmount: payment.originalAmount,
                    originalCurrency: payment.originalCurrency,
                    paymentStatus: payment.paymentStatus
                }
            });

        } catch (error) {
            console.error(
                "getBookingPayment:",
                error.response?.data || error.message
            );

            return res.status(500).json({
                success: false,
                message: "Không thể lấy thông tin thanh toán"
            });
        }
    },

    // =====================================================
    // 4. LỊCH SỬ THANH TOÁN CỦA BOOKING
    // =====================================================
    getPaymentsByBooking: async (req, res) => {
        try {
            const userId = req.user.userId;
            const { bookingId } = req.params;

            if (!isValidId(bookingId)) {
                return res.status(400).json({
                    success: false,
                    message: "Booking ID không hợp lệ"
                });
            }

            const payments = await bookingPaymentModel.getPaymentsByBooking(
                Number(bookingId),
                userId
            );

            return res.status(200).json({
                success: true,
                data: payments
            });

        } catch (error) {
            console.error(
                "getBookingPayments:",
                error.response?.data || error.message
            );

            return res.status(500).json({
                success: false,
                message: "Không thể lấy lịch sử thanh toán"
            });
        }
    }
};

module.exports = bookingPaymentController;
