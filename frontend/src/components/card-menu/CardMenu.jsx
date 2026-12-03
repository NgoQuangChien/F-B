
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { requireLogin } from "../../utils/auth";

import "./cardMenu.css";

function CardMenu({
    dish,
    mode = "business",

    // Đặt ngay
    onOrder,
    onOrderNow,

    // Thêm vào giỏ hàng
    onAddToCart,

    // Quản lý món ăn
    management = false,
    selected = false,
    selectable = false,
    onSelect,
    onEdit,
    onDelete,
}) {
    const navigate = useNavigate();

    const defaultImage = "/images/no-image.png";

    // ==========================================
    // CHUẨN HÓA DỮ LIỆU
    // ==========================================
    const dishId = dish?.dishId ?? dish?.id;

    const dishName =
        dish?.dishName ||
        dish?.name ||
        "Chưa có tên món";

    const dishImage =
        dish?.imageUrl ||
        dish?.image ||
        dish?.dishImage;

    const dishDescription =
        dish?.description ||
        dish?.dishDescription ||
        "";

    const price = Number(dish?.price || 0);
    const promotionPrice = Number(dish?.promotionPrice || 0);

    const hasPromotion =
        Boolean(dish?.promotion) &&
        promotionPrice > 0 &&
        promotionPrice < price;

    // ==========================================
    // DANH SÁCH SIZE
    // ==========================================
    const sizes = Array.isArray(dish?.sizes)
        ? dish.sizes
        : [];

    const availableSizes = sizes.filter((size) => {
        return (
            Number(size.isAvailable) === 1 ||
            size.isAvailable === true
        );
    });

    const hasSizes = sizes.length > 0;

    // ==========================================
    // SIZE ĐƯỢC CHỌN
    // ==========================================
    const [selectedSizeId, setSelectedSizeId] = useState(() => {
        if (availableSizes.length > 0) {
            return Number(availableSizes[0].dishSizeId);
        }

        return null;
    });

    const selectedSize = availableSizes.find((size) => {
        return Number(size.dishSizeId) === Number(selectedSizeId);
    });

    // Giá theo size
    const currentPrice = selectedSize
        ? Number(selectedSize.price)
        : price;

    // ==========================================
    // KIỂM TRA MÓN CÓ THỂ ĐẶT
    // ==========================================
    const isAvailable =
        dish?.status === "available" &&
        (!hasSizes || availableSizes.length > 0);

    const formatPrice = (value) => {
        return Number(value).toLocaleString("vi-VN") + "đ";
    };

    // ==========================================
    // KIỂM TRA ĐĂNG NHẬP
    // ==========================================
    const checkLogin = () => {
        return requireLogin(navigate);
    };

    // ==========================================
    // TẠO DỮ LIỆU MÓN ĂN
    // ==========================================
    const getDishData = () => {
        return {
            ...dish,
            selectedSize: selectedSize || null,
            dishSizeId: selectedSize
                ? selectedSize.dishSizeId
                : null,
            sizeName: selectedSize
                ? selectedSize.sizeName
                : null,
            price: currentPrice
        };
    };

    // ==========================================
    // ĐẶT NGAY
    // ==========================================
    const handleOrderNow = () => {
        // Chặn khách chưa đăng nhập
        if (!checkLogin()) {
            return;
        }

        if (!isAvailable) {
            alert("Món ăn hiện không khả dụng.");
            return;
        }

        if (hasSizes && !selectedSize) {
            alert("Vui lòng chọn kích cỡ món ăn.");
            return;
        }

        const orderDish = getDishData();

        if (typeof onOrderNow === "function") {
            onOrderNow(orderDish);
            return;
        }

        if (typeof onOrder === "function") {
            onOrder(orderDish);
            return;
        }

        console.error("Chưa truyền hàm onOrderNow hoặc onOrder.");

        alert("Chức năng đặt ngay chưa được cấu hình.");
    };

    // ==========================================
    // THÊM VÀO GIỎ HÀNG
    // ==========================================
    const handleAddToCart = () => {
        // Chặn khách chưa đăng nhập
        if (!checkLogin()) {
            return;
        }

        if (!isAvailable) {
            alert("Món ăn hiện không khả dụng.");
            return;
        }

        if (hasSizes && !selectedSize) {
            alert("Vui lòng chọn kích cỡ món ăn.");
            return;
        }

        if (typeof onAddToCart !== "function") {
            console.error("Chưa truyền hàm onAddToCart.");

            alert("Chức năng thêm vào giỏ hàng chưa được cấu hình.");
            return;
        }

        const dishData = getDishData();

        const result = onAddToCart(dishData);

        if (result?.success === false) {
            alert(
                result.message ||
                "Không thể thêm món vào giỏ hàng."
            );
        }
    };

    // ==========================================
    // GIAO DIỆN
    // ==========================================
    return (
        <div className="card-menu-container">

            {/* Chọn món trong trang quản lý */}
            {selectable && (
                <input
                    type="checkbox"
                    checked={selected}
                    onChange={() => onSelect?.(dishId)}
                    aria-label={`Chọn ${dishName}`}
                />
            )}

            {/* Hình ảnh */}
            <div className="card-menu-image">
                <img
                    src={dishImage || defaultImage}
                    alt={dishName}
                    onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = defaultImage;
                    }}
                />
            </div>

            {/* Nội dung */}
            <div className="card-menu-content">

                {/* Tên món */}
                <h3 className="card-menu-name">
                    {dishName}
                </h3>

                {/* Mô tả */}
                <p className="card-menu-description">
                    {dishDescription}
                </p>

                {/* CHỌN SIZE */}
                {!management && mode === "business" && (
                    <>
                        {hasSizes ? (
                            <div className="card-menu-size">

                                <span className="card-menu-size-title">
                                    Chọn kích cỡ:
                                </span>

                                <div className="card-menu-size-list">
                                    {availableSizes.map((size) => (
                                        <button
                                            key={size.dishSizeId}
                                            type="button"
                                            className={
                                                Number(selectedSizeId) === Number(size.dishSizeId)
                                                    ? "card-menu-size-btn active"
                                                    : "card-menu-size-btn"
                                            }
                                            onClick={() => {
                                                setSelectedSizeId(
                                                    Number(size.dishSizeId)
                                                );
                                            }}
                                        >
                                            {size.sizeName}
                                        </button>
                                    ))}
                                </div>

                            </div>
                        ) : (
                            <div className="card-menu-size-placeholder"></div>
                        )}
                    </>
                )}

                {/* GIÁ VÀ NÚT CHỨC NĂNG */}
                <div className="card-menu-bottom">

                    {/* Giá tiền */}
                    <div className="card-menu-price-wrapper">

                        {hasPromotion ? (
                            <>
                                <span className="card-menu-price-old">
                                    {formatPrice(price)}
                                </span>

                                <span className="card-menu-price">
                                    {formatPrice(promotionPrice)}
                                </span>

                                <span className="card-menu-discount">
                                    -{dish.discountPercent}%
                                </span>
                            </>
                        ) : (
                            <span className="card-menu-price">
                                {hasSizes
                                    ? formatPrice(currentPrice)
                                    : formatPrice(price)}
                            </span>
                        )}

                    </div>

                    {/* NÚT CHỨC NĂNG */}
                    {!management ? (

                        <div className="card-menu-actions">

                            {mode === "all" ? (

                                <button
                                    type="button"
                                    className="card-menu-button card-menu-order-now"
                                    onClick={handleOrderNow}
                                    disabled={!isAvailable}
                                >
                                    Đặt ngay
                                </button>

                            ) : (

                                <>
                                    <button
                                        type="button"
                                        className="card-menu-button card-menu-order-now"
                                        onClick={handleOrderNow}
                                        disabled={!isAvailable}
                                    >
                                        Đặt ngay
                                    </button>

                                    <button
                                        type="button"
                                        className="card-menu-button card-menu-add-cart"
                                        onClick={handleAddToCart}
                                        disabled={!isAvailable}
                                    >
                                        Thêm vào giỏ hàng
                                    </button>
                                </>
                            )}

                        </div>

                    ) : (

                        /* QUẢN LÝ MÓN ĂN */
                        <div className="card-menu-management-actions">

                            <button
                                type="button"
                                onClick={() => onEdit?.(dish)}
                            >
                                Sửa
                            </button>

                            <button
                                type="button"
                                onClick={() => onDelete?.(dish)}
                            >
                                Xóa
                            </button>

                        </div>
                    )}

                </div>
            </div>
        </div>
    );
}

export default CardMenu;
