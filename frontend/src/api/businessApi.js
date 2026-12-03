import axiosApi from './axios'

const businessApi = {
    getAllBusiness: () => axiosApi.get('businessesRoute/getAllBusiness'),
    getPendingBusinesses: () => axiosApi.get('businessesRoute/pending'),
    
    createBusiness: (businessData) => axiosApi.post('businessesRoute/register', businessData),
    // Lấy tất cả loại hình kinh doanh
    getAllBusinessTypes: () => axiosApi.get("/businessesRoute/getAllBusinessTypes"),

    getBusinessByUserId: (userId) => axiosApi.get(`businessesRoute/by-user/${userId}`),
    getBusinessById: (businessId) => axiosApi.get(`businessesRoute/${businessId}/review`),

    getBusinessDetail: (businessId) => axiosApi.get(`businessesRoute/detail/${businessId}`),

    // Duyệt hoặc từ chối hồ sơ quán
    reviewBusiness: (businessId, data) => axiosApi.patch(`businessesRoute/${businessId}/review`, data),

     // Lấy loại hình kinh doanh theo businessId
    getBusinessTypes: (businessId) => axiosApi.get(`/businessesRoute/${businessId}/businessTypes`),

    // Lấy thông tin hồ sơ quán để chủ quán chỉnh sửa
    getBusinessOwnerById: (businessId) => axiosApi.get(`/businessesRoute/owner/${businessId}`),

    // Cập nhật hồ sơ quán
    updateBusiness: (businessId, businessData) => axiosApi.put(`/businessesRoute/update/${businessId}`, businessData),

    getBusinessStatistics: () => axiosApi.get('businessesRoute/getBusinessStatistics'),

}

export default businessApi