
import { useEffect, useState } from "react";
import { FaStar, FaTimes, FaTrash } from "react-icons/fa";
import businessReviewApi from "../../api/businessReviewApi";
import "./reviewFormModal.css";

function ReviewFormModal({ businessId, onClose, onSuccess }) {
    const [questions, setQuestions] = useState([]);
    const [ratings, setRatings] = useState({});
    const [content, setContent] = useState("");
    const [images, setImages] = useState([]);
    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    // Lấy câu hỏi đánh giá
    useEffect(() => {
        const loadQuestions = async () => {
            try {
                setLoading(true);

                const response = await businessReviewApi.getQuestions();

                if (response.data.success) {
                    setQuestions(response.data.data || []);
                }
            } catch (error) {
                console.error("GET QUESTIONS ERROR:", error);
                alert("Không thể tải danh sách câu hỏi đánh giá");
            } finally {
                setLoading(false);
            }
        };

        loadQuestions();
    }, []);

    // Chọn điểm cho từng câu hỏi
    const handleRatingChange = (questionId, rating) => {
        setRatings((prev) => ({
            ...prev,
            [questionId]: rating
        }));
    };

    // Chọn ảnh
    const handleImageChange = (e) => {
        const selectedFiles = Array.from(e.target.files || []);

        const validFiles = selectedFiles.filter((file) => {
            const allowedTypes = [
                "image/jpeg",
                "image/png",
                "image/webp"
            ];

            if (!allowedTypes.includes(file.type)) {
                alert(`${file.name} không đúng định dạng ảnh`);
                return false;
            }

            if (file.size > 5 * 1024 * 1024) {
                alert(`${file.name} vượt quá dung lượng 5MB`);
                return false;
            }

            return true;
        });

        setImages((prev) => {
            const newImages = [...prev, ...validFiles];

            if (newImages.length > 5) {
                alert("Chỉ được chọn tối đa 5 ảnh");
                return newImages.slice(0, 5);
            }

            return newImages;
        });

        // Cho phép chọn lại cùng một file
        e.target.value = "";
    };

    // Xóa ảnh đã chọn
    const handleRemoveImage = (index) => {
        setImages((prev) => prev.filter((_, i) => i !== index));
    };

    // Gửi đánh giá
    const handleSubmit = async (e) => {
        e.preventDefault();

        if (questions.length === 0) {
            alert("Không có câu hỏi đánh giá");
            return;
        }

        const missingRating = questions.some(
            (question) => !ratings[question.questionId]
        );

        if (missingRating) {
            alert("Vui lòng đánh giá đầy đủ các tiêu chí");
            return;
        }

        try {
            setSubmitting(true);

            const formData = new FormData();

            formData.append("businessId", businessId);
            formData.append("content", content);

            const ratingData = questions.map((question) => ({
                questionId: question.questionId,
                rating: ratings[question.questionId]
            }));

            formData.append("ratings", JSON.stringify(ratingData));

            images.forEach((image) => {
                formData.append("images", image);
            });

            const response = await businessReviewApi.createReview(formData);

            if (response.data.success) {
                alert("Đánh giá địa điểm thành công");
                onSuccess();
            }

        } catch (error) {
            alert(
                error.response?.data?.message ||
                "Không thể gửi đánh giá"
            );
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="review-modal-overlay" onClick={onClose}>
            <div
                className="review-modal"
                onClick={(e) => e.stopPropagation()}
            >

                {/* Header */}
                <div className="review-modal-header">
                    <h3>Đánh giá địa điểm</h3>

                    <button
                        type="button"
                        className="review-modal-close"
                        onClick={onClose}
                    >
                        <FaTimes />
                    </button>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit}>

                    <div className="review-modal-body">

                        {loading ? (
                            <p className="review-modal-loading">
                                Đang tải câu hỏi...
                            </p>
                        ) : questions.length === 0 ? (
                            <p className="review-modal-loading">
                                Chưa có câu hỏi đánh giá.
                            </p>
                        ) : (
                            questions.map((question, index) => (
                                <div
                                    className="review-question"
                                    key={question.questionId}
                                >
                                    <p className="review-question-title">
                                        {index + 1}. {question.questionName}
                                    </p>

                                    <div className="review-question-stars">
                                        {[1, 2, 3, 4, 5].map((rating) => (
                                            <button
                                                type="button"
                                                key={rating}
                                                className={
                                                    rating <=
                                                    (ratings[question.questionId] || 0)
                                                        ? "selected"
                                                        : ""
                                                }
                                                onClick={() =>
                                                    handleRatingChange(
                                                        question.questionId,
                                                        rating
                                                    )
                                                }
                                            >
                                                <FaStar />
                                            </button>
                                        ))}

                                        <span>
                                            {ratings[question.questionId]
                                                ? `${ratings[question.questionId]}/5`
                                                : "Chưa đánh giá"}
                                        </span>
                                    </div>
                                </div>
                            ))
                        )}

                        {/* Nội dung */}
                        <div className="review-form-group">
                            <label>Nội dung đánh giá</label>

                            <textarea
                                value={content}
                                onChange={(e) => setContent(e.target.value)}
                                placeholder="Chia sẻ trải nghiệm của bạn..."
                                maxLength={2000}
                            />

                            <span className="review-character-count">
                                {content.length}/2000
                            </span>
                        </div>

                        {/* Ảnh */}
                        <div className="review-form-group">
                            <label>Hình ảnh (tối đa 5 ảnh)</label>

                            <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                multiple
                                onChange={handleImageChange}
                            />

                            {images.length > 0 && (
                                <div className="review-preview-images">
                                    {images.map((image, index) => (
                                        <div
                                            className="review-preview-item"
                                            key={`${image.name}-${index}`}
                                        >
                                            <img
                                                src={URL.createObjectURL(image)}
                                                alt={image.name}
                                            />

                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleRemoveImage(index)
                                                }
                                            >
                                                <FaTrash />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                    </div>

                    {/* Footer */}
                    <div className="review-modal-footer">
                        <button
                            type="button"
                            className="review-modal-cancel"
                            onClick={onClose}
                        >
                            Hủy
                        </button>

                        <button
                            type="submit"
                            className="review-modal-submit"
                            disabled={
                                loading ||
                                submitting ||
                                questions.length === 0
                            }
                        >
                            {submitting ? "Đang gửi..." : "Gửi đánh giá"}
                        </button>
                    </div>

                </form>
            </div>
        </div>
    );
}

export default ReviewFormModal;
