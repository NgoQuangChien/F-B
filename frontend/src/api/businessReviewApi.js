
import axiosApi from './axios'

const businessReviewApi = {
    // Lấy danh sách câu hỏi đánh giá
    getQuestions: () => axiosApi.get('businessReviewRoute/questions'),

    // Tạo đánh giá mới
    createReview: (reviewData) => axiosApi.post('businessReviewRoute/create', reviewData),

    // Lấy tất cả đánh giá của địa điểm
    getReviewsByBusinessId: (businessId, page = 1, limit = 10) =>
        axiosApi.get(`businessReviewRoute/business/${businessId}`, {
            params: { page, limit }
        }),

    // Lấy thống kê đánh giá của địa điểm
    getReviewSummary: (businessId) =>
        axiosApi.get(`businessReviewRoute/business/${businessId}/summary`),

    // Cập nhật đánh giá
    updateReview: (reviewId, reviewData) =>
        axiosApi.put(`businessReviewRoute/update/${reviewId}`, reviewData),

    // Chủ quán / nhân viên quản lý trả lời đánh giá
    replyReview: (reviewId, content) =>
        axiosApi.post(`businessReviewRoute/reply/${reviewId}`, { content }),
}

export default businessReviewApi
