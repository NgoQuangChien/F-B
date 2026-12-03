
const axios = require("axios");

const paypal = require("../configs/paypal");
const paymentModel = require("../models/paymentModel");

// ==========================================
// CÁC HÀM HỖ TRỢ
// ==========================================

// Lấy Access Token của tài khoản PayPal nền tảng
const getPaypalAccessToken = async () => {
    if (!paypal.BASE_URL) {
        throw new Error("Chưa cấu hình PAYPAL_BASE_URL");
    }

    return await paypal.getAccessToken();
};

// Tạo header gọi PayPal
const getPaypalHeaders = (accessToken, requestId = null) => {
    const headers = {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        Prefer: "return=representation"
    };

    if (requestId) {
        headers["PayPal-Request-Id"] = requestId;
    }

    return headers;
};

// Kiểm tra ID
const isValidId = (id) => {
    const number = Number(id);
    return Number.isInteger(number) && number > 0;
};

// Lấy đường dẫn xác nhận thanh toán
const getApproveLink = (paypalOrder) => {
    return paypalOrder.links?.find(
        link =>
            link.rel === "approve" ||
            link.rel === "payer-action"
    )?.href;
};

// Tìm Purchase Unit của đơn hàng
// Tìm Purchase Unit tương ứng với giao dịch trong database.
const getPurchaseUnit = (paypalOrder, payment) => {
    const purchaseUnits = paypalOrder?.purchase_units;

    if (
        !Array.isArray(purchaseUnits) ||
        purchaseUnits.length === 0 ||
        !payment
    ) {
        return null;
    }

    const expectedIds = [
        payment.orderId,
        payment.orderCode
    ]
        .filter(value => value !== null && value !== undefined)
        .map(String);

    // Tìm Purchase Unit có mã định danh trùng với đơn hàng.
    return purchaseUnits.find(item => {
        const identifiers = [
            item.reference_id,
            item.custom_id,
            item.invoice_id
        ]
            .filter(value => value !== null && value !== undefined)
            .map(String);

        return identifiers.some(id => expectedIds.includes(id));
    }) || null;
};


// Kiểm tra PayPal Order và Capture trước khi cập nhật thanh toán vào database.
const validatePaypalCapture = (paypalOrder, payment, capture) => {
    if (!paypalOrder || !payment || !capture) {
        return {
            valid: false,
            message: "Không tìm thấy thông tin Capture"
        };
    }

    // Đảm bảo PayPal Order đang được kiểm tra đúng với giao dịch.
    if (String(paypalOrder.id) !== String(payment.paypalOrderId)) {
        return {
            valid: false,
            message: "PayPal Order ID không khớp"
        };
    }

    // Chỉ chấp nhận PayPal Order đã hoàn tất Capture.
    if (paypalOrder.status !== "COMPLETED") {
        return {
            valid: false,
            message: "PayPal Order chưa hoàn tất"
        };
    }

    // Capture phải có trạng thái COMPLETED.
    if (capture.status !== "COMPLETED") {
        return {
            valid: false,
            message: "PayPal chưa xác nhận thanh toán thành công"
        };
    }

    // Kiểm tra số tiền thực tế PayPal đã Capture.
    if (
        capture.amount?.currency_code !== payment.currency ||
        Number(capture.amount?.value).toFixed(2) !==
            Number(payment.amount).toFixed(2)
    ) {
        return {
            valid: false,
            message: "Số tiền hoặc loại tiền thanh toán không khớp"
        };
    }

    // Tìm Purchase Unit tương ứng với đơn hàng.
    const purchaseUnit = getPurchaseUnit(paypalOrder, payment);

    if (!purchaseUnit) {
        return {
            valid: false,
            message: "Không tìm thấy Purchase Unit của đơn hàng"
        };
    }

    // Kiểm tra mã định danh trên Purchase Unit.
    const expectedIds = [
        String(payment.orderId),
        String(payment.orderCode)
    ].filter(Boolean);

    const identifiers = [
        purchaseUnit.reference_id,
        purchaseUnit.custom_id,
        purchaseUnit.invoice_id
    ]
        .filter(value => value !== null && value !== undefined)
        .map(String);

    // Nếu PayPal có trả mã định danh thì phải có ít nhất một mã khớp.
    if (
        identifiers.length > 0 &&
        !identifiers.some(id => expectedIds.includes(id))
    ) {
        return {
            valid: false,
            message: "Mã đơn hàng trên PayPal không khớp"
        };
    }

    return {
        valid: true,
        purchaseUnit
    };
};


