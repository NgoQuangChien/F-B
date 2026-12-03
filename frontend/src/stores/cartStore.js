
// ==========================================
// LẤY ID TÀI KHOẢN ĐANG ĐĂNG NHẬP
// ==========================================
const getCurrentUserId = () => {
    try {
        const user = JSON.parse(
            sessionStorage.getItem("user") || "null"
        );

        const userId = user?.userId;

        return userId !== undefined && userId !== null
            ? String(userId)
            : null;

    } catch (error) {
        console.error("Lỗi lấy thông tin người dùng:", error);
        return null;
    }
};

// ==========================================
// LẤY KHÓA GIỎ HÀNG RIÊNG CHO TÀI KHOẢN
// ==========================================
const getCartStorageKey = () => {
    const userId = getCurrentUserId();

    return userId
        ? `shoppingCart_${userId}`
        : "shoppingCart_guest";
};

// ==========================================
// GIỎ HÀNG MẶC ĐỊNH
// ==========================================
const emptyCart = {
    carts: []
};

// ==========================================
// ĐỌC GIỎ HÀNG TỪ LOCAL STORAGE
// ==========================================
const getInitialCart = (storageKey = getCartStorageKey()) => {
    try {
        const savedCart = localStorage.getItem(storageKey);

        if (!savedCart) {
            return { carts: [] };
        }

        const parsedCart = JSON.parse(savedCart);

        // Cấu trúc giỏ hàng mới
        if (Array.isArray(parsedCart.carts)) {
            return {
                carts: parsedCart.carts.map((businessCart) => ({
                    businessId: businessCart.businessId,
                    businessName: businessCart.businessName || "",

                    items: Array.isArray(businessCart.items)
                        ? businessCart.items.map((item) => ({
                            ...item,
                            quantity: Number(item.quantity) || 1,
                            price: Number(item.price) || 0,
                            note: item.note || "",
                            sizes: Array.isArray(item.sizes)
                                ? item.sizes
                                : []
                        }))
                        : []
                }))
            };
        }

        // Hỗ trợ cấu trúc giỏ hàng cũ
        if (
            parsedCart.businessId &&
            Array.isArray(parsedCart.items) &&
            parsedCart.items.length > 0
        ) {
            return {
                carts: [{
                    businessId: parsedCart.businessId,
                    businessName: parsedCart.businessName || "",
                    items: parsedCart.items
                }]
            };
        }

        return { carts: [] };

    } catch (error) {
        console.error("Lỗi đọc giỏ hàng:", error);
        return { carts: [] };
    }
};

// ==========================================
// DỮ LIỆU DÙNG CHUNG
// ==========================================
let activeStorageKey = getCartStorageKey();

let cart = getInitialCart(activeStorageKey);

const listeners = new Set();

// ==========================================
// THÔNG BÁO THAY ĐỔI
// ==========================================
const notify = () => {
    listeners.forEach((listener) => {
        listener();
    });
};

// ==========================================
// KIỂM TRA VÀ CHUYỂN GIỎ HÀNG THEO TÀI KHOẢN
// ==========================================
const ensureCurrentCart = () => {
    const currentStorageKey = getCartStorageKey();

    if (currentStorageKey === activeStorageKey) {
        return;
    }

    activeStorageKey = currentStorageKey;

    cart = getInitialCart(activeStorageKey);

    notify();
};

// ==========================================
// TẢI LẠI GIỎ HÀNG
// GỌI SAU KHI ĐĂNG NHẬP / ĐĂNG XUẤT
// ==========================================
const reloadCart = () => {
    activeStorageKey = getCartStorageKey();

    cart = getInitialCart(activeStorageKey);

    notify();

    return cart;
};

// ==========================================
// LƯU GIỎ HÀNG
// ==========================================
const saveCart = (newCart) => {
    ensureCurrentCart();

    const validCarts = newCart.carts.filter((businessCart) => {
        return (
            Array.isArray(businessCart.items) &&
            businessCart.items.length > 0
        );
    });

    cart = {
        carts: validCarts
    };

    try {
        localStorage.setItem(
            activeStorageKey,
            JSON.stringify(cart)
        );
    } catch (error) {
        console.error("Lỗi lưu giỏ hàng:", error);
    }

    notify();
};

