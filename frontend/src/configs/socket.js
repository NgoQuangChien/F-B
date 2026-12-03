
import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { toast } from "react-toastify";
import { io } from "socket.io-client";

const SOCKET_URL =
    import.meta.env.VITE_SOCKET_URL || "http://localhost:2026";

// ==========================================
// LẤY TOKEN
// ==========================================

const getToken = () => {
    return (
        sessionStorage.getItem("accessToken") ||
        localStorage.getItem("accessToken")
    );
};

// ==========================================
// LẤY THÔNG TIN TÀI KHOẢN
// ==========================================

const getCurrentUser = () => {
    let user = null;

    const storageKeys = [
        "user",
        "currentUser",
        "userInfo",
        "account",
        "authUser"
    ];

    for (const storage of [sessionStorage, localStorage]) {
        for (const key of storageKeys) {
            try {
                const value = storage.getItem(key);

                if (!value) continue;

                const parsed = JSON.parse(value);

                if (parsed && typeof parsed === "object") {
                    user = parsed;
                    break;
                }
            } catch (error) {
                // Bỏ qua dữ liệu không phải JSON
            }
        }

        if (user) break;
    }

    // Nếu chưa tìm thấy user, đọc thông tin từ JWT
    if (!user) {
        try {
            const token = getToken();

            if (token) {
                const payload = token.split(".")[1];

                const base64 = payload
                    .replace(/-/g, "+")
                    .replace(/_/g, "/");

                user = JSON.parse(
                    decodeURIComponent(
                        atob(base64)
                            .split("")
                            .map((char) =>
                                "%" +
                                ("00" + char.charCodeAt(0).toString(16))
                                    .slice(-2)
                            )
                            .join("")
                    )
                );
            }
        } catch (error) {
            console.error("[SOCKET] Không đọc được JWT:", error);
        }
    }

    if (!user) return null;

    const userId = Number(
        user.userId ??
        user.id ??
        user.accountId ??
        user.sub
    );

    let roles = user.roles ?? user.role ?? [];

    if (typeof roles === "string") {
        roles = [roles];
    }

    if (!Array.isArray(roles)) {
        roles = [];
    }

    roles = roles.map((role) => {
        if (typeof role === "object") {
            return String(
                role.roleName ??
                role.name ??
                role.role ??
                ""
            ).trim().toLowerCase();
        }

        return String(role).trim().toLowerCase();
    });

    return {
        userId: Number.isInteger(userId) ? userId : null,
        roles
    };
};

// ==========================================
// KIỂM TRA VAI TRÒ
// ==========================================

const hasRole = (user, acceptedRoles = []) => {
    return user?.roles?.some((role) =>
        acceptedRoles.includes(role)
    ) || false;
};

// ==========================================
// PHÁT SỰ KIỆN TOÀN CỤC CHO REACT
// ==========================================

const emitGlobalEvent = (eventName, data = {}) => {
    console.log(`[SOCKET] Phát sự kiện ${eventName}:`, data);

    window.dispatchEvent(
        new CustomEvent(eventName, {
            detail: data
        })
    );
};

// ==========================================
// LẤY BUSINESS ID TỪ URL
// ==========================================

const getBusinessIdFromPath = (pathname) => {
    const match = pathname.match(
        /^\/thong-tin-quan\/(\d+)(?:\/|$)/
    );

    return match ? Number(match[1]) : null;
};

// ==========================================
// SOCKET LISTENER
// ==========================================

