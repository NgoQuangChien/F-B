
import { useEffect, useState, useCallback } from "react";
import { FaEllipsisV, FaStar } from "react-icons/fa";
import { useParams, useNavigate  } from "react-router-dom";
import { requireLogin } from "../../../../utils/auth";
import businessReviewApi from "../../../../api/businessReviewApi";
import ReviewFormModal from "../../../../components/review/ReviewFormModal";
import "./evaluate.css";

function Evaluate({ canManageBusiness = false }) {
    const { businessId } = useParams();
    const navigate = useNavigate();

    // =================================================
    // 1. KHAI BÁO STATE
    // =================================================
    const [reviews, setReviews] = useState([]);

    const [summary, setSummary] = useState({
        totalReviews: 0,
        averageRating: 0,
        questions: []
    });

    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);

    const [loading, setLoading] = useState(false);
    const [summaryLoading, setSummaryLoading] = useState(false);
    const [errorMessage, setErrorMessage] = useState("");

    const [showReviewModal, setShowReviewModal] = useState(false);

    const [activeMenu, setActiveMenu] = useState(null);
    const [replyContent, setReplyContent] = useState("");
    const [replyingReviewId, setReplyingReviewId] = useState(null);
    const [submittingReply, setSubmittingReply] = useState(false);

    // Kiểm tra businessId.
    const isValidBusinessId =
        businessId &&
        Number.isInteger(Number(businessId)) &&
        Number(businessId) > 0;

    // =================================================
    // 2. ĐỊNH DẠNG NGÀY
    // =================================================
    const formatDate = (date) => {
        if (!date) return "";

        const parsedDate = new Date(date);

        if (Number.isNaN(parsedDate.getTime())) {
            return "";
        }

        return parsedDate.toLocaleDateString("vi-VN");
    };

    // =================================================
    // 3. TÍNH ĐIỂM TRUNG BÌNH CỦA MỘT ĐÁNH GIÁ
    // =================================================
    const getAverageRating = (details = []) => {
        if (!Array.isArray(details) || details.length === 0) {
            return 0;
        }

        const total = details.reduce(
            (sum, item) => sum + Number(item.rating || 0),
            0
        );

        return Number((total / details.length).toFixed(1));
    };

    // =================================================
    // 4. HIỂN THỊ SAO
    // =================================================
    const renderStars = (rating) => {
        const roundedRating = Math.min(
            5,
            Math.max(0, Math.round(Number(rating) || 0))
        );

        return (
            <span className="evaluate-stars">
                {"★".repeat(roundedRating)}
                {"☆".repeat(5 - roundedRating)}
            </span>
        );
    };

    // =================================================
    // 5. LẤY DANH SÁCH ĐÁNH GIÁ
    // =================================================
    const loadReviews = useCallback(async (currentPage = 1) => {
        if (!isValidBusinessId) {
            setReviews([]);
            setErrorMessage("Mã quán không hợp lệ");
            return;
        }

        try {
            setLoading(true);
            setErrorMessage("");

            const response =
                await businessReviewApi.getReviewsByBusinessId(
                    businessId,
                    currentPage,
                    10
                );

            if (response.data?.success) {
                const reviewData = response.data.data;

                setReviews(
                    Array.isArray(reviewData) ? reviewData : []
                );

                setTotalPages(
                    Math.max(
                        1,
                        Number(response.data.pagination?.totalPages) || 1
                    )
                );
            } else {
                setReviews([]);
                setTotalPages(1);

                setErrorMessage(
                    response.data?.message ||
                    "Không thể lấy danh sách đánh giá"
                );
            }

        } catch (error) {
            console.error(
                "GET REVIEWS ERROR:",
                error.response?.data || error
            );

            setReviews([]);
            setTotalPages(1);

            setErrorMessage(
                error.response?.data?.message ||
                "Không thể tải danh sách đánh giá. Vui lòng thử lại."
            );
        } finally {
            setLoading(false);
        }
    }, [businessId, isValidBusinessId]);

    // =================================================
    // 6. LẤY THỐNG KÊ ĐÁNH GIÁ
    // =================================================
    const loadSummary = useCallback(async () => {
        if (!isValidBusinessId) {
            return;
        }

        try {
            setSummaryLoading(true);

            const response =
                await businessReviewApi.getReviewSummary(businessId);

            if (response.data?.success) {
                const data = response.data.data || {};

                setSummary({
                    totalReviews: Number(data.totalReviews) || 0,
                    averageRating: Number(data.averageRating) || 0,
                    questions: Array.isArray(data.questions)
                        ? data.questions
                        : []
                });
            }

        } catch (error) {
            console.error(
                "GET REVIEW SUMMARY ERROR:",
                error.response?.data || error
            );
        } finally {
            setSummaryLoading(false);
        }
    }, [businessId, isValidBusinessId]);

    // =================================================
    // 7. TẢI DỮ LIỆU KHI BUSINESS ID THAY ĐỔI
    // =================================================
    useEffect(() => {
        if (!isValidBusinessId) {
            setReviews([]);
            setSummary({
                totalReviews: 0,
                averageRating: 0,
                questions: []
            });
            setTotalPages(1);
            setPage(1);
            setErrorMessage("Mã quán không hợp lệ");
            return;
        }

        setPage(1);
        setReviews([]);
        setTotalPages(1);
        setErrorMessage("");
        setSummary({
            totalReviews: 0,
            averageRating: 0,
            questions: []
        });

        setActiveMenu(null);
        setReplyingReviewId(null);
        setReplyContent("");

        loadReviews(1);
        loadSummary();

    }, [businessId, isValidBusinessId, loadReviews, loadSummary]);

    // =================================================
    // 8. CHUYỂN TRANG
    // =================================================
    const handleChangePage = (newPage) => {
        if (
            newPage < 1 ||
            newPage > totalPages ||
            newPage === page
        ) {
            return;
        }

        setPage(newPage);
        loadReviews(newPage);
    };

    // =================================================
    // 9. MỞ KHUNG TRẢ LỜI
    // =================================================
    const handleOpenReply = (review) => {
        setReplyingReviewId(review.reviewId);
        setReplyContent(review.reply?.content || "");
        setActiveMenu(null);
    };

    // =================================================
    // 10. GỬI HOẶC CẬP NHẬT CÂU TRẢ LỜI
    // =================================================
    const handleSubmitReply = async (reviewId) => {
        if (!replyContent.trim()) {
            alert("Vui lòng nhập nội dung trả lời");
            return;
        }

        try {
            setSubmittingReply(true);

            const response = await businessReviewApi.replyReview(
                reviewId,
                replyContent.trim()
            );

            if (response.data?.success) {
                alert("Trả lời đánh giá thành công");

                setReplyingReviewId(null);
                setReplyContent("");

                await loadReviews(page);
            } else {
                alert(
                    response.data?.message ||
                    "Không thể gửi câu trả lời"
                );
            }

        } catch (error) {
            console.error(
                "REPLY REVIEW ERROR:",
                error.response?.data || error
            );

            alert(
                error.response?.data?.message ||
                "Không thể gửi câu trả lời"
            );
        } finally {
            setSubmittingReply(false);
        }
    };

    const handleOpenReviewModal = () => {
        if (!requireLogin(navigate)) {
            return;
        }

        setShowReviewModal(true);
    };

    // =================================================
    // 11. SAU KHI TẠO ĐÁNH GIÁ THÀNH CÔNG
    // =================================================
    const handleReviewSuccess = async () => {
        setShowReviewModal(false);
        setPage(1);

        await loadReviews(1);
        await loadSummary();
    };

    // =================================================
    // 12. AVATAR MẶC ĐỊNH
    // =================================================
    const getAvatar = (avatar, fullname) => {
        if (avatar) {
            return avatar;
        }

        const name = fullname || "Người dùng";
        const firstLetter = name.trim().charAt(0).toUpperCase();

        return `https://ui-avatars.com/api/?name=${encodeURIComponent(
            firstLetter || "U"
        )}&background=C23B22&color=ffffff&size=100`;
    };

    // =================================================
    // 13. KIỂM TRA BUSINESS ID
    // =================================================
    if (!isValidBusinessId) {
        return (
            <div className="evaluate-layout">
                <div className="evaluate-message">
                    Không tìm thấy thông tin quán.
                </div>
            </div>
        );
    }

    // =================================================
    // 14. GIAO DIỆN
    // =================================================
    return (
        <div className="evaluate-layout">

            {/* DANH SÁCH ĐÁNH GIÁ */}
            <div className="evaluate-list">

                {loading ? (
                    <div className="evaluate-message">
                        Đang tải đánh giá...
                    </div>
                ) : errorMessage ? (
                    <div className="evaluate-message">
                        {errorMessage}

                        <button
                            type="button"
                            onClick={() => loadReviews(page)}
                        >
                            Thử lại
                        </button>
                    </div>
                ) : reviews.length === 0 ? (
                    <div className="evaluate-message">
                        Địa điểm chưa có đánh giá nào.
                    </div>
                ) : (
                    reviews.map((review) => {
                        const details = Array.isArray(review.details)
                            ? review.details
                            : [];

                        const images = Array.isArray(review.images)
                            ? review.images
                            : [];

                        const average = getAverageRating(details);

                        const fullname =
                            review.fullname || "Người dùng";

                        const reply = review.reply;

                        return (
                            <div
                                className="evaluate-item"
                                key={review.reviewId}
                            >

                                {/* AVATAR NGƯỜI ĐÁNH GIÁ */}
                                <div className="evaluate-avatar">
                                    <img
                                        src={getAvatar(
                                            review.avatar,
                                            fullname
                                        )}
                                        alt={fullname}
                                        onError={(e) => {
                                            e.currentTarget.onerror = null;
                                            e.currentTarget.src =
                                                getAvatar(null, fullname);
                                        }}
                                    />
                                </div>

                                <div className="evaluate-info">

                                    {/* TÊN VÀ NGÀY */}
                                    <div className="evaluate-user">

                                        <span className="evaluate-name">
                                            {fullname}
                                        </span>

                                        <span className="evaluate-date">
                                            {formatDate(review.createdAt)}
                                        </span>

                                        {canManageBusiness && (
                                            <div className="evaluate-menu">

                                                <button
                                                    type="button"
                                                    className="evaluate-menu-button"
                                                    onClick={() =>
                                                        setActiveMenu(
                                                            activeMenu === review.reviewId
                                                                ? null
                                                                : review.reviewId
                                                        )
                                                    }
                                                >
                                                    <FaEllipsisV />
                                                </button>

                                                {activeMenu === review.reviewId && (
                                                    <div className="evaluate-menu-dropdown">

                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleOpenReply(review)
                                                            }
                                                        >
                                                            {reply?.content
                                                                ? "Chỉnh sửa trả lời"
                                                                : "Trả lời đánh giá"}
                                                        </button>

                                                    </div>
                                                )}

                                            </div>
                                        )}

                                    </div>

                                    {/* ĐIỂM ĐÁNH GIÁ */}
                                    <div className="evaluate-rating-line">
                                        {renderStars(average)}

                                        <span className="evaluate-item-average">
                                            {average.toFixed(1)}/5
                                        </span>
                                    </div>

                                    {/* NỘI DUNG ĐÁNH GIÁ */}
                                    {review.content && (
                                        <p className="evaluate-content">
                                            {review.content}
                                        </p>
                                    )}

                                    {/* CHI TIẾT TỪNG TIÊU CHÍ */}
                                    {details.length > 0 && (
                                        <div className="evaluate-details">

                                            {details.map((detail) => (
                                                <div
                                                    className="evaluate-detail-item"
                                                    key={detail.questionId}
                                                >
                                                    <span>
                                                        {detail.questionName}
                                                    </span>

                                                    <span className="evaluate-detail-rating">
                                                        {detail.rating}/5
                                                        <FaStar />
                                                    </span>
                                                </div>
                                            ))}

                                        </div>
                                    )}

                                    {/* ẢNH ĐÁNH GIÁ */}
                                    {images.length > 0 && (
                                        <div className="evaluate-images">

                                            {images.map((image, index) => (
                                                <img
                                                    key={
                                                        image.reviewImageId ||
                                                        image.publicId ||
                                                        index
                                                    }
                                                    src={image.imageUrl}
                                                    alt="Ảnh đánh giá"
                                                    loading="lazy"
                                                />
                                            ))}

                                        </div>
                                    )}

                                    {/* PHẢN HỒI CỦA QUÁN */}
                                    {reply?.content && (
                                        <div className="evaluate-reply">

                                            {/* AVATAR VÀ TÊN NGƯỜI TRẢ LỜI */}
                                            <div className="evaluate-reply-header">

                                                <img
                                                    src={getAvatar(
                                                        reply.avatar,
                                                        reply.fullname || "Quản lý quán"
                                                    )}
                                                    alt={reply.fullname || "Quản lý quán"}
                                                    className="evaluate-reply-avatar"
                                                    onError={(e) => {
                                                        e.currentTarget.onerror = null;
                                                        e.currentTarget.src =
                                                            getAvatar(
                                                                null,
                                                                reply.fullname
                                                            );
                                                    }}
                                                />

                                                <div>
                                                    <div className="evaluate-reply-title">
                                                        {reply.fullname || "Quản lý quán"}
                                                    </div>

                                                    <span className="evaluate-reply-date">
                                                        {formatDate(reply.updatedAt)}
                                                    </span>
                                                </div>

                                            </div>

                                            <p>
                                                {reply.content}
                                            </p>

                                        </div>
                                    )}

                                    {/* KHUNG NHẬP CÂU TRẢ LỜI */}
                                    {canManageBusiness &&
                                        replyingReviewId === review.reviewId && (

                                            <div className="evaluate-reply-form">

                                                <textarea
                                                    value={replyContent}
                                                    onChange={(e) =>
                                                        setReplyContent(e.target.value)
                                                    }
                                                    placeholder="Nhập nội dung trả lời..."
                                                    maxLength={2000}
                                                />

                                                <div className="evaluate-reply-actions">

                                                    <button
                                                        type="button"
                                                        className="evaluate-cancel-button"
                                                        disabled={submittingReply}
                                                        onClick={() => {
                                                            setReplyingReviewId(null);
                                                            setReplyContent("");
                                                        }}
                                                    >
                                                        Hủy
                                                    </button>

                                                    <button
                                                        type="button"
                                                        className="evaluate-submit-button"
                                                        disabled={submittingReply}
                                                        onClick={() =>
                                                            handleSubmitReply(review.reviewId)
                                                        }
                                                    >
                                                        {submittingReply
                                                            ? "Đang gửi..."
                                                            : reply?.content
                                                                ? "Cập nhật trả lời"
                                                                : "Gửi trả lời"}
                                                    </button>

                                                </div>

                                            </div>
                                        )}

                                </div>
                            </div>
                        );
                    })
                )}

                {/* PHÂN TRANG */}
                {!loading && !errorMessage && totalPages > 1 && (
                    <div className="evaluate-pagination">

                        <button
                            type="button"
                            disabled={page === 1}
                            onClick={() => handleChangePage(page - 1)}
                        >
                            Trước
                        </button>

                        <span>
                            Trang {page} / {totalPages}
                        </span>

                        <button
                            type="button"
                            disabled={page === totalPages}
                            onClick={() => handleChangePage(page + 1)}
                        >
                            Sau
                        </button>

                    </div>
                )}

            </div>

            {/* SIDEBAR THỐNG KÊ */}
            <aside className="evaluate-sidebar">

                <h3 className="evaluate-sidebar-title">
                    Điểm đánh giá trung bình
                </h3>

                <div className="evaluate-rating-box">

                    <div className="evaluate-average">
                        {summaryLoading
                            ? "..."
                            : Number(summary.averageRating || 0).toFixed(1)
                        }

                        <span>/ 5</span>
                    </div>

                    <div className="evaluate-rating-stars">
                        {renderStars(summary.averageRating)}
                    </div>

                    <p>
                        {summary.totalReviews || 0} lượt đánh giá
                    </p>

                    {/* NÚT VIẾT ĐÁNH GIÁ */}
                    <button
                        type="button"
                        className="evaluate-create-button"
                        onClick={handleOpenReviewModal}
                    >
                        Viết đánh giá
                    </button>

                </div>

                {/* ĐIỂM TRUNG BÌNH TỪNG TIÊU CHÍ */}
                {summary.questions.length > 0 && (
                    <div className="evaluate-question-summary">

                        <h4>Đánh giá theo tiêu chí</h4>

                        {summary.questions.map((question) => (
                            <div
                                className="evaluate-question-summary-item"
                                key={question.questionId}
                            >
                                <span>{question.questionName}</span>

                                <strong>
                                    {Number(question.averageRating || 0).toFixed(1)}
                                    /5
                                </strong>
                            </div>
                        ))}

                    </div>
                )}

            </aside>

            {/* MODAL TẠO ĐÁNH GIÁ */}
            {showReviewModal && (
                <ReviewFormModal
                    businessId={businessId}
                    onClose={() => setShowReviewModal(false)}
                    onSuccess={handleReviewSuccess}
                />
            )}

        </div>
    );
}

export default Evaluate;
