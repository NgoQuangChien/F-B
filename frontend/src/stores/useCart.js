
import { useSyncExternalStore } from "react";
import cartStore from "./cartStore";

function useCart() {
    const cart = useSyncExternalStore(
        cartStore.subscribe,
        cartStore.getCart,
        cartStore.getCart
    );

    // Danh sách giỏ hàng của các quán
    const carts = cart.carts || [];

    let totalQuantity = 0;
    let totalAmount = 0;

    // Tính tổng số lượng và tiền của tất cả quán
    for (let i = 0; i < carts.length; i++) {
        const items = carts[i].items || [];

        for (let j = 0; j < items.length; j++) {
            const item = items[j];

            totalQuantity += Number(item.quantity) || 0;

            totalAmount +=
                (Number(item.price) || 0) *
                (Number(item.quantity) || 0);
        }
    }

    // Tính tổng riêng một quán
    const getCartTotal = (businessId) => {
        let quantity = 0;
        let amount = 0;

        for (let i = 0; i < carts.length; i++) {
            if (
                String(carts[i].businessId) === String(businessId)
            ) {
                const items = carts[i].items || [];

                for (let j = 0; j < items.length; j++) {
                    quantity += Number(items[j].quantity) || 0;

                    amount +=
                        (Number(items[j].price) || 0) *
                        (Number(items[j].quantity) || 0);
                }

                break;
            }
        }

        return {
            totalQuantity: quantity,
            totalAmount: amount
        };
    };

    return {
        cart,
        carts,

        totalQuantity,
        totalAmount,

        // Giữ tên totalPrice để tương thích một số giao diện cũ
        totalPrice: totalAmount,

        getCartTotal,

        addToCart: cartStore.addToCart,
        updateSize: cartStore.updateSize,
        updateQuantity: cartStore.updateQuantity,
        updateNote: cartStore.updateNote,
        removeItem: cartStore.removeItem,
        removeBusinessCart: cartStore.removeBusinessCart,
        clearCart: cartStore.clearCart
    };
}

export default useCart;
