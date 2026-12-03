
const { pool } = require("../configs/database");
const { getIO } = require("../configs/socket");


// THỜI GIAN KẾT THÚC
const configuredTimeout = Number(
    process.env.BOOKING_CONFIRMATION_TIMEOUT_SECONDS
);

let BOOKING_CONFIRMATION_TIMEOUT_SECONDS;

if (Number.isInteger(configuredTimeout) && configuredTimeout > 0) {
  BOOKING_CONFIRMATION_TIMEOUT_SECONDS = configuredTimeout;
} else {
  BOOKING_CONFIRMATION_TIMEOUT_SECONDS = 900;
}

// Thời gian sử dụng mặc định khi booking không có duration/endTime
const DEFAULT_BOOKING_DURATION_MINUTES = 120;

// Thời gian đệm giữa hai lượt sử dụng tài nguyên
const RESOURCE_BUFFER_MINUTES = 20;

// TRẠNG THÁI BOOKING
const BOOKING_STATUS = {
    PENDING_PAYMENT: "PENDING_PAYMENT",
    PENDING: "PENDING",
    CONFIRMED: "CONFIRMED",
    REJECTED: "REJECTED",
    CANCELLED: "CANCELLED",
    COMPLETED: "COMPLETED"
};


// Tính giờ kết thúc dự kiến.
// Ưu tiên duration được khách chọn, nếu không có thì mặc định 2 giờ.
function calculateExpectedEndTime(startTime, duration = null) {
    if (!startTime) return null;

    // "10:30:00"
    // Lấy giờ từ chuỗi thời gian
    const hour = Number(startTime.substring(0, 2));

    // Lấy phút từ chuỗi thời gian
    const minute = Number(startTime.substring(3, 5));

    let durationMinutes;
    const numericDuration = Number(duration);

    if (Number.isFinite(numericDuration) && numericDuration > 0) {
        durationMinutes = Math.round(numericDuration * 60);
    } else {
        durationMinutes = DEFAULT_BOOKING_DURATION_MINUTES;
    }

    // CHUYỂN GIỜ THÀNH PHÚT
    const totalMinutes = hour * 60 + minute + durationMinutes;

    // Kiểm tra nếu thời gian kết thúc vượt quá 24 giờ
    if (totalMinutes >= 24 * 60) {
        throw new Error("Thời gian đặt dịch vụ không được kéo dài sang ngày hôm sau!");
    }

    // Tính giờ kết thúc
    const endHour = Math.floor(totalMinutes / 60);

    // Tính phút kết thúc
    const endMinute = totalMinutes % 60;

    // Chuyển giờ thành chuỗi có 2 chữ số
    const formattedHour = String(endHour).padStart(2, "0");

    // Chuyển phút thành chuỗi có 2 chữ số
    const formattedMinute = String(endMinute).padStart(2, "0");

    // Trả về thời gian kết thúc
    return formattedHour + ":" + formattedMinute + ":00";
}

// Chuẩn hóa danh sách resourceIds
function normalizeResourceIds(resourceIds) {

    // Nếu dữ liệu không phải mảng thì trả về mảng rỗng
    if (!Array.isArray(resourceIds)) {
        return [];
    }

    // Tạo mảng để lưu các ID hợp lệ
    const result = [];

    // Duyệt từng ID trong mảng ban đầu
    for (let i = 0; i < resourceIds.length; i++) {

        // Chuyển ID thành kiểu số
        const id = Number(resourceIds[i]);

        // Kiểm tra ID phải là số nguyên dương
        if (Number.isInteger(id) && id > 0) {

            // Kiểm tra ID đã tồn tại trong mảng kết quả chưa
            if (!result.includes(id)) {

                // Nếu chưa tồn tại thì thêm vào
                result.push(id);
            }
        }
    }

    // Trả về mảng ID hợp lệ, không trùng lặp
    return result;
}

// Lấy danh sách tài nguyên đã được phân bổ
async function getAssignedResources(connection, bookingId) {
    const [rows] = await connection.execute(
        `SELECT
            sr.resourceId,
            sr.resourceName,
            sr.resourceType,
            sr.capacity,
            sr.areaName
        FROM bookingresourcedetail brd
        INNER JOIN serviceresource sr
            ON brd.resourceId = sr.resourceId
        WHERE brd.bookingId = ?
        ORDER BY sr.resourceName ASC`,
        [bookingId]
    );

    return rows;
}

// Lấy thời điểm thanh toán và thời điểm hết hạn xác nhận
async function getDepositPaidAt(connection, bookingId) {
    const [rows] = await connection.execute(
        `SELECT
            paidAt,
            UNIX_TIMESTAMP(
                DATE_ADD(
                    paidAt,
                    INTERVAL ? SECOND
                )
            ) * 1000 AS confirmationExpiresAt
        FROM payments
        WHERE bookingId = ?
            AND paymentType = 'BOOKING_DEPOSIT'
            AND paymentStatus = 'PAID'
            AND paidAt IS NOT NULL
        ORDER BY paidAt DESC, paymentId DESC
        LIMIT 1`,
        [
            BOOKING_CONFIRMATION_TIMEOUT_SECONDS,
            bookingId
        ]
    );

    return rows[0] || null;
}

// SQL lấy thời điểm hết hạn xác nhận từ thời điểm thanh toán.
function getConfirmationExpiresAtSql() {
    return `
        (
            SELECT
                UNIX_TIMESTAMP(
                    DATE_ADD(
                        p.paidAt,
                        INTERVAL ${BOOKING_CONFIRMATION_TIMEOUT_SECONDS} SECOND
                    )
                ) * 1000
            FROM payments p
            WHERE p.bookingId = b.bookingId
                AND p.paymentType = 'BOOKING_DEPOSIT'
                AND p.paymentStatus = 'PAID'
                AND p.paidAt IS NOT NULL
            ORDER BY p.paidAt DESC, p.paymentId DESC
            LIMIT 1
        ) AS confirmationExpiresAt
    `;
}


