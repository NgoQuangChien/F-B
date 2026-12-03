
const { pool } = require("../configs/database");
const axios = require("axios");
const crypto = require("crypto");
const paypal = require("../configs/paypal");
const orderModel = require("./orderModel");

// =====================================================
// 1. CẤU HÌNH
// =====================================================

const getPositiveInteger = (value, defaultValue, name) => {
    const number = Number(
        value === undefined || value === null || value === ""
            ? defaultValue
            : value
    );

    if (!Number.isSafeInteger(number) || number <= 0) {
        throw new Error(`${name} phải là số nguyên lớn hơn 0`);
    }

    return number;
};

// ORDER: Ưu tiên giây, nếu không có thì dùng phút.
const ORDER_CONFIRM_TIMEOUT_SECONDS =
    process.env.ORDER_CONFIRMATION_TIMEOUT_SECONDS
        ? getPositiveInteger(
            process.env.ORDER_CONFIRMATION_TIMEOUT_SECONDS,
            900,
            "ORDER_CONFIRMATION_TIMEOUT_SECONDS"
        )
        : getPositiveInteger(
            process.env.ORDER_CONFIRMATION_TIMEOUT_MINUTES,
            15,
            "ORDER_CONFIRMATION_TIMEOUT_MINUTES"
        ) * 60;

// BOOKING: Ưu tiên giây, hỗ trợ biến phút cũ.
const BOOKING_CONFIRM_TIMEOUT_SECONDS =
    process.env.BOOKING_CONFIRMATION_TIMEOUT_SECONDS
        ? getPositiveInteger(
            process.env.BOOKING_CONFIRMATION_TIMEOUT_SECONDS,
            900,
            "BOOKING_CONFIRMATION_TIMEOUT_SECONDS"
        )
        : getPositiveInteger(
            process.env.BOOKING_CONFIRMATION_TIMEOUT_MINUTES,
            15,
            "BOOKING_CONFIRMATION_TIMEOUT_MINUTES"
        ) * 60;

const BOOKING_REFUND_BEFORE_HOURS = getPositiveInteger(
    process.env.BOOKING_REFUND_BEFORE_HOURS,
    24,
    "BOOKING_REFUND_BEFORE_HOURS"
);

const ORDER_WAITING_STATUS = "PENDING_CONFIRMATION";
const BOOKING_WAITING_STATUS = "PENDING";

const ACTIVE_REFUND_STATUSES = [
    "PENDING",
    "PROCESSING",
    "UNKNOWN"
];

const RESERVED_REFUND_STATUSES = [
    "PENDING",
    "PROCESSING",
    "UNKNOWN",
    "COMPLETED"
];

// =====================================================
// 2. HÀM HỖ TRỢ
// =====================================================

const toMoney = (value) => {
    const number = Number(value);

    if (!Number.isFinite(number) || number < 0) {
        throw new Error("Số tiền không hợp lệ");
    }

    return Math.round(number * 100) / 100;
};

const formatMoney = (value) => {
    return toMoney(value).toFixed(2);
};

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const validateId = (id, fieldName = "ID") => {
    const number = Number(id);

    if (!Number.isSafeInteger(number) || number <= 0) {
        throw createError(`${fieldName} không hợp lệ`);
    }

    return number;
};

// PayPal-Request-Id tối đa 38 ký tự.
const createRequestId = (targetType, targetId, reason) => {
    const raw = `${targetType}-${targetId}-${reason}`;

    return `RF-${crypto
        .createHash("sha256")
        .update(raw)
        .digest("hex")
        .substring(0, 35)}`;
};

const validateRequestId = (requestId) => {
    if (
        typeof requestId !== "string" ||
        !requestId.trim() ||
        requestId.trim().length > 38
    ) {
        throw createError("PayPal requestId không hợp lệ");
    }

    return requestId.trim();
};

const getPaypalStatus = (status) => {
    switch (String(status).toUpperCase()) {
        case "COMPLETED":
            return "COMPLETED";

        case "PENDING":
            return "PROCESSING";

        case "CANCELLED":
            return "CANCELLED";

        case "FAILED":
        case "DENIED":
            return "FAILED";

        default:
            return "UNKNOWN";
    }
};

const isDefinitivePaypalFailure = (statusCode) => {
    return [400, 404, 422].includes(Number(statusCode));
};

