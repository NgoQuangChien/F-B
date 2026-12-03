
import axiosApi from "./axios";

const supportApi = {

    // 1. TẠO BÁO CÁO SỰ CỐ
    createRequest: (data) => {
        return axiosApi.post("supportRoute", data);
    },

    // 2. LẤY DANH SÁCH BÁO CÁO CỦA MÌNH
    getMyRequests: () => {
        return axiosApi.get("supportRoute/my-requests");
    },

    // 3. ADMIN LẤY TẤT CẢ BÁO CÁO
    getAllRequests: (status = null) => {
        return axiosApi.get("supportRoute/admin", {
            params: status ? { status } : {}
        });
    },

    // 4. LẤY CHI TIẾT BÁO CÁO
    getRequestById: (requestId) => {
        return axiosApi.get(`supportRoute/${requestId}`);
    },

    // 5. ADMIN GỬI YÊU CẦU XÁC MINH
    createVerification: (requestId, data) => {
        return axiosApi.post(
            `supportRoute/${requestId}/verifications`,
            data
        );
    },

    // 6. LẤY DANH SÁCH YÊU CẦU XÁC MINH CỦA MÌNH
    getMyVerifications: () => {
        return axiosApi.get("supportRoute/my-verifications");
    },

    // 7. GỬI PHẢN HỒI XÁC MINH KÈM ẢNH
    submitVerification: (verificationId, data) => {
        return axiosApi.post(
            `supportRoute/verifications/${verificationId}/submit`,
            data
        );
    },

    // 8. LẤY DANH SÁCH YÊU CẦU XÁC MINH DÀNH CHO QUÁN
    getBusinessVerifications: (businessId) => {
        return axiosApi.get(
            `supportRoute/business/${businessId}/my-verifications`
        );
    },

    // 9. QUÁN GỬI PHẢN HỒI XÁC MINH
    submitBusinessVerification: (businessId, verificationId, data) => {
        return axiosApi.post(
            `supportRoute/business/${businessId}/verifications/${verificationId}/submit`,
            data
        );
    },

    // 10. ADMIN ĐƯA RA KẾT LUẬN
    makeDecision: (requestId, data) => {
        return axiosApi.post(
            `supportRoute/${requestId}/decision`,
            data
        );
    },

    // 11. ADMIN CẬP NHẬT TRẠNG THÁI HOÀN TIỀN
    updateRefundStatus: (requestId, refundStatus) => {
        return axiosApi.put(
            `supportRoute/${requestId}/refund-status`,
            { refundStatus }
        );
    }

};

export default supportApi;
