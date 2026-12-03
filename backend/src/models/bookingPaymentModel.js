
const { pool } = require("../configs/database");
const { getIO } = require("../configs/socket");
const crypto = require("crypto");

// =====================================================
// CẤU HÌNH
// =====================================================

// Thời gian quán xác nhận booking sau khi khách thanh toán
const getBookingConfirmationTimeout = () => {
    const timeout = Number(
        process.env.BOOKING_CONFIRMATION_TIMEOUT_SECONDS
    );

    return Number.isInteger(timeout) && timeout > 0
        ? timeout
        : 900;
};

// =====================================================
// TRẠNG THÁI BOOKING
// =====================================================

const BOOKING_STATUS = {
    PENDING_PAYMENT: "PENDING_PAYMENT",
    PENDING: "PENDING",
    CONFIRMED: "CONFIRMED",
    REJECTED: "REJECTED",
    CANCELLED: "CANCELLED",
    COMPLETED: "COMPLETED"
};

// =====================================================
// LOẠI THANH TOÁN
// =====================================================

const PAYMENT_TYPE = "BOOKING_DEPOSIT";

// =====================================================
// TRẠNG THÁI PAYMENT
// =====================================================

const PAYMENT_STATUS = {
    CREATED: "CREATED",
    APPROVED: "APPROVED",
    CAPTURING: "CAPTURING",
    CAPTURE_UNKNOWN: "CAPTURE_UNKNOWN",
    PAID: "PAID",
    FAILED: "FAILED",
    CANCELLED: "CANCELLED"
};

// =====================================================
// HÀM HỖ TRỢ SOCKET
// =====================================================

// Thông báo booking mới đến đúng quán
const emitNewBooking = (bookingId, businessId) => {
    try {
        const io = getIO();

        const data = {
            bookingId: Number(bookingId),
            businessId: Number(businessId)
        };

        console.log("[SOCKET] newBooking:", data);

        io.to(`business_${Number(businessId)}`).emit(
            "newBooking",
            data
        );

        return true;
    } catch (error) {
        console.error(
            "[SOCKET] Không thể phát newBooking:",
            error.message
        );

        return false;
    }
};

// Thông báo trạng thái booking đến đúng khách
const emitBookingStatusUpdated = (data) => {
    try {
        const io = getIO();

        const userId = Number(data.userId);

        if (!Number.isInteger(userId) || userId <= 0) {
            console.error("[SOCKET] userId không hợp lệ");
            return false;
        }

        const notification = {
            bookingId: Number(data.bookingId),
            userId,
            businessId: Number(data.businessId),
            status: data.status,
            message: data.message
        };

        console.log(
            "[SOCKET] bookingStatusUpdated:",
            notification
        );

        io.to(`user_${userId}`).emit(
            "bookingStatusUpdated",
            notification
        );

        return true;
    } catch (error) {
        console.error(
            "[SOCKET] Không thể phát bookingStatusUpdated:",
            error.message
        );

        return false;
    }
};

// =====================================================
// BOOKING PAYMENT MODEL
// Chỉ xử lý thanh toán tiền cọc Booking
// Không xử lý hoàn tiền
// Không cần thêm confirmationDeadline vào bảng booking
// =====================================================

