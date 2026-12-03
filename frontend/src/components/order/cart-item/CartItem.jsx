
import cartStore from "../../../stores/cartStore";
import "./cartItem.css";

function CartItem({ item }) {

    // Định dạng giá tiền
    const formatPrice = (price) => {
        return Number(price || 0).toLocaleString("vi-VN") + "đ";
    };

    // Tăng hoặc giảm số lượng
    const handleQuantityChange = (quantity) => {

        if (quantity < 1) {
            return;
        }

        const result = cartStore.updateQuantity(
            item.dishId,
            item.dishSizeId,
            quantity,
            item.businessId
        );

        if (!result.success) {
            alert(result.message);
        }
    };

    // Thay đổi kích cỡ món ăn
    const handleSizeChange = (e) => {

        const newSizeId = Number(e.target.value);

        if (!newSizeId) {
            return;
        }

        const result = cartStore.updateSize(
            item.dishId,
            item.dishSizeId,
            newSizeId,
            item.businessId
        );

        if (!result.success) {
            alert(result.message);
        }
    };

    // Xóa món ăn khỏi giỏ hàng
    const handleRemove = () => {

        const confirmed = window.confirm(
            `Bạn có chắc muốn xóa "${item.dishName}" khỏi giỏ hàng?`
        );

        if (!confirmed) {
            return;
        }

        const result = cartStore.removeItem(
            item.dishId,
            item.dishSizeId,
            item.businessId
        );

        if (!result.success) {
            alert(result.message);
        }
    };

    // Cập nhật ghi chú
    const handleNoteChange = (e) => {

        const note = e.target.value;

        const result = cartStore.updateNote(
            item.dishId,
            item.dishSizeId,
            note,
            item.businessId
        );

        if (!result.success) {
            console.error(result.message);
        }
    };

    // Tính thành tiền
    const subtotal = Number(item.price || 0) * Number(item.quantity || 0);

    // Tạo ID riêng cho các trường nhập liệu
    const sizeInputId = `cart-size-${item.businessId}-${item.dishId}-${item.dishSizeId ?? "default"}`;

    const noteInputId = `cart-note-${item.businessId}-${item.dishId}-${item.dishSizeId ?? "default"}`;

    return (
        <div className="cart-item">

            {/* Ảnh món ăn */}
            <div className="cart-item-image">
                <img
                    src={item.image || "/images/no-image.png"}
                    alt={item.dishName}
                    onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = "/images/no-image.png";
                    }}
                />
            </div>

            {/* Thông tin món ăn */}
            <div className="cart-item-content">

                {/* Tên món và nút xóa */}
                <div className="cart-item-header">

                    <h3>{item.dishName}</h3>

                    <button
                        type="button"
                        className="cart-item-remove"
                        onClick={handleRemove}
                        title="Xóa món ăn"
                    >
                        Xóa
                    </button>

                </div>

                {/* Mô tả */}
                {item.description && (
                    <p className="cart-item-description">
                        {item.description}
                    </p>
                )}

                {/* Chọn kích cỡ */}
                {item.sizes && item.sizes.length > 0 ? (

                    <div className="cart-item-size">

                        <label htmlFor={sizeInputId}>
                            Kích cỡ:
                        </label>

                        <select
                            id={sizeInputId}
                            value={item.dishSizeId ?? ""}
                            onChange={handleSizeChange}
                        >
                            {item.sizes.map((size) => {

                                const isAvailable =
                                    Number(size.isAvailable) === 1 ||
                                    size.isAvailable === true;

                                return (
                                    <option
                                        key={size.dishSizeId}
                                        value={size.dishSizeId}
                                        disabled={!isAvailable}
                                    >
                                        {size.sizeName} - {formatPrice(size.price)}
                                        {!isAvailable ? " (Hết hàng)" : ""}
                                    </option>
                                );
                            })}

                        </select>

                    </div>

                ) : (

                    <p className="cart-item-size">
                        Không có kích cỡ
                    </p>

                )}

                {/* Đơn giá */}
                <p className="cart-item-price">
                    Đơn giá: {formatPrice(item.price)}
                </p>

                {/* Số lượng và thành tiền */}
                <div className="cart-item-bottom">

                    {/* Điều chỉnh số lượng */}
                    <div className="cart-item-quantity">

                        <button
                            type="button"
                            onClick={() =>
                                handleQuantityChange(
                                    Number(item.quantity) - 1
                                )
                            }
                            disabled={Number(item.quantity) <= 1}
                            aria-label="Giảm số lượng"
                        >
                            −
                        </button>

                        <span>{item.quantity}</span>

                        <button
                            type="button"
                            onClick={() =>
                                handleQuantityChange(
                                    Number(item.quantity) + 1
                                )
                            }
                            aria-label="Tăng số lượng"
                        >
                            +
                        </button>

                    </div>

                    {/* Thành tiền */}
                    <strong className="cart-item-subtotal">
                        {formatPrice(subtotal)}
                    </strong>

                </div>

                {/* Ghi chú */}
                <div className="cart-item-note-wrapper">

                    <label htmlFor={noteInputId}>
                        Ghi chú
                    </label>

                    <textarea
                        id={noteInputId}
                        className="cart-item-note"
                        placeholder="Ví dụ: Ít đường, không đá, ít cay..."
                        value={item.note || ""}
                        onChange={handleNoteChange}
                        rows={2}
                        maxLength={500}
                    />

                </div>

            </div>

        </div>
    );
}

export default CartItem;