// ==========================================
// LẤY SIZE CÒN BÁN
// ==========================================
const getAvailableSizes = (dish) => {
    const availableSizes = [];

    if (!Array.isArray(dish.sizes)) {
        return availableSizes;
    }

    for (let i = 0; i < dish.sizes.length; i++) {
        const size = dish.sizes[i];

        if (
            Number(size.isAvailable) === 1 ||
            size.isAvailable === true
        ) {
            availableSizes.push(size);
        }
    }

    return availableSizes;
};

// ==========================================
// LƯU DANH SÁCH SIZE
// ==========================================
const formatSizes = (dish) => {
    const availableSizes = getAvailableSizes(dish);
    const sizes = [];

    for (let i = 0; i < availableSizes.length; i++) {
        const size = availableSizes[i];

        sizes.push({
            dishSizeId: size.dishSizeId,
            sizeName: size.sizeName,
            price: Number(size.price),
            isAvailable: size.isAvailable
        });
    }

    return sizes;
};

// ==========================================
// TÌM GIỎ HÀNG CỦA QUÁN
// ==========================================
const findBusinessCartIndex = (businessId) => {
    for (let i = 0; i < cart.carts.length; i++) {
        if (
            String(cart.carts[i].businessId) ===
            String(businessId)
        ) {
            return i;
        }
    }

    return -1;
};

// ==========================================
// TÌM MÓN THEO MÓN ĂN VÀ SIZE
// ==========================================
const findItemIndex = (items, dishId, dishSizeId) => {
    for (let i = 0; i < items.length; i++) {
        const item = items[i];

        if (
            String(item.dishId) === String(dishId) &&
            String(item.dishSizeId ?? "") ===
            String(dishSizeId ?? "")
        ) {
            return i;
        }
    }

    return -1;
};

// ==========================================
// TẠO MÓN ĂN ĐỂ LƯU VÀO GIỎ
// ==========================================
const formatItem = (dish, selectedSize, businessName) => {
    let price = Number(dish.price);
    let dishSizeId = null;
    let sizeName = null;

    if (selectedSize) {
        price = Number(selectedSize.price);
        dishSizeId = selectedSize.dishSizeId;
        sizeName = selectedSize.sizeName;
    }

    return {
        dishId: dish.dishId,
        dishSizeId,

        businessId: dish.businessId,
        businessName,

        dishName: dish.dishName || "Món ăn",
        description: dish.description || "",
        image: dish.image || dish.imageUrl || "",

        sizeName,
        price,

        sizes: formatSizes(dish),

        quantity: 1,
        note: ""
    };
};

