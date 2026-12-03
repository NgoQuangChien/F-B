
const { pool } = require("../configs/database");
const { getIO } = require("../configs/socket");
const crypto = require("crypto");

// ==========================================
// CẤU HÌNH
// ==========================================

const VND_PER_USD = 25000;

const CONFIRMATION_TIMEOUT_SECONDS = Number(
    process.env.ORDER_CONFIRMATION_TIMEOUT_SECONDS || 900
);

if (
    !Number.isSafeInteger(CONFIRMATION_TIMEOUT_SECONDS) ||
    CONFIRMATION_TIMEOUT_SECONDS <= 0
) {
    throw new Error("ORDER_CONFIRMATION_TIMEOUT_SECONDS không hợp lệ");
}

const SHIPPING_BASE_DISTANCE_KM = Number(
    process.env.SHIPPING_BASE_DISTANCE_KM || 2
);

const SHIPPING_BASE_FEE = Number(
    process.env.SHIPPING_BASE_FEE || 5000
);

const SHIPPING_EXTRA_FEE_PER_KM = Number(
    process.env.SHIPPING_EXTRA_FEE_PER_KM || 3000
);

// ==========================================
// HÀM HỖ TRỢ SOCKET
// ==========================================

// Phát sự kiện đến khách hàng và phòng của quán.
// Socket lỗi không làm ảnh hưởng giao dịch đã commit.
const emitOrderStatus = (orderData) => {
    try {
        const io = getIO();

        const data = {
            orderId: Number(orderData.orderId),
            businessId: Number(orderData.businessId),
            userId: Number(orderData.userId),
            orderStatus: orderData.orderStatus,
            paymentStatus: orderData.paymentStatus,
            message: orderData.message || "",
            ...(orderData.reason ? { reason: orderData.reason } : {})
        };

        if (Number.isInteger(data.userId) && data.userId > 0) {
            io.to(`user_${data.userId}`).emit(
                "orderStatusUpdated",
                data
            );
        }

        if (
            Number.isInteger(data.businessId) &&
            data.businessId > 0
        ) {
            io.to(`business_${data.businessId}`).emit(
                "orderStatusUpdated",
                data
            );
        }

        console.log("[SOCKET] orderStatusUpdated:", data);

        return true;
    } catch (error) {
        console.error(
            "[SOCKET] Không thể phát orderStatusUpdated:",
            error.message
        );

        return false;
    }
};

// Thông báo đơn hàng mới cho đúng quán.
const emitNewOrder = (orderData) => {
    try {
        const io = getIO();

        const businessId = Number(orderData.businessId);
        const orderId = Number(orderData.orderId);

        if (
            !Number.isInteger(businessId) ||
            businessId <= 0 ||
            !Number.isInteger(orderId) ||
            orderId <= 0
        ) {
            throw new Error("Thông tin đơn hàng không hợp lệ");
        }

        const data = {
            orderId,
            businessId,
            ...(orderData.orderCode
                ? { orderCode: orderData.orderCode }
                : {}),
            message: "Bạn có đơn hàng mới cần xác nhận"
        };

        io.to(`business_${businessId}`).emit("newOrder", data);

        console.log("[SOCKET] newOrder:", data);

        return true;
    } catch (error) {
        console.error(
            "[SOCKET] Không thể phát newOrder:",
            error.message
        );

        return false;
    }
};

// Thông báo có đơn giao hàng mới cho shipper.
const emitNewDeliveryRequest = (deliveryData) => {
    try {
        const io = getIO();

        const data = {
            orderId: Number(deliveryData.orderId),
            businessId: Number(deliveryData.businessId),
            deliveryId: Number(deliveryData.deliveryId),
            deliveryStatus: "WAITING",
            message: "Có đơn hàng mới cần shipper nhận giao"
        };

        if (
            !Number.isInteger(data.orderId) ||
            data.orderId <= 0 ||
            !Number.isInteger(data.businessId) ||
            data.businessId <= 0 ||
            !Number.isInteger(data.deliveryId) ||
            data.deliveryId <= 0
        ) {
            throw new Error("Thông tin giao hàng không hợp lệ");
        }

        io.to("shippers").emit("newDeliveryRequest", data);

        console.log("[SOCKET] newDeliveryRequest:", data);

        return true;
    } catch (error) {
        console.error(
            "[SOCKET] Không thể phát newDeliveryRequest:",
            error.message
        );

        return false;
    }
};

