
const orderModel = require("../models/orderModel");
const refundModel = require("../models/refundModel");
const { geocodeAddress } = require("../utils/geocoding");
const { pool } = require("../configs/database");


//  TÍNH KHOẢNG CÁCH HAVERSINE
function calculateDistance(lat1, lng1, lat2, lng2) {
    // BÁN KÍNH TRUNG BÌNH CỦA TRÁI ĐẤT
    const EARTH_RADIUS = 6371;

    // Chuyển đổi độ sang radian
    function toRadians(degree) {
        const radian = (degree * Math.PI) / 180;
        return radian;
    }

    // Tính độ chênh lệch vĩ độ giữa hai điểm
    const dLat = toRadians(lat2 - lat1);
    // Tính độ chênh lệch kinh độ giữa hai điểm
    const dLng = toRadians(lng2 - lng1);

    const a =Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) *  Math.sin(dLng / 2) ** 2;

    // Tính góc ở tâm trái đất giữa hai điểm
    const c = 2 * Math.atan2(
        Math.sqrt(a),
        Math.sqrt(1 - a)
    );

    // Kết quả trả về km
    return EARTH_RADIUS * c;
}


//  KIỂM TRA TỌA ĐỘ

function isValidCoordinates(latitude, longitude) {
    return (
        // Kiểm tra xem có phải số hữu hạn không
        // Vĩ độ có nằm trong khoảng -90 - 90
        // Kinh độ có nằm trong khoảng -180 - 180
        Number.isFinite(latitude) &&
        Number.isFinite(longitude) &&
        latitude >= -90 &&
        latitude <= 90 &&
        longitude >= -180 &&
        longitude <= 180
    );
}


// LẤY TỌA ĐỘ QUÁN
async function getBusinessCoordinates(businessId) {
    const [rows] = await pool.execute(
        `SELECT
            latitude,
            longitude,
            address
         FROM businesses
         WHERE businessId = ?
         LIMIT 1`,
        [businessId]
    );

    if (rows.length === 0) {
        const error = new Error("Không tìm thấy quán");
        error.statusCode = 404;
        throw error;
    }

    const business = rows[0];

    let latitude = Number(business.latitude);
    let longitude = Number(business.longitude);

    // Nếu chưa có tọa độ hợp lệ thì lấy từ địa chỉ
    if (!isValidCoordinates(latitude, longitude)) {
        if (!business.address) {
            const error = new Error(
                "Quán chưa có địa chỉ hoặc tọa độ hợp lệ"
            );
            error.statusCode = 400;
            throw error;
        }

        // Chuyển địa chỉ quán thành tọa độ
        const result = await geocodeAddress(business.address);

        latitude = Number(result?.latitude);
        longitude = Number(result?.longitude);
    }

    if (!isValidCoordinates(latitude, longitude)) {
        const error = new Error(
            "Không thể xác định tọa độ của quán"
        );
        error.statusCode = 400;
        throw error;
    }

    return {
        latitude,
        longitude
    };
}


//  LẤY TỌA ĐỘ ĐỊA CHỈ GIAO HÀNG
async function getDeliveryCoordinates(address) {
    const result = await geocodeAddress(address);

    const latitude = Number(result?.latitude);
    const longitude = Number(result?.longitude);

    if (!isValidCoordinates(latitude, longitude)) {
        const error = new Error(
            "Không thể xác định tọa độ địa chỉ giao hàng. Vui lòng kiểm tra lại địa chỉ"
        );

        error.statusCode = 400;
        throw error;
    }

    return {
        latitude,
        longitude
    };
}


//  TÍNH KHOẢNG CÁCH VÀ PHÍ GIAO HÀNG
async function getShippingInformation(businessId, deliveryAddress) {
    const businessCoordinates =
        await getBusinessCoordinates(businessId);

    const deliveryCoordinates =
        await getDeliveryCoordinates(deliveryAddress);

    const distance = calculateDistance(
        businessCoordinates.latitude,
        businessCoordinates.longitude,
        deliveryCoordinates.latitude,
        deliveryCoordinates.longitude
    );

    const deliveryDistance = Number(distance.toFixed(2));

    // Sử dụng hàm tính phí trong orderModel
    const shippingFee = orderModel.calculateShippingFee(deliveryDistance);

    return {
        deliveryDistance,
        shippingFee,
        latitude: deliveryCoordinates.latitude,
        longitude: deliveryCoordinates.longitude
    };
}

