
import axiosApi from "./axios";

const paypalApi = {
    // Kiểm tra kết nối PayPal
    checkConnection: () => {
        return axiosApi.get("/paypalRoute/connection");
    },

    // Lấy danh sách tài khoản PayPal của người dùng
    getAccounts: () => {
        return axiosApi.get("/paypalRoute/accounts");
    },

    // Bắt đầu liên kết tài khoản PayPal mới
    startOnboarding: (data) => {
        return axiosApi.post("/paypalRoute/onboarding", data);
    },

    // PayPal redirect về website sau khi liên kết
    callback: (params) => {
        return axiosApi.get("/paypalRoute/callback", {
            params
        });
    },

    // Xác minh tài khoản sau khi PayPal redirect
    verifyOnboarding: (data) => {
        return axiosApi.post("/paypalRoute/verify", data);
    },

    // Liên kết tài khoản PayPal với quán
    linkBusiness: (targetId, paypalId) => {
        return axiosApi.put(
            `/paypalRoute/business/${targetId}/${paypalId}`
        );
    },

    // Liên kết tài khoản PayPal với shipper
    linkShipper: (targetId, paypalId) => {
        return axiosApi.put(
            `/paypalRoute/shipper/${targetId}/${paypalId}`
        );
    },

    // Lấy tài khoản PayPal đang sử dụng của quán
    getBusinessAccount: (targetId) => {
        return axiosApi.get(
            `/paypalRoute/business/${targetId}`
        );
    },

    // Lấy tài khoản PayPal đang sử dụng của shipper
    getShipperAccount: (targetId) => {
        return axiosApi.get(
            `/paypalRoute/shipper/${targetId}`
        );
    }
};

export default paypalApi;
