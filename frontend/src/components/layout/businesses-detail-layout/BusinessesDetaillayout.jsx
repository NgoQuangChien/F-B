
import { useEffect, useState } from 'react';
import {
    NavLink,
    Outlet,
    useParams,
    useNavigate
} from 'react-router-dom';

import { FaHeart } from 'react-icons/fa6';
import { FaMapMarkerAlt } from 'react-icons/fa';

import businessApi from '../../../api/businessApi';
import favoriteApi from '../../../api/favoriteApi';

import DinnerSet from '../../businesses-service/dinner-set/DinnerSet';
import { requireLogin } from '../../../utils/auth';

import './businessesDetailLayout.css';

function BusinessesDetailLayout() {
    const { businessId } = useParams();
    const navigate = useNavigate();

    const [business, setBusiness] = useState(null);
    const [loading, setLoading] = useState(true);
    const [favoriteLoading, setFavoriteLoading] = useState(false);

    const [showDinnerSet, setShowDinnerSet] = useState(false);
    const [isFavorite, setIsFavorite] = useState(false);

    // Lấy thông tin người dùng
    const user = JSON.parse(localStorage.getItem('user') || 'null');

    // Lấy thông tin quán
    useEffect(() => {
        const fetchBusinessDetail = async () => {
            try {
                setLoading(true);

                const response = await businessApi.getBusinessDetail(businessId);

                setBusiness(response.data.data);
            } catch (error) {
                console.error('Lỗi lấy thông tin quán:', error);
                setBusiness(null);
            } finally {
                setLoading(false);
            }
        };

        if (businessId) {
            fetchBusinessDetail();
        }
    }, [businessId]);

    // Kiểm tra quán đã được yêu thích chưa
    useEffect(() => {
        if (!user || !businessId) {
            setIsFavorite(false);
            return;
        }

        const checkFavorite = async () => {
            try {
                const res = await favoriteApi.getFavorites();

                const favorites = res.data.data || [];

                const exists = favorites.some(
                    item => Number(item.businessId) === Number(businessId)
                );

                setIsFavorite(exists);
            } catch (error) {
                console.error('Lỗi kiểm tra yêu thích:', error);
            }
        };

        checkFavorite();
    }, [businessId]);

    // Xử lý yêu thích
    const handleFavorite = async () => {
        if (!requireLogin(navigate)) {
            return;
        }

        if (favoriteLoading) return;

        try {
            setFavoriteLoading(true);

            if (isFavorite) {
                await favoriteApi.removeFavorite(businessId);
                setIsFavorite(false);
            } else {
                await favoriteApi.addFavorite(businessId);
                setIsFavorite(true);
            }
        } catch (error) {
            console.error('Lỗi xử lý yêu thích:', error);
            alert('Không thể thực hiện thao tác. Vui lòng thử lại.');
        } finally {
            setFavoriteLoading(false);
        }
    };

    // Xử lý mở form đặt bàn
    const handleOpenDinnerSet = () => {
        if (!requireLogin(navigate)) {
            return;
        }

        setShowDinnerSet(true);
    };

    // Chỉ đường
    const handleGetDirections = () => {
        if (business.addressLink) {
            window.open(
                business.addressLink,
                '_blank',
                'noopener,noreferrer'
            );
        } else if (business.address) {
            const googleMapsUrl =
                `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    business.address
                )}`;

            window.open(
                googleMapsUrl,
                '_blank',
                'noopener,noreferrer'
            );
        } else {
            alert('Quán chưa cập nhật địa chỉ.');
        }
    };

    if (loading) {
        return <div>Đang tải thông tin quán...</div>;
    }

    if (!business) {
        return <div>Không tìm thấy thông tin quán.</div>;
    }

    return (
        <div className="businesses-detail-header">

            {/* BẢN ĐỒ */}
            <div className="businesses-detail-banner">
                {business.latitude != null &&
                business.longitude != null &&
                business.latitude !== '' &&
                business.longitude !== '' &&
                Number.isFinite(Number(business.latitude)) &&
                Number.isFinite(Number(business.longitude)) &&
                !(Number(business.latitude) === 0 &&
                  Number(business.longitude) === 0) ? (
                    <iframe
                        title={`Bản đồ ${business.businessName}`}
                        src={`https://www.google.com/maps?q=${business.latitude},${business.longitude}&z=16&output=embed`}
                        width="100%"
                        height="100%"
                        style={{ border: 0 }}
                        loading="lazy"
                        allowFullScreen
                        referrerPolicy="no-referrer-when-downgrade"
                    />
                ) : (
                    <div className="businesses-detail-map-empty">
                        <FaMapMarkerAlt />
                        <span>Quán chưa cập nhật vị trí</span>
                    </div>
                )}
            </div>

            {/* THÔNG TIN QUÁN */}
            <div className="businesses-detail-header-top">

                <div className="businesses-detail-info">
                    <div className="businesses-detail-title">
                        {business.businessName}
                    </div>
                </div>

                {/* CÁC NÚT CHỨC NĂNG */}
                <div className="businesses-detail-actions">

                    {/* YÊU THÍCH */}
                    <button
                        type="button"
                        className={`businesses-detail-actions-btn icon-heart ${
                            isFavorite ? 'active' : ''
                        }`}
                        onClick={handleFavorite}
                        disabled={favoriteLoading}
                        title={isFavorite ? 'Bỏ yêu thích' : 'Thêm vào yêu thích'}
                    >
                        <FaHeart />
                    </button>

                    {/* ĐẶT BÀN */}
                    <button
                        type="button"
                        className="businesses-detail-actions-btn booking-btn"
                        onClick={handleOpenDinnerSet}
                    >
                        Đặt bàn
                    </button>
                    

                    {/* CHỈ ĐƯỜNG */}
                    <button
                        type="button"
                        className="businesses-detail-actions-btn icon-map"
                        onClick={handleGetDirections}
                    >
                        <FaMapMarkerAlt /> Chỉ đường
                    </button>

                </div>

                {/* FORM ĐẶT BÀN */}
                {showDinnerSet && (
                    <DinnerSet
                        businessId={business.businessId}
                        onClose={() => setShowDinnerSet(false)}
                    />
                )}

            </div>

            {/* CÁC TAB */}
            <div className="businesses-detail-header-bottom">

                <NavLink to="" end className="bottom-tabs">
                    Giới thiệu
                </NavLink>

                <NavLink to="thuc-don" className="bottom-tabs">
                    Menu
                </NavLink>

                <NavLink to="danh-gia" className="bottom-tabs">
                    Đánh giá
                </NavLink>

            </div>

            <Outlet />

        </div>
    );
}

export default BusinessesDetailLayout;