// ==========================================
// CART STORE
// ==========================================
const cartStore = {

    // ==========================================
    // LẤY TOÀN BỘ GIỎ HÀNG
    // ==========================================
    getCart: () => {
        ensureCurrentCart();

        return cart;
    },

    // ==========================================
    // TẢI LẠI GIỎ HÀNG
    // ==========================================
    reloadCart,

    // ==========================================
    // THEO DÕI THAY ĐỔI
    // ==========================================
    subscribe: (listener) => {
        listeners.add(listener);

        return () => {
            listeners.delete(listener);
        };
    },

    // ==========================================
    // THÊM MÓN VÀO GIỎ HÀNG
    // ==========================================
    addToCart: (dish, businessName = "") => {
        ensureCurrentCart();

        if (!dish || !dish.dishId || !dish.businessId) {
            return {
                success: false,
                message: "Thông tin món ăn không hợp lệ."
            };
        }

        if (dish.status !== "available") {
            return {
                success: false,
                message: "Món ăn hiện không khả dụng."
            };
        }

        const availableSizes = getAvailableSizes(dish);

        let selectedSize = null;

        // Ưu tiên size người dùng đã chọn
        if (dish.dishSizeId) {
            for (let i = 0; i < availableSizes.length; i++) {
                if (
                    String(availableSizes[i].dishSizeId) ===
                    String(dish.dishSizeId)
                ) {
                    selectedSize = availableSizes[i];
                    break;
                }
            }
        }

        // Hỗ trợ selectedSize
        if (!selectedSize && dish.selectedSize) {
            for (let i = 0; i < availableSizes.length; i++) {
                if (
                    String(availableSizes[i].dishSizeId) ===
                    String(dish.selectedSize.dishSizeId)
                ) {
                    selectedSize = availableSizes[i];
                    break;
                }
            }
        }

        // Nếu chưa chọn thì lấy size đầu tiên còn bán
        if (availableSizes.length > 0 && !selectedSize) {
            selectedSize = availableSizes[0];
        }

        if (
            Array.isArray(dish.sizes) &&
            dish.sizes.length > 0 &&
            !selectedSize
        ) {
            return {
                success: false,
                message: "Tất cả kích cỡ của món ăn đã hết hàng."
            };
        }

        let price = Number(dish.price);

        if (selectedSize) {
            price = Number(selectedSize.price);
        }

        if (!Number.isFinite(price) || price <= 0) {
            return {
                success: false,
                message: "Giá món ăn không hợp lệ."
            };
        }

        const finalBusinessName =
            businessName ||
            dish.businessName ||
            "Quán ăn";

        const businessCartIndex = findBusinessCartIndex(
            dish.businessId
        );

        const updatedCarts = cart.carts.map((businessCart) => ({
            ...businessCart,
            items: businessCart.items.map((item) => ({ ...item }))
        }));

        let businessCart;

        if (businessCartIndex === -1) {
            businessCart = {
                businessId: dish.businessId,
                businessName: finalBusinessName,
                items: []
            };

            updatedCarts.push(businessCart);
        } else {
            businessCart = updatedCarts[businessCartIndex];

            if (!businessCart.businessName && finalBusinessName) {
                businessCart.businessName = finalBusinessName;
            }
        }

        const dishSizeId = selectedSize
            ? selectedSize.dishSizeId
            : null;

        const existingIndex = findItemIndex(
            businessCart.items,
            dish.dishId,
            dishSizeId
        );

        if (existingIndex !== -1) {
            businessCart.items[existingIndex].quantity += 1;
        } else {
            businessCart.items.push(
                formatItem(dish, selectedSize, finalBusinessName)
            );
        }

        saveCart({ carts: updatedCarts });

        return {
            success: true,
            message: "Đã thêm món vào giỏ hàng."
        };
    },

    // ==========================================
    // THAY ĐỔI SIZE
    // ==========================================
    updateSize: (
        dishId,
        currentDishSizeId,
        newDishSizeId,
        businessId
    ) => {
        ensureCurrentCart();

        const updatedCarts = cart.carts.map((businessCart) => ({
            ...businessCart,
            items: businessCart.items.map((item) => ({ ...item }))
        }));

        for (let i = 0; i < updatedCarts.length; i++) {
            const businessCart = updatedCarts[i];

            if (
                businessId !== undefined &&
                String(businessCart.businessId) !== String(businessId)
            ) {
                continue;
            }

            const itemIndex = findItemIndex(
                businessCart.items,
                dishId,
                currentDishSizeId
            );

            if (itemIndex === -1) {
                continue;
            }

            const currentItem = businessCart.items[itemIndex];

            let newSize = null;

            for (let j = 0; j < currentItem.sizes.length; j++) {
                if (
                    String(currentItem.sizes[j].dishSizeId) ===
                    String(newDishSizeId)
                ) {
                    newSize = currentItem.sizes[j];
                    break;
                }
            }

            if (!newSize) {
                return {
                    success: false,
                    message: "Kích cỡ món ăn không hợp lệ."
                };
            }

            if (
                String(currentDishSizeId) === String(newDishSizeId)
            ) {
                return {
                    success: true,
                    message: "Size không thay đổi."
                };
            }

            const newPrice = Number(newSize.price);

            if (!Number.isFinite(newPrice) || newPrice <= 0) {
                return {
                    success: false,
                    message: "Giá món ăn không hợp lệ."
                };
            }

            const existingIndex = findItemIndex(
                businessCart.items,
                dishId,
                newDishSizeId
            );

            if (existingIndex !== -1) {
                businessCart.items[existingIndex].quantity +=
                    Number(currentItem.quantity);

                businessCart.items.splice(itemIndex, 1);
            } else {
                businessCart.items[itemIndex] = {
                    ...currentItem,
                    dishSizeId: newSize.dishSizeId,
                    sizeName: newSize.sizeName,
                    price: newPrice
                };
            }

            saveCart({ carts: updatedCarts });

            return {
                success: true,
                message: "Đã thay đổi kích cỡ món ăn."
            };
        }

        return {
            success: false,
            message: "Không tìm thấy món ăn trong giỏ hàng."
        };
    },

    // ==========================================
    // CẬP NHẬT SỐ LƯỢNG
    // ==========================================
    updateQuantity: (dishId, dishSizeId, quantity, businessId) => {
        ensureCurrentCart();

        const amount = Number(quantity);

        if (!Number.isInteger(amount)) {
            return {
                success: false,
                message: "Số lượng không hợp lệ."
            };
        }

        if (amount <= 0) {
            return cartStore.removeItem(
                dishId,
                dishSizeId,
                businessId
            );
        }

        const updatedCarts = cart.carts.map((businessCart) => ({
            ...businessCart,
            items: businessCart.items.map((item) => ({ ...item }))
        }));

        for (let i = 0; i < updatedCarts.length; i++) {
            const businessCart = updatedCarts[i];

            if (
                businessId !== undefined &&
                String(businessCart.businessId) !== String(businessId)
            ) {
                continue;
            }

            const itemIndex = findItemIndex(
                businessCart.items,
                dishId,
                dishSizeId
            );

            if (itemIndex !== -1) {
                businessCart.items[itemIndex].quantity = amount;

                saveCart({ carts: updatedCarts });

                return {
                    success: true,
                    message: "Đã cập nhật số lượng."
                };
            }
        }

        return {
            success: false,
            message: "Không tìm thấy món ăn."
        };
    },

    // ==========================================
    // CẬP NHẬT GHI CHÚ
    // ==========================================
    updateNote: (dishId, dishSizeId, note, businessId) => {
        ensureCurrentCart();

        const updatedCarts = cart.carts.map((businessCart) => ({
            ...businessCart,
            items: businessCart.items.map((item) => ({ ...item }))
        }));

        for (let i = 0; i < updatedCarts.length; i++) {
            const businessCart = updatedCarts[i];

            if (
                businessId !== undefined &&
                String(businessCart.businessId) !== String(businessId)
            ) {
                continue;
            }

            const itemIndex = findItemIndex(
                businessCart.items,
                dishId,
                dishSizeId
            );

            if (itemIndex !== -1) {
                businessCart.items[itemIndex].note = String(note || "");

                saveCart({ carts: updatedCarts });

                return {
                    success: true,
                    message: "Đã cập nhật ghi chú."
                };
            }
        }

        return {
            success: false,
            message: "Không tìm thấy món ăn."
        };
    },

    // ==========================================
    // XÓA MỘT MÓN
    // ==========================================
    removeItem: (dishId, dishSizeId, businessId) => {
        ensureCurrentCart();

        const updatedCarts = cart.carts.map((businessCart) => ({
            ...businessCart,
            items: businessCart.items.map((item) => ({ ...item }))
        }));

        for (let i = 0; i < updatedCarts.length; i++) {
            const businessCart = updatedCarts[i];

            if (
                businessId !== undefined &&
                String(businessCart.businessId) !== String(businessId)
            ) {
                continue;
            }

            const itemIndex = findItemIndex(
                businessCart.items,
                dishId,
                dishSizeId
            );

            if (itemIndex !== -1) {
                businessCart.items.splice(itemIndex, 1);

                saveCart({ carts: updatedCarts });

                return {
                    success: true,
                    message: "Đã xóa món khỏi giỏ hàng."
                };
            }
        }

        return {
            success: false,
            message: "Không tìm thấy món ăn."
        };
    },

    // ==========================================
    // XÓA GIỎ HÀNG CỦA MỘT QUÁN
    // ==========================================
    removeBusinessCart: (businessId) => {
        ensureCurrentCart();

        const updatedCarts = cart.carts.filter(
            (businessCart) =>
                String(businessCart.businessId) !== String(businessId)
        );

        if (updatedCarts.length === cart.carts.length) {
            return {
                success: false,
                message: "Không tìm thấy giỏ hàng của quán."
            };
        }

        saveCart({ carts: updatedCarts });

        return {
            success: true,
            message: "Đã xóa giỏ hàng của quán."
        };
    },

    // ==========================================
    // XÓA TẤT CẢ GIỎ HÀNG CỦA TÀI KHOẢN HIỆN TẠI
    // ==========================================
    clearCart: () => {
        ensureCurrentCart();

        saveCart(emptyCart);

        return {
            success: true,
            message: "Đã xóa tất cả giỏ hàng."
        };
    }
};

// ==========================================
// ĐỒNG BỘ GIỎ HÀNG GIỮA CÁC TAB
// ==========================================
if (typeof window !== "undefined") {
    window.addEventListener("storage", (event) => {
        const currentStorageKey = getCartStorageKey();

        // Chỉ cập nhật khi đúng key giỏ hàng tài khoản hiện tại
        if (
            event.key === currentStorageKey ||
            event.key === null
        ) {
            activeStorageKey = currentStorageKey;

            cart = getInitialCart(activeStorageKey);

            notify();
        }
    });
}

export default cartStore;