const bookingPaymentModel = {

    // =====================================================
    // 1. LẤY BOOKING ĐỂ THANH TOÁN
    // =====================================================

    getBookingForPayment: async (bookingId, userId) => {
        const [rows] = await pool.execute(
            `SELECT
                bookingId,
                userId,
                businessId,
                serviceId,
                status
            FROM booking
            WHERE bookingId = ?
                AND userId = ?
            LIMIT 1`,
            [bookingId, userId]
        );

        return rows[0] || null;
    },

    // =====================================================
    // 2. TÍNH TIỀN CỌC TỪ DATABASE
    // =====================================================

    calculateDeposit: async (connection, bookingId) => {
        const [rows] = await connection.execute(
            `SELECT
                b.bookingId,
                b.numberOfPeople,
                b.requestedResourceQuantity,
                b.duration,
                b.startTime,
                b.endTime,

                bs.supportsPeople,

                bd.depositUnit,
                bd.depositValue

            FROM booking b

            INNER JOIN bookingservice bs
                ON b.serviceId = bs.serviceId
                AND b.businessId = bs.businessId

            LEFT JOIN bookingdeposit bd
                ON b.serviceId = bd.serviceId

            WHERE b.bookingId = ?

            LIMIT 1`,
            [bookingId]
        );

        if (rows.length === 0) {
            throw new Error("Không tìm thấy lượt đặt chỗ");
        }

        const booking = rows[0];

        if (booking.depositUnit === null) {
            return {
                depositUnit: null,
                depositValue: 0,
                amount: 0
            };
        }

        const depositValue = Number(booking.depositValue);

        if (
            !Number.isFinite(depositValue) ||
            depositValue < 0
        ) {
            throw new Error("Cấu hình tiền cọc không hợp lệ");
        }

        let amount = 0;

        switch (booking.depositUnit) {

            // ---------------------------------------------
            // TIỀN CỌC CỐ ĐỊNH
            // ---------------------------------------------

            case "FIXED": {
                amount = depositValue;
                break;
            }

            // ---------------------------------------------
            // TIỀN CỌC THEO SỐ NGƯỜI
            // ---------------------------------------------

            case "PERSON": {
                const people = Number(booking.numberOfPeople);

                if (
                    !Number.isInteger(people) ||
                    people < 1
                ) {
                    throw new Error(
                        "Số lượng người không hợp lệ"
                    );
                }

                amount = depositValue * people;
                break;
            }

            // ---------------------------------------------
            // TIỀN CỌC THEO SỐ GIỜ
            // ---------------------------------------------

            case "HOUR": {
                let duration = Number(booking.duration || 0);

                if (
                    duration <= 0 &&
                    booking.startTime &&
                    booking.endTime
                ) {
                    const start = String(booking.startTime)
                        .split(":")
                        .map(Number);

                    const end = String(booking.endTime)
                        .split(":")
                        .map(Number);

                    const startMinutes =
                        start[0] * 60 + start[1];

                    const endMinutes =
                        end[0] * 60 + end[1];

                    duration =
                        (endMinutes - startMinutes) / 60;

                    if (duration < 0) {
                        duration += 24;
                    }
                }

                if (
                    !Number.isFinite(duration) ||
                    duration <= 0
                ) {
                    throw new Error(
                        "Không xác định được thời lượng sử dụng"
                    );
                }

                amount = depositValue * duration;
                break;
            }

            // ---------------------------------------------
            // TIỀN CỌC THEO SỐ LƯỢNG TÀI NGUYÊN
            // ---------------------------------------------

            case "RESOURCE": {
                if (Number(booking.supportsPeople) === 1) {
                    throw new Error(
                        "Dịch vụ hỗ trợ tính theo số người không thể cấu hình tiền cọc theo tài nguyên. Hãy chọn FIXED, PERSON hoặc HOUR."
                    );
                }

                const quantity = Number(
                    booking.requestedResourceQuantity || 0
                );

                if (
                    !Number.isInteger(quantity) ||
                    quantity < 1
                ) {
                    throw new Error(
                        "Số lượng tài nguyên không hợp lệ"
                    );
                }

                amount = depositValue * quantity;
                break;
            }

            default: {
                throw new Error(
                    "Đơn vị tính tiền cọc không hợp lệ"
                );
            }
        }

        return {
            depositUnit: booking.depositUnit,
            depositValue,
            amount: Number(amount.toFixed(2))
        };
    },

    // =====================================================
    // 3. TẠO GIAO DỊCH THANH TOÁN TIỀN CỌC
    // =====================================================

    createPaymentAttempt: async (bookingId, userId) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            // Khóa Booking trước để tránh tạo nhiều giao dịch
            const [bookings] = await connection.execute(
                `SELECT
                    bookingId,
                    userId,
                    status
                FROM booking
                WHERE bookingId = ?
                    AND userId = ?
                LIMIT 1
                FOR UPDATE`,
                [bookingId, userId]
            );

            if (bookings.length === 0) {
                throw new Error("Không tìm thấy lượt đặt chỗ");
            }

            const booking = bookings[0];

            if (
                booking.status !== BOOKING_STATUS.PENDING_PAYMENT
            ) {
                throw new Error(
                    "Booking không ở trạng thái chờ thanh toán"
                );
            }

            // Lấy các giao dịch tiền cọc trước đó
            const [oldPayments] = await connection.execute(
                `SELECT *
                FROM payments
                WHERE bookingId = ?
                    AND paymentType = ?
                ORDER BY paymentId DESC
                FOR UPDATE`,
                [bookingId, PAYMENT_TYPE]
            );

            // Kiểm tra đã thanh toán chưa
            const paidPayment = oldPayments.find(
                item =>
                    item.paymentStatus === PAYMENT_STATUS.PAID
            );

            if (paidPayment) {
                throw new Error(
                    "Booking đã được thanh toán tiền cọc"
                );
            }

            // Kiểm tra giao dịch đang xử lý
            const activePayment = oldPayments.find(
                item => [
                    PAYMENT_STATUS.CREATED,
                    PAYMENT_STATUS.APPROVED,
                    PAYMENT_STATUS.CAPTURING,
                    PAYMENT_STATUS.CAPTURE_UNKNOWN
                ].includes(item.paymentStatus)
            );

            // Tái sử dụng giao dịch đang xử lý
            if (activePayment) {
                await connection.commit();

                return {
                    paymentId: activePayment.paymentId,
                    bookingId,
                    paypalOrderId: activePayment.paypalOrderId,
                    requestId: activePayment.requestId,
                    amount: Number(activePayment.amount),
                    currency: activePayment.currency,
                    originalAmount: Number(
                        activePayment.originalAmount
                    ),
                    originalCurrency: activePayment.originalCurrency,
                    exchangeRate: Number(
                        activePayment.exchangeRate
                    ),
                    paymentStatus: activePayment.paymentStatus
                };
            }

            // Tính tiền cọc từ database
            const deposit =
                await bookingPaymentModel.calculateDeposit(
                    connection,
                    bookingId
                );

            if (deposit.amount <= 0) {
                throw new Error(
                    "Booking không có tiền cọc cần thanh toán"
                );
            }

            // Tỷ giá: VND tương ứng với 1 USD
            const exchangeRate = Number(
                process.env.VND_PER_USD
            );

            if (
                !Number.isFinite(exchangeRate) ||
                exchangeRate <= 0
            ) {
                throw new Error(
                    "Chưa cấu hình tỷ giá VND_PER_USD"
                );
            }

            // Quy đổi VND sang USD
            const amountUSD = Number(
                (deposit.amount / exchangeRate).toFixed(2)
            );

            if (
                !Number.isFinite(amountUSD) ||
                amountUSD <= 0
            ) {
                throw new Error(
                    "Số tiền quy đổi sang USD không hợp lệ"
                );
            }

            const requestId = crypto.randomUUID();

            // Tạo giao dịch trong bảng payments
            const [result] = await connection.execute(
                `INSERT INTO payments (
                    orderId,
                    bookingId,
                    paymentType,
                    paypalOrderId,
                    captureId,
                    amount,
                    currency,
                    originalAmount,
                    originalCurrency,
                    exchangeRate,
                    paymentStatus,
                    requestId,
                    captureRequestId,
                    paidAt,
                    createdAt,
                    updatedAt
                ) VALUES (
                    NULL,
                    ?,
                    ?,
                    NULL,
                    NULL,
                    ?,
                    'USD',
                    ?,
                    'VND',
                    ?,
                    'CREATED',
                    ?,
                    NULL,
                    NULL,
                    NOW(),
                    NOW()
                )`,
                [
                    bookingId,
                    PAYMENT_TYPE,
                    amountUSD,
                    deposit.amount,
                    exchangeRate,
                    requestId
                ]
            );

            await connection.commit();

            return {
                paymentId: result.insertId,
                bookingId,
                paypalOrderId: null,
                requestId,
                amount: amountUSD,
                currency: "USD",
                originalAmount: deposit.amount,
                originalCurrency: "VND",
                exchangeRate,
                paymentStatus: PAYMENT_STATUS.CREATED
            };

        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },

    // =====================================================
    // 4. LƯU PAYPAL ORDER ID
    // =====================================================

    updatePaypalOrder: async (paymentId, paypalOrderId) => {
        if (!paypalOrderId) {
            throw new Error("PayPal Order ID không hợp lệ");
        }

        const [result] = await pool.execute(
            `UPDATE payments
            SET paypalOrderId = ?,
                updatedAt = NOW()
            WHERE paymentId = ?
                AND paymentType = ?
                AND paymentStatus = ?
                AND (
                    paypalOrderId IS NULL
                    OR paypalOrderId = ?
                )`,
            [
                paypalOrderId,
                paymentId,
                PAYMENT_TYPE,
                PAYMENT_STATUS.CREATED,
                paypalOrderId
            ]
        );

        if (result.affectedRows === 0) {
            const payment =
                await bookingPaymentModel.getPaymentById(paymentId);

            if (payment?.paypalOrderId === paypalOrderId) {
                return true;
            }

            throw new Error(
                "Không thể cập nhật PayPal Order ID"
            );
        }

        return true;
    },

    // =====================================================
    // 5. CẬP NHẬT TRẠNG THÁI ĐÃ ĐƯỢC PAYPAL DUYỆT
    // =====================================================

    markApproved: async (paymentId) => {
        const [result] = await pool.execute(
            `UPDATE payments
            SET paymentStatus = ?,
                updatedAt = NOW()
            WHERE paymentId = ?
                AND paymentType = ?
                AND paymentStatus = ?
                AND paypalOrderId IS NOT NULL`,
            [
                PAYMENT_STATUS.APPROVED,
                paymentId,
                PAYMENT_TYPE,
                PAYMENT_STATUS.CREATED
            ]
        );

        if (result.affectedRows === 0) {
            const payment =
                await bookingPaymentModel.getPaymentById(paymentId);

            if (
                payment?.paymentStatus === PAYMENT_STATUS.APPROVED
            ) {
                return true;
            }

            throw new Error(
                "Không thể cập nhật trạng thái thanh toán"
            );
        }

        return true;
    },

    // =====================================================
    // 6. ĐÁNH DẤU ĐANG CAPTURE PAYPAL
    // =====================================================

    markCapturing: async (paymentId) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const [rows] = await connection.execute(
                `SELECT *
                FROM payments
                WHERE paymentId = ?
                    AND paymentType = ?
                LIMIT 1
                FOR UPDATE`,
                [paymentId, PAYMENT_TYPE]
            );

            if (rows.length === 0) {
                throw new Error(
                    "Không tìm thấy giao dịch thanh toán"
                );
            }

            const payment = rows[0];

            if (payment.paymentStatus === PAYMENT_STATUS.PAID) {
                await connection.commit();

                return {
                    alreadyPaid: true,
                    captureId: payment.captureId
                };
            }

            if (
                ![
                    PAYMENT_STATUS.CREATED,
                    PAYMENT_STATUS.APPROVED,
                    PAYMENT_STATUS.CAPTURING,
                    PAYMENT_STATUS.CAPTURE_UNKNOWN
                ].includes(payment.paymentStatus)
            ) {
                throw new Error(
                    "Giao dịch không thể thực hiện Capture"
                );
            }

            if (!payment.paypalOrderId) {
                throw new Error(
                    "Giao dịch chưa có PayPal Order ID"
                );
            }

            // Giữ nguyên Request ID nếu đã Capture trước đó
            const captureRequestId =
                payment.captureRequestId || crypto.randomUUID();

            await connection.execute(
                `UPDATE payments
                SET paymentStatus = ?,
                    captureRequestId = ?,
                    updatedAt = NOW()
                WHERE paymentId = ?`,
                [
                    PAYMENT_STATUS.CAPTURING,
                    captureRequestId,
                    paymentId
                ]
            );

            await connection.commit();

            return {
                alreadyPaid: false,
                paypalOrderId: payment.paypalOrderId,
                captureRequestId,
                amount: Number(payment.amount),
                currency: payment.currency
            };

        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },

    // =====================================================
    // 7. XÁC NHẬN THANH TOÁN THÀNH CÔNG
    // Chỉ gọi sau khi backend xác minh PayPal Capture
    // =====================================================

    completePayment: async ({
        paymentId,
        captureId
    }) => {
        if (!captureId) {
            throw new Error("PayPal Capture ID không hợp lệ");
        }

        const connection = await pool.getConnection();

        let bookingNotification = null;
        let timeoutSeconds = getBookingConfirmationTimeout();

        try {
            await connection.beginTransaction();

            // -------------------------------------------------
            // Lấy bookingId trước để khóa theo thứ tự thống nhất:
            // Booking -> Payment
            // Tránh deadlock với createPaymentAttempt.
            // -------------------------------------------------

            const [paymentInfo] = await connection.execute(
                `SELECT
                    paymentId,
                    bookingId
                FROM payments
                WHERE paymentId = ?
                    AND paymentType = ?
                LIMIT 1`,
                [paymentId, PAYMENT_TYPE]
            );

            if (paymentInfo.length === 0) {
                throw new Error(
                    "Không tìm thấy giao dịch thanh toán"
                );
            }

            const bookingId = paymentInfo[0].bookingId;

            // Khóa Booking trước
            const [bookings] = await connection.execute(
                `SELECT
                    bookingId,
                    userId,
                    businessId,
                    status
                FROM booking
                WHERE bookingId = ?
                LIMIT 1
                FOR UPDATE`,
                [bookingId]
            );

            if (bookings.length === 0) {
                throw new Error("Không tìm thấy Booking");
            }

            const booking = bookings[0];

            // Sau đó khóa Payment
            const [payments] = await connection.execute(
                `SELECT *
                FROM payments
                WHERE paymentId = ?
                    AND bookingId = ?
                    AND paymentType = ?
                LIMIT 1
                FOR UPDATE`,
                [
                    paymentId,
                    bookingId,
                    PAYMENT_TYPE
                ]
            );

            if (payments.length === 0) {
                throw new Error(
                    "Không tìm thấy giao dịch thanh toán"
                );
            }

            const payment = payments[0];

            // -------------------------------------------------
            // XỬ LÝ GỌI LẠI AN TOÀN
            // -------------------------------------------------

            if (payment.paymentStatus === PAYMENT_STATUS.PAID) {
                if (payment.captureId !== captureId) {
                    throw new Error(
                        "Capture ID không khớp giao dịch đã thanh toán"
                    );
                }

                await connection.commit();

                return {
                    success: true,
                    alreadyPaid: true,
                    bookingId: Number(bookingId),
                    status: booking.status
                };
            }

            if (
                ![
                    PAYMENT_STATUS.CAPTURING,
                    PAYMENT_STATUS.CAPTURE_UNKNOWN
                ].includes(payment.paymentStatus)
            ) {
                throw new Error(
                    "Giao dịch chưa ở trạng thái có thể hoàn tất"
                );
            }

            // -------------------------------------------------
            // KIỂM TRA TRẠNG THÁI BOOKING
            // -------------------------------------------------

            if (
                booking.status !== BOOKING_STATUS.PENDING_PAYMENT &&
                booking.status !== BOOKING_STATUS.PENDING
            ) {
                throw new Error(
                    "Booking không còn ở trạng thái chờ thanh toán"
                );
            }

            // -------------------------------------------------
            // CHUYỂN BOOKING SANG PENDING
            // Bắt đầu tính thời gian xác nhận từ paidAt
            // Không lưu confirmationDeadline.
            // -------------------------------------------------

            if (
                booking.status === BOOKING_STATUS.PENDING_PAYMENT
            ) {
                timeoutSeconds =
                    getBookingConfirmationTimeout();

                await connection.execute(
                    `UPDATE booking
                    SET status = ?,
                        updatedAt = NOW()
                    WHERE bookingId = ?
                        AND status = ?`,
                    [
                        BOOKING_STATUS.PENDING,
                        bookingId,
                        BOOKING_STATUS.PENDING_PAYMENT
                    ]
                );

                await connection.execute(
                    `INSERT INTO bookinghistory (
                        bookingId,
                        actorId,
                        action,
                        oldStatus,
                        newStatus,
                        note
                    ) VALUES (
                        ?, ?, 'payment_success',
                        ?, ?, ?
                    )`,
                    [
                        bookingId,
                        booking.userId,
                        BOOKING_STATUS.PENDING_PAYMENT,
                        BOOKING_STATUS.PENDING,
                        `Khách hàng thanh toán tiền cọc thành công. Quán có ${timeoutSeconds} giây để xác nhận`
                    ]
                );

                bookingNotification = {
                    bookingId: Number(bookingId),
                    userId: Number(booking.userId),
                    businessId: Number(booking.businessId)
                };
            }

            // -------------------------------------------------
            // CẬP NHẬT PAYMENT ĐÃ THANH TOÁN
            // paidAt là mốc thời gian bắt đầu đếm
            // -------------------------------------------------

            await connection.execute(
                `UPDATE payments
                SET captureId = ?,
                    paymentStatus = ?,
                    paidAt = NOW(),
                    updatedAt = NOW()
                WHERE paymentId = ?
                    AND paymentType = ?`,
                [
                    captureId,
                    PAYMENT_STATUS.PAID,
                    paymentId,
                    PAYMENT_TYPE
                ]
            );

            await connection.commit();

            // -------------------------------------------------
            // GỬI SOCKET SAU KHI COMMIT
            // -------------------------------------------------

            if (bookingNotification) {
                emitNewBooking(
                    bookingNotification.bookingId,
                    bookingNotification.businessId
                );

                emitBookingStatusUpdated({
                    ...bookingNotification,
                    status: BOOKING_STATUS.PENDING,
                    message:
                        "Bạn đã thanh toán tiền cọc thành công. " +
                        `Quán có tối đa ${Math.ceil(
                            timeoutSeconds / 60
                        )} phút để xác nhận booking.`
                });
            }

            return {
                success: true,
                alreadyPaid: false,
                bookingId: Number(bookingId),
                status: BOOKING_STATUS.PENDING,
                confirmationTimeoutSeconds: timeoutSeconds
            };

        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },

    // =====================================================
    // 8. CẬP NHẬT TRẠNG THÁI GIAO DỊCH
    // =====================================================

    updatePaymentStatus: async (paymentId, status) => {
        const allowedStatuses = [
            PAYMENT_STATUS.CREATED,
            PAYMENT_STATUS.APPROVED,
            PAYMENT_STATUS.CAPTURING,
            PAYMENT_STATUS.CAPTURE_UNKNOWN,
            PAYMENT_STATUS.FAILED,
            PAYMENT_STATUS.CANCELLED
        ];

        if (!allowedStatuses.includes(status)) {
            throw new Error(
                "Trạng thái thanh toán không hợp lệ"
            );
        }

        const [result] = await pool.execute(
            `UPDATE payments
            SET paymentStatus = ?,
                updatedAt = NOW()
            WHERE paymentId = ?
                AND paymentType = ?
                AND paymentStatus <> ?`,
            [
                status,
                paymentId,
                PAYMENT_TYPE,
                PAYMENT_STATUS.PAID
            ]
        );

        return result.affectedRows > 0;
    },

    // =====================================================
    // 9. LẤY GIAO DỊCH THEO PAYMENT ID
    // =====================================================

    getPaymentById: async (paymentId, userId = null) => {
        let sql = `
            SELECT
                p.*,
                b.userId,
                b.businessId,
                b.status AS bookingStatus
            FROM payments p
            INNER JOIN booking b
                ON p.bookingId = b.bookingId
            WHERE p.paymentId = ?
                AND p.paymentType = ?
        `;

        const params = [
            paymentId,
            PAYMENT_TYPE
        ];

        if (userId !== null) {
            sql += ` AND b.userId = ?`;
            params.push(userId);
        }

        sql += ` LIMIT 1`;

        const [rows] = await pool.execute(sql, params);

        return rows[0] || null;
    },

    // =====================================================
    // 10. LẤY DANH SÁCH GIAO DỊCH CỦA BOOKING
    // =====================================================

    getPaymentsByBooking: async (bookingId, userId) => {
        const [rows] = await pool.execute(
            `SELECT
                p.*
            FROM payments p
            INNER JOIN booking b
                ON p.bookingId = b.bookingId
            WHERE p.bookingId = ?
                AND p.paymentType = ?
                AND b.userId = ?
            ORDER BY p.paymentId DESC`,
            [
                bookingId,
                PAYMENT_TYPE,
                userId
            ]
        );

        return rows;
    }
};

module.exports = bookingPaymentModel;