// BOOKING MODEL
const bookingModel = {

    // SOCKET

    // Gửi thông báo cho quán khi có đơn mới
    emitNewBooking: (bookingId, businessId) => {
        try {
            const io = getIO();

            // Thông tin gửi cho quán
            const data = {
                bookingId: Number(bookingId),
                businessId: Number(businessId)
            };

            console.log("[SOCKET] newBooking:", data);

            // Xác định nơi gửi thông báo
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
    },

    // Gửi thông báo khi trạng thái thay đổi (xác nhận, hủy, từ chối,...)
    emitBookingStatusUpdated: (data) => {
        try {
            const io = getIO();

            const notification = {
                bookingId: Number(data.bookingId),
                userId: Number(data.userId),
                businessId: Number(data.businessId),
                status: data.status,
                message: data.message || ""
            };

            if (Number.isInteger(notification.userId) &&  notification.userId > 0) {
                io.to(`user_${notification.userId}`).emit(
                    "bookingStatusUpdated",
                    notification
                );
            }

            if (Number.isInteger(notification.businessId) && notification.businessId > 0) {
                io.to(`business_${notification.businessId}`).emit(
                    "bookingStatusUpdated",
                    notification
                );
            }

            console.log(
                "[SOCKET] bookingStatusUpdated:",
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
    },


    // LẤY DANH SÁCH DỊCH VỤ CỦA QUÁN
    getServicesByBusinessId: async (businessId) => {
        const [rows] = await pool.execute(
            `SELECT
                bs.serviceId,
                bs.businessId,
                bs.serviceName,
                bs.description,
                bs.billingType,
                bs.requiresResource,
                bs.supportsPeople,
                bs.supportsDuration,
                bs.resourceUnitName,
                bs.status,
                bd.depositUnit,
                bd.depositValue
            FROM bookingservice bs
            LEFT JOIN bookingdeposit bd
                ON bs.serviceId = bd.serviceId
            WHERE bs.businessId = ?
                AND bs.status = 'active'
            ORDER BY bs.serviceId DESC`,
            [businessId]
        );

        return rows;
    },


    // KHÁCH HÀNG TẠO YÊU CẦU ĐẶT CHỖ
    createBooking: async (data) => {
        const connection = await pool.getConnection();

        try {
            // Bắt đầu 1 transaction
            // Những câu lênh SQL sẽ thuộc cùng 1 transaction
            await connection.beginTransaction();

            // Kiểm tra dịch vụ
            const [services] = await connection.execute(
                `SELECT
                    serviceId,
                    businessId,
                    requiresResource,
                    billingType,
                    supportsDuration,
                    supportsPeople,
                    resourceUnitName
                FROM bookingservice
                WHERE serviceId = ?
                    AND businessId = ?
                    AND status = 'active'
                LIMIT 1`,
                [data.serviceId, data.businessId]
            );

            if (services.length === 0) {
                throw new Error(
                    "Dịch vụ không tồn tại hoặc đã ngừng hoạt động"
                );
            }

            // Lấy dịch vụ đầu tiên
            const service = services[0];

            // Kiểm tra ngày đặt chỗ
            // Lấy ngày đặt chỗ
            const bookingDate = data.bookingDate;

            // Kiểm tra ngày có được nhập hay không
            if (!bookingDate) {
                throw new Error("Vui lòng chọn ngày đặt chỗ");
            }

            // Chuyển ngày thành chuỗi
            const dateString = String(bookingDate);

            // Kiểm tra định dạng ngày: YYYY-MM-DD
            const dateParts = dateString.split("-");

            if (dateParts.length !== 3) {
                throw new Error("Ngày đặt chỗ không hợp lệ");
            }

            // Lấy năm, tháng, ngày
            const year = Number(dateParts[0]);
            const month = Number(dateParts[1]);
            const day = Number(dateParts[2]);

            // Kiểm tra năm, tháng, ngày có hợp lệ không
            // Tháng được bắt đầu từ 0 (Date)
            const checkDate = new Date(Date.UTC(year, month - 1, day));

            if (checkDate.getUTCFullYear() !== year || checkDate.getUTCMonth() !== month - 1 || checkDate.getUTCDate() !== day) {
                throw new Error("Ngày đặt chỗ không hợp lệ");
            }

            // Lấy ngày hiện tại tại Việt Nam
            const today = new Intl.DateTimeFormat("en-CA", {
                timeZone: "Asia/Ho_Chi_Minh",
                year: "numeric",
                month: "2-digit",
                day: "2-digit"
            }).format(new Date());

            // Kiểm tra ngày đặt có nằm trong quá khứ không
            if (dateString < today) {
                throw new Error("Không thể đặt chỗ trong quá khứ");
            }

            // Kiểm tra thời gian
            if (service.billingType === "hourly") {
                if (!data.startTime || !data.endTime) {
                    throw new Error(
                        "Vui lòng chọn thời gian bắt đầu và kết thúc"
                    );
                }

                if (data.startTime >= data.endTime) {
                    throw new Error(
                        "Thời gian kết thúc phải sau thời gian bắt đầu"
                    );
                }
            }

            // Kiểm tra số người
            let people = null;

            if (Number(service.supportsPeople) === 1) {
                const numberOfPeople = Number(data.numberOfPeople);

                if (
                    !Number.isInteger(numberOfPeople) ||
                    numberOfPeople < 1
                ) {
                    throw new Error("Số lượng người không hợp lệ");
                }

                people = numberOfPeople;
            }

            // Kiểm tra số lượng tài nguyên
            let requestedResourceQuantity = 1;

            // Kiểm tra khi số lượng tài nguyên không tính theo số người
            if ( Number(service.requiresResource) === 1 && Number(service.supportsPeople) !== 1 ) {
                requestedResourceQuantity = Number(
                    data.requestedResourceQuantity
                );

                if (
                    !Number.isInteger(requestedResourceQuantity) ||
                    requestedResourceQuantity < 1
                ) {
                    throw new Error(
                        `Số lượng ${service.resourceUnitName || "tài nguyên"} không hợp lệ`
                    );
                }
            }

            // Kiểm tra thời lượng
            let duration = null;

            if (Number(service.supportsDuration) === 1) {
                if ( data.duration !== null && data.duration !== undefined &&  data.duration !== "" ) {
                    duration = Number(data.duration);

                    if ( !Number.isFinite(duration) || duration < 0.5 || duration > 24 ) {
                        throw new Error(
                            "Thời lượng sử dụng phải từ 0.5 đến 24 giờ"
                        );
                    }
                }
            }

            // XÁC ĐỊNH GIỜ KẾT THÚC
            let endTimeToSave = data.endTime || null;

            // Nếu khách không gửi endTime nhưng có startTime,
            // tự tính giờ kết thúc dựa trên duration.
            // Nếu không có duration thì mặc định 2 tiếng.
            if (!endTimeToSave && data.startTime) {
                endTimeToSave = calculateExpectedEndTime(
                    data.startTime,
                    duration
                );
            }

            // Tạo booking
            const [result] = await connection.execute(
                `INSERT INTO booking (
                    userId,
                    businessId,
                    serviceId,
                    resourceId,
                    requestedResourceQuantity,
                    customerName,
                    customerPhone,
                    bookingDate,
                    startTime,
                    endTime,
                    duration,
                    numberOfPeople,
                    serviceOption,
                    areaPreference,
                    customerNote,
                    status
                ) VALUES (
                    ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                    'PENDING_PAYMENT'
                )`,
                [
                    data.userId,
                    data.businessId,
                    data.serviceId,
                    requestedResourceQuantity,
                    data.customerName,
                    data.customerPhone,
                    bookingDate,
                    data.startTime,
                    endTimeToSave,
                    duration,
                    people,
                    data.serviceOption || null,
                    data.areaPreference || null,
                    data.customerNote || null
                ]
            );


            // Lưu lại lịch sử
            await connection.execute(
                `INSERT INTO bookinghistory (
                    bookingId,
                    actorId,
                    action,
                    oldStatus,
                    newStatus,
                    note
                ) VALUES (?, ?, 'created', NULL, 'PENDING_PAYMENT', ?)`,
                [
                    result.insertId,
                    data.userId,
                    "Khách hàng tạo yêu cầu, đang chờ thanh toán tiền cọc"
                ]
            );

            // Xác nhận transaction
            await connection.commit();

            return {
                bookingId: result.insertId,
                requestedResourceQuantity,
                startTime: data.startTime || null,
                endTime: endTimeToSave,
                duration,
                status: BOOKING_STATUS.PENDING_PAYMENT
            };

        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },


    // XÁC NHẬN ĐƠN ĐÃ THANH TOÁN THÀNH CÔNG
    markBookingPaid: async (bookingId) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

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
                throw new Error("Không tìm thấy lượt đặt chỗ");
            }

            const booking = bookings[0];

            const paymentInfo = await getDepositPaidAt(
                connection,
                bookingId
            );

            if (!paymentInfo) {
                throw new Error(
                    "Chưa tìm thấy giao dịch thanh toán tiền cọc thành công"
                );
            }

            const confirmationExpiresAt = Number( paymentInfo.confirmationExpiresAt  );

            if ( !Number.isFinite(confirmationExpiresAt) || confirmationExpiresAt <= 0) {
                throw new Error(
                    "Không xác định được thời điểm hết hạn xác nhận booking"
                );
            }

            if (booking.status === BOOKING_STATUS.PENDING) {
                await connection.commit();

                return {
                    bookingId: Number(bookingId),
                    status: BOOKING_STATUS.PENDING,
                    paidAt: paymentInfo.paidAt,
                    confirmationExpiresAt,
                    confirmationTimeoutSeconds:
                        BOOKING_CONFIRMATION_TIMEOUT_SECONDS,
                    alreadyPaid: true
                };
            }

            if (booking.status !== BOOKING_STATUS.PENDING_PAYMENT) {
                throw new Error(
                    "Booking không ở trạng thái chờ thanh toán"
                );
            }

            await connection.execute(
                `UPDATE booking
                SET status = 'PENDING',
                    updatedAt = NOW()
                WHERE bookingId = ?`,
                [bookingId]
            );

            await connection.execute(
                `INSERT INTO bookinghistory (
                    bookingId,
                    actorId,
                    action,
                    oldStatus,
                    newStatus,
                    note
                ) VALUES (?, ?, 'payment_success', 'PENDING_PAYMENT', 'PENDING', ?)`,
                [
                    bookingId,
                    booking.userId,
                    "Thanh toán tiền cọc thành công."
                ]
            );

            await connection.commit();

            bookingModel.emitNewBooking(
                booking.bookingId,
                booking.businessId
            );

            bookingModel.emitBookingStatusUpdated({
                bookingId: booking.bookingId,
                userId: booking.userId,
                businessId: booking.businessId,
                status: BOOKING_STATUS.PENDING,
                message:
                    `Bạn đã thanh toán tiền cọc thành công. ` +
                    `Quán có tối đa ${Math.ceil(
                        BOOKING_CONFIRMATION_TIMEOUT_SECONDS / 60
                    )} phút để xác nhận booking.`
            });

            return {
                bookingId: Number(bookingId),
                status: BOOKING_STATUS.PENDING,
                paidAt: paymentInfo.paidAt,
                confirmationExpiresAt,
                confirmationTimeoutSeconds:
                    BOOKING_CONFIRMATION_TIMEOUT_SECONDS,
                alreadyPaid: false
            };

        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },

    // KHÁCH HÀNG XEM DANH SÁCH BOOKING
    getBookingsByUserId: async (userId) => {
        const [rows] = await pool.execute(
            `SELECT
                b.*,

                DATE_FORMAT(
                    b.bookingDate,
                    '%Y-%m-%d'
                ) AS bookingDateFormatted,

                bs.serviceName,
                bs.billingType,
                bs.resourceUnitName,

                bu.businessName,

                (
                    SELECT p.paidAt
                    FROM payments p
                    WHERE p.bookingId = b.bookingId
                        AND p.paymentType = 'BOOKING_DEPOSIT'
                        AND p.paymentStatus = 'PAID'
                        AND p.paidAt IS NOT NULL
                    ORDER BY p.paidAt DESC, p.paymentId DESC
                    LIMIT 1
                ) AS depositPaidAt,

                
                ${getConfirmationExpiresAtSql()},

                (
                    SELECT p.amount
                    FROM payments p
                    WHERE p.bookingId = b.bookingId
                        AND p.paymentType = 'BOOKING_DEPOSIT'
                        AND p.paymentStatus IN ('PAID', 'REFUNDED')
                    ORDER BY p.paidAt DESC, p.paymentId DESC
                    LIMIT 1
                ) AS depositAmount,

                (
                    SELECT p.currency
                    FROM payments p
                    WHERE p.bookingId = b.bookingId
                        AND p.paymentType = 'BOOKING_DEPOSIT'
                        AND p.paymentStatus IN ('PAID', 'REFUNDED')
                    ORDER BY p.paidAt DESC, p.paymentId DESC
                    LIMIT 1
                ) AS depositCurrency,

                (
                    SELECT p.originalAmount
                    FROM payments p
                    WHERE p.bookingId = b.bookingId
                        AND p.paymentType = 'BOOKING_DEPOSIT'
                        AND p.paymentStatus IN ('PAID', 'REFUNDED')
                    ORDER BY p.paidAt DESC, p.paymentId DESC
                    LIMIT 1
                ) AS depositOriginalAmount,

                (
                    SELECT p.originalCurrency
                    FROM payments p
                    WHERE p.bookingId = b.bookingId
                        AND p.paymentType = 'BOOKING_DEPOSIT'
                        AND p.paymentStatus IN ('PAID', 'REFUNDED')
                    ORDER BY p.paidAt DESC, p.paymentId DESC
                    LIMIT 1
                ) AS depositOriginalCurrency,

                (
                    SELECT p.paymentStatus
                    FROM payments p
                    WHERE p.bookingId = b.bookingId
                        AND p.paymentType = 'BOOKING_DEPOSIT'
                    ORDER BY p.createdAt DESC, p.paymentId DESC
                    LIMIT 1
                ) AS paymentStatus,

                (
                    SELECT GROUP_CONCAT(
                        sr.resourceName
                        ORDER BY sr.resourceName
                        SEPARATOR ', '
                    )
                    FROM bookingresourcedetail brd
                    INNER JOIN serviceresource sr
                        ON brd.resourceId = sr.resourceId
                    WHERE brd.bookingId = b.bookingId
                ) AS resourceNames

            FROM booking b

            LEFT JOIN bookingservice bs
                ON b.serviceId = bs.serviceId
                AND b.businessId = bs.businessId

            LEFT JOIN businesses bu
                ON b.businessId = bu.businessId

            WHERE b.userId = ?

            ORDER BY b.createdAt DESC`,
            [userId]
        );

        return rows.map(item => ({
            ...item,
            bookingDate: item.bookingDateFormatted,
            confirmationExpiresAt:
                item.confirmationExpiresAt !== null
                    ? Number(item.confirmationExpiresAt)
                    : null
        }));
    },

    //  KHÁCH HÀNG XEM CHI TIẾT BOOKING
    getBookingByUser: async (bookingId, userId) => {
        const [rows] = await pool.execute(
            `SELECT
                b.*,

                DATE_FORMAT(
                    b.bookingDate,
                    '%Y-%m-%d'
                ) AS bookingDateFormatted,

                bs.serviceName,
                bs.description AS serviceDescription,
                bs.billingType,
                bs.requiresResource,
                bs.supportsPeople,
                bs.resourceUnitName,

                bu.businessName,

                (
                    SELECT p.paidAt
                    FROM payments p
                    WHERE p.bookingId = b.bookingId
                        AND p.paymentType = 'BOOKING_DEPOSIT'
                        AND p.paymentStatus = 'PAID'
                        AND p.paidAt IS NOT NULL
                    ORDER BY p.paidAt DESC, p.paymentId DESC
                    LIMIT 1
                ) AS depositPaidAt,

                ${getConfirmationExpiresAtSql()}

            FROM booking b

            LEFT JOIN bookingservice bs
                ON b.serviceId = bs.serviceId
                AND b.businessId = bs.businessId

            LEFT JOIN businesses bu
                ON b.businessId = bu.businessId

            WHERE b.bookingId = ?
                AND b.userId = ?

            LIMIT 1`,
            [bookingId, userId]
        );

        if (!rows[0]) return null;

        const resources = await getAssignedResources(
            pool,
            bookingId
        );

        return {
            ...rows[0],
            bookingDate: rows[0].bookingDateFormatted,
            confirmationExpiresAt:
                rows[0].confirmationExpiresAt !== null
                    ? Number(rows[0].confirmationExpiresAt)
                    : null,
            resources
        };
    },

    //  QUÁN XEM DANH SÁCH BOOKING
    getBookingsByBusinessId: async (
        businessId,
        status = null
    ) => {
        let sql = `
            SELECT
                b.*,

                DATE_FORMAT(
                    b.bookingDate,
                    '%Y-%m-%d'
                ) AS bookingDateFormatted,

                bs.serviceName,
                bs.billingType,
                bs.requiresResource,
                bs.supportsPeople,
                bs.resourceUnitName,

                (
                    SELECT p.paymentStatus
                    FROM payments p
                    WHERE p.bookingId = b.bookingId
                        AND p.paymentType = 'BOOKING_DEPOSIT'
                    ORDER BY p.createdAt DESC, p.paymentId DESC
                    LIMIT 1
                ) AS paymentStatus,

                (
                    SELECT p.paidAt
                    FROM payments p
                    WHERE p.bookingId = b.bookingId
                        AND p.paymentType = 'BOOKING_DEPOSIT'
                        AND p.paymentStatus = 'PAID'
                        AND p.paidAt IS NOT NULL
                    ORDER BY p.paidAt DESC, p.paymentId DESC
                    LIMIT 1
                ) AS paymentPaidAt,

                ${getConfirmationExpiresAtSql()},

                (
                    SELECT GROUP_CONCAT(
                        sr.resourceName
                        ORDER BY sr.resourceName
                        SEPARATOR ', '
                    )
                    FROM bookingresourcedetail brd
                    INNER JOIN serviceresource sr
                        ON brd.resourceId = sr.resourceId
                    WHERE brd.bookingId = b.bookingId
                ) AS resourceNames

            FROM booking b

            LEFT JOIN bookingservice bs
                ON b.serviceId = bs.serviceId
                AND b.businessId = bs.businessId

            WHERE b.businessId = ?
                AND b.status <> 'PENDING_PAYMENT'
        `;

        const params = [businessId];

        if (status) {
            sql += ` AND b.status = ?`;
            params.push(String(status).toUpperCase());
        }

        sql += ` ORDER BY b.createdAt DESC`;

        const [rows] = await pool.execute(sql, params);

        return rows.map(item => ({
            ...item,
            bookingDate: item.bookingDateFormatted,
            confirmationExpiresAt:
                item.confirmationExpiresAt !== null
                    ? Number(item.confirmationExpiresAt)
                    : null
        }));
    },


    // QUÁN XEM CHI TIẾT BOOKING
    getBookingByBusiness: async (
        bookingId,
        businessId
    ) => {
        const [rows] = await pool.execute(
            `SELECT
                b.*,

                DATE_FORMAT(
                    b.bookingDate,
                    '%Y-%m-%d'
                ) AS bookingDateFormatted,

                bs.serviceName,
                bs.description AS serviceDescription,
                bs.billingType,
                bs.requiresResource,
                bs.supportsPeople,
                bs.resourceUnitName,

                (
                    SELECT p.paidAt
                    FROM payments p
                    WHERE p.bookingId = b.bookingId
                        AND p.paymentType = 'BOOKING_DEPOSIT'
                        AND p.paymentStatus = 'PAID'
                        AND p.paidAt IS NOT NULL
                    ORDER BY p.paidAt DESC, p.paymentId DESC
                    LIMIT 1
                ) AS depositPaidAt,

                ${getConfirmationExpiresAtSql()}

            FROM booking b

            INNER JOIN bookingservice bs
                ON b.serviceId = bs.serviceId
                AND b.businessId = bs.businessId

            WHERE b.bookingId = ?
                AND b.businessId = ?
                AND b.status <> 'PENDING_PAYMENT'

            LIMIT 1`,
            [bookingId, businessId]
        );

        if (!rows[0]) return null;

        const resources = await getAssignedResources(
            pool,
            bookingId
        );

        return {
            ...rows[0],
            bookingDate: rows[0].bookingDateFormatted,
            confirmationExpiresAt:
                rows[0].confirmationExpiresAt !== null
                    ? Number(rows[0].confirmationExpiresAt)
                    : null,
            resources
        };
    },

    // QUÁN XÁC NHẬN VÀ PHÂN BỔ TÀI NGUYÊN
    confirmBooking: async (data) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            // Lấy thong tin và kiểm tra thời hạn
            const [bookings] = await connection.execute(
                `SELECT
                    b.*,

                    (
                        SELECT p.paidAt
                        FROM payments p
                        WHERE p.bookingId = b.bookingId
                            AND p.paymentType = 'BOOKING_DEPOSIT'
                            AND p.paymentStatus = 'PAID'
                            AND p.paidAt IS NOT NULL
                        ORDER BY p.paidAt DESC, p.paymentId DESC
                        LIMIT 1
                    ) AS depositPaidAt,

                    CASE
                        WHEN (
                            SELECT p.paidAt
                            FROM payments p
                            WHERE p.bookingId = b.bookingId
                                AND p.paymentType = 'BOOKING_DEPOSIT'
                                AND p.paymentStatus = 'PAID'
                                AND p.paidAt IS NOT NULL
                            ORDER BY p.paidAt DESC, p.paymentId DESC
                            LIMIT 1
                        ) IS NULL
                        OR DATE_ADD(
                            (
                                SELECT p.paidAt
                                FROM payments p
                                WHERE p.bookingId = b.bookingId
                                    AND p.paymentType = 'BOOKING_DEPOSIT'
                                    AND p.paymentStatus = 'PAID'
                                    AND p.paidAt IS NOT NULL
                                ORDER BY p.paidAt DESC, p.paymentId DESC
                                LIMIT 1
                            ),
                            INTERVAL ? SECOND
                        ) <= NOW()
                        THEN 1
                        ELSE 0
                    END AS isConfirmationExpired,

                    bs.requiresResource,
                    bs.billingType,
                    bs.supportsPeople,
                    bs.resourceUnitName

                FROM booking b

                INNER JOIN bookingservice bs
                    ON b.serviceId = bs.serviceId
                    AND b.businessId = bs.businessId

                WHERE b.bookingId = ?
                    AND b.businessId = ?

                LIMIT 1
                FOR UPDATE`,
                [
                    BOOKING_CONFIRMATION_TIMEOUT_SECONDS,
                    data.bookingId,
                    data.businessId
                ]
            );

            if (bookings.length === 0) {
                throw new Error(
                    "Không tìm thấy yêu cầu đặt chỗ"
                );
            }

            const booking = bookings[0];

            if (booking.status !== BOOKING_STATUS.PENDING) {
                throw new Error(
                    "Yêu cầu đặt chỗ không còn ở trạng thái chờ xác nhận"
                );
            }

            if (Number(booking.isConfirmationExpired) === 1) {
                throw new Error(
                    "Booking đã hết thời gian chờ xác nhận. Vui lòng tải lại danh sách."
                );
            }

            let resourceIds = [];

            // Phân bổ tài nguyên
            if (Number(booking.requiresResource) === 1) {
                resourceIds = normalizeResourceIds(
                    data.resourceIds ||
                    (data.resourceId ? [data.resourceId] : [])
                );

                if (resourceIds.length === 0) {
                    throw new Error(
                        "Vui lòng chọn tài nguyên cần phân bổ"
                    );
                }

                if (Number(booking.supportsPeople) !== 1) {
                    if (
                        resourceIds.length !==
                        Number(booking.requestedResourceQuantity)
                    ) {
                        throw new Error(
                            `Khách yêu cầu ${booking.requestedResourceQuantity} ${booking.resourceUnitName || "tài nguyên"}. Vui lòng phân bổ đúng số lượng`
                        );
                    }
                }

                // Tạo mảng lưu resourceId và chuyển thành chuỗi
                const placeholders = resourceIds
                    .map(() => "?")
                    .join(",");

                const [resources] = await connection.execute(
                    `SELECT *
                    FROM serviceresource
                    WHERE resourceId IN (${placeholders})
                        AND serviceId = ?
                        AND status = 'active'
                    ORDER BY resourceId
                    FOR UPDATE`,
                    [...resourceIds, booking.serviceId]
                );

                if (resources.length !== resourceIds.length) {
                    throw new Error(
                        "Có tài nguyên không tồn tại, không thuộc dịch vụ hoặc đã ngừng hoạt động"
                    );
                }

                // Kiểm tra sức chứa
                if (Number(booking.supportsPeople) === 1) {
                    const hasUnknownCapacity = resources.some(
                        resource => resource.capacity === null
                    );

                    if (hasUnknownCapacity) {
                        throw new Error(
                            "Vui lòng cấu hình sức chứa cho tất cả tài nguyên trước khi phân bổ"
                        );
                    }

                    const totalCapacity = resources.reduce(
                        (total, resource) =>
                            total + Number(resource.capacity || 0),
                        0
                    );

                    if (
                        totalCapacity <
                        Number(booking.numberOfPeople || 0)
                    ) {
                        throw new Error(
                            "Tổng sức chứa của các tài nguyên không đủ số người"
                        );
                    }
                }

                // Kiểm tra trùng lịch và thời gian đệm
                const expectedEndTime =
                    booking.endTime ||
                    calculateExpectedEndTime(
                        booking.startTime,
                        booking.duration
                    );

                for (const resourceId of resourceIds) {
                    const [conflicts] = await connection.execute(
                        `SELECT b.bookingId
                        FROM booking b
                        WHERE b.bookingId <> ?
                            AND b.bookingDate = ?
                            AND b.status = 'CONFIRMED'
                            AND (
                                b.resourceId = ?
                                OR EXISTS (
                                    SELECT 1
                                    FROM bookingresourcedetail brd
                                    WHERE brd.bookingId = b.bookingId
                                        AND brd.resourceId = ?
                                )
                            )
                            AND (
                                b.startTime IS NULL
                                OR ? IS NULL
                                OR (
                                    b.startTime < ?
                                    AND ADDTIME(
                                        COALESCE(
                                            b.endTime,
                                            ADDTIME(
                                                b.startTime,
                                                SEC_TO_TIME(? * 60)
                                            )
                                        ),
                                        SEC_TO_TIME(? * 60)
                                    ) > ?
                                )
                            )
                        LIMIT 1
                        FOR UPDATE`,
                        [
                            booking.bookingId,
                            booking.bookingDate,
                            resourceId,
                            resourceId,
                            booking.startTime,
                            expectedEndTime,
                            DEFAULT_BOOKING_DURATION_MINUTES,
                            RESOURCE_BUFFER_MINUTES,
                            booking.startTime
                        ]
                    );

                    if (conflicts.length > 0) {
                        throw new Error(
                            "Có tài nguyên đã được đặt hoặc chưa hết thời gian đệm"
                        );
                    }
                }
            }

            // Cập nhật booking
            const firstResourceId =
                resourceIds.length > 0
                    ? resourceIds[0]
                    : null;

            await connection.execute(
                `UPDATE booking
                SET status = 'CONFIRMED',
                    resourceId = ?,
                    handledBy = ?,
                    confirmedAt = NOW(),
                    updatedAt = NOW()
                WHERE bookingId = ?`,
                [
                    firstResourceId,
                    data.handledBy,
                    data.bookingId
                ]
            );

            // Lưu danh sách tài nguyên
            if (resourceIds.length > 0) {
                const values = resourceIds
                    .map(() => "(?, ?)")
                    .join(",");

                const params = [];

                resourceIds.forEach(resourceId => {
                    params.push(data.bookingId, resourceId);
                });

                await connection.execute(
                    `INSERT INTO bookingresourcedetail (
                        bookingId,
                        resourceId
                    ) VALUES ${values}`,
                    params
                );
            }

            // Lưu lịch sử xác nhận
            await connection.execute(
                `INSERT INTO bookinghistory (
                    bookingId,
                    actorId,
                    action,
                    oldStatus,
                    newStatus,
                    note
                ) VALUES (?, ?, 'confirmed', 'PENDING', 'CONFIRMED', ?)`,
                [
                    data.bookingId,
                    data.handledBy,
                    "Quán đã xác nhận yêu cầu đặt chỗ"
                ]
            );

            // Lưu lịch sử phân bổ tài nguyên
            if (resourceIds.length > 0) {
                const assignedResources =
                    await getAssignedResources(
                        connection,
                        data.bookingId
                    );

                const resourceNames = assignedResources
                    .map(resource => resource.resourceName)
                    .join(", ");

                await connection.execute(
                    `INSERT INTO bookinghistory (
                        bookingId,
                        actorId,
                        action,
                        oldStatus,
                        newStatus,
                        note
                    ) VALUES (?, ?, 'resource_assigned', ?, ?, ?)`,
                    [
                        data.bookingId,
                        data.handledBy,
                        BOOKING_STATUS.CONFIRMED,
                        BOOKING_STATUS.CONFIRMED,
                        `Quán đã phân bổ tài nguyên: ${resourceNames}`
                    ]
                );
            }

            await connection.commit();

            bookingModel.emitBookingStatusUpdated({
                bookingId: booking.bookingId,
                userId: booking.userId,
                businessId: booking.businessId,
                status: BOOKING_STATUS.CONFIRMED,
                message: "Quán đã chấp nhận yêu cầu đặt chỗ của bạn."
            });

            return {
                bookingId: data.bookingId,
                resourceIds,
                status: BOOKING_STATUS.CONFIRMED
            };

        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },

    //  QUÁN TỪ CHỐI BOOKING
    rejectBooking: async (data) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const [bookings] = await connection.execute(
                `SELECT
                    b.bookingId,
                    b.userId,
                    b.businessId,
                    b.status,

                    (
                        SELECT p.paidAt
                        FROM payments p
                        WHERE p.bookingId = b.bookingId
                            AND p.paymentType = 'BOOKING_DEPOSIT'
                            AND p.paymentStatus = 'PAID'
                            AND p.paidAt IS NOT NULL
                        ORDER BY p.paidAt DESC, p.paymentId DESC
                        LIMIT 1
                    ) AS depositPaidAt,

                    CASE
                        WHEN (
                            SELECT p.paidAt
                            FROM payments p
                            WHERE p.bookingId = b.bookingId
                                AND p.paymentType = 'BOOKING_DEPOSIT'
                                AND p.paymentStatus = 'PAID'
                                AND p.paidAt IS NOT NULL
                            ORDER BY p.paidAt DESC, p.paymentId DESC
                            LIMIT 1
                        ) IS NULL
                        OR DATE_ADD(
                            (
                                SELECT p.paidAt
                                FROM payments p
                                WHERE p.bookingId = b.bookingId
                                    AND p.paymentType = 'BOOKING_DEPOSIT'
                                    AND p.paymentStatus = 'PAID'
                                    AND p.paidAt IS NOT NULL
                                ORDER BY p.paidAt DESC, p.paymentId DESC
                                LIMIT 1
                            ),
                            INTERVAL ? SECOND
                        ) <= NOW()
                        THEN 1
                        ELSE 0
                    END AS isConfirmationExpired

                FROM booking b

                WHERE b.bookingId = ?
                    AND b.businessId = ?

                LIMIT 1
                FOR UPDATE`,
                [
                    BOOKING_CONFIRMATION_TIMEOUT_SECONDS,
                    data.bookingId,
                    data.businessId
                ]
            );

            if (bookings.length === 0) {
                throw new Error(
                    "Không tìm thấy yêu cầu đặt chỗ"
                );
            }

            const booking = bookings[0];

            if (booking.status !== BOOKING_STATUS.PENDING) {
                throw new Error(
                    "Chỉ có thể từ chối yêu cầu đang chờ xác nhận"
                );
            }

            if (Number(booking.isConfirmationExpired) === 1) {
                throw new Error(
                    "Booking đã hết thời gian chờ xác nhận. Hệ thống sẽ xử lý hoàn tiền."
                );
            }

            await connection.execute(
                `UPDATE booking
                SET status = 'REJECTED',
                    rejectionReason = ?,
                    handledBy = ?,
                    rejectedAt = NOW(),
                    updatedAt = NOW()
                WHERE bookingId = ?`,
                [
                    data.rejectionReason || null,
                    data.handledBy,
                    data.bookingId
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
                ) VALUES (?, ?, 'rejected', 'PENDING', 'REJECTED', ?)`,
                [
                    data.bookingId,
                    data.handledBy,
                    data.rejectionReason ||
                        "Quán từ chối yêu cầu đặt chỗ"
                ]
            );

            await connection.commit();

            bookingModel.emitBookingStatusUpdated({
                bookingId: booking.bookingId,
                userId: booking.userId,
                businessId: booking.businessId,
                status: BOOKING_STATUS.REJECTED,
                message: data.rejectionReason
                    ? `Quán đã từ chối yêu cầu đặt chỗ. Lý do: ${data.rejectionReason}`
                    : "Quán đã từ chối yêu cầu đặt chỗ của bạn."
            });

            return {
                bookingId: data.bookingId,
                status: BOOKING_STATUS.REJECTED
            };

        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },


    //  KHÁCH HÀNG HỦY
    cancelBooking: async (bookingId, userId) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const [bookings] = await connection.execute(
                `SELECT
                    bookingId,
                    status
                FROM booking
                WHERE bookingId = ?
                    AND userId = ?
                LIMIT 1
                FOR UPDATE`,
                [bookingId, userId]
            );

            if (bookings.length === 0) {
                throw new Error(
                    "Không tìm thấy yêu cầu đặt chỗ"
                );
            }

            const booking = bookings[0];

            if (booking.status !== BOOKING_STATUS.PENDING_PAYMENT) {
                throw new Error(
                    "Booking đã thanh toán. Vui lòng sử dụng chức năng hủy và hoàn tiền"
                );
            }

            await connection.execute(
                `UPDATE booking
                SET status = 'CANCELLED',
                    updatedAt = NOW()
                WHERE bookingId = ?`,
                [bookingId]
            );

            await connection.execute(
                `INSERT INTO bookinghistory (
                    bookingId,
                    actorId,
                    action,
                    oldStatus,
                    newStatus,
                    note
                ) VALUES (?, ?, 'cancelled', 'PENDING_PAYMENT', 'CANCELLED', ?)`,
                [
                    bookingId,
                    userId,
                    "Khách hàng hủy booking trước khi thanh toán tiền cọc"
                ]
            );

            await connection.commit();

            return {
                bookingId,
                status: BOOKING_STATUS.CANCELLED
            };

        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },


    // TÍNH TIỀN CỌC BOOKING
    calculateBookingDeposit: async (bookingId) => {
        const [rows] = await pool.execute(
            `SELECT
                b.bookingId,
                b.numberOfPeople,
                b.requestedResourceQuantity,
                b.duration,
                b.startTime,
                b.endTime,
                b.resourceId,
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
            throw new Error(
                "Không tìm thấy lượt đặt chỗ"
            );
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

        if (!Number.isFinite(depositValue) || depositValue < 0) {
            throw new Error("Giá trị tiền cọc không hợp lệ");
        }

        let amount = 0;

        switch (booking.depositUnit) {
            case "FIXED":
                amount = depositValue;
                break;

            case "PERSON": {
                const people = Number(booking.numberOfPeople || 0);

                if (!Number.isInteger(people) || people < 1) {
                    throw new Error(
                        "Không xác định được số người để tính tiền cọc"
                    );
                }

                amount = depositValue * people;
                break;
            }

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

                if (duration <= 0) {
                    throw new Error(
                        "Không xác định được thời lượng sử dụng"
                    );
                }

                amount = depositValue * duration;
                break;
            }

            case "RESOURCE": {
                if (Number(booking.supportsPeople) === 1) {
                    throw new Error(
                        "Dịch vụ tính theo số người không thể tính cọc theo tài nguyên trước khi quán phân bổ. Hãy cấu hình tiền cọc theo PERSON, HOUR hoặc FIXED"
                    );
                }

                const resourceCount = Number(
                    booking.requestedResourceQuantity || 0
                );

                if (
                    !Number.isInteger(resourceCount) ||
                    resourceCount < 1
                ) {
                    throw new Error(
                        "Số lượng tài nguyên khách yêu cầu không hợp lệ"
                    );
                }

                amount = depositValue * resourceCount;
                break;
            }

            default:
                throw new Error(
                    "Đơn vị tính tiền cọc không hợp lệ"
                );
        }

        return {
            depositUnit: booking.depositUnit,
            depositValue,
            amount: Math.round(amount * 100) / 100
        };
    },

    // LẤY TÀI NGUYÊN THEO ĐƠN
    getResourcesByBooking: async (
        businessId,
        bookingId
    ) => {
        const [bookings] = await pool.execute(
            `SELECT
                b.bookingId,
                b.businessId,
                b.serviceId,
                b.bookingDate,
                b.startTime,
                b.endTime,
                b.duration,
                b.numberOfPeople,
                b.requestedResourceQuantity,
                b.status,
                bs.billingType,
                bs.requiresResource,
                bs.supportsPeople,
                bs.resourceUnitName

            FROM booking b

            INNER JOIN bookingservice bs
                ON b.serviceId = bs.serviceId
                AND b.businessId = bs.businessId

            WHERE b.bookingId = ?
                AND b.businessId = ?
                AND b.status <> 'PENDING_PAYMENT'

            LIMIT 1`,
            [bookingId, businessId]
        );

        if (bookings.length === 0) {
            throw new Error(
                "Không tìm thấy lượt đặt chỗ"
            );
        }

        const booking = bookings[0];

        if (Number(booking.requiresResource) !== 1) {
            return [];
        }

        const expectedEndTime =
            booking.endTime ||
            calculateExpectedEndTime(
                booking.startTime,
                booking.duration
            );

        const [resources] = await pool.execute(
            `SELECT
                sr.resourceId,
                sr.serviceId,
                sr.resourceName,
                sr.resourceType,
                sr.capacity,
                sr.areaName,
                sr.description,
                sr.status AS resourceStatus,

                CASE
                    WHEN sr.status <> 'active'
                        THEN 'inactive'

                    WHEN EXISTS (
                        SELECT 1
                        FROM booking b
                        WHERE b.bookingDate = ?
                            AND b.bookingId <> ?
                            AND b.status = 'CONFIRMED'
                            AND (
                                b.resourceId = sr.resourceId
                                OR EXISTS (
                                    SELECT 1
                                    FROM bookingresourcedetail brd
                                    WHERE brd.bookingId = b.bookingId
                                        AND brd.resourceId = sr.resourceId
                                )
                            )
                            AND (
                                b.startTime IS NULL
                                OR ? IS NULL
                                OR (
                                    b.startTime < ?
                                    AND ADDTIME(
                                        COALESCE(
                                            b.endTime,
                                            ADDTIME(
                                                b.startTime,
                                                SEC_TO_TIME(? * 60)
                                            )
                                        ),
                                        SEC_TO_TIME(? * 60)
                                    ) > ?
                                )
                            )
                    )
                        THEN 'booked'

                    ELSE 'available'
                END AS availabilityStatus

            FROM serviceresource sr

            WHERE sr.serviceId = ?

            ORDER BY sr.resourceName ASC`,
            [
                booking.bookingDate,
                booking.bookingId,
                booking.startTime,
                expectedEndTime,
                DEFAULT_BOOKING_DURATION_MINUTES,
                RESOURCE_BUFFER_MINUTES,
                booking.startTime,
                booking.serviceId
            ]
        );

        return resources;
    },

    // LẤY THÔNG TIN BOOKING ĐỂ GỬI THÔNG BÁO
    getBookingNotificationInfo: async (bookingId) => {
        const [rows] = await pool.execute(
            `SELECT
                b.bookingId,
                b.userId,
                b.businessId,
                b.customerName,
                bs.serviceName,
                bu.userId AS businessOwnerId,
                bu.businessName

            FROM booking b

            INNER JOIN bookingservice bs
                ON b.serviceId = bs.serviceId
                AND b.businessId = bs.businessId

            INNER JOIN businesses bu
                ON b.businessId = bu.businessId

            WHERE b.bookingId = ?

            LIMIT 1`,
            [bookingId]
        );

        return rows[0] || null;
    },


    // LẤY BOOKING QUÁ THỜI GIAN CHỜ XÁC NHẬN
    getExpiredConfirmationBookings: async (limit = 100) => {
        const batchSize = Math.max(
            1,
            Math.min(1000, Number.parseInt(limit, 10) || 100)
        );

        const [rows] = await pool.execute(
            `SELECT
                b.bookingId,
                b.userId,
                b.businessId,
                b.status,
                p.paymentId,
                p.paidAt

            FROM booking b

            INNER JOIN payments p
                ON p.bookingId = b.bookingId
                AND p.paymentType = 'BOOKING_DEPOSIT'
                AND p.paymentStatus = 'PAID'
                AND p.paidAt IS NOT NULL

            WHERE b.status = 'PENDING'

                AND p.paymentId = (
                    SELECT p2.paymentId
                    FROM payments p2
                    WHERE p2.bookingId = b.bookingId
                        AND p2.paymentType = 'BOOKING_DEPOSIT'
                        AND p2.paymentStatus = 'PAID'
                        AND p2.paidAt IS NOT NULL
                    ORDER BY p2.paidAt DESC, p2.paymentId DESC
                    LIMIT 1
                )

                AND DATE_ADD(
                    p.paidAt,
                    INTERVAL ? SECOND
                ) <= NOW()

            ORDER BY p.paidAt ASC, b.bookingId ASC

            LIMIT ${batchSize}`,
            [BOOKING_CONFIRMATION_TIMEOUT_SECONDS]
        );

        return rows;
    }
};

module.exports = bookingModel;