const orderModel = {
    // ==========================================
    // 1. TẠO MÃ ĐƠN HÀNG
    // ==========================================
    generateOrderCode: () => {
        return `ORD${Date.now()}${crypto.randomBytes(2)
            .toString("hex")
            .toUpperCase()}`;
    },

    // ==========================================
    // 2. CHUYỂN TIỀN THÀNH CENT
    // ==========================================
    toCents: (value) => {
        const number = Number(value);

        if (
            !Number.isFinite(number) ||
            number < 0 ||
            !Number.isSafeInteger(Math.round(number * 100))
        ) {
            throw new Error("Số tiền không hợp lệ");
        }

        return Math.round(number * 100);
    },

    // ==========================================
    // 3. TÍNH PHÍ GIAO HÀNG
    // ==========================================
    calculateShippingFee: (distance) => {
        const km = Number(distance);

        if (!Number.isFinite(km) || km < 0) {
            throw new Error("Khoảng cách giao hàng không hợp lệ");
        }

        if (
            !Number.isFinite(SHIPPING_BASE_DISTANCE_KM) ||
            SHIPPING_BASE_DISTANCE_KM < 0 ||
            !Number.isFinite(SHIPPING_BASE_FEE) ||
            SHIPPING_BASE_FEE < 0 ||
            !Number.isFinite(SHIPPING_EXTRA_FEE_PER_KM) ||
            SHIPPING_EXTRA_FEE_PER_KM < 0
        ) {
            throw new Error("Cấu hình phí giao hàng không hợp lệ");
        }

        const extraKm = Math.ceil(
            Math.max(0, km - SHIPPING_BASE_DISTANCE_KM)
        );

        return (
            SHIPPING_BASE_FEE +
            extraKm * SHIPPING_EXTRA_FEE_PER_KM
        );
    },

    // ==========================================
    // 4. PHÁT SOCKET ĐƠN HÀNG MỚI
    // ==========================================
    emitNewOrder,
    emitOrderStatus,

    // ==========================================
    // 5. TẠO ĐƠN HÀNG PAYPAL
    // ==========================================
    createOrder: async ({
        userId,
        businessId,
        items,
        receiverName,
        receiverPhone,
        deliveryAddress,
        latitude,
        longitude,
        deliveryDistance,
        deliveryNote,
        note,
        paymentMethod
    }) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const method = String(paymentMethod || "")
                .trim()
                .toUpperCase();

            if (method !== "PAYPAL") {
                throw new Error(
                    "Hiện tại hệ thống chỉ hỗ trợ thanh toán PayPal"
                );
            }

            if (!userId) {
                throw new Error("Không tìm thấy thông tin khách hàng");
            }

            if (
                !Number.isInteger(Number(businessId)) ||
                Number(businessId) <= 0
            ) {
                throw new Error("Cơ sở kinh doanh không hợp lệ");
            }

            if (!Array.isArray(items) || items.length === 0) {
                throw new Error("Đơn hàng phải có ít nhất một món ăn");
            }

            if (!receiverName?.trim()) {
                throw new Error("Vui lòng nhập tên người nhận");
            }

            if (!/^0\d{9,10}$/.test(String(receiverPhone || "").trim())) {
                throw new Error("Số điện thoại không hợp lệ");
            }

            if (!deliveryAddress?.trim()) {
                throw new Error("Vui lòng nhập địa chỉ giao hàng");
            }

            // Kiểm tra khoảng cách
            const distance = Number(deliveryDistance);

            if (!Number.isFinite(distance) || distance < 0) {
                throw new Error(
                    "Không xác định được khoảng cách giao hàng"
                );
            }

            const deliveryFee = orderModel.calculateShippingFee(distance);
            const savedDistance = Number(distance.toFixed(2));

            // Kiểm tra tọa độ
            const lat =
                latitude === undefined || latitude === null
                    ? null
                    : Number(latitude);

            const lng =
                longitude === undefined || longitude === null
                    ? null
                    : Number(longitude);

            if (
                (lat !== null &&
                    (!Number.isFinite(lat) || lat < -90 || lat > 90)) ||
                (lng !== null &&
                    (!Number.isFinite(lng) || lng < -180 || lng > 180))
            ) {
                throw new Error("Tọa độ giao hàng không hợp lệ");
            }

            if ((lat === null) !== (lng === null)) {
                throw new Error("Tọa độ giao hàng chưa đầy đủ");
            }

            // Lấy danh sách món ăn
            const dishIds = [
                ...new Set(items.map(item => Number(item.dishId)))
            ];

            if (
                dishIds.some(id => !Number.isInteger(id) || id <= 0)
            ) {
                throw new Error("Mã món ăn không hợp lệ");
            }

            const placeholders = dishIds.map(() => "?").join(",");

            const [dishes] = await connection.query(
                `SELECT
                    dishId,
                    businessId,
                    dishName,
                    price,
                    image,
                    status
                 FROM Dish
                 WHERE dishId IN (${placeholders})
                 FOR UPDATE`,
                dishIds
            );

            if (dishes.length !== dishIds.length) {
                throw new Error("Một hoặc nhiều món ăn không tồn tại");
            }

            if (
                dishes.some(
                    dish => Number(dish.businessId) !== Number(businessId)
                )
            ) {
                throw new Error(
                    "Các món ăn không thuộc cùng một cơ sở kinh doanh"
                );
            }

            const unavailableDish = dishes.find(
                dish => dish.status !== "available"
            );

            if (unavailableDish) {
                throw new Error(
                    `Món ${unavailableDish.dishName} hiện không khả dụng`
                );
            }

            const dishMap = new Map(
                dishes.map(dish => [Number(dish.dishId), dish])
            );

            // Lấy kích cỡ món ăn
            const [dishSizes] = await connection.query(
                `SELECT
                    dishSizeId,
                    dishId,
                    sizeName,
                    price,
                    isAvailable
                 FROM DishSizes
                 WHERE dishId IN (${placeholders})
                 FOR UPDATE`,
                dishIds
            );

            const sizeMap = new Map();

            dishSizes.forEach(size => {
                const id = Number(size.dishId);

                if (!sizeMap.has(id)) {
                    sizeMap.set(id, []);
                }

                sizeMap.get(id).push(size);
            });

            // Kiểm tra và tính tiền từng món
            let subtotalCents = 0;

            const orderItems = items.map(item => {
                const dish = dishMap.get(Number(item.dishId));

                if (!dish) {
                    throw new Error("Không tìm thấy món ăn");
                }

                const quantity = Number(item.quantity);

                if (
                    !Number.isInteger(quantity) ||
                    quantity <= 0 ||
                    !Number.isSafeInteger(quantity)
                ) {
                    throw new Error(
                        `Số lượng món ${dish.dishName} không hợp lệ`
                    );
                }

                const sizes = sizeMap.get(Number(dish.dishId)) || [];

                let selectedSize = null;
                let price;

                if (sizes.length > 0) {
                    if (
                        item.dishSizeId === null ||
                        item.dishSizeId === undefined ||
                        item.dishSizeId === ""
                    ) {
                        throw new Error(
                            `Vui lòng chọn kích cỡ cho món ${dish.dishName}`
                        );
                    }

                    selectedSize = sizes.find(
                        size =>
                            Number(size.dishSizeId) ===
                            Number(item.dishSizeId)
                    );

                    if (!selectedSize) {
                        throw new Error(
                            `Kích cỡ của món ${dish.dishName} không hợp lệ`
                        );
                    }

                    if (Number(selectedSize.isAvailable) !== 1) {
                        throw new Error(
                            `Kích cỡ ${selectedSize.sizeName} hiện không khả dụng`
                        );
                    }

                    price = Number(selectedSize.price);
                } else {
                    if (
                        item.dishSizeId !== null &&
                        item.dishSizeId !== undefined &&
                        item.dishSizeId !== ""
                    ) {
                        throw new Error(
                            `Món ${dish.dishName} không có kích cỡ này`
                        );
                    }

                    price = Number(dish.price);
                }

                if (!Number.isFinite(price) || price <= 0) {
                    throw new Error(
                        `Giá món ${dish.dishName} không hợp lệ`
                    );
                }

                const priceCents = orderModel.toCents(price);
                const totalPriceCents = priceCents * quantity;

                if (!Number.isSafeInteger(totalPriceCents)) {
                    throw new Error("Tổng tiền món ăn vượt giới hạn");
                }

                subtotalCents += totalPriceCents;

                if (!Number.isSafeInteger(subtotalCents)) {
                    throw new Error("Tổng tiền đơn hàng vượt giới hạn");
                }

                return {
                    dishId: dish.dishId,
                    dishSizeId: selectedSize
                        ? selectedSize.dishSizeId
                        : null,
                    sizeName: selectedSize
                        ? selectedSize.sizeName
                        : null,
                    dishName: dish.dishName,
                    image: dish.image || null,
                    price: priceCents / 100,
                    quantity,
                    note: item.note?.trim() || null,
                    totalPrice: totalPriceCents / 100
                };
            });

            // Tính tổng tiền
            const discountAmountCents = 0;
            const deliveryFeeCents = orderModel.toCents(deliveryFee);

            const totalAmountCents =
                subtotalCents +
                deliveryFeeCents -
                discountAmountCents;

            if (
                !Number.isSafeInteger(totalAmountCents) ||
                totalAmountCents <= 0
            ) {
                throw new Error("Tổng tiền đơn hàng không hợp lệ");
            }

            const subtotal = subtotalCents / 100;
            const discountAmount = discountAmountCents / 100;
            const totalAmount = totalAmountCents / 100;

            const totalAmountUsd =
                Math.round((totalAmount / VND_PER_USD) * 100) / 100;

            if (totalAmountUsd <= 0) {
                throw new Error(
                    "Số tiền thanh toán PayPal không hợp lệ"
                );
            }

            const orderStatus = "PENDING_PAYMENT";
            const paymentStatus = "UNPAID";
            const orderCode = orderModel.generateOrderCode();

            // Tạo đơn hàng
            const [orderResult] = await connection.query(
                `INSERT INTO Orders (
                    userId,
                    businessId,
                    orderCode,
                    subtotal,
                    deliveryFee,
                    discountAmount,
                    totalAmount,
                    totalAmountUsd,
                    note,
                    paymentMethod,
                    orderStatus,
                    paymentStatus
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    userId,
                    businessId,
                    orderCode,
                    subtotal,
                    deliveryFee,
                    discountAmount,
                    totalAmount,
                    totalAmountUsd,
                    note?.trim() || null,
                    "PAYPAL",
                    orderStatus,
                    paymentStatus
                ]
            );

            const orderId = orderResult.insertId;

            // Lưu chi tiết món ăn
            for (const item of orderItems) {
                await connection.query(
                    `INSERT INTO OrderItems (
                        orderId,
                        dishId,
                        dishSizeId,
                        sizeName,
                        dishName,
                        image,
                        price,
                        quantity,
                        note,
                        totalPrice
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        orderId,
                        item.dishId,
                        item.dishSizeId,
                        item.sizeName,
                        item.dishName,
                        item.image,
                        item.price,
                        item.quantity,
                        item.note,
                        item.totalPrice
                    ]
                );
            }

            // Tạo thông tin giao hàng
            const [deliveryResult] = await connection.query(
                `INSERT INTO OrderDelivery (
                    orderId,
                    shipperId,
                    receiverName,
                    receiverPhone,
                    deliveryAddress,
                    latitude,
                    longitude,
                    deliveryNote,
                    deliveryDistance,
                    shippingFee,
                    deliveryStatus
                ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    orderId,
                    receiverName.trim(),
                    receiverPhone.trim(),
                    deliveryAddress.trim(),
                    lat,
                    lng,
                    deliveryNote?.trim() || null,
                    savedDistance,
                    deliveryFee,
                    "NOT_READY"
                ]
            );

            // Lưu lịch sử
            await connection.query(
                `INSERT INTO OrderStatusHistory (
                    orderId,
                    oldStatus,
                    newStatus,
                    changedBy,
                    description
                ) VALUES (?, NULL, ?, ?, ?)`,
                [
                    orderId,
                    orderStatus,
                    userId,
                    "Khách hàng tạo đơn hàng, chờ thanh toán PayPal"
                ]
            );

            await connection.commit();

            return {
                orderId,
                deliveryId: deliveryResult.insertId,
                orderCode,
                paymentMethod: "PAYPAL",
                subtotal,
                deliveryDistance: savedDistance,
                deliveryFee,
                shippingFee: deliveryFee,
                discountAmount,
                totalAmount,
                totalAmountUsd,
                orderStatus,
                paymentStatus
            };
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },

    // ==========================================
    // 6. THANH TOÁN PAYPAL THÀNH CÔNG
    // ==========================================
    markPaymentCompleted: async (orderId) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const [orders] = await connection.query(
                `SELECT
                    orderId,
                    userId,
                    businessId,
                    orderCode,
                    orderStatus,
                    paymentStatus
                 FROM Orders
                 WHERE orderId = ?
                 FOR UPDATE`,
                [orderId]
            );

            if (orders.length === 0) {
                throw new Error("Không tìm thấy đơn hàng");
            }

            const order = orders[0];

            // Đã xử lý trước đó: không phát thông báo trùng
            if (
                order.paymentStatus === "PAID" &&
                order.orderStatus === "PENDING_CONFIRMATION"
            ) {
                await connection.commit();
                return true;
            }

            if (
                order.orderStatus !== "PENDING_PAYMENT" ||
                order.paymentStatus !== "UNPAID"
            ) {
                throw new Error(
                    "Đơn hàng không ở trạng thái chờ thanh toán"
                );
            }

            await connection.query(
                `UPDATE Orders
                 SET
                    orderStatus = 'PENDING_CONFIRMATION',
                    paymentStatus = 'PAID',
                    createdAt = NOW()
                 WHERE orderId = ?`,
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
                    "PENDING_PAYMENT",
                    "PENDING_CONFIRMATION",
                    order.userId,
                    "Khách hàng thanh toán PayPal thành công. Bắt đầu tính thời gian chờ quán xác nhận"
                ]
            );

            await connection.commit();

            // Chỉ thông báo cho phòng của quán
            emitNewOrder({
                orderId: order.orderId,
                businessId: order.businessId,
                orderCode: order.orderCode
            });

            return true;
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },

    // ==========================================
    // 7. THANH TOÁN PAYPAL THẤT BẠI
    // ==========================================
    markPaymentFailed: async (orderId) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const [orders] = await connection.query(
                `SELECT
                    orderId,
                    userId,
                    businessId,
                    orderStatus,
                    paymentStatus
                 FROM Orders
                 WHERE orderId = ?
                 FOR UPDATE`,
                [orderId]
            );

            if (orders.length === 0) {
                throw new Error("Không tìm thấy đơn hàng");
            }

            const order = orders[0];

            if (
                [
                    "PAID",
                    "PARTIALLY_REFUNDED",
                    "REFUND_PENDING",
                    "REFUNDED"
                ].includes(order.paymentStatus)
            ) {
                throw new Error(
                    "Đơn hàng đã thanh toán hoặc đang xử lý hoàn tiền"
                );
            }

            if (
                order.orderStatus === "PAYMENT_FAILED" &&
                order.paymentStatus === "FAILED"
            ) {
                await connection.commit();
                return true;
            }

            if (
                order.orderStatus !== "PENDING_PAYMENT" ||
                order.paymentStatus !== "UNPAID"
            ) {
                throw new Error(
                    "Đơn hàng không ở trạng thái chờ thanh toán"
                );
            }

            await connection.query(
                `UPDATE Orders
                 SET
                    orderStatus = 'PAYMENT_FAILED',
                    paymentStatus = 'FAILED'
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
                    "PAYMENT_FAILED",
                    order.userId,
                    "Thanh toán PayPal thất bại"
                ]
            );

            await connection.commit();

            emitOrderStatus({
                orderId: order.orderId,
                businessId: order.businessId,
                userId: order.userId,
                orderStatus: "PAYMENT_FAILED",
                paymentStatus: "FAILED",
                message: "Thanh toán PayPal thất bại"
            });

            return true;
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },

    // ==========================================
    // 8. QUÁN CHẤP NHẬN ĐƠN
    // ==========================================
    acceptOrder: async (orderId, businessId, changedBy) => {
        const connection = await pool.getConnection();

        let notificationData = null;
        let deliveryNotification = null;

        try {
            await connection.beginTransaction();

            const [orders] = await connection.query(
                `SELECT
                    orderId,
                    businessId,
                    userId,
                    orderStatus,
                    paymentStatus,
                    (
                        createdAt <= DATE_SUB(
                            NOW(),
                            INTERVAL ? SECOND
                        )
                    ) AS isExpired
                 FROM Orders
                 WHERE orderId = ?
                 FOR UPDATE`,
                [CONFIRMATION_TIMEOUT_SECONDS, orderId]
            );

            if (orders.length === 0) {
                throw new Error("Không tìm thấy đơn hàng");
            }

            const order = orders[0];

            if (Number(order.businessId) !== Number(businessId)) {
                throw new Error(
                    "Bạn không có quyền xử lý đơn hàng này"
                );
            }

            if (order.orderStatus !== "PENDING_CONFIRMATION") {
                throw new Error(
                    "Đơn hàng không ở trạng thái chờ xác nhận"
                );
            }

            if (Number(order.isExpired) === 1) {
                throw new Error(
                    "Đơn hàng đã quá thời gian chờ xác nhận. Hệ thống đang xử lý hoàn tiền."
                );
            }

            if (order.paymentStatus !== "PAID") {
                throw new Error(
                    "Đơn hàng chưa được thanh toán thành công"
                );
            }

            const [deliveries] = await connection.query(
                `SELECT
                    deliveryId,
                    shipperId,
                    deliveryStatus
                 FROM OrderDelivery
                 WHERE orderId = ?
                 FOR UPDATE`,
                [orderId]
            );

            if (deliveries.length === 0) {
                throw new Error(
                    "Không tìm thấy thông tin giao hàng của đơn"
                );
            }

            const delivery = deliveries[0];

            const shouldNotifyShippers =
                delivery.shipperId === null &&
                delivery.deliveryStatus === "NOT_READY";

            await connection.query(
                `UPDATE Orders
                 SET orderStatus = 'PREPARING'
                 WHERE orderId = ?`,
                [orderId]
            );

            if (shouldNotifyShippers) {
                await connection.query(
                    `UPDATE OrderDelivery
                     SET deliveryStatus = 'WAITING'
                     WHERE orderId = ?
                       AND shipperId IS NULL
                       AND deliveryStatus = 'NOT_READY'`,
                    [orderId]
                );

                deliveryNotification = {
                    orderId: order.orderId,
                    businessId: order.businessId,
                    deliveryId: delivery.deliveryId
                };
            }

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
                    "PREPARING",
                    changedBy,
                    "Quán chấp nhận đơn hàng và bắt đầu chuẩn bị. Hệ thống bắt đầu tìm shipper"
                ]
            );

            await connection.commit();

            notificationData = {
                orderId: order.orderId,
                businessId: order.businessId,
                userId: order.userId,
                orderStatus: "PREPARING",
                paymentStatus: order.paymentStatus,
                message: "Quán đã chấp nhận đơn hàng và đang chuẩn bị món"
            };

        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }

        // Chỉ phát Socket sau khi commit thành công
        if (notificationData) {
            emitOrderStatus(notificationData);
        }

        if (deliveryNotification) {
            emitNewDeliveryRequest(deliveryNotification);
        }

        return true;
    },

    // ==========================================
    // 9. QUÁN TỪ CHỐI ĐƠN
    // ==========================================
    rejectOrder: async (
        orderId,
        businessId,
        changedBy,
        reason
    ) => {
        const connection = await pool.getConnection();

        let notificationData = null;

        try {
            await connection.beginTransaction();

            const [orders] = await connection.query(
                `SELECT
                    orderId,
                    businessId,
                    userId,
                    orderStatus,
                    paymentStatus,
                    (
                        createdAt <= DATE_SUB(
                            NOW(),
                            INTERVAL ? SECOND
                        )
                    ) AS isExpired
                 FROM Orders
                 WHERE orderId = ?
                 FOR UPDATE`,
                [CONFIRMATION_TIMEOUT_SECONDS, orderId]
            );

            if (orders.length === 0) {
                throw new Error("Không tìm thấy đơn hàng");
            }

            const order = orders[0];

            if (Number(order.businessId) !== Number(businessId)) {
                throw new Error(
                    "Bạn không có quyền xử lý đơn hàng này"
                );
            }

            if (order.orderStatus !== "PENDING_CONFIRMATION") {
                throw new Error(
                    "Đơn hàng không ở trạng thái chờ xác nhận"
                );
            }

            if (Number(order.isExpired) === 1) {
                throw new Error(
                    "Đơn hàng đã quá thời gian chờ xác nhận. Hệ thống đang xử lý hoàn tiền."
                );
            }

            if (order.paymentStatus !== "PAID") {
                throw new Error(
                    "Đơn hàng chưa thanh toán thành công"
                );
            }

            const rejectReason =
                reason?.trim() ||
                "Quán từ chối đơn hàng, đang thực hiện hoàn tiền PayPal";

            await connection.query(
                `UPDATE Orders
                 SET
                    orderStatus = 'REFUNDING',
                    paymentStatus = 'REFUND_PENDING'
                 WHERE orderId = ?`,
                [orderId]
            );

            // Hủy cả yêu cầu đang chờ shipper nhận
            await connection.query(
                `UPDATE OrderDelivery
                 SET deliveryStatus = 'CANCELLED'
                 WHERE orderId = ?
                   AND deliveryStatus IN ('NOT_READY', 'WAITING')`,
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
                    "REFUNDING",
                    changedBy,
                    rejectReason
                ]
            );

            await connection.commit();

            notificationData = {
                orderId: order.orderId,
                businessId: order.businessId,
                userId: order.userId,
                orderStatus: "REFUNDING",
                paymentStatus: "REFUND_PENDING",
                reason: rejectReason,
                message: "Quán đã từ chối đơn hàng. Hệ thống đang xử lý hoàn tiền PayPal"
            };

        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }

        if (notificationData) {
            emitOrderStatus(notificationData);
        }

        return {
            orderId: Number(orderId),
            orderStatus: "REFUNDING",
            paymentStatus: "REFUND_PENDING",
            requiresRefund: true
        };
    },

    // ==========================================
    // 10. PAYPAL HOÀN TIỀN THÀNH CÔNG
    // ==========================================
    markRefundCompleted: async (
        orderId,
        changedBy = null
    ) => {
        const connection = await pool.getConnection();

        let notificationData = null;

        try {
            await connection.beginTransaction();

            const [orders] = await connection.query(
                `SELECT
                    orderId,
                    userId,
                    businessId,
                    orderStatus,
                    paymentStatus
                 FROM Orders
                 WHERE orderId = ?
                 FOR UPDATE`,
                [orderId]
            );

            if (orders.length === 0) {
                throw new Error("Không tìm thấy đơn hàng");
            }

            const order = orders[0];

            if (
                order.paymentStatus === "REFUNDED" &&
                ["REJECTED", "CANCELLED"].includes(order.orderStatus)
            ) {
                await connection.commit();
                return true;
            }

            if (order.paymentStatus !== "REFUND_PENDING") {
                throw new Error(
                    "Đơn hàng không ở trạng thái chờ hoàn tiền"
                );
            }

            let newOrderStatus;

            if (order.orderStatus === "REFUNDING") {
                newOrderStatus = "REJECTED";
            } else if (order.orderStatus === "CANCELLED") {
                newOrderStatus = "CANCELLED";
            } else {
                throw new Error(
                    "Trạng thái đơn hàng không hợp lệ để hoàn tiền"
                );
            }

            await connection.query(
                `UPDATE Orders
                 SET
                    orderStatus = ?,
                    paymentStatus = 'REFUNDED'
                 WHERE orderId = ?`,
                [newOrderStatus, orderId]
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
                    newOrderStatus,
                    changedBy || order.userId,
                    newOrderStatus === "REJECTED"
                        ? "PayPal xác nhận hoàn tiền thành công do quán từ chối đơn hàng"
                        : "PayPal xác nhận hoàn tiền thành công cho đơn hàng đã hủy"
                ]
            );

            await connection.commit();

            notificationData = {
                orderId: order.orderId,
                businessId: order.businessId,
                userId: order.userId,
                orderStatus: newOrderStatus,
                paymentStatus: "REFUNDED",
                message: "PayPal đã hoàn tiền thành công cho đơn hàng"
            };

        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }

        if (notificationData) {
            emitOrderStatus(notificationData);
        }

        return true;
    },

    // ==========================================
    // 11. HOÀN TIỀN CHƯA CÓ KẾT QUẢ XÁC NHẬN
    // ==========================================
    markRefundFailed: async (orderId, reason) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const [orders] = await connection.query(
                `SELECT
                    orderId,
                    orderStatus,
                    paymentStatus
                 FROM Orders
                 WHERE orderId = ?
                 FOR UPDATE`,
                [orderId]
            );

            if (orders.length === 0) {
                throw new Error("Không tìm thấy đơn hàng");
            }

            const order = orders[0];

            if (
                !["REFUNDING", "CANCELLED"].includes(order.orderStatus) ||
                order.paymentStatus !== "REFUND_PENDING"
            ) {
                throw new Error(
                    "Đơn hàng không ở trạng thái chờ hoàn tiền"
                );
            }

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
                    order.orderStatus,
                    null,
                    reason ||
                        "Hoàn tiền chưa có kết quả xác nhận, cần đối soát lại"
                ]
            );

            await connection.commit();

            return true;
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },

    // ==========================================
    // 12. KHÁCH HỦY ĐƠN CHƯA THANH TOÁN
    // ==========================================
    cancelOrder: async (orderId, userId, reason) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const [orders] = await connection.query(
                `SELECT
                    orderId,
                    userId,
                    orderStatus,
                    paymentStatus
                 FROM Orders
                 WHERE orderId = ?
                   AND userId = ?
                 FOR UPDATE`,
                [orderId, userId]
            );

            if (orders.length === 0) {
                throw new Error("Không tìm thấy đơn hàng");
            }

            const order = orders[0];

            if (
                order.orderStatus !== "PENDING_PAYMENT" ||
                order.paymentStatus !== "UNPAID"
            ) {
                throw new Error(
                    "Chỉ có thể hủy đơn hàng PayPal chưa thanh toán"
                );
            }

            await connection.query(
                `UPDATE Orders
                 SET orderStatus = 'CANCELLED'
                 WHERE orderId = ?
                   AND orderStatus = 'PENDING_PAYMENT'
                   AND paymentStatus = 'UNPAID'`,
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
                    userId,
                    reason || "Khách hàng hủy đơn hàng chưa thanh toán"
                ]
            );

            await connection.commit();

            return true;
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },

    // ==========================================
    // 13. LẤY DANH SÁCH ĐƠN PAYPAL QUÁ HẠN
    // ==========================================
    getExpiredConfirmationOrders: async (limit = 100) => {
        const safeLimit = Math.max(
            1,
            Math.min(Number(limit) || 100, 500)
        );

        const [rows] = await pool.query(
            `SELECT
                orderId,
                userId,
                businessId,
                paymentMethod,
                orderStatus,
                paymentStatus,
                createdAt
             FROM Orders
             WHERE paymentMethod = 'PAYPAL'
               AND orderStatus = 'PENDING_CONFIRMATION'
               AND paymentStatus = 'PAID'
               AND createdAt <= DATE_SUB(
                    NOW(),
                    INTERVAL ? SECOND
               )
             ORDER BY createdAt ASC
             LIMIT ?`,
            [
                CONFIRMATION_TIMEOUT_SECONDS,
                safeLimit
            ]
        );

        return rows;
    },

    // ==========================================
    // 14. LẤY DANH SÁCH ĐƠN HÀNG CỦA KHÁCH
    // ==========================================
    getOrdersByUser: async (userId) => {
        const [rows] = await pool.query(
            `SELECT
                o.*,
                b.businessName,
                d.deliveryId,
                d.shipperId,
                d.deliveryStatus,
                d.deliveryDistance,
                d.shippingFee,

                CASE
                    WHEN o.orderStatus = 'PENDING_CONFIRMATION'
                    THEN UNIX_TIMESTAMP(
                        DATE_ADD(
                            o.createdAt,
                            INTERVAL ? SECOND
                        )
                    ) * 1000
                    ELSE NULL
                END AS confirmationDeadline

             FROM Orders o

             LEFT JOIN Businesses b
                ON b.businessId = o.businessId

             LEFT JOIN OrderDelivery d
                ON d.orderId = o.orderId

             WHERE o.userId = ?

             ORDER BY o.createdAt DESC`,
            [
                CONFIRMATION_TIMEOUT_SECONDS,
                userId
            ]
        );

        return rows;
    },

    // ==========================================
    // 15. LẤY CHI TIẾT ĐƠN HÀNG
    // ==========================================
    getOrderById: async (orderId, userId) => {
        const [orders] = await pool.query(
            `SELECT
                o.*,
                d.deliveryId,
                d.shipperId,
                d.receiverName,
                d.receiverPhone,
                d.deliveryAddress,
                d.latitude,
                d.longitude,
                d.deliveryNote,
                d.deliveryDistance,
                d.shippingFee,
                d.deliveryStatus,
                d.assignedAt,
                d.pickedUpAt,
                d.deliveredAt,

                CASE
                    WHEN o.orderStatus = 'PENDING_CONFIRMATION'
                    THEN UNIX_TIMESTAMP(
                        DATE_ADD(
                            o.createdAt,
                            INTERVAL ? SECOND
                        )
                    ) * 1000
                    ELSE NULL
                END AS confirmationDeadline

             FROM Orders o

             LEFT JOIN OrderDelivery d
                ON d.orderId = o.orderId

             WHERE o.orderId = ?
               AND o.userId = ?`,
            [
                CONFIRMATION_TIMEOUT_SECONDS,
                orderId,
                userId
            ]
        );

        if (orders.length === 0) {
            return null;
        }

        const [items] = await pool.query(
            `SELECT *
             FROM OrderItems
             WHERE orderId = ?`,
            [orderId]
        );

        const [history] = await pool.query(
            `SELECT *
             FROM OrderStatusHistory
             WHERE orderId = ?
             ORDER BY createdAt ASC`,
            [orderId]
        );

        return {
            ...orders[0],
            items,
            history
        };
    }
};

module.exports = orderModel;