// =====================================================
// 3. ĐỒNG BỘ ORDER SAU KHI REFUND
// =====================================================


    const completeOrderRefund = async (
        targetType,
        targetId,
        paymentStatus,
        requestedBy = null
    ) => {
        if (targetType !== "ORDER") {
            return;
        }

        // Hoàn tiền một phần: chưa kết thúc giao hàng
        if (paymentStatus === "PARTIALLY_REFUNDED") {
            await pool.query(
                `UPDATE Orders
                SET paymentStatus = 'PARTIALLY_REFUNDED'
                WHERE orderId = ?`,
                [targetId]
            );

            return;
        }

        // Chỉ kết thúc giao hàng khi hoàn tiền toàn bộ
        if (paymentStatus === "REFUNDED") {
            const [orders] = await pool.query(
                `SELECT
                    orderId,
                    orderStatus,
                    paymentStatus
                FROM Orders
                WHERE orderId = ?`,
                [targetId]
            );

            if (!orders.length) {
                throw new Error("Không tìm thấy đơn hàng");
            }

            const order = orders[0];

            // Nếu chưa hoàn tiền trên Orders thì đồng bộ trạng thái
            if (order.paymentStatus !== "REFUNDED") {

                // Đưa đơn vào trạng thái chờ hoàn tiền
                if (order.paymentStatus !== "REFUND_PENDING") {
                    await pool.query(
                        `UPDATE Orders
                        SET
                            orderStatus = 'REFUNDING',
                            paymentStatus = 'REFUND_PENDING'
                        WHERE orderId = ?`,
                        [targetId]
                    );
                }

                // Xác nhận hoàn tiền trên đơn hàng
                await orderModel.markRefundCompleted(
                    targetId,
                    requestedBy
                );
            }

            // KẾT THÚC GIAO HÀNG KHI ĐƠN ĐÃ HOÀN TIỀN
            // Chỉ chuyển những đơn đang trong quá trình giao
            await pool.query(
                `UPDATE OrderDelivery
                SET deliveryStatus = 'FAILED'
                WHERE orderId = ?
                AND deliveryStatus IN (
                    'WAITING',
                    'NOT_READY',
                    'ASSIGNED',
                    'PICKED_UP',
                    'DELIVERING'
                )`,
                [targetId]
            );
        }
    };


// =====================================================
// 4. REFUND MODEL
// =====================================================

