
import axiosApi from "./axios";

const businessInfoApi = {
    // =========================================
    // 1. LẤY TOÀN BỘ THÔNG TIN QUÁN
    // GET /:businessId/info
    // =========================================
    getBusinessInfo: (businessId) => {
        return axiosApi.get(
            `/businessInfoRoute/${businessId}/info`
        );
    },

    // =========================================
    // 2. CẬP NHẬT THÔNG TIN CƠ BẢN
    // PUT /:businessId/info
    // =========================================
    updateBasicInfo: (businessId, data) => {
        return axiosApi.put(
            `/businessInfoRoute/${businessId}/info`,
            data
        );
    },

    // =========================================
    // 3. UPLOAD / THAY ẢNH ĐẠI DIỆN
    // PUT /:businessId/avatar
    // =========================================
    uploadAvatar: (businessId, formData) => {
        return axiosApi.put(
            `/businessInfoRoute/${businessId}/avatar`,
            formData
        );
    },

    // =========================================
    // 4. CHỌN ẢNH THƯ VIỆN LÀM ẢNH ĐẠI DIỆN
    // PUT /:businessId/images/:imageId/primary
    // =========================================
    updatePrimaryImage: (businessId, imageId) => {
        return axiosApi.put(
            `/businessInfoRoute/${businessId}/images/${imageId}/primary`
        );
    },

    // =========================================
    // 5. UPLOAD NHIỀU ẢNH THƯ VIỆN
    // POST /:businessId/gallery
    // =========================================
    uploadGallery: (businessId, formData) => {
        return axiosApi.post(
            `/businessInfoRoute/${businessId}/gallery`,
            formData
        );
    },

    // =========================================
    // 6. XÓA ẢNH
    // DELETE /:businessId/images/:imageId
    // =========================================
    deleteImage: (businessId, imageId) => {
        return axiosApi.delete(
            `/businessInfoRoute/${businessId}/images/${imageId}`
        );
    },

    // =========================================
    // 7. CẬP NHẬT GIỜ HOẠT ĐỘNG
    // PUT /:businessId/hours
    // =========================================
    updateBusinessHours: (businessId, hours) => {
        return axiosApi.put(
            `/businessInfoRoute/${businessId}/hours`,
            { hours }
        );
    },

    // =========================================
    // 8. THÊM DỊCH VỤ
    // POST /:businessId/services
    // =========================================
    createService: (businessId, data) => {
        return axiosApi.post(
            `/businessInfoRoute/${businessId}/services`,
            data
        );
    },

    // =========================================
    // 9. CẬP NHẬT DỊCH VỤ
    // PUT /:businessId/services/:serviceId
    // =========================================
    updateService: (businessId, serviceId, data) => {
        return axiosApi.put(
            `/businessInfoRoute/${businessId}/services/${serviceId}`,
            data
        );
    },

    // =========================================
    // 10. XÓA DỊCH VỤ
    // DELETE /:businessId/services/:serviceId
    // =========================================
    deleteService: (businessId, serviceId) => {
        return axiosApi.delete(
            `/businessInfoRoute/${businessId}/services/${serviceId}`
        );
    },

    // =========================================
    // 11. THÊM TÀI NGUYÊN
    // POST /:businessId/services/:serviceId/resources
    // =========================================
    createResource: (businessId, serviceId, data) => {
        return axiosApi.post(
            `/businessInfoRoute/${businessId}/services/${serviceId}/resources`,
            data
        );
    },

    // =========================================
    // 12. CẬP NHẬT TÀI NGUYÊN
    // PUT /:businessId/services/:serviceId/resources/:resourceId
    // =========================================
    updateResource: (businessId, serviceId, resourceId, data) => {
        return axiosApi.put(
            `/businessInfoRoute/${businessId}/services/${serviceId}/resources/${resourceId}`,
            data
        );
    },

    // =========================================
    // 13. XÓA TÀI NGUYÊN
    // DELETE /:businessId/services/:serviceId/resources/:resourceId
    // =========================================
    deleteResource: (businessId, serviceId, resourceId) => {
        return axiosApi.delete(
            `/businessInfoRoute/${businessId}/services/${serviceId}/resources/${resourceId}`
        );
    }
};

export default businessInfoApi;