// PAYMENT CONTROLLER
const paymentController = {

    // TẠO PAYPAL ORDER

    createPaypalOrder: async (req, res) => {
        let payment = null;

        try {
            const userId = req.user.userId;
            const orderId = Number(req.params.orderId);

            if (!isValidId(orderId)) {
                return res.status(400).json({
                    success: false,
                    message: "Order ID không hợp lệ"
                });
            }

            // Kiểm tra đơn hàng thuộc khách đang đăng nhập
            const order = await paymentModel.getOrderForPayment(
                orderId,
                userId
            );

            if (!order) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy đơn hàng"
                });
            }

            if (order.paymentStatus === "PAID") {
                return res.status(400).json({
                    success: false,
                    message: "Đơn hàng đã được thanh toán"
                });
            }

            if (order.orderStatus !== "PENDING_PAYMENT") {
                return res.status(400).json({
                    success: false,
                    message: "Đơn hàng không ở trạng thái chờ thanh toán"
                });
            }

            // Lấy lịch sử thanh toán
            const payments = await paymentModel.getPaymentsByOrder(
                orderId,
                userId
            );

            // Tìm giao dịch đang xử lý
            const activePayment = payments.find(
                item =>
                    [
                        "CREATED",
                        "APPROVED",
                        "CAPTURING",
                        "CAPTURE_UNKNOWN"
                    ].includes(item.paymentStatus)
            );

            if (activePayment) {
                payment = activePayment;

                // Không tạo PayPal Order mới khi chưa biết
                // giao dịch Capture cũ đã xử lý hay chưa.
                if (
                    payment.paymentStatus === "CAPTURING" ||
                    payment.paymentStatus === "CAPTURE_UNKNOWN"
                ) {
                    return res.status(409).json({
                        success: false,
                        message:
                            "Giao dịch trước chưa xác định được kết quả. Vui lòng đối soát trước khi tiếp tục",
                        paymentId: payment.paymentId,
                        action: "RECONCILE"
                    });
                }
            } else {
                // Chưa có giao dịch đang xử lý thì tạo lần thử mới
                payment = await paymentModel.createPaymentAttempt({
                    orderId,
                    userId
                });
            }

            const accessToken = await getPaypalAccessToken();

            // KIỂM TRA PAYPAL ORDER ĐÃ TỒN TẠI
            if (payment.paypalOrderId) {
                const existingResponse = await axios.get(
                    `${paypal.BASE_URL}/v2/checkout/orders/${payment.paypalOrderId}`,
                    {
                        headers: getPaypalHeaders(accessToken)
                    }
                );

                const existingPaypalOrder = existingResponse.data;

                if (
                    existingPaypalOrder.id !== payment.paypalOrderId
                ) {
                    return res.status(502).json({
                        success: false,
                        message: "PayPal Order ID không khớp"
                    });
                }

                // Kiểm tra thông tin đơn hàng trên PayPal
                if (!getPurchaseUnit(existingPaypalOrder, payment)) {
                    return res.status(400).json({
                        success: false,
                        message: "Thông tin đơn hàng trên PayPal không khớp"
                    });
                }

                // PayPal đã Capture, cần đối soát
                if (existingPaypalOrder.status === "COMPLETED") {
                    return res.status(409).json({
                        success: false,
                        message:
                            "PayPal đã hoàn tất giao dịch. Vui lòng đối soát",
                        paymentId: payment.paymentId,
                        action: "RECONCILE"
                    });
                }

                // Khách đã chấp thuận, cần Capture
                if (existingPaypalOrder.status === "APPROVED") {
                    return res.status(200).json({
                        success: true,
                        message:
                            "Khách đã chấp thuận thanh toán. Có thể thực hiện Capture",
                        data: {
                            paymentId: payment.paymentId,
                            paypalOrderId: payment.paypalOrderId,
                            paymentStatus: payment.paymentStatus,
                            action: "CAPTURE"
                        }
                    });
                }

                // PayPal Order đã bị hủy
                if (existingPaypalOrder.status === "VOIDED") {
                    await paymentModel.updatePaymentStatus(
                        payment.paymentId,
                        "CANCELLED"
                    );

                    return res.status(409).json({
                        success: false,
                        message:
                            "PayPal Order cũ đã bị hủy. Vui lòng tạo lại giao dịch",
                        action: "RETRY"
                    });
                }

                const approveLink = getApproveLink(existingPaypalOrder);

                if (!approveLink) {
                    return res.status(409).json({
                        success: false,
                        message:
                            "Không tìm thấy đường dẫn xác nhận thanh toán",
                        paymentId: payment.paymentId
                    });
                }

                return res.status(200).json({
                    success: true,
                    message: "Tiếp tục giao dịch PayPal hiện tại",
                    data: {
                        paymentId: payment.paymentId,
                        paypalOrderId: payment.paypalOrderId,
                        amount: payment.amount,
                        currency: payment.currency,
                        approveLink
                    }
                });
            }

            // TẠO PAYPAL ORDER MỚI
            const clientUrl = process.env.CLIENT_URL;

            if (!clientUrl) {
                throw new Error("Chưa cấu hình CLIENT_URL");
            }

            // Mô hình Direct Checkout:
            // - Client ID / Secret thuộc tài khoản Business nền tảng.
            // - Không chỉ định payee của quán.
            // - Không khai báo platform_fees.
            // - Không khai báo payment_instruction.
            // - Không sử dụng Auth Assertion của Partner.
            const orderPayload = {
                intent: "CAPTURE",

                purchase_units: [
                    {
                        reference_id: String(payment.orderId),

                        custom_id: String(payment.orderId),

                        invoice_id: String(payment.orderId),

                        amount: {
                            currency_code: payment.currency,
                            value: Number(payment.amount).toFixed(2)
                        }
                    }
                ],

                payment_source: {
                    paypal: {
                        experience_context: {
                            payment_method_preference:
                                "IMMEDIATE_PAYMENT_REQUIRED",

                            brand_name: "Food Entertainment",

                            landing_page: "LOGIN",

                            user_action: "PAY_NOW",

                            return_url:
                                `${clientUrl}/paypal/success?paymentId=${payment.paymentId}`,

                            cancel_url:
                                `${clientUrl}/paypal/cancel?paymentId=${payment.paymentId}`
                        }
                    }
                }
            };

            const response = await axios.post(
                `${paypal.BASE_URL}/v2/checkout/orders`,
                orderPayload,
                {
                    headers: getPaypalHeaders(
                        accessToken,
                        payment.requestId
                    )
                }
            );

            const paypalOrder = response.data;

            

            // Kiểm tra PayPal có trả về Order ID không.
            if (!paypalOrder?.id) {
                throw new Error("PayPal không trả về Order ID");
            }

            // Lưu PayPal Order ID ngay lập tức.
            // Không đợi kiểm tra Purchase Unit xong mới lưu.
            // Nhờ đó, nếu kiểm tra thất bại, lần sau vẫn truy vấn được Order cũ.
            await paymentModel.updatePaypalOrder(
                payment.paymentId,
                paypalOrder.id
            );

            // Ghi log thông tin giao dịch để tìm nguyên nhân nếu dữ liệu không khớp.
            console.log("[PAYPAL] PAYMENT INFO:", {
                paymentId: payment.paymentId,
                orderId: payment.orderId,
                orderCode: payment.orderCode,
                requestId: payment.requestId,
                paypalOrderId: paypalOrder.id
            });

            console.log(
                "[PAYPAL] PURCHASE UNITS:",
                JSON.stringify(paypalOrder.purchase_units, null, 2)
            );

            // Tìm Purchase Unit tương ứng với đơn hàng.
            const createdPurchaseUnit = getPurchaseUnit(
                paypalOrder,
                payment
            );

            if (!createdPurchaseUnit) {
                throw new Error(
                    "Không tìm thấy Purchase Unit tương ứng với đơn hàng"
                );
            }

            // Kiểm tra số tiền và loại tiền trên Purchase Unit.
            if (
                createdPurchaseUnit.amount?.currency_code !== payment.currency ||
                Number(createdPurchaseUnit.amount?.value).toFixed(2) !==
                    Number(payment.amount).toFixed(2)
            ) {
                throw new Error(
                    "Số tiền hoặc loại tiền trên Purchase Unit không khớp"
                );
            }

            // Lấy đường dẫn để khách chuyển sang PayPal xác nhận thanh toán.
            const approveLink = getApproveLink(paypalOrder);

            if (!approveLink) {
                throw new Error(
                    "PayPal không trả về đường dẫn xác nhận thanh toán"
                );
            }

            // Log thông tin Order sau khi đã kiểm tra thành công.
            console.log("[PAYPAL] ORDER CREATED:", {
                paypalOrderId: paypalOrder.id,
                paypalStatus: paypalOrder.status,
                orderId: payment.orderId,
                amount: payment.amount,
                currency: payment.currency,
                payeeMerchantId:
                    createdPurchaseUnit.payee?.merchant_id || null
            });

            return res.status(201).json({
                success: true,
                message: "Tạo giao dịch PayPal thành công",
                data: {
                    paymentId: payment.paymentId,
                    paypalOrderId: paypalOrder.id,
                    amount: payment.amount,
                    currency: payment.currency,
                    approveLink
                }
            });

        } catch (error) {
            console.error(
                "Create PayPal Order error:",
                error.response?.data || error.message
            );

            // Không tự động đánh dấu FAILED.
            // Có thể PayPal đã tạo Order nhưng server mất kết nối
            // trước khi nhận được phản hồi.

            return res.status(502).json({
                success: false,
                message:
                    "Không thể tạo hoặc tiếp tục giao dịch PayPal. Vui lòng thử lại sau",
                paymentId: payment?.paymentId || null
            });
        }
    },

    // ======================================
    // 2. CAPTURE PAYPAL ORDER
    // ======================================

    capturePaypalOrder: async (req, res) => {
        let paymentId = null;
        let captureRequestSent = false;

        try {
            const userId = req.user.userId;
            paymentId = Number(req.params.paymentId);

            if (!isValidId(paymentId)) {
                return res.status(400).json({
                    success: false,
                    message: "Payment ID không hợp lệ"
                });
            }

            // Kiểm tra giao dịch thuộc khách đang đăng nhập
            const payment = await paymentModel.getPaymentById(
                paymentId,
                userId
            );

            if (!payment) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy giao dịch"
                });
            }

            if (payment.paymentStatus === "PAID") {
                return res.status(200).json({
                    success: true,
                    message: "Giao dịch đã được thanh toán trước đó",
                    data: payment
                });
            }

            if (payment.orderStatus !== "PENDING_PAYMENT") {
                return res.status(400).json({
                    success: false,
                    message:
                        "Đơn hàng không còn ở trạng thái chờ thanh toán"
                });
            }

            if (!payment.paypalOrderId) {
                return res.status(400).json({
                    success: false,
                    message: "Giao dịch chưa có PayPal Order ID"
                });
            }

            // Đánh dấu đang Capture và lấy request ID cố định
            const captureInfo = await paymentModel.markCapturing(
                paymentId
            );

            if (captureInfo.paymentStatus === "PAID") {
                return res.status(200).json({
                    success: true,
                    message: "Giao dịch đã được thanh toán trước đó"
                });
            }

            const accessToken = await getPaypalAccessToken();

            // Đánh dấu đã bắt đầu gửi yêu cầu Capture
            captureRequestSent = true;

            const response = await axios.post(
                `${paypal.BASE_URL}/v2/checkout/orders/${payment.paypalOrderId}/capture`,
                {},
                {
                    headers: getPaypalHeaders(
                        accessToken,
                        captureInfo.captureRequestId
                    )
                }
            );

            const paypalOrder = response.data;

            const purchaseUnit = getPurchaseUnit(
                paypalOrder,
                payment
            );

            const capture = purchaseUnit?.payments?.captures?.find(
                item => item.status === "COMPLETED"
            );

            if (!capture) {
                await paymentModel.updatePaymentStatus(
                    paymentId,
                    "CAPTURE_UNKNOWN"
                );

                return res.status(409).json({
                    success: false,
                    message:
                        "PayPal chưa xác nhận Capture thành công. Vui lòng đối soát giao dịch",
                    paymentId,
                    paypalStatus: paypalOrder.status,
                    action: "RECONCILE"
                });
            }

            const validation = validatePaypalCapture(
                paypalOrder,
                payment,
                capture
            );

            if (!validation.valid) {
                await paymentModel.updatePaymentStatus(
                    paymentId,
                    "CAPTURE_UNKNOWN"
                );

                return res.status(409).json({
                    success: false,
                    message: validation.message,
                    paymentId,
                    action: "RECONCILE"
                });
            }

            // Chỉ cập nhật database khi Capture COMPLETED
            await paymentModel.completePayment({
                paymentId,
                captureId: capture.id
            });

            return res.status(200).json({
                success: true,
                message: "Thanh toán thành công",
                data: {
                    paymentId,
                    paypalOrderId: payment.paypalOrderId,
                    captureId: capture.id,
                    amount: capture.amount.value,
                    currency: capture.amount.currency_code,
                    paymentStatus: "PAID",
                    orderStatus: "PENDING_CONFIRMATION"
                }
            });

        } catch (error) {
            console.error(
                "Capture PayPal error:",
                error.response?.data || error.message
            );

            // Chỉ chuyển sang CAPTURE_UNKNOWN nếu đã gửi yêu cầu
            // Capture đến PayPal và không xác định được kết quả.
            if (paymentId && captureRequestSent) {
                await paymentModel.updatePaymentStatus(
                    paymentId,
                    "CAPTURE_UNKNOWN"
                ).catch(() => {});
            }

            return res.status(502).json({
                success: false,
                message: captureRequestSent
                    ? "Chưa xác định được kết quả thanh toán. Vui lòng đối soát trước khi thử lại"
                    : "Không thể chuẩn bị yêu cầu thanh toán. Vui lòng thử lại sau",
                paymentId
            });
        }
    },

    // ======================================
    // 3. XEM THÔNG TIN GIAO DỊCH
    // ======================================

    getPayment: async (req, res) => {
        try {
            const userId = req.user.userId;
            const paymentId = Number(req.params.paymentId);

            if (!isValidId(paymentId)) {
                return res.status(400).json({
                    success: false,
                    message: "Payment ID không hợp lệ"
                });
            }

            const payment = await paymentModel.getPaymentById(
                paymentId,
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
                data: payment
            });

        } catch (error) {
            console.error("Get payment error:", error.message);

            return res.status(500).json({
                success: false,
                message: "Không thể lấy thông tin giao dịch"
            });
        }
    },

    // ======================================
    // 4. LỊCH SỬ THANH TOÁN CỦA ĐƠN
    // ======================================

    getPaymentsByOrder: async (req, res) => {
        try {
            const userId = req.user.userId;
            const orderId = Number(req.params.orderId);

            if (!isValidId(orderId)) {
                return res.status(400).json({
                    success: false,
                    message: "Order ID không hợp lệ"
                });
            }

            const payments = await paymentModel.getPaymentsByOrder(
                orderId,
                userId
            );

            return res.status(200).json({
                success: true,
                data: payments
            });

        } catch (error) {
            console.error(
                "Get payments by order error:",
                error.message
            );

            return res.status(500).json({
                success: false,
                message: "Không thể lấy lịch sử thanh toán"
            });
        }
    },

    // ======================================
    // 5. ĐỐI SOÁT GIAO DỊCH
    // ======================================

    reconcilePayment: async (req, res) => {
        try {
            const userId = req.user.userId;
            const paymentId = Number(req.params.paymentId);

            if (!isValidId(paymentId)) {
                return res.status(400).json({
                    success: false,
                    message: "Payment ID không hợp lệ"
                });
            }

            const payment = await paymentModel.getPaymentById(
                paymentId,
                userId
            );

            if (!payment) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy giao dịch"
                });
            }

            if (payment.paymentStatus === "PAID") {
                return res.status(200).json({
                    success: true,
                    message: "Giao dịch đã thanh toán thành công",
                    data: payment
                });
            }

            if (!payment.paypalOrderId) {
                return res.status(400).json({
                    success: false,
                    message: "Giao dịch chưa có PayPal Order ID"
                });
            }

            const accessToken = await getPaypalAccessToken();

            // Lấy trạng thái giao dịch trực tiếp từ PayPal
            const response = await axios.get(
                `${paypal.BASE_URL}/v2/checkout/orders/${payment.paypalOrderId}`,
                {
                    headers: getPaypalHeaders(accessToken)
                }
            );

            const paypalOrder = response.data;

            if (paypalOrder.id !== payment.paypalOrderId) {
                return res.status(400).json({
                    success: false,
                    message: "PayPal Order ID không khớp"
                });
            }

            const purchaseUnit = getPurchaseUnit(
                paypalOrder,
                payment
            );

            if (!purchaseUnit) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Thông tin đơn hàng trên PayPal không khớp"
                });
            }

            const capture = purchaseUnit.payments?.captures?.find(
                item => item.status === "COMPLETED"
            );

            // Chưa tìm thấy Capture thành công
            if (!capture) {
                // Nếu PayPal đã được khách chấp thuận nhưng chưa Capture,
                // cập nhật trạng thái để có thể gọi Capture lại.
                if (
                    paypalOrder.status === "APPROVED" &&
                    payment.paymentStatus !== "APPROVED"
                ) {
                    await paymentModel.updatePaymentStatus(
                        paymentId,
                        "APPROVED"
                    );
                }

                return res.status(200).json({
                    success: true,
                    message:
                        "PayPal chưa ghi nhận Capture thành công",
                    data: {
                        paymentId: payment.paymentId,
                        paypalStatus: paypalOrder.status,
                        paymentStatus:
                            paypalOrder.status === "APPROVED"
                                ? "APPROVED"
                                : payment.paymentStatus,
                        action:
                            paypalOrder.status === "APPROVED"
                                ? "CAPTURE"
                                : "WAIT"
                    }
                });
            }

            // Xác minh thông tin Capture
            const validation = validatePaypalCapture(
                paypalOrder,
                payment,
                capture
            );

            if (!validation.valid) {
                return res.status(400).json({
                    success: false,
                    message: validation.message
                });
            }

            // Hoàn tất cập nhật database
            await paymentModel.completePayment({
                paymentId: payment.paymentId,
                captureId: capture.id
            });

            return res.status(200).json({
                success: true,
                message:
                    "Đã đối soát và cập nhật thanh toán thành công",
                data: {
                    paymentId: payment.paymentId,
                    captureId: capture.id,
                    paymentStatus: "PAID",
                    orderStatus: "PENDING_CONFIRMATION"
                }
            });

        } catch (error) {
            console.error(
                "Reconcile PayPal error:",
                error.response?.data || error.message
            );

            return res.status(502).json({
                success: false,
                message:
                    "Không thể đối soát giao dịch với PayPal"
            });
        }
    }
};

module.exports = paymentController;