const refundModel = {

    // =================================================
    // 4.1. CẬP NHẬT TRẠNG THÁI PAYMENT
    // =================================================

    updatePaymentRefundStatus: async (paymentId) => {
        paymentId = validateId(paymentId, "Payment ID");

        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const [paymentRows] = await connection.query(
                `SELECT
                    paymentId,
                    amount
                 FROM payments
                 WHERE paymentId = ?
                 FOR UPDATE`,
                [paymentId]
            );

            if (!paymentRows.length) {
                throw createError(
                    "Không tìm thấy thanh toán",
                    404
                );
            }

            const [refundRows] = await connection.query(
                `SELECT
                    COALESCE(
                        SUM(
                            CASE
                                WHEN refundStatus = 'COMPLETED'
                                THEN refundAmount
                                ELSE 0
                            END
                        ),
                        0
                    ) AS completedAmount
                 FROM refunds
                 WHERE paymentId = ?`,
                [paymentId]
            );

            const paidAmount = toMoney(
                paymentRows[0].amount
            );

            const refundedAmount = toMoney(
                refundRows[0].completedAmount
            );

            let paymentStatus = "PAID";

            if (refundedAmount >= paidAmount - 0.01) {
                paymentStatus = "REFUNDED";
            } else if (refundedAmount > 0) {
                paymentStatus = "PARTIALLY_REFUNDED";
            }

            await connection.query(
                `UPDATE payments
                 SET paymentStatus = ?
                 WHERE paymentId = ?`,
                [paymentStatus, paymentId]
            );

            await connection.commit();

            return paymentStatus;

        } catch (error) {
            await connection.rollback();
            throw error;

        } finally {
            connection.release();
        }
    },

    // =================================================
    // 4.2. XỬ LÝ REFUND PAYPAL CHUNG
    // =================================================

    processRefund: async ({
        targetType,
        targetId,
        refundReason,
        refundAmount,
        requestedBy = null,
        requestId,
        prepareTarget = null
    }) => {
        targetId = validateId(targetId, "ID giao dịch");

        if (!["ORDER", "BOOKING_DEPOSIT"].includes(targetType)) {
            throw createError("Loại thanh toán không hợp lệ");
        }

        if (!refundReason || !String(refundReason).trim()) {
            throw createError("Thiếu lý do hoàn tiền");
        }

        requestId = validateRequestId(
            requestId || createRequestId(
                targetType,
                targetId,
                "AUTO"
            )
        );

        const connection = await pool.getConnection();

        let refund = null;
        let payment = null;
        let transactionCommitted = false;

        try {
            await connection.beginTransaction();

            const targetColumn =
                targetType === "ORDER"
                    ? "orderId"
                    : "bookingId";

            // BƯỚC 1: KHÓA PAYMENT

            const [paymentRows] = await connection.query(
                `SELECT
                    paymentId,
                    orderId,
                    bookingId,
                    captureId,
                    amount,
                    currency,
                    originalAmount,
                    originalCurrency,
                    exchangeRate,
                    paymentStatus
                 FROM payments
                 WHERE paymentType = ?
                   AND ${targetColumn} = ?
                 ORDER BY paymentId DESC
                 LIMIT 1
                 FOR UPDATE`,
                [targetType, targetId]
            );

            if (!paymentRows.length) {
                throw createError(
                    "Không tìm thấy thanh toán",
                    404
                );
            }

            payment = paymentRows[0];

            // BƯỚC 2: KIỂM TRA REQUEST ID CŨ

            const [existingRows] = await connection.query(
                `SELECT *
                 FROM refunds
                 WHERE requestId = ?
                 LIMIT 1
                 FOR UPDATE`,
                [requestId]
            );

            if (existingRows.length > 0) {
                const existing = existingRows[0];

                if (
                    Number(existing.paymentId) !==
                    Number(payment.paymentId)
                ) {
                    throw createError(
                        "Request ID đã được sử dụng cho giao dịch khác"
                    );
                }

                await connection.commit();
                transactionCommitted = true;

                const result = {
                    refundId: existing.refundId,
                    orderId: existing.orderId,
                    bookingId: existing.bookingId,
                    paymentId: existing.paymentId,
                    refundAmount: existing.refundAmount,
                    refundAmountVND: existing.refundAmountVND,
                    refundStatus: existing.refundStatus,
                    paypalRefundId: existing.paypalRefundId,
                    requestId: existing.requestId,
                    reusedRequest: true,
                    requiresReconcile: ACTIVE_REFUND_STATUSES.includes(
                        existing.refundStatus
                    )
                };

                connection.release();

                return result;
            }

            // KIỂM TRA GIAO DỊCH ĐÃ ĐƯỢC HOÀN TIỀN

            const [completedRefundRows] = await connection.query(
                `SELECT *
                FROM refunds
                WHERE paymentId = ?
                AND refundStatus = 'COMPLETED'
                ORDER BY refundId DESC
                LIMIT 1
                FOR UPDATE`,
                [payment.paymentId]
            );

            if (completedRefundRows.length > 0) {
                const existing = completedRefundRows[0];

                await connection.commit();
                transactionCommitted = true;

                const result = {
                    refundId: existing.refundId,
                    orderId: existing.orderId,
                    bookingId: existing.bookingId,
                    paymentId: existing.paymentId,
                    refundAmount: existing.refundAmount,
                    refundAmountVND: existing.refundAmountVND,
                    refundStatus: "COMPLETED",
                    paypalRefundId: existing.paypalRefundId,
                    requestId: existing.requestId,
                    reusedRequest: true,
                    alreadyRefunded: true,
                    requiresReconcile: false,
                    message: "Giao dịch đã được hoàn tiền thành công trước đó"
                };

                connection.release();

                return result;
            }

            // BƯỚC 3: KIỂM TRA PAYMENT

            if (
                !["PAID", "PARTIALLY_REFUNDED"].includes(
                    payment.paymentStatus
                )
            ) {
                throw createError(
                    "Giao dịch chưa thanh toán hoặc không thể hoàn tiền"
                );
            }

            if (!payment.captureId) {
                throw createError(
                    "Không tìm thấy PayPal Capture ID"
                );
            }

            if (
                String(payment.currency).toUpperCase() !== "USD"
            ) {
                throw createError(
                    "Thanh toán không sử dụng USD"
                );
            }

            const paidAmount = toMoney(payment.amount);
            const originalAmount = toMoney(payment.originalAmount);

            if (paidAmount <= 0 || originalAmount <= 0) {
                throw createError(
                    "Số tiền thanh toán không hợp lệ"
                );
            }

            // BƯỚC 4: KIỂM TRA TIỀN ĐÃ HOÀN VÀ TIỀN ĐANG CHỜ HOÀN

            const [sumRows] = await connection.query(
                `SELECT
                    COALESCE(
                        SUM(refundAmount),
                        0
                    ) AS totalAmount
                 FROM refunds
                 WHERE paymentId = ?
                   AND refundStatus IN (
                       'PENDING',
                       'PROCESSING',
                       'UNKNOWN',
                       'COMPLETED'
                   )`,
                [payment.paymentId]
            );

            const reservedAmount = toMoney(
                sumRows[0].totalAmount
            );

            const remainingAmount = toMoney(
                paidAmount - reservedAmount
            );

            if (remainingAmount <= 0) {
                throw createError(
                    "Giao dịch đã được hoàn đủ tiền"
                );
            }

            const amount =
                refundAmount === undefined ||
                refundAmount === null
                    ? remainingAmount
                    : toMoney(refundAmount);

            if (amount <= 0 || amount > remainingAmount) {
                throw createError(
                    `Số tiền còn có thể hoàn là ${remainingAmount.toFixed(2)} USD`
                );
            }

            // BƯỚC 5: TÍNH TIỀN VND

            const amountVND = toMoney(
                originalAmount * amount / paidAmount
            );

            const orderId =
                targetType === "ORDER"
                    ? targetId
                    : null;

            const bookingId =
                targetType === "BOOKING_DEPOSIT"
                    ? targetId
                    : null;

            // BƯỚC 6: KIỂM TRA VÀ CẬP NHẬT TARGET

            if (typeof prepareTarget === "function") {
                await prepareTarget(connection);
            }

            // BƯỚC 7: TẠO REFUND TRONG DATABASE

            const [insertResult] = await connection.query(
                `INSERT INTO refunds (
                    orderId,
                    bookingId,
                    paymentId,
                    refundAmount,
                    refundAmountVND,
                    currency,
                    refundReason,
                    refundStatus,
                    requestedBy,
                    requestId,
                    requestedAt
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
                [
                    orderId,
                    bookingId,
                    payment.paymentId,
                    formatMoney(amount),
                    formatMoney(amountVND),
                    payment.currency,
                    String(refundReason).trim(),
                    "PROCESSING",
                    requestedBy,
                    requestId
                ]
            );

            refund = {
                refundId: insertResult.insertId,
                orderId,
                bookingId,
                paymentId: payment.paymentId,
                refundAmount: formatMoney(amount),
                refundAmountVND: formatMoney(amountVND),
                currency: payment.currency,
                requestId,
                refundStatus: "PROCESSING"
            };

            await connection.commit();
            transactionCommitted = true;

        } catch (error) {
            if (!transactionCommitted) {
                try {
                    await connection.rollback();
                } catch (rollbackError) {
                    console.error(
                        "REFUND ROLLBACK ERROR:",
                        rollbackError.message
                    );
                }
            }

            connection.release();
            throw error;
        }

        connection.release();

        // BƯỚC 8: GỌI PAYPAL

        try {
            const accessToken = await paypal.getAccessToken();

            const response = await axios.post(
                `${paypal.BASE_URL}/v2/payments/captures/${payment.captureId}/refund`,
                {
                    amount: {
                        value: refund.refundAmount,
                        currency_code: payment.currency
                    },
                    note_to_payer: String(refundReason).substring(0, 255)
                },
                {
                    headers: {
                        Authorization: `Bearer ${accessToken}`,
                        "Content-Type": "application/json",
                        "PayPal-Request-Id": requestId,
                        Prefer: "return=representation"
                    },
                    timeout: 30000
                }
            );

            const paypalRefund = response.data;

            if (!paypalRefund?.id || !paypalRefund?.status) {
                throw createError(
                    "PayPal không trả về thông tin hoàn tiền hợp lệ",
                    502
                );
            }

            if (!paypalRefund.amount) {
                throw createError(
                    "PayPal không trả về số tiền hoàn",
                    502
                );
            }

            const actualAmount = toMoney(
                paypalRefund.amount.value
            );

            if (
                actualAmount !== toMoney(refund.refundAmount) ||
                String(paypalRefund.amount.currency_code).toUpperCase() !==
                String(payment.currency).toUpperCase()
            ) {
                throw createError(
                    "Số tiền PayPal không khớp với database",
                    502
                );
            }

            const refundStatus = getPaypalStatus(
                paypalRefund.status
            );

            await pool.query(
                `UPDATE refunds
                 SET
                    paypalRefundId = ?,
                    refundStatus = ?,
                    processedAt = CASE
                        WHEN ? IN (
                            'COMPLETED',
                            'FAILED',
                            'CANCELLED'
                        )
                        THEN NOW()
                        ELSE NULL
                    END
                 WHERE refundId = ?
                   AND refundStatus IN (
                       'PROCESSING',
                       'PENDING',
                       'UNKNOWN'
                   )`,
                [
                    paypalRefund.id,
                    refundStatus,
                    refundStatus,
                    refund.refundId
                ]
            );

            const paymentStatus =
                await refundModel.updatePaymentRefundStatus(
                    payment.paymentId
                );

            await completeOrderRefund(
                targetType,
                targetId,
                paymentStatus,
                requestedBy
            );

            return {
                ...refund,
                paypalRefundId: paypalRefund.id,
                paypalStatus: paypalRefund.status,
                refundStatus,
                paymentStatus,
                message:
                    refundStatus === "COMPLETED"
                        ? "Hoàn tiền thành công"
                        : refundStatus === "FAILED"
                            ? "PayPal xác nhận hoàn tiền thất bại"
                            : refundStatus === "CANCELLED"
                                ? "PayPal đã hủy yêu cầu hoàn tiền"
                                : "Yêu cầu hoàn tiền đang được xử lý"
            };

        } catch (error) {
            const statusCode = error.response?.status;

            const newStatus = isDefinitivePaypalFailure(statusCode)
                ? "FAILED"
                : "UNKNOWN";

            try {
                await pool.query(
                    `UPDATE refunds
                     SET
                        refundStatus = ?,
                        processedAt = CASE
                            WHEN ? = 'FAILED'
                            THEN NOW()
                            ELSE NULL
                        END
                     WHERE refundId = ?
                       AND refundStatus IN (
                           'PROCESSING',
                           'PENDING',
                           'UNKNOWN'
                       )`,
                    [
                        newStatus,
                        newStatus,
                        refund.refundId
                    ]
                );
            } catch (updateError) {
                console.error(
                    "UPDATE REFUND STATUS ERROR:",
                    updateError.message
                );
            }

            error.refundInfo = {
                refundId: refund.refundId,
                requestId: refund.requestId,
                refundStatus: newStatus
            };

            console.error(
                "REFUND ERROR:",
                error.response?.data || error.message
            );

            throw error;
        }
    },

    // =================================================
    // 4.3. HOÀN TIỀN ORDER
    // =================================================

    refundOrder: async ({
        orderId,
        trigger,
        userId = null,
        requestedBy = null,
        requestId
    }) => {
        orderId = validateId(orderId, "Order ID");

        const allowedTriggers = [
            "BUSINESS_REJECT",
            "TIMEOUT",
            "CUSTOMER_CANCEL"
        ];

        if (!allowedTriggers.includes(trigger)) {
            throw createError(
                "Nguyên nhân hoàn tiền Order không hợp lệ"
            );
        }

        const reasonMap = {
            BUSINESS_REJECT: "Quán từ chối đơn hàng",
            TIMEOUT: "Quán quá thời gian xác nhận đơn hàng",
            CUSTOMER_CANCEL: "Khách hàng hủy đơn hàng đủ điều kiện hoàn tiền"
        };

        const prepareTarget = async (connection) => {
            const [orders] = await connection.query(
                `SELECT
                    orderId,
                    userId,
                    businessId,
                    orderStatus,
                    paymentStatus,
                    createdAt
                 FROM Orders
                 WHERE orderId = ?
                 LIMIT 1
                 FOR UPDATE`,
                [orderId]
            );

            if (!orders.length) {
                throw createError(
                    "Không tìm thấy đơn hàng",
                    404
                );
            }

            const order = orders[0];

            // KHÁCH HỦY ĐƠN

            if (trigger === "CUSTOMER_CANCEL") {
                if (
                    !userId ||
                    Number(order.userId) !== Number(userId)
                ) {
                    throw createError(
                        "Bạn không có quyền hủy đơn hàng này",
                        403
                    );
                }

                if (order.orderStatus !== ORDER_WAITING_STATUS) {
                    throw createError(
                        "Chỉ được hủy đơn khi quán chưa xác nhận"
                    );
                }
            }

            // QUÁN TỪ CHỐI ĐƠN

            if (trigger === "BUSINESS_REJECT") {
                if (
                    order.orderStatus !== "REFUNDING" ||
                    order.paymentStatus !== "REFUND_PENDING"
                ) {
                    throw createError(
                        "Đơn hàng không ở trạng thái chờ hoàn tiền do quán từ chối"
                    );
                }
            }

            // HẾT THỜI GIAN XÁC NHẬN

            if (trigger === "TIMEOUT") {
                if (
                    order.orderStatus !== ORDER_WAITING_STATUS ||
                    order.paymentStatus !== "PAID"
                ) {
                    throw createError(
                        "Đơn hàng không còn ở trạng thái chờ xác nhận"
                    );
                }

                const [timeoutRows] = await connection.query(
                    `SELECT
                        createdAt <= DATE_SUB(
                            NOW(),
                            INTERVAL ? SECOND
                        ) AS isTimeout
                     FROM Orders
                     WHERE orderId = ?`,
                    [
                        ORDER_CONFIRM_TIMEOUT_SECONDS,
                        orderId
                    ]
                );

                if (
                    !timeoutRows.length ||
                    !Number(timeoutRows[0].isTimeout)
                ) {
                    throw createError(
                        "Đơn hàng chưa hết thời gian xác nhận"
                    );
                }
            }

            // CHUYỂN ĐƠN SANG ĐÃ HỦY

            if (
                trigger === "TIMEOUT" ||
                trigger === "CUSTOMER_CANCEL"
            ) {
                await connection.query(
                    `UPDATE Orders
                     SET
                        orderStatus = 'CANCELLED',
                        paymentStatus = 'REFUND_PENDING'
                     WHERE orderId = ?`,
                    [orderId]
                );

                await connection.query(
                    `UPDATE OrderDelivery
                     SET deliveryStatus = 'CANCELLED'
                     WHERE orderId = ?
                       AND deliveryStatus = 'NOT_READY'`,
                    [orderId]
                );

                await connection.query(
                    `INSERT INTO OrderStatusHistory (
                        orderId,
                        oldStatus,
                        newStatus,
                        changedBy,
                        description
                    ) VALUES (?, ?, ?, ?, ?)`,
                    [
                        orderId,
                        order.orderStatus,
                        "CANCELLED",
                        requestedBy || userId,
                        reasonMap[trigger]
                    ]
                );
            }
        };

        return refundModel.processRefund({
            targetType: "ORDER",
            targetId: orderId,
            refundReason: reasonMap[trigger],
            requestedBy: requestedBy || userId,
            requestId: requestId || createRequestId(
                "ORDER",
                orderId,
                trigger
            ),
            prepareTarget
        });
    },

    // =================================================
    // 4.4. HOÀN TIỀN BOOKING
    // =================================================

    refundBooking: async ({
        bookingId,
        trigger,
        userId = null,
        requestedBy = null,
        requestId
    }) => {
        bookingId = validateId(bookingId, "Booking ID");

        const allowedTriggers = [
            "BUSINESS_REJECT",
            "TIMEOUT",
            "CUSTOMER_CANCEL"
        ];

        if (!allowedTriggers.includes(trigger)) {
            throw createError(
                "Nguyên nhân hoàn tiền Booking không hợp lệ"
            );
        }

        const reasonMap = {
            BUSINESS_REJECT: "Quán từ chối booking",
            TIMEOUT: "Quán quá thời gian xác nhận booking",
            CUSTOMER_CANCEL: "Khách hàng hủy booking đủ điều kiện hoàn tiền"
        };

        const prepareTarget = async (connection) => {
            const [bookings] = await connection.query(
                `SELECT
                    bookingId,
                    userId,
                    businessId,
                    bookingDate,
                    startTime,
                    status,
                    createdAt
                 FROM booking
                 WHERE bookingId = ?
                 LIMIT 1
                 FOR UPDATE`,
                [bookingId]
            );

            if (!bookings.length) {
                throw createError(
                    "Không tìm thấy booking",
                    404
                );
            }

            const booking = bookings[0];

            // KHÁCH HỦY BOOKING

            if (trigger === "CUSTOMER_CANCEL") {
                if (
                    !userId ||
                    Number(booking.userId) !== Number(userId)
                ) {
                    throw createError(
                        "Bạn không có quyền hủy booking này",
                        403
                    );
                }

                if (booking.status === "PENDING") {
                    // Booking đang chờ quán xác nhận.
                } else if (booking.status === "CONFIRMED") {
                    const [eligibilityRows] = await connection.query(
                        `SELECT
                            TIMESTAMPDIFF(
                                MINUTE,
                                NOW(),
                                TIMESTAMP(bookingDate, startTime)
                            ) AS minutesRemaining
                         FROM booking
                         WHERE bookingId = ?`,
                        [bookingId]
                    );

                    const minutesRemaining = Number(
                        eligibilityRows[0]?.minutesRemaining
                    );

                    if (
                        !Number.isFinite(minutesRemaining) ||
                        minutesRemaining <
                        BOOKING_REFUND_BEFORE_HOURS * 60
                    ) {
                        throw createError(
                            `Khách phải hủy trước giờ bắt đầu ít nhất ${BOOKING_REFUND_BEFORE_HOURS} giờ để được hoàn cọc`
                        );
                    }
                } else {
                    throw createError(
                        "Booking không đủ điều kiện để khách hủy nhận hoàn tiền"
                    );
                }
            }

            // QUÁN TỪ CHỐI BOOKING

            if (trigger === "BUSINESS_REJECT") {
                if (booking.status !== "REJECTED") {
                    throw createError(
                        "Booking chưa được quán từ chối"
                    );
                }
            }

            // HẾT THỜI GIAN XÁC NHẬN BOOKING
            // Tính từ thời điểm thanh toán cọc thành công: payments.paidAt

            if (trigger === "TIMEOUT") {
                if (booking.status !== BOOKING_WAITING_STATUS) {
                    throw createError(
                        "Booking không còn chờ xác nhận"
                    );
                }

                const [timeoutRows] = await connection.query(
                    `SELECT
                        DATE_ADD(
                            paidAt,
                            INTERVAL ? SECOND
                        ) <= NOW() AS isTimeout
                     FROM payments
                     WHERE bookingId = ?
                       AND paymentType = 'BOOKING_DEPOSIT'
                       AND paymentStatus IN (
                           'PAID',
                           'PARTIALLY_REFUNDED'
                       )
                       AND paidAt IS NOT NULL
                     ORDER BY paidAt DESC, paymentId DESC
                     LIMIT 1
                     FOR UPDATE`,
                    [
                        BOOKING_CONFIRM_TIMEOUT_SECONDS,
                        bookingId
                    ]
                );

                if (
                    !timeoutRows.length ||
                    !Number(timeoutRows[0].isTimeout)
                ) {
                    throw createError(
                        "Booking chưa hết thời gian xác nhận"
                    );
                }
            }

            // CHUYỂN BOOKING SANG ĐÃ HỦY

            if (
                trigger === "TIMEOUT" ||
                trigger === "CUSTOMER_CANCEL"
            ) {
                await connection.query(
                    `UPDATE booking
                     SET status = 'CANCELLED'
                     WHERE bookingId = ?`,
                    [bookingId]
                );
            }
        };

        return refundModel.processRefund({
            targetType: "BOOKING_DEPOSIT",
            targetId: bookingId,
            refundReason: reasonMap[trigger],
            requestedBy: requestedBy || userId,
            requestId: requestId || createRequestId(
                "BOOKING",
                bookingId,
                trigger
            ),
            prepareTarget
        });
    },

    // =================================================
    // 4.5. LẤY DANH SÁCH REFUND CẦN ĐỐI SOÁT
    // DÙNG CHUNG ORDER VÀ BOOKING
    // =================================================

    getPendingRefunds: async (limit = 100) => {
        const safeLimit = Math.max(
            1,
            Math.min(Number(limit) || 100, 500)
        );

        const [rows] = await pool.query(
            `SELECT
                refundId,
                orderId,
                bookingId,
                paymentId,
                paypalRefundId,
                refundAmount,
                currency,
                refundStatus,
                requestId
             FROM refunds
             WHERE refundStatus IN (
                'PROCESSING',
                'PENDING',
                'UNKNOWN'
             )
             ORDER BY requestedAt ASC
             LIMIT ${safeLimit}`
        );

        return rows;
    },

    // =================================================
    // 4.6. ĐỐI SOÁT REFUND
    // DÙNG CHUNG ORDER VÀ BOOKING
    // =================================================

    reconcileRefund: async ({ refundId }) => {
        refundId = validateId(refundId, "Refund ID");

        const [rows] = await pool.query(
            `SELECT
                r.refundId,
                r.orderId,
                r.bookingId,
                r.paymentId,
                r.paypalRefundId,
                r.refundAmount,
                r.currency,
                r.refundStatus,
                r.requestId,
                r.refundReason,
                p.captureId
             FROM refunds r
             INNER JOIN payments p
                ON p.paymentId = r.paymentId
             WHERE r.refundId = ?
             LIMIT 1`,
            [refundId]
        );

        if (!rows.length) {
            throw createError(
                "Không tìm thấy yêu cầu hoàn tiền",
                404
            );
        }

        const refund = rows[0];

        const targetType =
            refund.orderId !== null
                ? "ORDER"
                : "BOOKING_DEPOSIT";

        const targetId =
            refund.orderId !== null
                ? refund.orderId
                : refund.bookingId;

        // REFUND ĐÃ HOÀN THÀNH

        if (refund.refundStatus === "COMPLETED") {
            const paymentStatus =
                await refundModel.updatePaymentRefundStatus(
                    refund.paymentId
                );

            await completeOrderRefund(
                targetType,
                targetId,
                paymentStatus
            );

            return {
                refundId,
                refundStatus: "COMPLETED",
                paymentStatus,
                paypalRefundId: refund.paypalRefundId,
                message: "Giao dịch đã hoàn tiền thành công"
            };
        }

        // TRẠNG THÁI KHÔNG CẦN ĐỐI SOÁT

        if (
            !ACTIVE_REFUND_STATUSES.includes(
                refund.refundStatus
            )
        ) {
            return {
                refundId,
                refundStatus: refund.refundStatus,
                message: "Yêu cầu không cần đối soát"
            };
        }

        if (!refund.captureId || !refund.requestId) {
            throw createError(
                "Thiếu Capture ID hoặc PayPal Request ID"
            );
        }

        const accessToken = await paypal.getAccessToken();

        let paypalRefund;

        // ĐÃ CÓ PAYPAL REFUND ID: CHỈ GET TRẠNG THÁI

        if (refund.paypalRefundId) {
            const response = await axios.get(
                `${paypal.BASE_URL}/v2/payments/refunds/${refund.paypalRefundId}`,
                {
                    headers: {
                        Authorization: `Bearer ${accessToken}`,
                        "Content-Type": "application/json"
                    },
                    timeout: 30000
                }
            );

            paypalRefund = response.data;

        } else {
            // CHƯA CÓ REFUND ID: DÙNG LẠI REQUEST ID CŨ

            const response = await axios.post(
                `${paypal.BASE_URL}/v2/payments/captures/${refund.captureId}/refund`,
                {
                    amount: {
                        value: formatMoney(refund.refundAmount),
                        currency_code: refund.currency
                    },
                    note_to_payer: String(
                        refund.refundReason || "Hoàn tiền"
                    ).substring(0, 255)
                },
                {
                    headers: {
                        Authorization: `Bearer ${accessToken}`,
                        "Content-Type": "application/json",
                        "PayPal-Request-Id": refund.requestId,
                        Prefer: "return=representation"
                    },
                    timeout: 30000
                }
            );

            paypalRefund = response.data;
        }

        if (!paypalRefund?.id || !paypalRefund?.status) {
            throw createError(
                "PayPal trả về dữ liệu hoàn tiền không hợp lệ",
                502
            );
        }

        if (!paypalRefund.amount) {
            throw createError(
                "PayPal không trả về số tiền hoàn",
                502
            );
        }

        const actualAmount = toMoney(
            paypalRefund.amount.value
        );

        const expectedAmount = toMoney(
            refund.refundAmount
        );

        if (
            actualAmount !== expectedAmount ||
            String(paypalRefund.amount.currency_code).toUpperCase() !==
            String(refund.currency).toUpperCase()
        ) {
            throw createError(
                "Số tiền PayPal không khớp với database"
            );
        }

        const refundStatus = getPaypalStatus(
            paypalRefund.status
        );

        await pool.query(
            `UPDATE refunds
             SET
                paypalRefundId = ?,
                refundStatus = ?,
                processedAt = CASE
                    WHEN ? IN (
                        'COMPLETED',
                        'FAILED',
                        'CANCELLED'
                    )
                    THEN NOW()
                    ELSE NULL
                END
             WHERE refundId = ?
               AND refundStatus IN (
                   'PROCESSING',
                   'PENDING',
                   'UNKNOWN'
               )`,
            [
                paypalRefund.id,
                refundStatus,
                refundStatus,
                refundId
            ]
        );

        const paymentStatus =
            await refundModel.updatePaymentRefundStatus(
                refund.paymentId
            );

        await completeOrderRefund(
            targetType,
            targetId,
            paymentStatus
        );

        return {
            refundId,
            paypalRefundId: paypalRefund.id,
            paypalStatus: paypalRefund.status,
            refundStatus,
            paymentStatus,
            message:
                refundStatus === "COMPLETED"
                    ? "PayPal xác nhận hoàn tiền thành công"
                    : refundStatus === "FAILED"
                        ? "PayPal xác nhận hoàn tiền thất bại"
                        : refundStatus === "CANCELLED"
                            ? "PayPal đã hủy yêu cầu hoàn tiền"
                            : "Yêu cầu hoàn tiền vẫn đang được xử lý"
        };
    }
};

module.exports = refundModel;
