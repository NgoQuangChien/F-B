
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import BranchGallery from "../../../../components/branch-gallery/BranchGallery";
import BranchImageModal from "../../../../components/branch-img-modal/BranchImgModal";
import DinnerSet from "../../../../components/businesses-service/dinner-set/DinnerSet";

import businessApi from "../../../../api/businessApi";
import businessReviewApi from "../../../../api/businessReviewApi";

import "./introduce.css";

function Introduce() {
    const { businessId } = useParams();

    const [business, setBusiness] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [showAllImages, setShowAllImages] = useState(false);
    const [showDinnerSet, setShowDinnerSet] = useState(false);

    // LẤY THÔNG TIN QUÁN VÀ THỐNG KÊ ĐÁNH GIÁ
    useEffect(() => {
        let isMounted = true;

        const fetchBusiness = async () => {
            if (!businessId) {
                setError("Không tìm thấy ID quán.");
                setLoading(false);
                return;
            }

            try {
                setLoading(true);
                setError("");

                // 1. Lấy thông tin quán.
                const businessResponse =
                    await businessApi.getBusinessDetail(businessId);

                console.log(
                    "Thông tin quán:",
                    businessResponse.data
                );

                const result = businessResponse.data?.data;

                const businessData = Array.isArray(result)
                    ? result[0]
                    : result?.business || result;

                if (!businessData) {
                    throw new Error("Không tìm thấy thông tin quán.");
                }

                // 2. Lấy thống kê đánh giá của quán.
                const reviewResponse =
                    await businessReviewApi.getReviewSummary(businessId);

                console.log(
                    "Thống kê đánh giá:",
                    reviewResponse.data
                );

                const reviewSummary =
                    reviewResponse.data?.data || {};

                if (!isMounted) return;

                // 3. Kết hợp thông tin quán và thống kê đánh giá.
                setBusiness({
                    ...businessData,

                    rating:
                        Number(reviewSummary.averageRating) || 0,

                    reviewCount:
                        Number(reviewSummary.totalReviews) || 0,

                    ratingDetails:
                        Array.isArray(reviewSummary.questions)
                            ? reviewSummary.questions
                            : []
                });

            } catch (err) {
                console.error(
                    "Lỗi lấy thông tin quán:",
                    err
                );

                if (isMounted) {
                    setError(
                        err.response?.data?.message ||
                        err.message ||
                        "Không thể tải thông tin quán."
                    );
                }
            } finally {
                if (isMounted) {
                    setLoading(false);
                }
            }
        };

        fetchBusiness();

        return () => {
            isMounted = false;
        };
    }, [businessId]);

    // TRẠNG THÁI TẢI
    if (loading) {
        return (
            <div className="introduce-container">
                Đang tải thông tin quán...
            </div>
        );
    }

    // TRẠNG THÁI LỖI
    if (error || !business) {
        return (
            <div className="introduce-container">
                {error || "Không tìm thấy thông tin quán."}
            </div>
        );
    }

    // THÔNG TIN QUÁN
    const businessName =
        business.businessName || "Chưa cập nhật";

    const address =
        business.address || "Chưa cập nhật địa chỉ";

    const phone =
        business.phone || "Chưa cập nhật số điện thoại";

    const email =
        business.email || "Chưa cập nhật email";

    const introduce =
        business.introduce || "Quán chưa có nội dung giới thiệu.";

    const openStatus =
        business.openStatus || "Chưa cập nhật";

    // CHUYỂN TỌA ĐỘ SANG NUMBER
    const latitude = Number(business.latitude);
    const longitude = Number(business.longitude);

    const hasCoordinates =
        Number.isFinite(latitude) &&
        Number.isFinite(longitude) &&
        latitude >= -90 &&
        latitude <= 90 &&
        longitude >= -180 &&
        longitude <= 180 &&
        !(latitude === 0 && longitude === 0);

    // CHUẨN HÓA ADDRESS LINK
    const rawAddressLink = business.addressLink || "";

    const addressLink = rawAddressLink.match(
        /https?:\/\/[^\s\])]+/
    )?.[0] || "";

    // HÌNH ẢNH QUÁN
    const images = Array.isArray(business.images)
        ? business.images
            .map((image, index) => ({
                id: image.imageId || image.id || index,
                imageUrl: image.imageUrl || image.image
            }))
            .filter((image) => image.imageUrl)
        : [];

    // MỞ GOOGLE MAPS
    const handleGetDirections = () => {
        if (addressLink) {
            window.open(
                addressLink,
                "_blank",
                "noopener,noreferrer"
            );
            return;
        }

        if (hasCoordinates) {
            const mapUrl =
                `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;

            window.open(
                mapUrl,
                "_blank",
                "noopener,noreferrer"
            );
            return;
        }

        if (address && address !== "Chưa cập nhật địa chỉ") {
            const mapUrl =
                `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

            window.open(
                mapUrl,
                "_blank",
                "noopener,noreferrer"
            );
            return;
        }

        alert("Quán chưa cập nhật vị trí.");
    };

    const rating = Math.min(
        5,
        Math.max(0, Number(business.rating) || 0)
    );

    return (
        <div className="introduce-container">

            {/* THÔNG TIN QUÁN */}
            <div className="introduce-info-branch">

                <h2 className="introduce-title">
                    Thông tin quán
                </h2>

                <div className="introduce-info-list">

                    <div className="introduce-info-row">
                        <span className="introduce-title-item">
                            Địa chỉ:
                        </span>
                        <span className="introduce-item">
                            {address}
                        </span>
                    </div>

                    <div className="introduce-info-row">
                        <span className="introduce-title-item">
                            Số điện thoại:
                        </span>
                        <span className="introduce-item">
                            {phone}
                        </span>
                    </div>

                    <div className="introduce-info-row">
                        <span className="introduce-title-item">
                            Email:
                        </span>
                        <span className="introduce-item">
                            {email}
                        </span>
                    </div>

                    <div className="introduce-info-row">
                        <span className="introduce-title-item">
                            Trạng thái hoạt động:
                        </span>
                        <span className="introduce-item">
                            {openStatus}
                        </span>
                    </div>

                </div>

                {/* GIỚI THIỆU */}
                <h2 className="introduce-title">
                    Giới thiệu
                </h2>

                <span className="introduce-item">
                    {introduce}
                </span>

                {/* HÌNH ẢNH QUÁN */}
                <div className="introduce-img-container">

                    <h2 className="introduce-title">
                        Một số hình ảnh
                    </h2>

                    {images.length > 5 && (
                        <button
                            type="button"
                            className="show-more-images"
                            onClick={() => setShowAllImages(true)}
                        >
                            Xem thêm
                        </button>
                    )}

                </div>

                {images.length > 0 ? (
                    <BranchGallery images={images} />
                ) : (
                    <span className="introduce-item">
                        Quán chưa cập nhật hình ảnh.
                    </span>
                )}

                {/* MODAL XEM TẤT CẢ ẢNH */}
                {showAllImages && (
                    <BranchImageModal
                        images={images}
                        onClose={() => setShowAllImages(false)}
                    />
                )}

            </div>

            {/* ĐÁNH GIÁ QUÁN */}
            <div className="introduce-info-branch">

                <h2 className="introduce-title">
                    Điểm đánh giá
                </h2>

                <div className="introduce-rating-container">

                    <h1>
                        {rating.toFixed(1)}
                    </h1>

                    <div className="introduce-info-rating">

                        <div className="introduce-stars">

                            <div className="introduce-stars-empty">
                                ★★★★★
                            </div>

                            <div
                                className="introduce-stars-filled"
                                style={{
                                    width: `${(rating / 5) * 100}%`
                                }}
                            >
                                ★★★★★
                            </div>

                        </div>

                        <span>
                            {business.reviewCount} lượt đánh giá
                        </span>

                    </div>

                </div>

                {/* ĐÁNH GIÁ THEO TIÊU CHÍ */}
                <div className="introduce-question-summary">

                    <h3>
                        Đánh giá theo tiêu chí
                    </h3>

                    {business.ratingDetails.length > 0 ? (

                        business.ratingDetails.map((question) => (

                            <div
                                className="introduce-question-summary-item"
                                key={question.questionId}
                            >

                                <span>
                                    {question.questionName}
                                </span>

                                <strong>
                                    {Number(
                                        question.averageRating || 0
                                    ).toFixed(1)}/5
                                </strong>

                            </div>

                        ))

                    ) : (

                        <span className="introduce-no-rating">
                            Chưa có tiêu chí đánh giá.
                        </span>

                    )}

                </div>

            </div>

            {/* MODAL ĐẶT CHỖ */}
            {showDinnerSet && (
                <DinnerSet
                    businessId={businessId}
                    onClose={() => setShowDinnerSet(false)}
                />
            )}

        </div>
    );
}

export default Introduce;
