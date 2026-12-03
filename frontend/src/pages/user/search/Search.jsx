
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";

import CardInfoBranch from "../../../components/card-info-branch/CardInfoBranch";
import businessApi from "../../../api/businessApi";

import {
    getCurrentLocation,
    calculateDistance
} from "../../../utils/localtionUtils";

import "./search.css";

function Search() {
    const [searchParams, setSearchParams] = useSearchParams();

    // =====================================================
    // 1. LẤY THAM SỐ TỪ URL
    // =====================================================

    const keywordFromUrl = searchParams.get("keyword") || "";
    const sortFromUrl = searchParams.get("sort") || "default";

    const validSortTypes = ["default", "rating", "distance"];

    const initialSort = validSortTypes.includes(sortFromUrl)
        ? sortFromUrl
        : "default";

    // =====================================================
    // 2. STATE
    // =====================================================

    const [business, setBusiness] = useState([]);
    const [businessTypes, setBusinessTypes] = useState([]);

    const [loading, setLoading] = useState(true);

    const [userLocation, setUserLocation] = useState(null);
    const [locationError, setLocationError] = useState("");

    const [searchName, setSearchName] = useState(keywordFromUrl);

    const [selectedTypes, setSelectedTypes] = useState([]);
    const [selectedProvince, setSelectedProvince] = useState("");
    const [selectedDistrict, setSelectedDistrict] = useState("");
    const [selectedDistance, setSelectedDistance] = useState("");
    const [selectedRating, setSelectedRating] = useState("");

    const [sortType, setSortType] = useState(initialSort);

    const [showAllBusinessTypes, setShowAllBusinessTypes] = useState(false);

    // =====================================================
    // 3. ĐỒNG BỘ TỪ KHÓA TỪ URL
    // =====================================================

    useEffect(() => {
        setSearchName(keywordFromUrl);
    }, [keywordFromUrl]);

    // =====================================================
    // 4. ĐỒNG BỘ KIỂU SẮP XẾP TỪ URL
    // =====================================================

    useEffect(() => {
        setSortType(
            validSortTypes.includes(sortFromUrl)
                ? sortFromUrl
                : "default"
        );
    }, [sortFromUrl]);

    // =====================================================
    // 5. CẬP NHẬT URL KHI THAY ĐỔI SẮP XẾP
    // =====================================================

    const handleSortChange = (value) => {
        setSortType(value);

        setSearchParams((prev) => {
            const params = new URLSearchParams(prev);

            if (value === "default") {
                params.delete("sort");
            } else {
                params.set("sort", value);
            }

            return params;
        });
    };

    // =====================================================
    // 6. LẤY DANH SÁCH QUÁN
    // =====================================================

    useEffect(() => {
        const fetchBusiness = async () => {
            try {
                setLoading(true);

                const result = await businessApi.getAllBusiness();
                const data = result.data?.data || [];

                console.log("Danh sách quán:", data);

                setBusiness(data);
            } catch (error) {
                console.error("Lỗi lấy danh sách quán:", error);
                setBusiness([]);
            } finally {
                setLoading(false);
            }
        };

        fetchBusiness();
    }, []);

    // =====================================================
    // 7. LẤY DANH SÁCH LOẠI HÌNH DỊCH VỤ
    // =====================================================

    useEffect(() => {
        const fetchBusinessTypes = async () => {
            try {
                const result = await businessApi.getAllBusinessTypes();
                const data = result.data?.data || [];

                console.log("Danh sách loại hình dịch vụ:", data);

                setBusinessTypes(data);
            } catch (error) {
                console.error("Lỗi lấy loại hình dịch vụ:", error);
                setBusinessTypes([]);
            }
        };

        fetchBusinessTypes();
    }, []);

    // =====================================================
    // 8. LẤY VỊ TRÍ NGƯỜI DÙNG
    // =====================================================

    useEffect(() => {
        let cancelled = false;

        const fetchUserLocation = async () => {
            try {
                const location = await getCurrentLocation();

                if (cancelled) return;

                setUserLocation(location);
                setLocationError("");

                console.log("Vị trí người dùng:", location);
            } catch (error) {
                if (cancelled) return;

                console.error("Lỗi lấy vị trí:", error.message);

                setLocationError(
                    error.message || "Không thể xác định vị trí hiện tại."
                );
            }
        };

        fetchUserLocation();

        return () => {
            cancelled = true;
        };
    }, []);

    // =====================================================
    // 9. LẤY LOẠI HÌNH CỦA QUÁN
    // =====================================================

    const getBusinessTypes = (biz) => {
        return Array.isArray(biz.businessTypes)
            ? biz.businessTypes
            : [];
    };

    // =====================================================
    // 10. LẤY ID VÀ TÊN LOẠI HÌNH
    // =====================================================

    const getTypeId = (type) => {
        if (typeof type === "object" && type !== null) {
            return String(
                type.businessTypeId ??
                type.typeId ??
                type.id ??
                ""
            );
        }

        return String(type);
    };

    const getTypeName = (type) => {
        if (typeof type === "object" && type !== null) {
            return (
                type.businessTypeName ||
                type.typeName ||
                type.name ||
                ""
            );
        }

        return String(type);
    };

    // =====================================================
    // 11. TÁCH THÀNH PHỐ VÀ QUẬN/HUYỆN
    // =====================================================

    const getAddressParts = (biz) => {
        return (biz.address || "")
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean);
    };

    const getProvince = (biz) => {
        const parts = getAddressParts(biz);

        return parts.length > 0
            ? parts[parts.length - 1]
            : "";
    };

    const getDistrict = (biz) => {
        const parts = getAddressParts(biz);

        return parts.length >= 2
            ? parts[parts.length - 2]
            : "";
    };

    // =====================================================
    // 12. DANH SÁCH THÀNH PHỐ
    // =====================================================

    const provinceList = useMemo(() => {
        return [
            ...new Set(
                business
                    .map((biz) => getProvince(biz))
                    .filter(Boolean)
            )
        ].sort((a, b) => a.localeCompare(b, "vi"));
    }, [business]);

    // =====================================================
    // 13. DANH SÁCH QUẬN/HUYỆN
    // =====================================================

    const districtList = useMemo(() => {
        return [
            ...new Set(
                business
                    .filter((biz) => {
                        return (
                            !selectedProvince ||
                            getProvince(biz) === selectedProvince
                        );
                    })
                    .map((biz) => getDistrict(biz))
                    .filter(Boolean)
            )
        ].sort((a, b) => a.localeCompare(b, "vi"));
    }, [business, selectedProvince]);

    // =====================================================
    // 14. LẤY ĐIỂM ĐÁNH GIÁ
    // =====================================================

    const getRating = (biz) => {
        const rating =
            biz.averageRating ??
            biz.avgRating ??
            biz.rating;

        if (
            rating === null ||
            rating === undefined ||
            rating === ""
        ) {
            return null;
        }

        const value = Number(rating);

        return Number.isFinite(value) ? value : null;
    };

    // =====================================================
    // 15. TÍNH KHOẢNG CÁCH
    // =====================================================

    const getDistance = (biz) => {
        if (!userLocation) return null;

        const latitude = Number(biz.latitude);
        const longitude = Number(biz.longitude);

        if (
            biz.latitude == null ||
            biz.longitude == null ||
            !Number.isFinite(latitude) ||
            !Number.isFinite(longitude) ||
            (latitude === 0 && longitude === 0)
        ) {
            return null;
        }

        return calculateDistance(
            userLocation.latitude,
            userLocation.longitude,
            latitude,
            longitude
        );
    };

    // =====================================================
    // 16. CHỌN / BỎ CHỌN LOẠI HÌNH
    // =====================================================

    const handleTypeChange = (typeId) => {
        setSelectedTypes((prev) => {
            if (prev.includes(typeId)) {
                return prev.filter((item) => item !== typeId);
            }

            return [...prev, typeId];
        });
    };

    // =====================================================
    // 17. CHỌN / BỎ CHỌN KHOẢNG CÁCH
    // =====================================================

    const handleDistanceChange = (value) => {
        setSelectedDistance((prev) =>
            prev === value ? "" : value
        );
    };

    // =====================================================
    // 18. CHỌN / BỎ CHỌN ĐÁNH GIÁ
    // =====================================================

    const handleRatingChange = (value) => {
        setSelectedRating((prev) =>
            prev === value ? "" : value
        );
    };

    // =====================================================
    // 19. LỌC VÀ SẮP XẾP DANH SÁCH QUÁN
    // =====================================================

    const filteredBusiness = useMemo(() => {
        let result = [...business];

        // Tìm kiếm theo tên, loại hình và địa chỉ
        if (searchName.trim()) {
            const keyword = searchName.trim().toLowerCase();

            result = result.filter((biz) => {
                const businessName = (
                    biz.businessName || ""
                ).toLowerCase();

                const address = (
                    biz.address || ""
                ).toLowerCase();

                const typeNames = getBusinessTypes(biz)
                    .map((type) => getTypeName(type).toLowerCase());

                return (
                    businessName.includes(keyword) ||
                    address.includes(keyword) ||
                    typeNames.some((name) =>
                        name.includes(keyword)
                    )
                );
            });
        }

        // Lọc theo loại hình
        if (selectedTypes.length > 0) {
            result = result.filter((biz) => {
                const businessTypeIds = getBusinessTypes(biz)
                    .map((item) => getTypeId(item));

                return selectedTypes.some((typeId) =>
                    businessTypeIds.includes(typeId)
                );
            });
        }

        // Lọc theo thành phố
        if (selectedProvince) {
            result = result.filter(
                (biz) => getProvince(biz) === selectedProvince
            );
        }

        // Lọc theo quận/huyện
        if (selectedDistrict) {
            result = result.filter(
                (biz) => getDistrict(biz) === selectedDistrict
            );
        }

        // Lọc theo đánh giá
        if (selectedRating) {
            const minRating = Number(selectedRating);

            result = result.filter((biz) => {
                const rating = getRating(biz);

                return rating !== null && rating >= minRating;
            });
        }

        // Lọc theo khoảng cách
        if (selectedDistance) {
            if (!userLocation) {
                return [];
            }

            const maxDistance = Number(selectedDistance);

            result = result.filter((biz) => {
                const distance = getDistance(biz);

                return (
                    distance !== null &&
                    distance <= maxDistance
                );
            });
        }

        // Sắp xếp theo đánh giá cao nhất
        if (sortType === "rating") {
            result.sort((a, b) => {
                const ratingA = getRating(a);
                const ratingB = getRating(b);

                if (ratingA === null && ratingB === null) return 0;
                if (ratingA === null) return 1;
                if (ratingB === null) return -1;

                return ratingB - ratingA;
            });
        }

        // Sắp xếp theo khoảng cách gần nhất
        if (sortType === "distance") {
            result.sort((a, b) => {
                const distanceA = getDistance(a);
                const distanceB = getDistance(b);

                if (distanceA === null && distanceB === null) return 0;
                if (distanceA === null) return 1;
                if (distanceB === null) return -1;

                return distanceA - distanceB;
            });
        }

        return result;
    }, [
        business,
        searchName,
        selectedTypes,
        selectedProvince,
        selectedDistrict,
        selectedDistance,
        selectedRating,
        sortType,
        userLocation
    ]);

    // =====================================================
    // 20. BỔ SUNG KHOẢNG CÁCH VÀO DỮ LIỆU QUÁN
    // =====================================================

    const businessWithDistance = useMemo(() => {
        return filteredBusiness.map((biz) => ({
            ...biz,
            distance: getDistance(biz)
        }));
    }, [filteredBusiness, userLocation]);

    // =====================================================
    // 21. XÓA TẤT CẢ BỘ LỌC
    // =====================================================

    const handleResetFilter = () => {
        setSearchName("");
        setSelectedTypes([]);
        setSelectedProvince("");
        setSelectedDistrict("");
        setSelectedDistance("");
        setSelectedRating("");
        setShowAllBusinessTypes(false);

        // Xóa từ khóa và kiểu sắp xếp khỏi URL
        setSearchParams({});
        setSortType("default");
    };

    // =====================================================
    // 22. GIAO DIỆN
    // =====================================================

    return (
        <div className="search-page">
            <div className="search-page-layout">

                {/* BỘ LỌC */}
                <div className="search-filter">

                    {/* Tìm kiếm */}
                    <div className="filter-group">
                        <label>Tìm kiếm</label>

                        <input
                            type="text"
                            className="search-input"
                            placeholder="Nhập tên địa điểm..."
                            value={searchName}
                            onChange={(e) =>
                                setSearchName(e.target.value)
                            }
                        />
                    </div>

                    {/* Loại hình dịch vụ */}
                    <div className="filter-group">
                        <h3>Loại hình dịch vụ</h3>

                        {(showAllBusinessTypes
                            ? businessTypes
                            : businessTypes.slice(0, 8)
                        ).map((type, index) => {
                            const typeId = getTypeId(type);
                            const typeName = getTypeName(type);

                            return (
                                <label
                                    className="filter-option"
                                    key={typeId || index}
                                >
                                    <input
                                        type="checkbox"
                                        checked={selectedTypes.includes(typeId)}
                                        onChange={() =>
                                            handleTypeChange(typeId)
                                        }
                                    />

                                    {typeName}
                                </label>
                            );
                        })}

                        {businessTypes.length > 8 && (
                            <button
                                type="button"
                                className="show-more-types"
                                onClick={() =>
                                    setShowAllBusinessTypes((prev) => !prev)
                                }
                            >
                                {showAllBusinessTypes
                                    ? "Thu gọn"
                                    : "Xem thêm"
                                }

                                <i
                                    className={`fa-solid ${
                                        showAllBusinessTypes
                                            ? "fa-chevron-up"
                                            : "fa-chevron-down"
                                    }`}
                                ></i>
                            </button>
                        )}
                    </div>

                    {/* Khu vực */}
                    <div className="filter-group">
                        <h3>Khu vực</h3>

                        <select
                            value={selectedProvince}
                            onChange={(e) => {
                                setSelectedProvince(e.target.value);
                                setSelectedDistrict("");
                            }}
                        >
                            <option value="">
                                Tất cả thành phố
                            </option>

                            {provinceList.map((province) => (
                                <option
                                    key={province}
                                    value={province}
                                >
                                    {province}
                                </option>
                            ))}
                        </select>

                        <select
                            value={selectedDistrict}
                            onChange={(e) =>
                                setSelectedDistrict(e.target.value)
                            }
                            disabled={!selectedProvince}
                        >
                            <option value="">
                                Tất cả quận/huyện
                            </option>

                            {districtList.map((district) => (
                                <option
                                    key={district}
                                    value={district}
                                >
                                    {district}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Khoảng cách */}
                    <div className="filter-group">
                        <h3>Khoảng cách</h3>

                        {[
                            { label: "Dưới 1 km", value: "1" },
                            { label: "Dưới 3 km", value: "3" },
                            { label: "Dưới 5 km", value: "5" },
                            { label: "Dưới 10 km", value: "10" }
                        ].map((item) => (
                            <label
                                className="filter-option"
                                key={item.value}
                            >
                                <input
                                    type="checkbox"
                                    checked={
                                        selectedDistance === item.value
                                    }
                                    onChange={() =>
                                        handleDistanceChange(item.value)
                                    }
                                />

                                {item.label}
                            </label>
                        ))}

                        {locationError && (
                            <p className="filter-note">
                                {locationError}
                            </p>
                        )}

                        {selectedDistance && !userLocation && (
                            <p className="filter-note">
                                Vui lòng cho phép truy cập vị trí để lọc khoảng cách.
                            </p>
                        )}
                    </div>

                    {/* Đánh giá */}
                    <div className="filter-group">
                        <h3>Đánh giá</h3>

                        {[
                            { label: "Từ 5 sao", value: "5" },
                            { label: "Từ 4 sao trở lên", value: "4" },
                            { label: "Từ 3 sao trở lên", value: "3" }
                        ].map((item) => (
                            <label
                                className="filter-option"
                                key={item.value}
                            >
                                <input
                                    type="checkbox"
                                    checked={
                                        selectedRating === item.value
                                    }
                                    onChange={() =>
                                        handleRatingChange(item.value)
                                    }
                                />

                                {item.label}
                            </label>
                        ))}
                    </div>

                    {/* Xóa bộ lọc */}
                    <button
                        type="button"
                        className="reset-filter-button"
                        onClick={handleResetFilter}
                    >
                        Xóa bộ lọc
                    </button>
                </div>

                {/* DANH SÁCH KẾT QUẢ */}
                <div className="search-results">

                    <div className="search-results-heading">
                        <div>
                            <h2>Địa điểm dành cho bạn</h2>
                        </div>

                        <select
                            value={sortType}
                            onChange={(e) =>
                                handleSortChange(e.target.value)
                            }
                        >
                            <option value="default">
                                Sắp xếp mặc định
                            </option>

                            <option value="rating">
                                Đánh giá cao nhất
                            </option>

                            <option value="distance">
                                Gần bạn nhất
                            </option>
                        </select>
                    </div>

                    <div className="search-results-list">
                        {loading ? (
                            <p>Đang tải danh sách địa điểm...</p>
                        ) : businessWithDistance.length > 0 ? (
                            businessWithDistance.map((biz) => (
                                <CardInfoBranch
                                    key={biz.businessId}
                                    business={biz}
                                />
                            ))
                        ) : (
                            <p>
                                Không tìm thấy địa điểm phù hợp.
                            </p>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

export default Search;
