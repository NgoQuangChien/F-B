
import { useEffect, useState, useMemo, useCallback } from "react";
import { useParams } from "react-router-dom";

import MenuList from "../../../../components/menu-list/MenuList";
import CheckoutModal from "../../../../components/order/checkout/Checkout";

import dishApi from "../../../../api/dishApi";
import businessApi from "../../../../api/businessApi";
import categoryApi from "../../../../api/categoryApi";
import cartStore from "../../../../stores/cartStore";

import "./menu.css";

function Menu() {
    const { businessId } = useParams();

    // =====================================================
    // 1. STATE
    // =====================================================
    const [search, setSearch] = useState("");

    const [dishes, setDishes] = useState([]);
    const [categories, setCategories] = useState([]);

    const [business, setBusiness] = useState(null);
    const [businessLoading, setBusinessLoading] = useState(true);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // Bộ lọc
    const [selectedCategory, setSelectedCategory] = useState("");
    const [selectedDishType, setSelectedDishType] = useState("");
    const [maxPrice, setMaxPrice] = useState(300000);
    const [selectedRating, setSelectedRating] = useState("");
    const [onlyPromotion, setOnlyPromotion] = useState(false);
    const [onlyNew, setOnlyNew] = useState(false);

    // Modal đặt món
    const [showCheckout, setShowCheckout] = useState(false);
    const [selectedDish, setSelectedDish] = useState(null);

    // =====================================================
    // 2. LẤY THÔNG TIN QUÁN
    // =====================================================
    useEffect(() => {
        let isMounted = true;

        const fetchBusiness = async () => {
            if (!businessId) {
                setBusiness(null);
                setBusinessLoading(false);
                return;
            }

            try {
                setBusinessLoading(true);
                setBusiness(null);

                const response =
                    await businessApi.getBusinessDetail(businessId);

                console.log("Thông tin quán từ API:", response.data);

                let businessData = response.data;

                if (businessData?.data) {
                    businessData = businessData.data;
                }

                if (businessData?.business) {
                    businessData = businessData.business;
                }

                if (Array.isArray(businessData)) {
                    businessData = businessData[0] || null;
                }

                if (isMounted) {
                    setBusiness(businessData);
                }

            } catch (err) {
                console.error("Lỗi lấy thông tin quán:", err);

                if (isMounted) {
                    setBusiness(null);
                }

            } finally {
                if (isMounted) {
                    setBusinessLoading(false);
                }
            }
        };

        fetchBusiness();

        return () => {
            isMounted = false;
        };
    }, [businessId]);

    // =====================================================
    // 3. LẤY DANH SÁCH MÓN ĂN VÀ DANH MỤC
    // =====================================================
    useEffect(() => {
        let isMounted = true;

        const fetchData = async () => {
            if (!businessId) {
                setError("Không tìm thấy ID quán.");
                setLoading(false);
                return;
            }

            try {
                setLoading(true);
                setError("");

                const [dishResponse, categoryResponse] =
                    await Promise.all([
                        dishApi.getDishesByBusinessId(businessId),
                        categoryApi.getAllCategories()
                    ]);

                console.log("Dữ liệu món ăn:", dishResponse.data);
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
                console.error("Lỗi lấy dữ liệu thực đơn:", err);

                if (isMounted) {
                    setError(
                        err.response?.data?.message ||
                        "Không thể tải thực đơn. Vui lòng thử lại."
                    );
                }

            } finally {
                if (isMounted) {
                    setLoading(false);
                }
            }
        };

        fetchData();

        return () => {
            isMounted = false;
        };
    }, [businessId]);

    // =====================================================
    // 4. LẤY TÊN QUÁN
    // =====================================================
    const getBusinessName = () => {
        if (!business) return "";

        return (
            business.businessName ||
            business.businessesName ||
            business.name ||
            ""
        );
    };

    // =====================================================
    // 5. CHUYỂN GIÁ TRỊ THÀNH BOOLEAN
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
    // 6. LẤY ID VÀ TÊN DANH MỤC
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
    // 7. LẤY LOẠI MÓN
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
    // 8. LẤY GIÁ MÓN ĂN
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
    // 9. LẤY ĐIỂM ĐÁNH GIÁ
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
    // 10. KIỂM TRA KHUYẾN MÃI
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

        const discountPercent = Number(
            dish.discountPercent ??
            dish.discountPercentage ??
            0
        );

        if (discountPercent > 0) {
            return true;
        }

        const originalPrice = Number(
            dish.originalPrice ??
            dish.oldPrice ??
            dish.priceBeforeDiscount ??
            0
        );

        const currentPrice = getDishPrice(dish);

        return (
            originalPrice > 0 &&
            currentPrice > 0 &&
            originalPrice > currentPrice
        );
    };

    // =====================================================
    // 11. KIỂM TRA MÓN MỚI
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
    // 12. TỔNG HỢP LOẠI MÓN CỦA QUÁN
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
    // 13. TÍNH GIÁ CAO NHẤT CỦA QUÁN
    // =====================================================
    const highestPrice = useMemo(() => {
        const prices = dishes
            .map(getDishPrice)
            .filter((price) => price > 0);

        if (prices.length === 0) {
            return 300000;
        }

        const max = Math.max(...prices);

        return Math.max(
            10000,
            Math.ceil(max / 10000) * 10000
        );
    }, [dishes]);

    useEffect(() => {
        setMaxPrice(highestPrice);
    }, [highestPrice]);

    // =====================================================
    // 14. KIỂM TRA MÓN CÓ THỂ ĐẶT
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
    // 15. ĐẶT NGAY
    // =====================================================
    const handleOrderNow = (dish) => {
        if (!dish?.dishId || !dish?.businessId) {
            alert("Thông tin món ăn không hợp lệ.");
            return;
        }

        if (!isDishAvailable(dish)) {
            alert("Món ăn hiện không khả dụng.");
            return;
        }

        setSelectedDish(dish);
        setShowCheckout(true);
    };

    // =====================================================
    // 16. ĐÓNG MODAL
    // =====================================================
    const handleCloseCheckout = useCallback(() => {
        setShowCheckout(false);
        setSelectedDish(null);
    }, []);

    // =====================================================
    // 17. THÊM VÀO GIỎ HÀNG
    // =====================================================
    const handleAddToCart = (dish) => {
        if (!dish?.dishId || !dish?.businessId) {
            alert("Thông tin món ăn không hợp lệ.");
            return;
        }

        if (!isDishAvailable(dish)) {
            alert("Món ăn hiện không khả dụng.");
            return;
        }

        if (businessLoading) {
            alert("Đang tải thông tin quán. Vui lòng thử lại.");
            return;
        }

        const businessName = getBusinessName();

        if (!businessName) {
            console.error("Không lấy được thông tin quán:", business);
            alert("Không lấy được tên quán. Vui lòng tải lại trang.");
            return;
        }

        const sizes = Array.isArray(dish.sizes)
            ? dish.sizes
            : [];

        const dishData = {
            ...dish,
            businessId: Number(businessId),
            businessName,
            sizes
        };

        const result = cartStore.addToCart(
            dishData,
            businessName
        );

        if (!result.success) {
            alert(result.message || "Không thể thêm món vào giỏ hàng.");
            return;
        }

        alert(result.message || "Đã thêm món vào giỏ hàng.");

        return result;
    };

    // =====================================================
    // 18. CHỌN ĐÁNH GIÁ
    // =====================================================
    const handleRatingChange = (rating) => {
        setSelectedRating((prev) =>
            prev === rating ? "" : rating
        );
    };

    // =====================================================
    // 19. ĐẶT LẠI BỘ LỌC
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
    // 20. LỌC DANH SÁCH MÓN ĂN
    // =====================================================
    const filteredDishes = useMemo(() => {
        return dishes.filter((dish) => {
            // Tìm kiếm theo tên món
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

            // Lọc giá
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
    // 21. GIAO DIỆN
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
                        name="searchDish"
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
                                            prev === categoryId
                                                ? ""
                                                : categoryId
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

                {/* Loại món */}
                <div className="menu-left-item">
                    <span className="menu-left-item-title">
                        Loại món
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
                                Chưa có loại món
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
                        Thực đơn
                    </h2>

                    {!loading && !error && (
                        <span className="menu-result-count">
                            {filteredDishes.length} món ăn
                        </span>
                    )}
                </div>

                {loading ? (
                    <div className="menu-loading">
                        Đang tải thực đơn...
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
                        mode="business"
                        onOrderNow={handleOrderNow}
                        onAddToCart={handleAddToCart}
                    />
                )}

            </div>

            {/* MODAL ĐẶT MÓN */}
            <CheckoutModal
                isOpen={showCheckout}
                dish={selectedDish}
                onClose={handleCloseCheckout}
            />

        </div>
    );
}

export default Menu;