const orderController = {

    // TÍNH PHÍ GIAO HÀNG TRƯỚC KHI ĐẶT HÀNG
    calculateShipping: async (req, res) => {
        try {
            const { businessId, deliveryAddress } = req.body || {};

            const id = Number(businessId);

            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Mã quán không hợp lệ"
                });
            }

            if (
                typeof deliveryAddress !== "string" ||
                !deliveryAddress.trim()
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Vui lòng nhập địa chỉ giao hàng"
                });
            }

            const shippingInfo = await getShippingInformation(
                id,
                deliveryAddress.trim()
            );

            return res.status(200).json({
                success: true,
                message: "Tính phí giao hàng thành công",
                data: {
                    deliveryDistance: shippingInfo.deliveryDistance,
                    shippingFee: shippingInfo.shippingFee
                }
            });

        } catch (error) {
            console.error("Lỗi tính phí giao hàng:", error);

            return res.status(error.statusCode || 500).json({
                success: false,
                message: error.message ||
                    "Không thể tính phí giao hàng"
            });
        }
    },


    //  TẠO ĐƠN HÀNG
    createOrder: async (req, res) => {
        try {
            const userId = req.user.userId;

            const {
                businessId,
                items,
                receiverName,
                receiverPhone,
                deliveryAddress,
                deliveryNote,
                note,
                paymentMethod
            } = req.body || {};

            // KIỂM TRA PHƯƠNG THỨC THANH TOÁN
            const method = String(paymentMethod)
                .trim()
                .toUpperCase();

            if (!["PAYPAL"].includes(method)) {
                return res.status(400).json({
                    success: false,
                    message: "Phương thức thanh toán không hợp lệ"
                });
            }


            // KIỂM TRA THÔNG TIN ĐƠN HÀNG
            const businessIdNumber = Number(businessId);

            if (
                !Number.isInteger(businessIdNumber) ||
                businessIdNumber <= 0
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Mã quán không hợp lệ"
                });
            }

            if (!Array.isArray(items) || items.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: "Đơn hàng phải có ít nhất một món ăn"
                });
            }

            if (
                typeof receiverName !== "string" ||
                !receiverName.trim()
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Vui lòng nhập tên người nhận"
                });
            }

            if (
                typeof receiverPhone !== "string" ||
                !/^0\d{9,10}$/.test(receiverPhone.trim())
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Số điện thoại không hợp lệ"
                });
            }

            if (
                typeof deliveryAddress !== "string" ||
                !deliveryAddress.trim()
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Vui lòng nhập địa chỉ giao hàng"
                });
            }

            // KIỂM TRA DANH SÁCH MÓN ĂN
            for (const item of items) {
                if (!item || typeof item !== "object") {
                    return res.status(400).json({
                        success: false,
                        message: "Thông tin món ăn không hợp lệ"
                    });
                }

                const dishId = Number(item.dishId);
                const quantity = Number(item.quantity);

                if (
                    !Number.isInteger(dishId) ||
                    dishId <= 0 ||
                    !Number.isSafeInteger(quantity) ||
                    quantity <= 0
                ) {
                    return res.status(400).json({
                        success: false,
                        message: "Mã món ăn hoặc số lượng không hợp lệ"
                    });
                }

                if (
                    item.dishSizeId !== undefined &&
                    item.dishSizeId !== null &&
                    item.dishSizeId !== "" &&
                    (
                        !Number.isInteger(Number(item.dishSizeId)) ||
                        Number(item.dishSizeId) <= 0
                    )
                ) {
                    return res.status(400).json({
                        success: false,
                        message: "Kích thước món ăn không hợp lệ"
                    });
                }
            }


            // TÍNH KHOẢNG CÁCH VÀ PHÍ GIAO HÀNG
            const shippingInfo = await getShippingInformation(
                businessIdNumber,
                deliveryAddress.trim()
            );

            const {
                deliveryDistance,
                latitude,
                longitude
            } = shippingInfo;

            // TẠO ĐƠN HÀNG
            const result = await orderModel.createOrder({
                userId,
                businessId: businessIdNumber,
                items,

                receiverName: receiverName.trim(),
                receiverPhone: receiverPhone.trim(),
                deliveryAddress: deliveryAddress.trim(),

                latitude,
                longitude,
                deliveryDistance,

                deliveryNote:
                    typeof deliveryNote === "string"
                        ? deliveryNote.trim() || null
                        : null,

                note:
                    typeof note === "string"
                        ? note.trim() || null
                        : null,

                paymentMethod: method
            });

            // TRẢ KẾT QUẢ
            const responseData = {
                ...result,
                paymentMethod: method,
                requiresPayment: method === "PAYPAL"
            };

            if (method === "COD") {
                return res.status(201).json({
                    success: true,
                    message: "Đặt hàng thành công",
                    data: responseData
                });
            }

            return res.status(201).json({
                success: true,
                message: "Tạo đơn hàng thành công. Vui lòng tiếp tục thanh toán PayPal.",
                data: responseData
            });

        } catch (error) {
            console.error("Lỗi tạo đơn hàng:", error);

            return res.status(error.statusCode || 500).json({
                success: false,
                message: error.message || "Không thể tạo đơn hàng"
            });
        }
    },

    // LẤY DANH SÁCH ĐƠN HÀNG CỦA KHÁCH
    getMyOrders: async (req, res) => {
        try {
            const userId = req.user.userId;

            const orders = await orderModel.getOrdersByUser(userId);

            return res.status(200).json({
                success: true,
                message: "Lấy danh sách đơn hàng thành công",
                data: orders
            });

        } catch (error) {
            console.error("Lỗi lấy danh sách đơn hàng:", error);

            return res.status(error.statusCode || 500).json({
                success: false,
                message: error.message ||
                    "Không thể lấy danh sách đơn hàng"
            });
        }
    },

    // LẤY CHI TIẾT ĐƠN HÀNG
    getOrderDetail: async (req, res) => {
        try {
            const userId = req.user.userId;
            const id = Number(req.params.orderId);

            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Mã đơn hàng không hợp lệ"
                });
            }

            const order = await orderModel.getOrderById(id, userId);

            if (!order) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy đơn hàng"
                });
            }

            return res.status(200).json({
                success: true,
                message: "Lấy chi tiết đơn hàng thành công",
                data: order
            });

        } catch (error) {
            console.error("Lỗi lấy chi tiết đơn hàng:", error);

            return res.status(error.statusCode || 500).json({
                success: false,
                message: error.message ||
                    "Không thể lấy chi tiết đơn hàng"
            });
        }
    },

    // KHÁCH HÀNG HỦY ĐƠN HÀNG
    cancelOrder: async (req, res) => {
        try {
            const userId = req.user.userId;
            const id = Number(req.params.orderId);

            const reason =
                typeof req.body?.reason === "string"
                    ? req.body.reason.trim()
                    : "";

            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Mã đơn hàng không hợp lệ"
                });
            }


            // LẤY ĐƠN HÀNG CỦA KHÁCH

            const order = await orderModel.getOrderById(id, userId);

            if (!order) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy đơn hàng"
                });
            }

            const orderStatus = String(
                order.orderStatus || ""
            ).toUpperCase();

            const paymentStatus = String(
                order.paymentStatus || ""
            ).toUpperCase();

   
            // KIỂM TRA TRẠNG THÁI ĐƠN HÀNG
     
            if (
                !["PENDING_PAYMENT", "PENDING_CONFIRMATION"].includes(
                    orderStatus
                )
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Không thể hủy đơn hàng ở trạng thái hiện tại"
                });
            }

            if (
                ["REFUND_PENDING", "REFUNDED"].includes(paymentStatus)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Đơn hàng đang hoặc đã được xử lý hoàn tiền"
                });
            }

            // ĐƠN ĐÃ THANH TOÁN PAYPAL

            if (
                ["PAID", "PARTIALLY_REFUNDED"].includes(paymentStatus)
            ) {
                if (orderStatus !== "PENDING_CONFIRMATION") {
                    return res.status(400).json({
                        success: false,
                        message: "Đơn hàng không còn ở trạng thái cho phép hoàn tiền"
                    });
                }

                const refundResult = await refundModel.refundOrder({
                    orderId: id,
                    trigger: "CUSTOMER_CANCEL",
                    userId,
                    requestedBy: userId
                });

                const refundStatus = String(
                    refundResult?.refundStatus || ""
                ).toUpperCase();

                let message;

                if (refundStatus === "COMPLETED") {
                    message = "Hủy đơn hàng và hoàn tiền thành công";
                } else if (refundStatus === "FAILED") {
                    message =
                        "Yêu cầu hoàn tiền thất bại. Vui lòng liên hệ hỗ trợ để được xử lý";
                } else {
                    message =
                        "Đã ghi nhận yêu cầu hủy đơn và hoàn tiền. Giao dịch đang được xử lý";
                }

                return res.status(200).json({
                    success: true,
                    message,
                    data: {
                        orderId: id,
                        orderStatus:
                            refundStatus === "COMPLETED"
                                ? "CANCELLED"
                                : "REFUNDING",
                        paymentStatus:
                            refundStatus === "COMPLETED"
                                ? "REFUNDED"
                                : "REFUND_PENDING",
                        refund: refundResult
                    }
                });
            }


            // ĐƠN CHƯA THANH TOÁN


            if (["UNPAID", "FAILED"].includes(paymentStatus)) {
                await orderModel.cancelOrder(
                    id,
                    userId,
                    reason || "Khách hàng hủy đơn hàng"
                );

                return res.status(200).json({
                    success: true,
                    message: "Hủy đơn hàng thành công",
                    data: {
                        orderId: id,
                        orderStatus: "CANCELLED",
                        paymentStatus
                    }
                });
            }

            return res.status(400).json({
                success: false,
                message: "Không thể hủy đơn hàng do trạng thái thanh toán không hợp lệ"
            });

        } catch (error) {
            console.error("Lỗi hủy đơn hàng:", error);

            return res.status(error.statusCode || 500).json({
                success: false,
                message: error.message || "Không thể hủy đơn hàng",
                refundInfo: error.refundInfo || null
            });
        }
    }
};

module.exports = orderController;
