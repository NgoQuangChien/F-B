
const axios = require("axios");

const paypal = {


    // Địa chỉ api paypal
    // Xóa / ở cuối url để khi nối đường dẫn không bị thừa
    BASE_URL: (process.env.PAYPAL_BASE_URL || "").replace(/\/+$/, ""),



    // LẤY ACCESS TOKEN CỦA TÀI KHOẢN PAYPAL
    getAccessToken: async () => {
        try {
            const clientId = process.env.PAYPAL_CLIENT_ID;
            const clientSecret = process.env.PAYPAL_CLIENT_SECRET;

            if (!clientId || !clientSecret) {
                throw new Error(
                    "Thiếu PAYPAL_CLIENT_ID hoặc PAYPAL_CLIENT_SECRET"
                );
            }

            if (!paypal.BASE_URL) {
                throw new Error("Thiếu PAYPAL_BASE_URL trong file .env");
            }

            // GHÉP THÀNH CHUỖI THEO ĐỊNH DẠNG ID:SECRET RỒI MÃ HÓA BASE64
            // BUFER LÀ VÙNG NHỚ DÙNG ĐỂ LÀM VIỆC VỚI DỮ LIỆU NHỊ PHÂN
            // BASE64 LÀ CÁCH MÃ HÓA DỮ LIỆU NHỊ PHÂN THÀNH CHUỖI VĂN BẢN CHỈ GỒM 64 KÝ TỰ AN TOÀN (A-Z, a-z,0-9)
            const auth = Buffer.from(
                `${clientId}:${clientSecret}`
            ).toString("base64");


            // GỬI YÊU CẦU ĐẾN PAYPAL ĐỂ XIN TRUY CẬP
            const { data } = await axios.post(
                `${paypal.BASE_URL}/v1/oauth2/token`,
                "grant_type=client_credentials",
                {
                    headers: {
                        Authorization: `Basic ${auth}`,
                        "Content-Type": "application/x-www-form-urlencoded",
                    },
                    timeout: 30000,
                }
            );

            if (!data.access_token) {
                throw new Error("PayPal không trả về Access Token");
            }

            return data.access_token;
        } catch (error) {
            console.error(
                "GET PAYPAL ACCESS TOKEN ERROR"
            );

            console.error(
                error.response?.data || error.message
            );

            throw error;
        }
    },


    // TẠO PAYPAL PARTNER REFERRAL
    // KẾT NỐI TÀI KHOẢN PAYPAL QUÁN VỚI NỀN TẢNG
    // TRACKINGID LÀ MÃ ĐỊNH DANH RIÊNG DO HỆ THỐNG TẠO
    createReferral: async ({ trackingId }) => {
        try {
            if (!trackingId) {
                throw new Error(
                    "Thiếu trackingId khi tạo PayPal Referral"
                );
            }

            const accessToken = await paypal.getAccessToken();

            const serverUrl = process.env.SERVER_URL;

            if (!serverUrl) {
                throw new Error("Thiếu SERVER_URL trong file .env");
            }

            // TẠO ĐƯỜNG DẪN ĐỂ ĐƯA NGƯỜI DÙNG QUAY LẠI HỆ THỐNG
            const returnUrl = new URL(
                "/v1/paypalRoute/callback",
                serverUrl
            ).toString();

            
            if (returnUrl.length > 127) {
                throw new Error(
                    `return_url dài ${returnUrl.length} ký tự, vượt giới hạn 127 ký tự`
                );
            }

            const attributionId = process.env.PAYPAL_PARTNER_ATTRIBUTION_ID;

            if (!attributionId) {
                throw new Error(
                    "Thiếu PAYPAL_PARTNER_ATTRIBUTION_ID (BN Code)"
                );
            }

            const headers = {
                Authorization: `Bearer ${accessToken}`,
                "Content-Type": "application/json",
                "PayPal-Partner-Attribution-Id": attributionId,
            };

            const requestData = {
                tracking_id: trackingId,

                operations: [
                    {
                        operation: "API_INTEGRATION",
                        api_integration_preference: {
                            rest_api_integration: {
                                integration_method: "PAYPAL",
                                integration_type: "THIRD_PARTY",
                                third_party_details: {
                                    features: ["PAYMENT", "REFUND"],
                                },
                            },
                        },
                    },
                ],

                products: ["EXPRESS_CHECKOUT"],

                legal_consents: [
                    {
                        type: "SHARE_DATA_CONSENT",
                        granted: true,
                    },
                ],

                partner_config_override: {
                    return_url: returnUrl,
                    return_url_description:
                        "Return to Food Entertainment website",
                },
            };

            console.log("CREATE PAYPAL REFERRAL");
            console.log("Tracking ID:", trackingId);
            console.log("Return URL:", returnUrl);

            const { data } = await axios.post(
                `${paypal.BASE_URL}/v2/customer/partner-referrals`,
                requestData,
                {
                    headers,
                    timeout: 30000,
                }
            );

            console.log("========== PAYPAL REFERRAL RESPONSE ==========");
            console.dir(data, { depth: null });

            const referralUrl = data.links?.find(
                (item) => item.rel === "self"
            )?.href;

            let actionUrl = data.links?.find(
                (item) => item.rel === "action_url"
            )?.href;

            if (!referralUrl || !actionUrl) {
                throw new Error(
                    "PayPal không trả về đầy đủ self URL hoặc action_url"
                );
            }

            // ĐỌC LẠI REFERRAL ĐỂ KIỂM TRA THÔNG TIN ĐƯỢC PAYPAL LƯU CHƯA
            try {
                const { data: referralData } = await axios.get(
                    referralUrl,
                    {
                        headers,
                        timeout: 30000,
                    }
                );

                console.log(
                    "========== PAYPAL REFERRAL DATA =========="
                );

                console.dir(referralData, { depth: null });

                const savedReturnUrl =
                    referralData.referral_data
                        ?.partner_config_override?.return_url;

                console.log(
                    "========== CHECK PAYPAL RETURN URL =========="
                );

                console.log("Return URL đã gửi:", returnUrl);
                console.log("Return URL PayPal lưu:", savedReturnUrl);

                if (savedReturnUrl === returnUrl) {
                    console.log("KẾT QUẢ: RETURN URL KHỚP");
                } else {
                    console.warn(
                        "CẢNH BÁO: RETURN URL KHÔNG KHỚP HOẶC KHÔNG ĐƯỢC TRẢ VỀ"
                    );
                }

                const refreshedActionUrl = referralData.links?.find(
                    (item) => item.rel === "action_url"
                )?.href;

                if (refreshedActionUrl) {
                    actionUrl = refreshedActionUrl;
                }
            } catch (error) {
                console.error(
                    "Không thể đọc lại PayPal Referral:",
                    error.response?.data || error.message
                );

                console.warn(
                    "Tiếp tục sử dụng action_url từ response POST ban đầu."
                );
            }

            console.log("========== PAYPAL ONBOARDING URL ==========");
            console.log("Action URL:", actionUrl);
            console.log("Referral URL:", referralUrl);

            return {
                actionUrl,
                referralUrl,
            };
        } catch (error) {
            console.error(
                "========== CREATE PAYPAL REFERRAL ERROR =========="
            );

            console.error(
                error.response?.data || error.message
            );

            throw error;
        }
    },

    // TẠO PAYPAL AUTH ASSERTION
    // DÙNG CHO CÁC API CẦN ĐẠI DIỆN SELLER
    createAuthAssertion: (merchantIdInPayPal) => {
        if (!merchantIdInPayPal) {
            throw new Error("Thiếu merchantIdInPayPal");
        }

        const clientId = process.env.PAYPAL_CLIENT_ID;

        if (!clientId) {
            throw new Error("Thiếu PAYPAL_CLIENT_ID");
        }

        const header = {
            alg: "none",
        };

        const payload = {
            iss: clientId,
            payer_id: merchantIdInPayPal,
        };

        const encode = (data) =>
            Buffer.from(JSON.stringify(data)).toString("base64url");

        return `${encode(header)}.${encode(payload)}.`;
    },


    // KIỂM TRA TRẠNG THÁI MERCHANT
    // LẤY THÔNG TIN PAYPAL QUÁN ĐÃ KẾT NỐI VỚI HỆ THỐNG
    getMerchantStatus: async (merchantIdInPayPal) => {
        try {
            if (!merchantIdInPayPal) {
                throw new Error("Thiếu merchantIdInPayPal");
            }

            const partnerId =
                process.env.PAYPAL_PARTNER_MERCHANT_ID;

            if (!partnerId) {
                throw new Error(
                    "Thiếu PAYPAL_PARTNER_MERCHANT_ID trong file .env"
                );
            }

            if (!paypal.BASE_URL) {
                throw new Error("Thiếu PAYPAL_BASE_URL trong file .env");
            }

            const attributionId =
                process.env.PAYPAL_PARTNER_ATTRIBUTION_ID;

            if (!attributionId) {
                throw new Error(
                    "Thiếu PAYPAL_PARTNER_ATTRIBUTION_ID (BN Code)"
                );
            }

            console.log("========== CHECK MERCHANT STATUS ==========");
            console.log("BASE_URL:", paypal.BASE_URL);
            console.log("Partner Merchant ID:", partnerId);
            console.log("Seller Merchant ID:", merchantIdInPayPal);
            console.log(
                "Client ID exists:",
                !!process.env.PAYPAL_CLIENT_ID
            );
            console.log("Attribution ID exists:", !!attributionId);

            // Lấy Partner Access Token
            const accessToken = await paypal.getAccessToken();

            // HEADER CHO MERCHANT-INTEGRATIONS
            // Không truyền PayPal-Auth-Assertion
            const headers = {
                Authorization: `Bearer ${accessToken}`,
                "Content-Type": "application/json",
            };

            const url =
                `${paypal.BASE_URL}/v1/customer/partners/` +
                `${partnerId}/merchant-integrations/` +
                `${merchantIdInPayPal}`;

            console.log("Merchant Status API URL:", url);

            console.log(
                "Headers sử dụng:",
                Object.keys(headers)
            );

            const { data } = await axios.get(url, {
                headers,
                timeout: 30000,
            });

            console.log(
                "========== PAYPAL MERCHANT STATUS =========="
            );

            console.dir(data, { depth: null });
            console.log("========== PAYPAL EMAIL ==========");

            console.log("primary_email:", data.primary_email);
            console.log("email_address:", data.email_address);
            console.log("email:", data.email);

            return data;
        } catch (error) {
            console.error(
                "========== GET MERCHANT STATUS ERROR =========="
            );

            console.error("HTTP Status:", error.response?.status);

            console.error(
                "PayPal Error:",
                error.response?.data || error.message
            );

            console.error(
                "PayPal Debug ID:",
                error.response?.data?.debug_id || "Không có"
            );

            throw error;
        }
    },
};

module.exports = paypal;
