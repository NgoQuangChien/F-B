
import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';


import businessApi from '../../api/businessApi';
import CardList from '../../components/card-list/CardList';

import {
    getCurrentLocation,
    calculateDistance
} from '../../utils/localtionUtils';

import './home.css';

function Home() {
    const navigate = useNavigate();

    const [business, setBusiness] = useState([]);
    const [loading, setLoading] = useState(true);

    // Vị trí hiện tại của người dùng
    const [userLocation, setUserLocation] = useState(null);

    // Trạng thái lấy vị trí
    const [locationError, setLocationError] = useState('');

    const user = JSON.parse(sessionStorage.getItem("user") || "null");

    const hasBusinessRole = (user?.roles || []).some(
        role => role.roleName?.toLowerCase() === "owner"
    );

    // =====================================================
    // 1. LẤY VỊ TRÍ NGƯỜI DÙNG
    // =====================================================
    useEffect(() => {
        const fetchUserLocation = async () => {
            try {
                const location = await getCurrentLocation();

                setUserLocation(location);
                setLocationError('');

            } catch (error) {
                console.error('Lỗi lấy vị trí:', error.message);

                setLocationError(error.message);

                toast.error(
                    'Không thể xác định vị trí của bạn. Không thể sắp xếp quán theo khoảng cách!'
                );
            }
        };

        fetchUserLocation();
    }, []);

    // =====================================================
    // 2. LẤY LOẠI HÌNH KINH DOANH CỦA TỪNG CHI NHÁNH
    // =====================================================
    const fetchBusinessTypes = async (businessId) => {
        try {
            const response = await businessApi.getBusinessTypes(businessId);

            const data = response.data?.data;

            if (Array.isArray(data)) {
                return data;
            }

            if (Array.isArray(data?.businessTypes)) {
                return data.businessTypes;
            }

            if (Array.isArray(response.data?.businessTypes)) {
                return response.data.businessTypes;
            }

            return [];
        } catch (error) {
            console.error(
                `Lỗi lấy loại hình chi nhánh ${businessId}:`,
                error
            );

            return [];
        }
    };

    // =====================================================
    // 3. LẤY DANH SÁCH CHI NHÁNH
    // =====================================================
    const fetchBusiness = async () => {
        try {
            setLoading(true);

            const response = await businessApi.getAllBusiness();

            const businessList = response.data?.data || [];

            const businessWithTypes = await Promise.all(
                businessList.map(async (item) => {
                    const businessTypes = await fetchBusinessTypes(
                        item.businessId
                    );

                    return {
                        ...item,
                        businessTypes
                    };
                })
            );

            setBusiness(businessWithTypes);
        } catch (error) {
            console.error('Lỗi lấy danh sách chi nhánh:', error);
            setBusiness([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchBusiness();
    }, []);

    // =====================================================
    // 4. TÍNH KHOẢNG CÁCH
    // =====================================================
    const getDistance = (item) => {
        if (!userLocation) {
            return null;
        }

        const latitude = Number(item.latitude);
        const longitude = Number(item.longitude);

        if (
            item.latitude == null ||
            item.longitude == null ||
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
    // 5. LẤY ĐIỂM ĐÁNH GIÁ
    // =====================================================
    const getRating = (item) => {
        const rating =
            item.averageRating ??
            item.avgRating ??
            item.rating;

        const value = Number(rating);

        return Number.isFinite(value) ? value : null;
    };

    // =====================================================
    // 6. DANH SÁCH QUÁN GẦN ĐÂY
    // =====================================================
    const recentBusiness = useMemo(() => {
        return business
            .map((item) => ({
                ...item,
                distance: getDistance(item)
            }))
            .sort((a, b) => {
                if (a.distance === null && b.distance === null) {
                    return 0;
                }

                if (a.distance === null) return 1;
                if (b.distance === null) return -1;

                return a.distance - b.distance;
            });
    }, [business, userLocation]);

    // =====================================================
    // 7. DANH SÁCH QUÁN ĐÁNH GIÁ CAO NHẤT
    // =====================================================
    const highestRatedBusiness = useMemo(() => {
        return [...business].sort((a, b) => {
            const ratingA = getRating(a);
            const ratingB = getRating(b);

            if (ratingA === null && ratingB === null) {
                return 0;
            }

            if (ratingA === null) return 1;
            if (ratingB === null) return -1;

            return ratingB - ratingA;
        });
    }, [business]);

    // =====================================================
    // 8. CHUYỂN ĐẾN TRANG ĐĂNG KÝ HỒ SƠ QUÁN
    // =====================================================
    const handleRegisterBusiness = () => {
        navigate('/dang-ky-ho-so-quan');
    };

    // =====================================================
    // 9. XEM THÊM QUÁN GẦN ĐÂY
    // =====================================================
    const handleViewMoreRecent = () => {
        navigate('/tim-kiem?sort=distance');
    };

    // =====================================================
    // 10. XEM THÊM QUÁN ĐÁNH GIÁ CAO NHẤT
    // =====================================================
    const handleViewMoreRating = () => {
        navigate('/tim-kiem?sort=rating');
    };

    // =====================================================
    // 11. TÌM KIẾM
    // =====================================================
    const [searchKeyword, setSearchKeyword] = useState('');

    const handleSearch = () => {
    const keyword = searchKeyword.trim();
        if (!keyword) {
            navigate('/tim-kiem');
            return;
        }

        navigate(
            `/tim-kiem?keyword=${encodeURIComponent(keyword)}`
        );
    };

    return (
        <div className="home">
            {/* TIÊU ĐỀ */}
            <div className="slogan">
                <h1>Hôm nay đi đâu, ăn gì?</h1>
            </div>

            {/* THANH TÌM KIẾM */}
            <div className="search">
                <input
                    type="text"
                    placeholder="Tìm kiếm địa điểm ăn uống và giải trí..."
                    value={searchKeyword}
                    onChange={(e) => setSearchKeyword(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                            handleSearch();
                        }
                    }}
                />

                <button
                    type="button"
                    onClick={handleSearch}
                >
                    Tìm kiếm
                </button>
            </div>

            {/* GIỚI THIỆU ĐĂNG KÝ KINH DOANH */}
            {!hasBusinessRole && (
                <div className="business-promotion">
                
                    <div className="business-promotion-text">
                        <h3>Bạn đang kinh doanh?</h3>

                        <p>
                            Bạn muốn đưa doanh nghiệp của mình đến với nhiều
                            khách hàng hơn? Hãy đăng ký hồ sơ ngay hôm nay!
                        </p>
                    </div>
                
                    <div className="business-promotion-button">
                        <button
                            type="button"
                            onClick={handleRegisterBusiness}
                        >
                            Đăng ký hồ sơ ngay!
                        </button>
                    </div>
                </div>
            )}

            {/* DANH SÁCH QUÁN */}
            <div className="home-business-section">

                {/* =========================================
                    MỤC 1: GẦN ĐÂY
                ========================================= */}
                <section className="home-business-group">
                    <div className="category">
                        <h2 className="title-category">
                            Gần đây
                        </h2>

                        <button
                            type="button"
                            className="more"
                            onClick={handleViewMoreRecent}
                        >
                            Xem thêm
                        </button>
                    </div>

                    {loading ? (
                        <p>Đang tải danh sách quán...</p>
                    ) : recentBusiness.length > 0 ? (
                        <CardList
                            business={recentBusiness.slice(0, 10)}
                        />
                    ) : (
                        <p>Hiện chưa có địa điểm kinh doanh nào.</p>
                    )}
                </section>

                <hr />

                {/* =========================================
                    MỤC 2: ĐÁNH GIÁ CAO NHẤT
                ========================================= */}
                <section className="home-business-group">
                    <div className="category">
                        <h2 className="title-category">
                            Đánh giá cao nhất
                        </h2>

                        <button
                            type="button"
                            className="more"
                            onClick={handleViewMoreRating}
                        >
                            Xem thêm
                        </button>
                    </div>

                    {loading ? (
                        <p>Đang tải danh sách quán...</p>
                    ) : highestRatedBusiness.length > 0 ? (
                        <CardList
                            business={highestRatedBusiness.slice(0, 10)}
                        />
                    ) : (
                        <p>Hiện chưa có địa điểm kinh doanh nào.</p>
                    )}
                </section>
                
                <hr/>

            </div>
        </div>
    );
}

export default Home;