const SocketListener = () => {
    const location = useLocation();

    const businessId = getBusinessIdFromPath(
        location.pathname
    );

    const socketRef = useRef(null);
    const joinedBusinessRef = useRef(null);
    const joinedUserRef = useRef(null);

    // ==========================================
    // 1. KHỞI TẠO SOCKET
    // ==========================================

    useEffect(() => {
        const token = getToken();

        if (!token) {
            console.warn("[SOCKET] Không tìm thấy accessToken");
            return;
        }

        const socketUser = getCurrentUser();

        console.log("[SOCKET] Tài khoản hiện tại:", socketUser);

        const socket = io(SOCKET_URL, {
            auth: { token },
            transports: ["websocket"],
            reconnection: true,
            reconnectionAttempts: Infinity,
            reconnectionDelay: 1000,
            reconnectionDelayMax: 5000
        });

        socketRef.current = socket;

        // ==========================================
        // 2. THAM GIA PHÒNG KHÁCH HÀNG
        // ==========================================

        const joinUser = () => {
            if (!socket.connected || !socketUser?.userId) {
                return;
            }

            if (joinedUserRef.current === socketUser.userId) {
                return;
            }

            console.log(
                `[SOCKET] Đang tham gia phòng user_${socketUser.userId}`
            );

            socket.emit(
                "joinUser",
                socketUser.userId,
                (result) => {
                    console.log(
                        "[SOCKET] Kết quả joinUser:",
                        result
                    );

                    if (result?.success) {
                        joinedUserRef.current = socketUser.userId;

                        console.log(
                            `[SOCKET] Đã tham gia user_${socketUser.userId}`
                        );
                    } else {
                        joinedUserRef.current = null;

                        console.error(
                            "[SOCKET] Không thể tham gia phòng khách hàng:",
                            result?.message
                        );
                    }
                }
            );
        };

        // ==========================================
        // 3. THAM GIA PHÒNG QUÁN
        // ==========================================

        const joinBusiness = (id) => {
            if (!id || !socket.connected) return;

            if (joinedBusinessRef.current === id) return;

            if (joinedBusinessRef.current) {
                socket.emit(
                    "leaveBusiness",
                    joinedBusinessRef.current
                );
            }

            console.log(`[SOCKET] Đang tham gia business_${id}`);

            socket.emit("joinBusiness", id, (result) => {
                console.log(
                    "[SOCKET] Kết quả joinBusiness:",
                    result
                );

                if (result?.success) {
                    joinedBusinessRef.current = id;

                    console.log(
                        `[SOCKET] Đã tham gia business_${id}`
                    );
                } else {
                    joinedBusinessRef.current = null;

                    console.error(
                        "[SOCKET] Không thể tham gia phòng quán:",
                        result?.message
                    );
                }
            });
        };

        // ==========================================
        // 4. KẾT NỐI SOCKET
        // ==========================================

        const handleConnect = () => {
            console.log("[SOCKET] Kết nối thành công:", socket.id);

            joinedUserRef.current = null;
            joinedBusinessRef.current = null;

            joinUser();

            const currentBusinessId = getBusinessIdFromPath(
                window.location.pathname
            );

            if (currentBusinessId) {
                joinBusiness(currentBusinessId);
            }
        };

        const handleConnectError = (error) => {
            console.error(
                "[SOCKET] Lỗi kết nối:",
                error.message
            );
        };

        const handleDisconnect = (reason) => {
            console.log("[SOCKET] Ngắt kết nối:", reason);

            joinedUserRef.current = null;
            joinedBusinessRef.current = null;
        };

        // ==========================================
        // 5. ĐƠN HÀNG MỚI - CHỦ QUÁN
        // ==========================================

        const handleNewOrder = (data = {}) => {
            console.log("[SOCKET] Nhận newOrder:", data);

            const currentBusinessId = getBusinessIdFromPath(
                window.location.pathname
            );

            const user = getCurrentUser();

            const isOwner = hasRole(user, [
                "owner",
                "business_owner"
            ]);

            if (
                !isOwner ||
                !currentBusinessId ||
                Number(data.businessId) !== currentBusinessId
            ) {
                return;
            }

            toast.success(
                data.message ||
                `Có đơn hàng mới #${data.orderId || ""}`,
                {
                    toastId: `new-order-${data.orderId}`,
                    autoClose: 5000
                }
            );

            emitGlobalEvent("newOrderReceived", data);
        };

        // ==========================================
        // 6. BOOKING MỚI - CHỦ QUÁN
        // ==========================================

        const handleNewBooking = (data = {}) => {
            console.log("[SOCKET] Nhận newBooking:", data);

            const currentBusinessId = getBusinessIdFromPath(
                window.location.pathname
            );

            const user = getCurrentUser();

            const isOwner = hasRole(user, [
                "owner",
                "business_owner"
            ]);

            if (
                !isOwner ||
                !currentBusinessId ||
                Number(data.businessId) !== currentBusinessId ||
                !data.bookingId
            ) {
                return;
            }

            toast.success(
                `Có booking mới #${data.bookingId}.`,
                {
                    toastId: `new-booking-${data.bookingId}`,
                    autoClose: 5000
                }
            );

            emitGlobalEvent("newBookingReceived", data);
        };

        // ==========================================
        // 7. CẬP NHẬT ĐƠN HÀNG
        // KHÁCH HÀNG VÀ CHỦ QUÁN
        // ==========================================

        const handleOrderStatusUpdated = (data = {}) => {
            console.log(
                "[SOCKET] Nhận orderStatusUpdated:",
                data
            );

            const user = getCurrentUser();

            const currentBusinessId = getBusinessIdFromPath(
                window.location.pathname
            );

            const isCustomer =
                Boolean(user?.userId) &&
                user.userId === Number(data.userId);

            const isOwner =
                hasRole(user, [
                    "owner",
                    "business_owner"
                ]) &&
                Boolean(currentBusinessId) &&
                currentBusinessId === Number(data.businessId);

            if (!isCustomer && !isOwner) {
                return;
            }

            toast.info(
                data.message ||
                "Trạng thái đơn hàng đã thay đổi",
                {
                    toastId:
                        `order-status-${data.orderId}-${data.orderStatus}-${data.paymentStatus}`,
                    autoClose: 5000
                }
            );

            emitGlobalEvent("orderDataUpdated", data);
        };

        // ==========================================
        // 8. ĐƠN HÀNG CHỜ SHIPPER
        // ==========================================

        const handleNewDeliveryRequest = (data = {}) => {
            console.log(
                "[SOCKET] Nhận newDeliveryRequest:",
                data
            );

            const user = getCurrentUser();

            const isShipper = hasRole(user, [
                "shipper",
                "delivery",
                "driver"
            ]);

            if (!isShipper) return;

            toast.info(
                data.message ||
                "Có đơn hàng mới cần shipper nhận giao",
                {
                    toastId:
                        `delivery-${data.deliveryId || data.orderId}`,
                    autoClose: 5000
                }
            );

            emitGlobalEvent("newDeliveryReceived", data);
        };

        // ==========================================
        // 9. CẬP NHẬT TRẠNG THÁI GIAO HÀNG
        // ==========================================

        const handleDeliveryStatusUpdated = (data = {}) => {
            console.log(
                "[SOCKET] Nhận deliveryStatusUpdated:",
                data
            );

            const user = getCurrentUser();

            if (
                !user?.userId ||
                user.userId !== Number(data.userId)
            ) {
                return;
            }

            toast.info(
                data.message ||
                "Trạng thái giao hàng đã thay đổi",
                {
                    toastId:
                        `delivery-status-${data.deliveryId || data.orderId}-${data.deliveryStatus || data.status}`,
                    autoClose: 5000
                }
            );

            emitGlobalEvent("deliveryDataUpdated", data);
        };

        // ==========================================
        // 10. CẬP NHẬT BOOKING
        // KHÁCH HÀNG VÀ CHỦ QUÁN
        // ==========================================

        const handleBookingStatusUpdated = (data = {}) => {
            console.log(
                "[SOCKET] Nhận bookingStatusUpdated:",
                data
            );

            const user = getCurrentUser();

            const currentBusinessId = getBusinessIdFromPath(
                window.location.pathname
            );

            const isCustomer =
                Boolean(user?.userId) &&
                user.userId === Number(data.userId);

            const isOwner =
                hasRole(user, [
                    "owner",
                    "business_owner"
                ]) &&
                Boolean(currentBusinessId) &&
                currentBusinessId === Number(data.businessId);

            if (!isCustomer && !isOwner) {
                return;
            }

            toast.info(
                data.message ||
                "Trạng thái đặt chỗ đã thay đổi",
                {
                    toastId:
                        `booking-status-${data.bookingId}-${data.status || data.bookingStatus}`,
                    autoClose: 5000
                }
            );

            emitGlobalEvent("bookingDataUpdated", data);
        };

        // ==========================================
        // 11. CẬP NHẬT YÊU CẦU XÁC MINH
        // ==========================================

        const handleVerificationStatusUpdated = (data = {}) => {
            console.log(
                "[SOCKET] Nhận verificationStatusUpdated:",
                data
            );

            const user = getCurrentUser();

            if (
                !user?.userId ||
                user.userId !== Number(data.userId)
            ) {
                return;
            }

            toast.info(
                data.message ||
                "Yêu cầu xác minh của bạn đã được cập nhật",
                {
                    toastId:
                        `verification-${data.verificationId}-${data.status}`,
                    autoClose: 5000
                }
            );

            emitGlobalEvent("verificationDataUpdated", data);
        };

        // ==========================================
        // 12. ĐĂNG KÝ CÁC SỰ KIỆN SOCKET
        // ==========================================

        socket.on("connect", handleConnect);
        socket.on("connect_error", handleConnectError);
        socket.on("disconnect", handleDisconnect);

        socket.on("newOrder", handleNewOrder);
        socket.on("newBooking", handleNewBooking);

        socket.on(
            "orderStatusUpdated",
            handleOrderStatusUpdated
        );

        socket.on(
            "newDeliveryRequest",
            handleNewDeliveryRequest
        );

        socket.on(
            "deliveryStatusUpdated",
            handleDeliveryStatusUpdated
        );

        socket.on(
            "bookingStatusUpdated",
            handleBookingStatusUpdated
        );

        socket.on(
            "verificationStatusUpdated",
            handleVerificationStatusUpdated
        );

        console.log("[SOCKET] Đã đăng ký các sự kiện");

        return () => {
            console.log("[SOCKET] Đang đóng kết nối");

            socket.off("connect", handleConnect);
            socket.off("connect_error", handleConnectError);
            socket.off("disconnect", handleDisconnect);

            socket.off("newOrder", handleNewOrder);
            socket.off("newBooking", handleNewBooking);

            socket.off(
                "orderStatusUpdated",
                handleOrderStatusUpdated
            );

            socket.off(
                "newDeliveryRequest",
                handleNewDeliveryRequest
            );

            socket.off(
                "deliveryStatusUpdated",
                handleDeliveryStatusUpdated
            );

            socket.off(
                "bookingStatusUpdated",
                handleBookingStatusUpdated
            );

            socket.off(
                "verificationStatusUpdated",
                handleVerificationStatusUpdated
            );

            socket.disconnect();

            socketRef.current = null;
            joinedUserRef.current = null;
            joinedBusinessRef.current = null;
        };
    }, []);

    // ==========================================
    // 13. THEO DÕI KHI CHUYỂN TRANG / CHUYỂN QUÁN
    // ==========================================

    useEffect(() => {
        const socket = socketRef.current;

        console.log("[SOCKET] URL:", location.pathname);
        console.log("[SOCKET] BusinessId:", businessId);

        if (!socket?.connected) return;

        if (!businessId) {
            if (joinedBusinessRef.current) {
                socket.emit(
                    "leaveBusiness",
                    joinedBusinessRef.current
                );

                joinedBusinessRef.current = null;
            }

            return;
        }

        if (joinedBusinessRef.current === businessId) {
            return;
        }

        if (joinedBusinessRef.current) {
            socket.emit(
                "leaveBusiness",
                joinedBusinessRef.current
            );
        }

        joinedBusinessRef.current = null;

        socket.emit("joinBusiness", businessId, (result) => {
            console.log(
                "[SOCKET] Kết quả joinBusiness:",
                result
            );

            if (result?.success) {
                joinedBusinessRef.current = businessId;

                console.log(
                    `[SOCKET] Đã tham gia business_${businessId}`
                );
            } else {
                joinedBusinessRef.current = null;

                console.error(
                    "[SOCKET] Không thể tham gia phòng quán:",
                    result?.message
                );
            }
        });
    }, [businessId, location.pathname]);

    return null;
};

export default SocketListener;
