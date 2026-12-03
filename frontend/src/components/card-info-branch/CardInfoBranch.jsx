import { Link } from "react-router-dom";
import "./cardInfoBranch.css";

const DEFAULT_IMAGE =
    "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRVJ3AZvyzhpitO0XaL98eWZNvV6_jp7N5kqsW_J2quMZuKOMkuKC_dD7o&s=10";

// Chuyển khoảng cách từ km sang m hoặc km
const formatDistance = (distance) => {
    if (
        distance === null ||
        distance === undefined ||
        !Number.isFinite(Number(distance)) ||
        Number(distance) < 0
    ) {
        return "Chưa xác định";
    }

    const km = Number(distance);

    if (km < 1) {
        return `${Math.round(km * 1000)} m`;
    }

    return `${km.toFixed(1)} km`;
};

// Lấy danh sách loại hình kinh doanh
const getBusinessTypes = (business) => {
    const types =
        business.businessTypes ||
        business.businessTypeNames ||
        business.businessTypesName ||
        business.type;

    if (!types) return "Chưa cập nhật";

    if (Array.isArray(types)) {
        const names = types
            .map((item) => {
                if (typeof item === "string") return item;

                return (
                    item.businessTypeName ||
                    item.typeName ||
                    item.name
                );
            })
            .filter(Boolean);

        return names.length > 0
            ? names.join(", ")
            : "Chưa cập nhật";
    }

    if (typeof types === "object") {
        return (
            types.businessTypeName ||
            types.typeName ||
            types.name ||
            "Chưa cập nhật"
        );
    }

    return String(types);
};

function CardInfoBranch({ business }) {
    if (!business) return null;

    const businessName = business.businessName || "Chưa có tên";

    const image =
        business.imageBusiness ||
        business.imageUrl ||
        business.primaryImage ||
        DEFAULT_IMAGE;

    const distance = formatDistance(business.distance);

    const businessTypes = getBusinessTypes(business);

    const rating = Number(
        business.averageRating ??
        business.rating ??
        business.averageScore ??
        0
    );

    const reviewCount = Number(
        business.reviewCount ??
        business.totalReviews ??
        business.totalReview ??
        0
    );

    // Giới hạn điểm đánh giá trong khoảng 0–5
    const safeRating = Math.min(5, Math.max(0, rating));

    return (
        <div className="card-info-branch-link-container">
            <Link
                to={`/thong-tin-chi-tiet-quan/${business.businessId}`}
                className="card-info-branch-link"
            >
                <div className="card-info-branch-container">
                    <img
                        src={image}
                        alt={businessName}
                        className="img-card-info-branch"
                        onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = DEFAULT_IMAGE;
                        }}
                    />

                    <div className="card-info-branch">
                        <span className="name-card-branch">
                            {businessName}
                        </span>

                        <span>
                            <strong>Địa chỉ:</strong>{" "}
                            {business.address || "Chưa cập nhật"}
                        </span>

                        <span>
                            <strong>Khoảng cách:</strong> {distance}
                        </span>

                        <span>
                            <strong>Loại hình:</strong> {businessTypes}
                        </span>

                        <div className="branch-rating">
                            <strong>Đánh giá:</strong>

                            <div className="branch-rating-content">
                                <div
                                    className="branch-stars"
                                    aria-label={`Đánh giá ${safeRating.toFixed(1)} trên 5 sao`}
                                >
                                    <div className="branch-stars-empty">
                                        {"★★★★★"}
                                    </div>

                                    <div
                                        className="branch-stars-filled"
                                        style={{
                                            width: `${(safeRating / 5) * 100}%`
                                        }}
                                    >
                                        {"★★★★★"}
                                    </div>
                                </div>

                                <span className="branch-rating-score">
                                    {reviewCount > 0
                                        ? safeRating.toFixed(1)
                                        : "0.0"}
                                </span>

                                <span className="branch-review-count">
                                    ({reviewCount})
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            </Link>
        </div>
    );
}

export default CardInfoBranch;