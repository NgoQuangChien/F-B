
import { useEffect, useRef, useState } from "react";

import orderApi from "../../../api/orderApi";
import paymentApi from "../../../api/paymentApi";

import "./checkout.css";

const PAYMENT_METHODS = [
    {
        value: "PAYPAL",
        label: "Thanh toán qua PayPal",
        description: "Thanh toán trực tuyến an toàn bằng PayPal.",
        enabled: true
    }
];

function Checkout({
    isOpen = false,
    dish = null,
    businessId = null,
    items = [],
    orderType = "single",
    onClose
}) {
    const isCartOrder = orderType === "cart";

    const checkoutBusinessId = isCartOrder
        ? businessId
        : dish?.businessId;

    // ==========================================
    // THÔNG TIN TÀI KHOẢN
    // ==========================================
    const getCurrentUser = () => {
        try {
            return JSON.parse(
                sessionStorage.getItem("user") || "null"
            );
        } catch (error) {
            console.error("Không đọc được thông tin người dùng:", error);
            return null;
        }
    };

    const user = getCurrentUser();
    const userId = user?.userId ?? user?.id ?? null;

    const addressStorageKey = userId
        ? `savedAddresses_${userId}`
        : null;

    // ==========================================
    // THÔNG TIN MÓN ĂN ĐƠN LẺ
    // ==========================================
    const [selectedSizeId, setSelectedSizeId] = useState("");
    const [quantity, setQuantity] = useState(1);
    const [dishNote, setDishNote] = useState("");

    const availableSizes = (dish?.sizes || []).filter(
        size =>
            Number(size.isAvailable) === 1 ||
            size.isAvailable === true
    );

    const hasSizes = (dish?.sizes || []).length > 0;
    const hasAvailableSizes = availableSizes.length > 0;

    const selectedSize = availableSizes.find(
        size =>
            String(size.dishSizeId) === String(selectedSizeId)
    );

    const unitPrice = hasSizes
        ? Number(selectedSize?.price || 0)
        : Number(dish?.price || 0);

    // ==========================================
    // DANH SÁCH MÓN ĐẶT HÀNG
    // ==========================================
    const checkoutItems = isCartOrder
        ? items
        : dish
            ? [{
                dishId: dish.dishId,
                dishSizeId: selectedSize?.dishSizeId || null,
                quantity,
                note: dishNote.trim(),
                price: unitPrice,
                dishName: dish.dishName,
                image: dish.image || dish.imageUrl,
                sizeName: selectedSize?.sizeName || null
            }]
            : [];

    // ==========================================
    // TÍNH TIỀN MÓN ĂN
    // ==========================================
    const totalAmount = isCartOrder
        ? checkoutItems.reduce((total, item) => {
            return total +
                Number(item.price || 0) *
                Number(item.quantity || 0);
        }, 0)
        : unitPrice * quantity;

    // ==========================================
    // THÔNG TIN GIAO HÀNG
    // ==========================================
    const [receiverName, setReceiverName] = useState("");
    const [receiverPhone, setReceiverPhone] = useState("");
    const [deliveryAddress, setDeliveryAddress] = useState("");
    const [deliveryNote, setDeliveryNote] = useState("");

    // ==========================================
    // QUẢN LÝ ĐỊA CHỈ ĐÃ LƯU
    // ==========================================
    const [savedAddresses, setSavedAddresses] = useState([]);
    const [selectedAddressId, setSelectedAddressId] = useState(null);
    const [addressLabel, setAddressLabel] = useState("");
    const [editingAddressId, setEditingAddressId] = useState(null);
    const [showAddressForm, setShowAddressForm] = useState(false);

    // ==========================================
    // ĐỌC ĐỊA CHỈ TỪ LOCAL STORAGE
    // ==========================================
    useEffect(() => {
        if (!isOpen || !addressStorageKey) {
            setSavedAddresses([]);
            return;
        }

        try {
            const storedAddresses = JSON.parse(
                localStorage.getItem(addressStorageKey) || "[]"
            );

            setSavedAddresses(
                Array.isArray(storedAddresses)
                    ? storedAddresses
                    : []
            );
        } catch (error) {
            console.error("Lỗi đọc danh sách địa chỉ:", error);
            setSavedAddresses([]);
        }
    }, [isOpen, addressStorageKey]);

    // ==========================================
    // CHỌN ĐỊA CHỈ ĐÃ LƯU
    // ==========================================
    const handleSelectAddress = address => {
        setSelectedAddressId(address.id);
        setEditingAddressId(null);
        setShowAddressForm(false);

        setAddressLabel(address.label || "");
        setReceiverName(address.receiverName || "");
        setReceiverPhone(address.receiverPhone || "");
        setDeliveryAddress(address.deliveryAddress || "");

        // Ghi chú giao hàng không phụ thuộc địa chỉ.
    };

    // ==========================================
    // THÊM ĐỊA CHỈ MỚI
    // ==========================================
    const handleNewAddress = () => {
        setSelectedAddressId(null);
        setEditingAddressId(null);

        setAddressLabel("");
        setReceiverName("");
        setReceiverPhone("");
        setDeliveryAddress("");

        // Không xóa ghi chú giao hàng.
        setShowAddressForm(true);
    };

    // ==========================================
    // CHỈNH SỬA ĐỊA CHỈ
    // ==========================================
    const handleEditAddress = address => {
        setSelectedAddressId(address.id);
        setEditingAddressId(address.id);

        setAddressLabel(address.label || "");
        setReceiverName(address.receiverName || "");
        setReceiverPhone(address.receiverPhone || "");
        setDeliveryAddress(address.deliveryAddress || "");

        setShowAddressForm(true);
    };

    // ==========================================
    // HỦY FORM THÊM / SỬA ĐỊA CHỈ
    // ==========================================
    const handleCancelAddressForm = () => {
        const currentEditingId = editingAddressId;

        setShowAddressForm(false);
        setEditingAddressId(null);

        if (currentEditingId) {
            const originalAddress = savedAddresses.find(
                address => address.id === currentEditingId
            );

            if (originalAddress) {
                handleSelectAddress(originalAddress);
                return;
            }
        }

        setSelectedAddressId(null);
        setAddressLabel("");
        setReceiverName("");
        setReceiverPhone("");
        setDeliveryAddress("");

        // Không xóa ghi chú giao hàng.
    };

    // ==========================================
    // LƯU / CẬP NHẬT ĐỊA CHỈ
    // ==========================================
    const handleSaveAddress = () => {
        if (!addressStorageKey) {
            alert(
                "Không tìm thấy thông tin tài khoản. Vui lòng đăng nhập lại."
            );
            return;
        }

        if (!addressLabel.trim()) {
            alert("Vui lòng nhập tên địa chỉ.");
            return;
        }

        if (!receiverName.trim()) {
            alert("Vui lòng nhập tên người nhận.");
            return;
        }

        if (!/^0\d{9,10}$/.test(receiverPhone.trim())) {
            alert("Số điện thoại không hợp lệ.");
            return;
        }

        if (!deliveryAddress.trim()) {
            alert("Vui lòng nhập địa chỉ giao hàng.");
            return;
        }

        const isEditing = Boolean(editingAddressId);

        // Chỉ lưu thông tin địa chỉ.
        // Không lưu deliveryNote vào localStorage.
        const addressData = {
            id: editingAddressId || `address_${Date.now()}`,
            label: addressLabel.trim(),
            receiverName: receiverName.trim(),
            receiverPhone: receiverPhone.trim(),
            deliveryAddress: deliveryAddress.trim()
        };

        const updatedAddresses = isEditing
            ? savedAddresses.map(address =>
                address.id === editingAddressId
                    ? addressData
                    : address
            )
            : [...savedAddresses, addressData];

        try {
            localStorage.setItem(
                addressStorageKey,
                JSON.stringify(updatedAddresses)
            );

            setSavedAddresses(updatedAddresses);
            setSelectedAddressId(addressData.id);

            setAddressLabel(addressData.label);
            setReceiverName(addressData.receiverName);
            setReceiverPhone(addressData.receiverPhone);
            setDeliveryAddress(addressData.deliveryAddress);

            setEditingAddressId(null);
            setShowAddressForm(false);

            alert(
                isEditing
                    ? "Cập nhật địa chỉ thành công!"
                    : "Lưu địa chỉ thành công!"
            );
        } catch (error) {
            console.error("Lỗi lưu địa chỉ:", error);

            alert(
                "Không thể lưu địa chỉ. Vui lòng kiểm tra bộ nhớ trình duyệt."
            );
        }
    };

    // ==========================================
    // XÓA ĐỊA CHỈ
    // ==========================================
    const handleDeleteAddress = addressId => {
        if (!addressStorageKey) {
            alert("Không tìm thấy thông tin tài khoản.");
            return;
        }

        if (!window.confirm(
            "Bạn có chắc chắn muốn xóa địa chỉ này?"
        )) {
            return;
        }

        const updatedAddresses = savedAddresses.filter(
            address => address.id !== addressId
        );

        try {
            localStorage.setItem(
                addressStorageKey,
                JSON.stringify(updatedAddresses)
            );

            setSavedAddresses(updatedAddresses);

            if (selectedAddressId === addressId) {
                setSelectedAddressId(null);
                setAddressLabel("");
                setReceiverName("");
                setReceiverPhone("");
                setDeliveryAddress("");
            }

            if (editingAddressId === addressId) {
                setEditingAddressId(null);
                setShowAddressForm(false);
            }
        } catch (error) {
            console.error("Lỗi xóa địa chỉ:", error);
            alert("Không thể xóa địa chỉ.");
        }
    };

    // ==========================================
    // THÔNG TIN VẬN CHUYỂN
    // ==========================================
    const [deliveryDistance, setDeliveryDistance] = useState(null);
    const [shippingFee, setShippingFee] = useState(null);
    const [shippingLoading, setShippingLoading] = useState(false);
    const [shippingError, setShippingError] = useState("");

    const shippingRequestRef = useRef(0);

    // ==========================================
    // THANH TOÁN
    // ==========================================
    const [loading, setLoading] = useState(false);
    const [pendingOrderId, setPendingOrderId] = useState(null);
    const [paymentMethod, setPaymentMethod] = useState("PAYPAL");
    const [pendingPaymentMethod, setPendingPaymentMethod] = useState(null);

    const activePaymentMethod = pendingOrderId
        ? pendingPaymentMethod
        : paymentMethod;

    // ==========================================
    // TỔNG THANH TOÁN
    // ==========================================
    const finalAmount =
        shippingFee !== null
            ? totalAmount + Number(shippingFee)
            : null;

    // ==========================================
    // ĐỊNH DẠNG TIỀN
    // ==========================================
    const formatPrice = value => {
        return Number(value || 0).toLocaleString("vi-VN") + "đ";
    };

    // ==========================================
    // LẤY DỮ LIỆU AXIOS RESPONSE
    // ==========================================
    const getResponseData = response => {
        return (
            response?.data?.data ||
            response?.data ||
            response
        );
    };

    // ==========================================
    // RESET FORM KHI MỞ MODAL
    // ==========================================
    useEffect(() => {
        if (!isOpen) return;

        setSelectedSizeId(
            availableSizes.length > 0
                ? String(availableSizes[0].dishSizeId)
                : ""
        );

        setQuantity(1);
        setDishNote("");

        setReceiverName("");
        setReceiverPhone("");
        setDeliveryAddress("");
        setDeliveryNote("");

        setSelectedAddressId(null);
        setAddressLabel("");
        setEditingAddressId(null);
        setShowAddressForm(false);

        setDeliveryDistance(null);
        setShippingFee(null);
        setShippingLoading(false);
        setShippingError("");

        setPendingOrderId(null);
        setPendingPaymentMethod(null);
        setPaymentMethod("PAYPAL");
        setLoading(false);

        shippingRequestRef.current += 1;
    }, [
        isOpen,
        orderType,
        businessId,
        dish?.dishId
    ]);

    // ==========================================
    // TỰ ĐỘNG TÍNH PHÍ VẬN CHUYỂN
    // ==========================================
    useEffect(() => {
        const currentRequest = ++shippingRequestRef.current;

        setDeliveryDistance(null);
        setShippingFee(null);
        setShippingError("");
        setShippingLoading(false);

        if (!isOpen || !checkoutBusinessId) {
            return;
        }

        const address = deliveryAddress.trim();

        if (address.length < 8) {
            return;
        }

        const timer = setTimeout(async () => {
            try {
                setShippingLoading(true);

                const response = await orderApi.calculateShipping({
                    businessId: checkoutBusinessId,
                    deliveryAddress: address
                });

                if (currentRequest !== shippingRequestRef.current) {
                    return;
                }

                const result = getResponseData(response);

                const distance = Number(result?.deliveryDistance);
                const fee = Number(result?.shippingFee);

                if (
                    result?.deliveryDistance === undefined ||
                    result?.deliveryDistance === null ||
                    result?.shippingFee === undefined ||
                    result?.shippingFee === null ||
                    !Number.isFinite(distance) ||
                    !Number.isFinite(fee)
                ) {
                    throw new Error(
                        "Không nhận được thông tin khoảng cách hoặc phí vận chuyển."
                    );
                }

                setDeliveryDistance(distance);
                setShippingFee(fee);
                setShippingError("");
            } catch (error) {
                if (currentRequest !== shippingRequestRef.current) {
                    return;
                }

                console.error("Lỗi tính phí vận chuyển:", error);

                setDeliveryDistance(null);
                setShippingFee(null);

                setShippingError(
                    error.response?.data?.message ||
                    error.message ||
                    "Không thể tính phí vận chuyển. Vui lòng kiểm tra lại địa chỉ."
                );
            } finally {
                if (currentRequest === shippingRequestRef.current) {
                    setShippingLoading(false);
                }
            }
        }, 700);

        return () => {
            clearTimeout(timer);
        };
    }, [
        isOpen,
        checkoutBusinessId,
        deliveryAddress
    ]);

    // ==========================================
    // ĐÓNG MODAL
    // ==========================================
    const handleClose = () => {
        if (loading) return;
        onClose?.();
    };

    // ==========================================
    // KHÓA CUỘN TRANG VÀ PHÍM ESC
    // ==========================================
    useEffect(() => {
        if (!isOpen) return;

        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        const handleKeyDown = event => {
            if (event.key === "Escape" && !loading) {
                handleClose();
            }
        };

        window.addEventListener("keydown", handleKeyDown);

        return () => {
            document.body.style.overflow = previousOverflow;
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, [isOpen, loading]);

    // ==========================================
    // KIỂM TRA THÔNG TIN
    // ==========================================
    const validateForm = () => {
        if (!checkoutBusinessId) {
            alert("Không tìm thấy thông tin quán.");
            return false;
        }

        if (!checkoutItems.length) {
            alert("Giỏ hàng đang trống.");
            return false;
        }

        if (isCartOrder) {
            for (const item of checkoutItems) {
                if (!item.dishId) {
                    alert("Có món ăn không hợp lệ trong giỏ hàng.");
                    return false;
                }

                if (
                    !Number.isInteger(Number(item.quantity)) ||
                    Number(item.quantity) < 1
                ) {
                    alert("Số lượng món ăn không hợp lệ.");
                    return false;
                }

                if (
                    !Number.isFinite(Number(item.price)) ||
                    Number(item.price) <= 0
                ) {
                    alert("Có món ăn không có giá hợp lệ.");
                    return false;
                }
            }
        } else {
            if (hasSizes && !selectedSize) {
                alert(
                    hasAvailableSizes
                        ? "Vui lòng chọn kích cỡ món ăn."
                        : "Món ăn hiện không có kích cỡ khả dụng."
                );
                return false;
            }

            if (!Number.isInteger(quantity) || quantity < 1) {
                alert("Số lượng phải lớn hơn 0.");
                return false;
            }

            if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
                alert("Giá món ăn không hợp lệ.");
                return false;
            }
        }

        if (!receiverName.trim()) {
            alert("Vui lòng chọn hoặc nhập tên người nhận.");
            return false;
        }

        if (!/^0\d{9,10}$/.test(receiverPhone.trim())) {
            alert("Số điện thoại không hợp lệ.");
            return false;
        }

        if (!deliveryAddress.trim()) {
            alert("Vui lòng chọn hoặc nhập địa chỉ giao hàng.");
            return false;
        }

        if (showAddressForm) {
            alert("Vui lòng lưu hoặc hủy form địa chỉ trước khi đặt hàng.");
            return false;
        }

        if (shippingLoading) {
            alert("Vui lòng chờ hệ thống tính phí vận chuyển.");
            return false;
        }

        if (shippingFee === null || deliveryDistance === null) {
            alert(
                shippingError ||
                "Chưa tính được phí vận chuyển. Vui lòng kiểm tra lại địa chỉ."
            );
            return false;
        }

        return true;
    };

    // ==========================================
    // KIỂM TRA ĐÃ THANH TOÁN CHƯA
    // ==========================================
    const isPaymentPaid = data => {
        const paymentStatus =
            data?.paymentStatus ||
            data?.payment?.paymentStatus ||
            data?.data?.paymentStatus;

        return String(paymentStatus).toUpperCase() === "PAID";
    };

    // ==========================================
    // CAPTURE PAYPAL
    // ==========================================
    const handleCapture = async paymentId => {
        if (!paymentId) {
            throw new Error("Không tìm thấy mã giao dịch thanh toán.");
        }

        const response = await paymentApi.capturePaypalOrder(paymentId);
        const result = getResponseData(response);

        if (
            result?.success === false ||
            String(result?.paymentStatus || "").toUpperCase() === "FAILED"
        ) {
            throw new Error(
                result?.message || "Thanh toán PayPal thất bại."
            );
        }

        alert(
            "Thanh toán PayPal thành công! Đơn hàng đã được ghi nhận."
        );

        onClose?.();
    };

    // ==========================================
    // ĐỐI SOÁT THANH TOÁN PAYPAL
    // ==========================================
    const handleReconcile = async paymentId => {
        if (!paymentId) {
            throw new Error("Không tìm thấy mã giao dịch để đối soát.");
        }

        const response = await paymentApi.reconcilePayment(paymentId);
        const result = getResponseData(response);

        if (isPaymentPaid(result)) {
            alert("Thanh toán PayPal đã được xác nhận thành công.");
            onClose?.();
            return;
        }

        if (result?.action === "CAPTURE") {
            await handleCapture(paymentId);
            return;
        }

        alert(
            result?.message ||
            "Chưa thể xác nhận trạng thái thanh toán. Vui lòng kiểm tra lại đơn hàng trước khi thanh toán tiếp."
        );
    };

    // ==========================================
    // CẬP NHẬT THÔNG TIN VẬN CHUYỂN
    // ==========================================
    const updateShippingInfo = order => {
        if (!order) return;

        const distance = Number(order.deliveryDistance);
        const fee = Number(order.shippingFee);

        if (
            order.deliveryDistance !== undefined &&
            order.deliveryDistance !== null &&
            Number.isFinite(distance)
        ) {
            setDeliveryDistance(distance);
        }

        if (
            order.shippingFee !== undefined &&
            order.shippingFee !== null &&
            Number.isFinite(fee)
        ) {
            setShippingFee(fee);
        }
    };

    // ==========================================
    // XỬ LÝ ĐẶT HÀNG VÀ THANH TOÁN
    // ==========================================
    const handleSubmit = async event => {
        event.preventDefault();

        if (loading) return;
        if (!validateForm()) return;

        const selectedPaymentMethod = pendingOrderId
            ? pendingPaymentMethod
            : paymentMethod;

        const selectedMethodConfig = PAYMENT_METHODS.find(
            method =>
                method.value === selectedPaymentMethod &&
                method.enabled
        );

        if (!selectedMethodConfig) {
            alert("Phương thức thanh toán không hợp lệ.");
            return;
        }

        try {
            setLoading(true);

            let orderId = pendingOrderId;

            // ==================================
            // BƯỚC 1: TẠO ĐƠN HÀNG
            // ==================================
            if (!orderId) {
                const orderData = {
                    businessId: checkoutBusinessId,

                    items: checkoutItems.map(item => ({
                        dishId: item.dishId,
                        dishSizeId: item.dishSizeId || null,
                        quantity: Number(item.quantity),
                        note: String(item.note || "")
                    })),

                    receiverName: receiverName.trim(),
                    receiverPhone: receiverPhone.trim(),
                    deliveryAddress: deliveryAddress.trim(),
                    deliveryNote: deliveryNote.trim(),

                    note: "",
                    paymentMethod: selectedPaymentMethod
                };

                console.log("Dữ liệu gửi tạo đơn hàng:", orderData);

                const orderResponse = await orderApi.createOrder(orderData);
                const responseData = orderResponse.data;

                const createdOrder =
                    responseData?.data ||
                    responseData?.order ||
                    responseData;

                orderId =
                    createdOrder?.orderId ||
                    createdOrder?.id ||
                    responseData?.orderId;

                if (!orderId) {
                    console.error("Kết quả tạo đơn hàng:", orderResponse);

                    throw new Error(
                        "Tạo đơn hàng thành công nhưng không lấy được mã đơn hàng."
                    );
                }

                setPendingOrderId(orderId);
                setPendingPaymentMethod(selectedPaymentMethod);

                updateShippingInfo(createdOrder);

                console.log("Đơn hàng đã tạo:", createdOrder);
            }

            // ==================================
            // BƯỚC 2: XỬ LÝ THANH TOÁN
            // ==================================
            switch (selectedPaymentMethod) {
                case "PAYPAL": {
                    const paymentResponse =
                        await paymentApi.createPaypalOrder(orderId);

                    const paymentData = getResponseData(paymentResponse);

                    console.log(
                        "Kết quả tạo PayPal Order:",
                        paymentData
                    );

                    const paymentId = paymentData?.paymentId;

                    if (paymentData?.action === "CAPTURE") {
                        await handleCapture(paymentId);
                        return;
                    }

                    if (paymentData?.action === "RECONCILE") {
                        await handleReconcile(paymentId);
                        return;
                    }

                    if (isPaymentPaid(paymentData)) {
                        alert("Đơn hàng đã được thanh toán thành công.");
                        onClose?.();
                        return;
                    }

                    const approveLink =
                        paymentData?.approveLink ||
                        paymentData?.approvalUrl ||
                        paymentData?.approveUrl;

                    if (approveLink) {
                        window.location.href = approveLink;
                        return;
                    }

                    console.error(
                        "Không tìm thấy đường dẫn PayPal:",
                        paymentData
                    );

                    throw new Error(
                        paymentData?.message ||
                        "Không lấy được đường dẫn thanh toán PayPal."
                    );
                }

                default:
                    throw new Error(
                        "Phương thức thanh toán chưa được hỗ trợ."
                    );
            }
        } catch (error) {
            console.error("Lỗi đặt hàng/thanh toán:", error);

            const errorData = error.response?.data;
            const errorPayload = errorData?.data || errorData;

            if (
                selectedPaymentMethod === "PAYPAL" &&
                errorPayload?.action === "RECONCILE" &&
                errorPayload?.paymentId
            ) {
                try {
                    await handleReconcile(errorPayload.paymentId);
                } catch (reconcileError) {
                    console.error(
                        "Lỗi đối soát thanh toán:",
                        reconcileError
                    );

                    alert(
                        reconcileError.response?.data?.message ||
                        reconcileError.message ||
                        "Không thể xác định trạng thái thanh toán. Vui lòng kiểm tra lại đơn hàng."
                    );
                }

                return;
            }

            alert(
                error.response?.data?.message ||
                error.message ||
                "Đặt hàng thất bại. Vui lòng thử lại."
            );
        } finally {
            setLoading(false);
        }
    };

    // ==========================================
    // KIỂM TRA HIỂN THỊ
    // ==========================================
    if (!isOpen) return null;
    if (!isCartOrder && !dish) return null;
    if (isCartOrder && !checkoutBusinessId) return null;

    // ==========================================
    // GIAO DIỆN
    // ==========================================
    return (
        <div
            className="checkout-modal-overlay"
            onMouseDown={event => {
                if (event.target === event.currentTarget) {
                    handleClose();
                }
            }}
        >
            <div
                className="checkout-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="checkout-modal-title"
            >
                {/* HEADER */}
                <div className="checkout-modal-header">
                    <div>
                        <h2 id="checkout-modal-title">
                            Xác nhận đơn hàng
                        </h2>
                    </div>

                    <button
                        type="button"
                        className="checkout-modal-close"
                        onClick={handleClose}
                        disabled={loading}
                    >
                        &times;
                    </button>
                </div>

                <form onSubmit={handleSubmit}>
                    {/* ==========================================
                        VÙNG NỘI DUNG CÓ THỂ CUỘN
                    ========================================== */}
                    <div className="checkout-modal-content">

                        {/* CỘT TRÁI: MÓN ĂN */}
                        <div className="checkout-order-section">
                            <h3>
                                {isCartOrder
                                    ? "Danh sách món ăn"
                                    : "Thông tin món ăn"}
                            </h3>

                            {isCartOrder ? (
                                <div className="checkout-cart-items">
                                    {checkoutItems.map((item, index) => (
                                        <div
                                            className="checkout-modal-dish"
                                            key={`${item.dishId}-${item.dishSizeId || "default"}-${index}`}
                                        >
                                            <img
                                                src={
                                                    item.image ||
                                                    item.imageUrl ||
                                                    "/images/no-image.png"
                                                }
                                                alt={item.dishName || "Món ăn"}
                                            />

                                            <div>
                                                <h4>
                                                    {item.dishName || "Món ăn"}
                                                </h4>

                                                {item.sizeName && (
                                                    <p>
                                                        Kích cỡ: {item.sizeName}
                                                    </p>
                                                )}

                                                <p>
                                                    Số lượng: {item.quantity}
                                                </p>

                                                {item.note && (
                                                    <p>
                                                        Ghi chú: {item.note}
                                                    </p>
                                                )}

                                                <strong>
                                                    {formatPrice(
                                                        Number(item.price || 0) *
                                                        Number(item.quantity || 0)
                                                    )}
                                                </strong>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <>
                                    <div className="checkout-modal-dish">
                                        <img
                                            src={
                                                dish.image ||
                                                dish.imageUrl ||
                                                "/images/no-image.png"
                                            }
                                            alt={dish.dishName}
                                        />

                                        <div>
                                            <h4>{dish.dishName}</h4>
                                            <p>{dish.description}</p>

                                            {!hasSizes && (
                                                <strong>
                                                    {formatPrice(dish.price)}
                                                </strong>
                                            )}
                                        </div>
                                    </div>

                                    {/* KÍCH CỠ */}
                                    {hasSizes && (
                                        <div className="checkout-modal-field">
                                            <label>Kích cỡ</label>

                                            <select
                                                value={selectedSizeId}
                                                onChange={event =>
                                                    setSelectedSizeId(
                                                        event.target.value
                                                    )
                                                }
                                                disabled={
                                                    !hasAvailableSizes ||
                                                    loading
                                                }
                                            >
                                                {availableSizes.map(size => (
                                                    <option
                                                        key={size.dishSizeId}
                                                        value={String(size.dishSizeId)}
                                                    >
                                                        {size.sizeName} -{" "}
                                                        {formatPrice(size.price)}
                                                    </option>
                                                ))}
                                            </select>

                                            {!hasAvailableSizes && (
                                                <p className="checkout-error">
                                                    Không có kích cỡ khả dụng.
                                                </p>
                                            )}
                                        </div>
                                    )}

                                    {/* SỐ LƯỢNG */}
                                    <div className="checkout-modal-field">
                                        <label>Số lượng</label>

                                        <div className="checkout-quantity-control">
                                            <button
                                                type="button"
                                                disabled={quantity <= 1 || loading}
                                                onClick={() =>
                                                    setQuantity(previous =>
                                                        Math.max(1, previous - 1)
                                                    )
                                                }
                                            >
                                                -
                                            </button>

                                            <span>{quantity}</span>

                                            <button
                                                type="button"
                                                disabled={loading}
                                                onClick={() =>
                                                    setQuantity(previous =>
                                                        previous + 1
                                                    )
                                                }
                                            >
                                                +
                                            </button>
                                        </div>
                                    </div>

                                    {/* GHI CHÚ MÓN ĂN */}
                                    <div className="checkout-modal-field">
                                        <label>Ghi chú món ăn</label>

                                        <textarea
                                            value={dishNote}
                                            onChange={event =>
                                                setDishNote(event.target.value)
                                            }
                                            placeholder="Ví dụ: Ít đường, không đá..."
                                            rows={3}
                                            disabled={loading}
                                        />
                                    </div>
                                </>
                            )}
                        </div>

                        {/* CỘT PHẢI: THÔNG TIN NHẬN HÀNG */}
                        <div className="checkout-information-section">
                            <h3>Thông tin nhận hàng</h3>

                            {/* DANH SÁCH ĐỊA CHỈ */}
                            <div className="checkout-saved-addresses">
                                <div className="checkout-address-header">
                                    <h4>Địa chỉ đã lưu</h4>

                                    <button
                                        type="button"
                                        onClick={handleNewAddress}
                                        disabled={loading}
                                    >
                                        + Thêm địa chỉ mới
                                    </button>
                                </div>

                                {savedAddresses.length > 0 ? (
                                    <div className="checkout-address-list">
                                        {savedAddresses.map(address => (
                                            <div
                                                key={address.id}
                                                className={`checkout-address-item ${
                                                    selectedAddressId === address.id
                                                        ? "selected"
                                                        : ""
                                                }`}
                                            >
                                                <div
                                                    className="checkout-address-info"
                                                    onClick={() =>
                                                        handleSelectAddress(address)
                                                    }
                                                >
                                                    <div className="checkout-address-title">
                                                        <strong>
                                                            {address.label}
                                                        </strong>

                                                        {selectedAddressId === address.id && (
                                                            <span>Đang chọn</span>
                                                        )}
                                                    </div>

                                                    <p>{address.receiverName}</p>
                                                    <p>{address.receiverPhone}</p>
                                                    <p>{address.deliveryAddress}</p>
                                                </div>

                                                <div className="checkout-address-actions">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            handleEditAddress(address)
                                                        }
                                                        disabled={loading}
                                                    >
                                                        Sửa
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            handleDeleteAddress(address.id)
                                                        }
                                                        disabled={loading}
                                                    >
                                                        Xóa
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="checkout-address-empty">
                                        Bạn chưa lưu địa chỉ nào.
                                    </p>
                                )}
                            </div>

                            {/* ĐỊA CHỈ ĐANG ĐƯỢC CHỌN */}
                            {selectedAddressId && !showAddressForm && (
                                <div className="checkout-selected-address">
                                    <div className="checkout-selected-address-header">
                                        <strong>
                                            Thông tin giao hàng đang sử dụng
                                        </strong>

                                        <span>Đã chọn</span>
                                    </div>

                                    <p>
                                        <strong>Người nhận:</strong>{" "}
                                        {receiverName}
                                    </p>

                                    <p>
                                        <strong>Số điện thoại:</strong>{" "}
                                        {receiverPhone}
                                    </p>

                                    <p>
                                        <strong>Địa chỉ:</strong>{" "}
                                        {deliveryAddress}
                                    </p>

                                    {/* Không còn nút chỉnh sửa ở đây */}
                                </div>
                            )}

                            {/* CHƯA CHỌN ĐỊA CHỈ */}
                            {!selectedAddressId && !showAddressForm && (
                                <div className="checkout-address-prompt">
                                    <p>
                                        Vui lòng chọn một địa chỉ đã lưu hoặc
                                        thêm địa chỉ giao hàng mới.
                                    </p>
                                </div>
                            )}

                            {/* FORM THÊM / CHỈNH SỬA ĐỊA CHỈ */}
                            {showAddressForm && (
                                <div className="checkout-address-form">
                                    <div className="checkout-address-form-header">
                                        <h4>
                                            {editingAddressId
                                                ? "Chỉnh sửa địa chỉ"
                                                : "Thêm địa chỉ mới"}
                                        </h4>

                                        <button
                                            type="button"
                                            onClick={handleCancelAddressForm}
                                            disabled={loading}
                                        >
                                            &times;
                                        </button>
                                    </div>

                                    {/* TÊN ĐỊA CHỈ */}
                                    <div className="checkout-modal-field">
                                        <label>
                                            Tên địa chỉ <span>*</span>
                                        </label>

                                        <input
                                            type="text"
                                            value={addressLabel}
                                            onChange={event =>
                                                setAddressLabel(event.target.value)
                                            }
                                            placeholder="Ví dụ: Nhà riêng, Công ty..."
                                            disabled={loading}
                                        />
                                    </div>

                                    {/* TÊN NGƯỜI NHẬN */}
                                    <div className="checkout-modal-field">
                                        <label>
                                            Tên người nhận <span>*</span>
                                        </label>

                                        <input
                                            type="text"
                                            value={receiverName}
                                            onChange={event =>
                                                setReceiverName(event.target.value)
                                            }
                                            placeholder="Nhập tên người nhận"
                                            disabled={loading}
                                        />
                                    </div>

                                    {/* SỐ ĐIỆN THOẠI */}
                                    <div className="checkout-modal-field">
                                        <label>
                                            Số điện thoại <span>*</span>
                                        </label>

                                        <input
                                            type="tel"
                                            value={receiverPhone}
                                            onChange={event =>
                                                setReceiverPhone(event.target.value)
                                            }
                                            placeholder="Nhập số điện thoại"
                                            disabled={loading}
                                        />
                                    </div>

                                    {/* ĐỊA CHỈ */}
                                    <div className="checkout-modal-field">
                                        <label>
                                            Địa chỉ giao hàng <span>*</span>
                                        </label>

                                        <textarea
                                            value={deliveryAddress}
                                            onChange={event =>
                                                setDeliveryAddress(event.target.value)
                                            }
                                            placeholder="Nhập địa chỉ giao hàng cụ thể"
                                            rows={3}
                                            disabled={loading}
                                        />

                                        {shippingLoading && (
                                            <p className="checkout-shipping-status">
                                                Đang tính khoảng cách và phí vận chuyển...
                                            </p>
                                        )}

                                        {!shippingLoading &&
                                            shippingError &&
                                            deliveryAddress.trim().length >= 8 && (
                                                <p className="checkout-error">
                                                    {shippingError}
                                                </p>
                                            )}

                                        {!shippingLoading &&
                                            !shippingError &&
                                            deliveryAddress.trim().length > 0 &&
                                            deliveryAddress.trim().length < 8 && (
                                                <p className="checkout-shipping-status">
                                                    Vui lòng nhập địa chỉ cụ thể hơn.
                                                </p>
                                            )}

                                        
                                    </div>

                                    {/* NÚT LƯU / HỦY */}
                                    <div className="checkout-save-address">
                                        <button
                                            type="button"
                                            onClick={handleSaveAddress}
                                            disabled={loading}
                                        >
                                            {editingAddressId
                                                ? "Cập nhật địa chỉ"
                                                : "Lưu địa chỉ"}
                                        </button>

                                        <button
                                            type="button"
                                            onClick={handleCancelAddressForm}
                                            disabled={loading}
                                        >
                                            Hủy
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* GHI CHÚ GIAO HÀNG RIÊNG */}
                            <div className="checkout-delivery-note">
                                <label htmlFor="checkout-delivery-note">
                                    Ghi chú giao hàng
                                </label>

                                <textarea
                                    id="checkout-delivery-note"
                                    value={deliveryNote}
                                    onChange={event =>
                                        setDeliveryNote(event.target.value)
                                    }
                                    placeholder="Ví dụ: Gọi trước khi giao, giao tại cổng..."
                                    rows={3}
                                    disabled={loading}
                                />
                            </div>

                            {/* THÔNG TIN PHÍ VẬN CHUYỂN */}
                            <div className="checkout-shipping-information">
                                {shippingLoading && (
                                    <p className="checkout-shipping-status">
                                        Đang tính khoảng cách và phí vận chuyển...
                                    </p>
                                )}

                                {!shippingLoading &&
                                    shippingError &&
                                    deliveryAddress.trim().length >= 8 && (
                                        <p className="checkout-error">
                                            {shippingError}
                                        </p>
                                    )}

                                {!shippingLoading &&
                                    !shippingError &&
                                    deliveryAddress.trim().length > 0 &&
                                    deliveryAddress.trim().length < 8 && (
                                        <p className="checkout-shipping-status">
                                            Vui lòng nhập địa chỉ cụ thể hơn.
                                        </p>
                                    )}

                                
                            </div>
                        </div>

                        {/* ==========================================
                            PHƯƠNG THỨC THANH TOÁN
                            NẰM DƯỚI HAI CỘT
                        ========================================== */}
                        <div className="checkout-payment-section">
                            <h3>Phương thức thanh toán</h3>

                            <div className="checkout-payment-list">
                                {PAYMENT_METHODS
                                    .filter(method => method.enabled)
                                    .map(method => (
                                        <label
                                            key={method.value}
                                            className={`checkout-payment-option ${
                                                activePaymentMethod === method.value
                                                    ? "selected"
                                                    : ""
                                            }`}
                                        >
                                            <input
                                                type="radio"
                                                name="paymentMethod"
                                                value={method.value}
                                                checked={
                                                    activePaymentMethod === method.value
                                                }
                                                onChange={() => {
                                                    setPaymentMethod(method.value);
                                                }}
                                                disabled={
                                                    loading ||
                                                    Boolean(pendingOrderId)
                                                }
                                            />

                                            <div>
                                                <strong>
                                                    {method.label}
                                                </strong>

                                                <p>
                                                    {method.description}
                                                </p>
                                            </div>
                                        </label>
                                    ))}
                            </div>

                            {pendingOrderId && (
                                <p className="checkout-shipping-status">
                                    Đơn hàng đã được tạo. Phương thức thanh toán
                                    không thể thay đổi trong lần xử lý này.
                                </p>
                            )}
                        </div>

                        {/* ==========================================
                            CHI TIẾT TIỀN
                            NẰM DƯỚI PHƯƠNG THỨC THANH TOÁN
                            VÀ CUỘN CÙNG NỘI DUNG
                        ========================================== */}
                        <div className="checkout-modal-summary">
                            <h3>Chi tiết thanh toán</h3>

                            <div className="checkout-summary-row">
                                <span>Tiền món ăn</span>

                                <strong>
                                    {formatPrice(totalAmount)}
                                </strong>
                            </div>

                            <div className="checkout-summary-row">
                                <span>Khoảng cách giao hàng</span>

                                <strong>
                                    {deliveryDistance !== null
                                        ? `${deliveryDistance.toFixed(2)} km`
                                        : shippingLoading
                                            ? "Đang tính..."
                                            : "Chưa tính"}
                                </strong>
                            </div>

                            <div className="checkout-summary-row">
                                <span>Phí vận chuyển</span>

                                <strong>
                                    {shippingFee !== null
                                        ? formatPrice(shippingFee)
                                        : shippingLoading
                                            ? "Đang tính..."
                                            : "Chưa tính"}
                                </strong>
                            </div>

                            <div className="checkout-summary-row checkout-summary-total">
                                <span>Tổng thanh toán</span>

                                <strong>
                                    {finalAmount !== null
                                        ? formatPrice(finalAmount)
                                        : "Chưa có phí vận chuyển"}
                                </strong>
                            </div>
                        </div>
                    </div>

                    {/* ==========================================
                        FOOTER - CHỈ CHỨA NÚT THAO TÁC
                        KHÔNG CHỨA CHI TIẾT TIỀN
                    ========================================== */}
                    <div className="checkout-modal-footer">
                        <button
                            type="button"
                            className="checkout-modal-cancel"
                            onClick={handleClose}
                            disabled={loading}
                        >
                            Hủy
                        </button>

                        <button
                            type="submit"
                            className="checkout-modal-submit"
                            disabled={
                                loading ||
                                showAddressForm ||
                                shippingLoading ||
                                shippingFee === null ||
                                deliveryDistance === null ||
                                totalAmount <= 0 ||
                                !activePaymentMethod ||
                                !selectedAddressId ||
                                (
                                    !isCartOrder &&
                                    hasSizes &&
                                    !hasAvailableSizes
                                )
                            }
                        >
                            {loading
                                ? "Đang xử lý..."
                                : showAddressForm
                                    ? "Vui lòng lưu địa chỉ"
                                    : shippingLoading
                                        ? "Đang tính phí vận chuyển..."
                                        : shippingFee === null
                                            ? "Chờ tính phí vận chuyển"
                                            : activePaymentMethod === "PAYPAL"
                                                ? "Thanh toán qua PayPal"
                                                : "Xác nhận đặt hàng"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

export default Checkout;
