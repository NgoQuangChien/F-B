
import { useEffect, useState, useMemo, useCallback } from "react";

import MenuList from "../../../components/menu-list/MenuList";
import CheckoutModal from "../../../components/order/checkout/Checkout";

import dishApi from "../../../api/dishApi";
import categoryApi from "../../../api/categoryApi";

import "../businesses-detail/menu/menu.css";

function Food() {
    // =====================================================
    // 1. STATE
    // =====================================================
    const [search, setSearch] = useState("");

    const [dishes, setDishes] = useState([]);
    const [categories, setCategories] = useState([]);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // Bộ lọc
    const [selectedCategory, setSelectedCategory] = useState("");
    const [selectedDishType, setSelectedDishType] = useState("");
    const [maxPrice, setMaxPrice] = useState(300000);
    const [selectedRating, setSelectedRating] = useState("");
    const [onlyPromotion, setOnlyPromotion] = useState(false);
    const [onlyNew, setOnlyNew] = useState(false);

    // Modal đặt hàng
    const [showCheckout, setShowCheckout] = useState(false);
    const [selectedDish, setSelectedDish] = useState(null);

    // =====================================================
    // 2. LẤY DỮ LIỆU MÓN ĂN VÀ DANH MỤC
    // =====================================================
    useEffect(() => {
        let isMounted = true;

        const fetchAllData = async () => {
            try {
                setLoading(true);
                setError("");

                const [dishResponse, categoryResponse] =
                    await Promise.all([
                        dishApi.getAllDishes(),
                        categoryApi.getAllCategories()
                    ]);

                console.log("Dữ liệu tất cả món ăn:", dishResponse.data);
                console.log("Danh sách danh mục:", categoryResponse.data);

                if (!isMounted) return;

                // Lấy danh sách món ăn
                const dishResult = dishResponse.data;

                let dishList = [];

                if (Array.isArray(dishResult)) {
                    dishList = dishResult;
                } else if (Array.isArray(dishResult?.data)) {
                    dishList = dishResult.data;
                } else if (Array.isArray(dishResult?.dishes)) {
                    dishList = dishResult.dishes;
                }

                setDishes(dishList);

                // Lấy danh sách danh mục
                const categoryResult = categoryResponse.data;

                let categoryList = [];

                if (Array.isArray(categoryResult)) {
                    categoryList = categoryResult;
                } else if (Array.isArray(categoryResult?.data)) {
                    categoryList = categoryResult.data;
                } else if (Array.isArray(categoryResult?.categories)) {
                    categoryList = categoryResult.categories;
                }

                setCategories(categoryList);

            } catch (err) {
                console.error("Lỗi lấy dữ liệu:", err);

                if (isMounted) {
                    setError(
                        err.response?.data?.message ||
                        "Không thể tải danh sách món ăn hoặc danh mục."
                    );
                }
            } finally {
                if (isMounted) {
                    setLoading(false);
                }
            }
        };

        fetchAllData();

        return () => {
            isMounted = false;
        };
    }, []);

    // =====================================================
    // 3. HÀM CHUYỂN GIÁ TRỊ THÀNH BOOLEAN
    // =====================================================
    const isTrue = (value) => {
        return (
            value === true ||
            value === 1 ||
            value === "1" ||
            value === "true" ||
            value === "yes"
        );
    };

    // =====================================================
    // 4. LẤY ID DANH MỤC
    // =====================================================
    const getCategoryId = (category) => {
        if (category == null) return "";

        if (typeof category === "object") {
            return String(
                category.categoryId ??
                category.id ??
                ""
            );
        }

        return String(category);
    };

    const getDishCategoryId = (dish) => {
        return getCategoryId(
            dish.categoryId ??
            dish.category ??
            dish.categoryInfo
        );
    };

    const getCategoryName = (category) => {
        if (category == null) return "";

        if (typeof category === "object") {
            return (
                category.categoryName ??
                category.name ??
                ""
            );
        }

        return String(category);
    };

    // =====================================================
    // 5. LẤY LOẠI MÓN
    // =====================================================
    const normalizeDishType = (type) => {
        if (type == null) return null;

        if (
            typeof type === "string" ||
            typeof type === "number"
        ) {
            const value = String(type).trim();

            if (!value) return null;

            return {
                id: value,
                name: value
            };
        }

        if (typeof type === "object") {
            const name =
                type.dishTypeName ??
                type.typeName ??
                type.name ??
                "";

            const id =
                type.dishTypeId ??
                type.typeId ??
                type.id ??
                name;

            if (!String(name).trim()) return null;

            return {
                id: String(id),
                name: String(name).trim()
            };
        }

        return null;
    };

    const getDishTypes = (dish) => {
        if (!dish) return [];

        const multipleTypes =
            dish.dishTypes ??
            dish.types;

        if (Array.isArray(multipleTypes)) {
            return multipleTypes
                .map(normalizeDishType)
                .filter(Boolean);
        }

        const singleType =
            dish.dishType ??
            dish.type;

        if (singleType != null) {
            const normalized = normalizeDishType(singleType);

            return normalized ? [normalized] : [];
        }

        const typeName =
            dish.dishTypeName ??
            dish.typeName;

        const typeId =
            dish.dishTypeId ??
            dish.typeId ??
            typeName;

        if (typeName != null && String(typeName).trim()) {
            return [{
                id: String(typeId),
                name: String(typeName).trim()
            }];
        }

        return [];
    };

    // =====================================================
    // 6. LẤY GIÁ MÓN ĂN
    // Nếu có size thì lấy giá nhỏ nhất của các size
    // =====================================================
    const getDishPrice = (dish) => {
        if (!dish) return 0;

        const directPrice = Number(
            dish.price ??
            dish.minPrice ??
            dish.priceFrom ??
            0
        );

        if (directPrice > 0) {
            return directPrice;
        }

        const sizes = Array.isArray(dish.sizes)
            ? dish.sizes
            : [];

        const sizePrices = sizes
            .map((size) => Number(size.price))
            .filter((price) => price > 0);

        if (sizePrices.length > 0) {
            return Math.min(...sizePrices);
        }

        return 0;
    };

    // =====================================================
    // 7. LẤY ĐIỂM ĐÁNH GIÁ
    // =====================================================
    const getDishRating = (dish) => {
        return Number(
            dish.averageRating ??
            dish.avgRating ??
            dish.rating ??
            dish.averageStar ??
            0
        );
    };

    // =====================================================
    // 8. KIỂM TRA MÓN ĐANG KHUYẾN MÃI
    // =====================================================
    const isDishPromotion = (dish) => {
        if (!dish) return false;

        const promotionFields = [
            dish.isPromotion,
            dish.isPromoted,
            dish.hasPromotion,
            dish.isDiscount,
            dish.onSale
        ];

        if (promotionFields.some(isTrue)) {
            return true;
        }

        // Nếu có phần trăm giảm giá
        const discountPercent = Number(
            dish.discountPercent ??
            dish.discountPercentage ??
            0
        );

        if (discountPercent > 0) {
            return true;
        }

        // Nếu giá gốc lớn hơn giá hiện tại
        const originalPrice = Number(
            dish.originalPrice ??
            dish.oldPrice ??
            dish.priceBeforeDiscount ??
            0
        );

        const currentPrice = getDishPrice(dish);

        if (
            originalPrice > 0 &&
            currentPrice > 0 &&
            originalPrice > currentPrice
        ) {
            return true;
        }

        return false;
    };

    // =====================================================
    // 9. KIỂM TRA MÓN MỚI
    // =====================================================
    const isDishNew = (dish) => {
        if (!dish) return false;

        return [
            dish.isNew,
            dish.isNewDish,
            dish.isNewProduct,
            dish.isNewArrival
        ].some(isTrue);
    };

    // =====================================================
    // 10. TỔNG HỢP LOẠI MÓN
    // =====================================================
    const dishTypeList = useMemo(() => {
        const typeMap = new Map();

        dishes.forEach((dish) => {
            getDishTypes(dish).forEach((type) => {
                if (!typeMap.has(type.id)) {
                    typeMap.set(type.id, type);
                }
            });
        });

        return Array.from(typeMap.values()).sort((a, b) =>
            a.name.localeCompare(b.name, "vi")
        );
    }, [dishes]);

    // =====================================================
    // 11. TÍNH GIÁ TỐI ĐA CỦA DANH SÁCH
    // =====================================================
    const highestPrice = useMemo(() => {
        const prices = dishes
            .map(getDishPrice)
            .filter((price) => price > 0);

        if (prices.length === 0) {
            return 300000;
        }

        const max = Math.max(...prices);

        // Làm tròn lên bội số 10.000
        return Math.max(
            10000,
            Math.ceil(max / 10000) * 10000
        );
    }, [dishes]);

    // Khi tải dữ liệu xong, đặt mức giá tối đa về mức cao nhất
    useEffect(() => {
        setMaxPrice(highestPrice);
    }, [highestPrice]);

    // =====================================================
    // 12. KIỂM TRA MÓN ĂN CÓ THỂ ĐẶT
    // =====================================================
    const isDishAvailable = (dish) => {
        if (!dish || dish.status !== "available") {
            return false;
        }

        const sizes = Array.isArray(dish.sizes)
            ? dish.sizes
            : [];

        const availableSizes = sizes.filter(
            (size) =>
                Number(size.isAvailable) === 1 ||
                size.isAvailable === true
        );

        return sizes.length === 0 || availableSizes.length > 0;
    };

    // =====================================================
    // 13. ĐẶT NGAY
    // =====================================================
    const handleOrderNow = (dish) => {
        if (!dish?.dishId || !dish?.businessId) {
            alert("Thông tin món ăn không hợp lệ.");
            return;
        }

        if (!isDishAvailable(dish)) {
            alert("Món ăn hiện không khả dụng hoặc đã hết hàng.");
            return;
        }

        setSelectedDish(dish);
        setShowCheckout(true);
    };

    // =====================================================
    // 14. ĐÓNG MODAL
    // =====================================================
    const handleCloseCheckout = useCallback(() => {
        setShowCheckout(false);
        setSelectedDish(null);
    }, []);

    // =====================================================
    // 15. CHỌN ĐÁNH GIÁ
    // Nhấn lại mức đang chọn để bỏ chọn
    // =====================================================
    const handleRatingChange = (rating) => {
        setSelectedRating((prev) =>
            prev === rating ? "" : rating
        );
    };

    // =====================================================
    // 16. ĐẶT LẠI TẤT CẢ BỘ LỌC
    // =====================================================
    const handleResetFilter = () => {
        setSearch("");
        setSelectedCategory("");
        setSelectedDishType("");
        setMaxPrice(highestPrice);
        setSelectedRating("");
        setOnlyPromotion(false);
        setOnlyNew(false);
    };

    // =====================================================
    // 17. LỌC DANH SÁCH MÓN ĂN
    // =====================================================
    const filteredDishes = useMemo(() => {
        return dishes.filter((dish) => {
            // Tìm kiếm theo tên
            if (search.trim()) {
                const keyword = search.trim().toLowerCase();

                const dishName = String(
                    dish.dishName ??
                    dish.name ??
                    ""
                ).toLowerCase();

                if (!dishName.includes(keyword)) {
                    return false;
                }
            }

            // Lọc danh mục
            if (selectedCategory) {
                const dishCategoryId = getDishCategoryId(dish);

                if (dishCategoryId !== selectedCategory) {
                    return false;
                }
            }

            // Lọc loại món
            if (selectedDishType) {
                const types = getDishTypes(dish);

                const hasSelectedType = types.some(
                    (type) => type.id === selectedDishType
                );

                if (!hasSelectedType) {
                    return false;
                }
            }

            // Lọc giá tối đa
            const price = getDishPrice(dish);

            if (price > maxPrice) {
                return false;
            }

            // Lọc đánh giá
            if (selectedRating) {
                const rating = getDishRating(dish);

                if (rating < Number(selectedRating)) {
                    return false;
                }
            }

            // Lọc khuyến mãi
            if (onlyPromotion && !isDishPromotion(dish)) {
                return false;
            }

            // Lọc món mới
            if (onlyNew && !isDishNew(dish)) {
                return false;
            }

            return true;
        });
    }, [
        dishes,
        search,
        selectedCategory,
        selectedDishType,
        maxPrice,
        selectedRating,
        onlyPromotion,
        onlyNew
    ]);

    // =====================================================
    // 18. GIAO DIỆN
    // =====================================================
    return (
        <div className="menu-container">

            {/* BỘ LỌC BÊN TRÁI */}
            <div className="menu-container-left">

                {/* Tìm kiếm */}
                <div className="menu-left-item">
                    <span className="menu-left-item-title">
                        Tìm kiếm
                    </span>

                    <input
                        type="search"
                        className="menu-search"
                        placeholder="Nhập tên món ăn hoặc đồ uống"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>

                {/* Danh mục */}
                <div className="menu-left-item">
                    <span className="menu-left-item-title">
                        Danh mục
                    </span>

                    <div className="menu-filter">
                        <button
                            type="button"
                            className={`menu-filter-btn ${
                                selectedDishType === "" ? "active" : ""
                            }`}
                            onClick={() => setSelectedDishType("")}
                        >
                            Tất cả
                        </button>

                        {dishTypeList.map((type) => (
                            <button
                                type="button"
                                key={type.id}
                                className={`menu-filter-btn ${
                                    selectedDishType === type.id
                                        ? "active"
                                        : ""
                                }`}
                                onClick={() =>
                                    setSelectedDishType((prev) =>
                                        prev === type.id ? "" : type.id
                                    )
                                }
                            >
                                {type.name}
                            </button>
                        ))}

                        {dishTypeList.length === 0 && (
                            <p className="menu-filter-empty">
                                Chưa có loại món.
                            </p>
                        )}
                    </div>
                </div>

                {/* Loại món */}
                <div className="menu-left-item">
                    <span className="menu-left-item-title">
                        Loại món
                    </span>

                    <div className="menu-filter">
                        <button
                            type="button"
                            className={`menu-filter-btn ${
                                selectedCategory === "" ? "active" : ""
                            }`}
                            onClick={() => setSelectedCategory("")}
                        >
                            Tất cả
                        </button>

                        {categories.map((category, index) => {
                            const categoryId = getCategoryId(category);

                            return (
                                <button
                                    type="button"
                                    key={categoryId || index}
                                    className={`menu-filter-btn ${
                                        selectedCategory === categoryId
                                            ? "active"
                                            : ""
                                    }`}
                                    onClick={() =>
                                        setSelectedCategory((prev) =>
                                            prev === categoryId ? "" : categoryId
                                        )
                                    }
                                >
                                    {getCategoryName(category)}
                                </button>
                            );
                        })}

                        {categories.length === 0 && (
                            <p className="menu-filter-empty">
                                Chưa có danh mục.
                            </p>
                        )}
                    </div>
                </div>


                

                {/* Giá tiền */}
                <div className="menu-left-item">
                    <span className="menu-left-item-title">
                        Giá tiền tối đa
                    </span>

                    <input
                        type="range"
                        className="price-max"
                        min="0"
                        max={highestPrice}
                        step="10000"
                        value={Math.min(maxPrice, highestPrice)}
                        onChange={(e) =>
                            setMaxPrice(Number(e.target.value))
                        }
                    />

                    <span className="price-max-value">
                        Tối đa: {Number(maxPrice).toLocaleString("vi-VN")}đ
                    </span>
                </div>

                {/* Đánh giá */}
                <div className="menu-left-item">
                    <span className="menu-left-item-title">
                        Đánh giá
                    </span>

                    <div className="menu-filter">
                        <button
                            type="button"
                            className={`menu-filter-btn ${
                                selectedRating === "" ? "active" : ""
                            }`}
                            onClick={() => setSelectedRating("")}
                        >
                            Tất cả
                        </button>

                        <button
                            type="button"
                            className={`menu-filter-btn ${
                                selectedRating === "4.5" ? "active" : ""
                            }`}
                            onClick={() => handleRatingChange("4.5")}
                        >
                            4.5 sao trở lên
                        </button>

                        <button
                            type="button"
                            className={`menu-filter-btn ${
                                selectedRating === "4" ? "active" : ""
                            }`}
                            onClick={() => handleRatingChange("4")}
                        >
                            4.0 sao trở lên
                        </button>
                    </div>
                </div>

                {/* Khác */}
                <div className="menu-left-item">
                    <span className="menu-left-item-title">
                        Khác
                    </span>

                    <div className="menu-filter-checkbox">
                        <input
                            type="checkbox"
                            id="promotion"
                            className="checkbox-input"
                            checked={onlyPromotion}
                            onChange={(e) =>
                                setOnlyPromotion(e.target.checked)
                            }
                        />

                        <label
                            htmlFor="promotion"
                            className="checkbox-title"
                        >
                            Đang khuyến mãi
                        </label>
                    </div>

                    <div className="menu-filter-checkbox">
                        <input
                            type="checkbox"
                            id="dishNew"
                            className="checkbox-input"
                            checked={onlyNew}
                            onChange={(e) =>
                                setOnlyNew(e.target.checked)
                            }
                        />

                        <label
                            htmlFor="dishNew"
                            className="checkbox-title"
                        >
                            Món mới
                        </label>
                    </div>
                </div>

                {/* Đặt lại bộ lọc */}
                <button
                    type="button"
                    className="reset-filter-button"
                    onClick={handleResetFilter}
                >
                    Đặt lại bộ lọc
                </button>

            </div>

            {/* DANH SÁCH MÓN ĂN */}
            <div className="menu-container-right">

                <div className="menu-list-header">
                    <h2 className="menu-list-title">
                        Tất cả món ăn
                    </h2>

                    {!loading && !error && (
                        <span className="menu-result-count">
                            {filteredDishes.length} món ăn
                        </span>
                    )}
                </div>

                {loading ? (
                    <div className="menu-loading">
                        Đang tải danh sách món ăn...
                    </div>
                ) : error ? (
                    <div className="menu-error">
                        {error}
                    </div>
                ) : filteredDishes.length === 0 ? (
                    <div className="menu-empty">
                        Không tìm thấy món ăn phù hợp.
                    </div>
                ) : (
                    <MenuList
                        dishes={filteredDishes}
                        mode="all"
                        onOrderNow={handleOrderNow}
                    />
                )}

            </div>

            {/* MODAL ĐẶT HÀNG */}
            <CheckoutModal
                isOpen={showCheckout}
                dish={selectedDish}
                onClose={handleCloseCheckout}
            />

        </div>
    );
}

export default Food;
