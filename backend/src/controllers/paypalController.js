
const { randomUUID } = require("crypto");

const paypalModel = require("../models/paypalModel");
const paypal = require("../configs/paypal");

const paypalController = {
    ENVIRONMENT: "SANDBOX",

    // =====================================
    // HÀM DÙNG CHUNG
    // =====================================

    getUserId: (req) => req.user?.userId || null,

    toBoolean: (value) => {
        if (typeof value === "boolean") return value;
        if (typeof value === "number") return value === 1;

        if (typeof value === "string") {
            return ["true", "1"].includes(value.toLowerCase());
        }

        return false;
    },

    isValidId: (id) =>
        id !== undefined &&
        id !== null &&
        Number.isInteger(Number(id)) &&
        Number(id) > 0,

    getErrorMessage: (error) =>
        error.response?.data?.message ||
        error.response?.data?.error_description ||
        error.response?.data?.error ||
        error.message ||
        "Đã xảy ra lỗi",

    redirectCallback: (res, params = {}) => {
        const clientUrl = process.env.CLIENT_URL;

        if (!clientUrl) {
            console.error("Thiếu CLIENT_URL trong file .env");
            return res.status(500).send("Server chưa cấu hình CLIENT_URL");
        }

        const query = new URLSearchParams(params).toString();

        return res.redirect(
            `${clientUrl.replace(/\/+$/, "")}/paypal/callback${
                query ? `?${query}` : ""
            }`
        );
    },

    // =====================================
    // 1. KIỂM TRA KẾT NỐI PAYPAL
    // =====================================

    checkConnection: async (req, res) => {
        try {
            const accessToken = await paypal.getAccessToken();

            return res.status(200).json({
                success: true,
                connected: Boolean(accessToken),
                environment: paypalController.ENVIRONMENT,
                message: "Đã kết nối thành công với PayPal",
            });

        } catch (error) {
            console.error(
                "checkConnection:",
                error.response?.data || error.message
            );

            return res.status(500).json({
                success: false,
                connected: false,
                message: "Không thể kết nối với PayPal",
                error: paypalController.getErrorMessage(error),
            });
        }
    },

    // =====================================
    // 2. LẤY DANH SÁCH TÀI KHOẢN PAYPAL
    // =====================================

    getAccounts: async (req, res) => {
        try {
            const userId = paypalController.getUserId(req);

            if (!userId) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập",
                });
            }

            const accounts = await paypalModel.getAccounts(userId);

            return res.status(200).json({
                success: true,
                data: accounts,
            });

        } catch (error) {
            console.error(
                "getAccounts:",
                error.response?.data || error.message
            );

            return res.status(500).json({
                success: false,
                message: "Không thể lấy danh sách tài khoản PayPal",
            });
        }
    },

    // =====================================
    // 3. BẮT ĐẦU LIÊN KẾT PAYPAL
    // =====================================

    startOnboarding: async (req, res) => {
        let paypalId = null;

        try {
            const userId = paypalController.getUserId(req);

            if (!userId) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập",
                });
            }

            const { targetType, targetId } = req.body;

            // Kiểm tra loại hồ sơ
            if (!["BUSINESS", "SHIPPER"].includes(targetType)) {
                return res.status(400).json({
                    success: false,
                    message: "Loại hồ sơ không hợp lệ",
                });
            }

            // Kiểm tra ID hồ sơ
            if (!paypalController.isValidId(targetId)) {
                return res.status(400).json({
                    success: false,
                    message: "ID hồ sơ không hợp lệ",
                });
            }

            const numericTargetId = Number(targetId);

            // Kiểm tra quyền sở hữu hồ sơ
            const isOwner = await paypalModel.checkTargetOwner(
                userId,
                targetType,
                numericTargetId
            );

            if (!isOwner) {
                return res.status(403).json({
                    success: false,
                    message: "Bạn không có quyền liên kết PayPal cho hồ sơ này",
                });
            }

            // Tạo tracking ID riêng cho yêu cầu onboarding
            const trackingId = randomUUID();

            // Tạo tài khoản PayPal PENDING
            paypalId = await paypalModel.createPending({
                userId,
                paypalEmail: null,
                accountType: "BUSINESS",
                environment: paypalController.ENVIRONMENT,
                trackingId,
            });

            if (!paypalId) {
                throw new Error("Không thể tạo bản ghi PayPal");
            }

            // =====================================
            // LƯU QUAN HỆ PAYPAL VỚI HỒ SƠ
            // =====================================

            await paypalModel.linkAccount(
                paypalId,
                targetType,
                numericTargetId
            );

            // =====================================
            // TẠO PAYPAL PARTNER REFERRAL
            // =====================================

            const referral = await paypal.createReferral({
                trackingId,
            });

            if (!referral?.actionUrl) {
                throw new Error("PayPal không trả về action_url");
            }

            // Lưu referral URL
            const saved = await paypalModel.updateReferral(
                paypalId,
                referral.referralUrl || null
            );

            if (!saved) {
                throw new Error("Không thể lưu thông tin PayPal Referral");
            }

            console.log("PayPal onboarding created:", {
                paypalId,
                trackingId,
                targetType,
                targetId: numericTargetId,
                actionUrl: referral.actionUrl,
                referralUrl: referral.referralUrl,
            });

            return res.status(200).json({
                success: true,
                message: "Đã tạo yêu cầu liên kết PayPal",
                data: {
                    paypalId,
                    trackingId,
                    actionUrl: referral.actionUrl,
                },
            });

        } catch (error) {
            console.error(
                "startOnboarding:",
                error.response?.data || error.message
            );

            // Nếu tạo referral thất bại thì xóa bản ghi PENDING
            // và quan hệ paypallinks tương ứng
            if (paypalId) {
                try {
                    await paypalModel.deletePending(paypalId);
                } catch (deleteError) {
                    console.error(
                        "deletePending:",
                        deleteError.message
                    );
                }
            }

            return res.status(500).json({
                success: false,
                message: "Không thể tạo yêu cầu liên kết PayPal",
                error: paypalController.getErrorMessage(error),
            });
        }
    },

    // =====================================
    // 4. PAYPAL CALLBACK
    // =====================================

    callback: async (req, res) => {
        try {
            console.log("========== PAYPAL CALLBACK ==========");
            console.log("Callback URL:", req.originalUrl);
            console.log("Callback query:", req.query);

            /*
             * merchantId:
             * Tracking ID do website gửi lên.
             *
             * merchantIdInPayPal:
             * Merchant ID thật do PayPal cấp.
             */

            const trackingId = String(
                req.query.merchantId ||
                req.query.trackingId ||
                ""
            ).trim();

            const merchantId = String(
                req.query.merchantIdInPayPal || ""
            ).trim();

            const permissionsGranted =
                paypalController.toBoolean(
                    req.query.permissionsGranted
                );

            const consentStatus =
                paypalController.toBoolean(
                    req.query.consentStatus
                );

            const emailConfirmed =
                paypalController.toBoolean(
                    req.query.isEmailConfirmed
                );

            console.log("Parsed callback:", {
                trackingId,
                merchantId,
                permissionsGranted,
                consentStatus,
                emailConfirmed,
            });

            // Kiểm tra dữ liệu callback
            if (!trackingId || !merchantId) {
                console.error(
                    "Callback thiếu trackingId hoặc merchantIdInPayPal"
                );

                return paypalController.redirectCallback(res, {
                    status: "failed",
                    message: "missing_callback_data",
                });
            }

            // Tìm tài khoản theo trackingId
            const pending = await paypalModel.getByTrackingId(
                trackingId
            );

            if (!pending) {
                console.error(
                    "Không tìm thấy trackingId:",
                    trackingId
                );

                return paypalController.redirectCallback(res, {
                    status: "invalid",
                    message: "tracking_not_found",
                });
            }

            // Kiểm tra môi trường
            if (
                pending.environment !==
                paypalController.ENVIRONMENT
            ) {
                return paypalController.redirectCallback(res, {
                    status: "invalid",
                    message: "environment_mismatch",
                });
            }

            // Không cho phép thay đổi Merchant ID đã lưu
            if (
                pending.merchantId &&
                pending.merchantId !== merchantId
            ) {
                console.error("Merchant ID không khớp:", {
                    saved: pending.merchantId,
                    received: merchantId,
                });

                return paypalController.redirectCallback(res, {
                    status: "invalid",
                    message: "merchant_mismatch",
                });
            }

            // Callback lặp lại của tài khoản đã LINKED
            if (pending.status === "LINKED") {
                return paypalController.redirectCallback(res, {
                    status: "success",
                    trackingId,
                });
            }

            // Kiểm tra trạng thái tài khoản
            if (
                !["PENDING", "RESTRICTED"].includes(pending.status)
            ) {
                return paypalController.redirectCallback(res, {
                    status: "invalid",
                    message: "invalid_account_status",
                });
            }

            // Callback không cung cấp email PayPal
            const paypalEmail = null;

            // Lưu thông tin callback
            const saved = await paypalModel.saveCallback({
                paypalId: pending.paypalId,
                trackingId,
                merchantId,
                paypalEmail,
                permissionsGranted,
                consentStatus,
                emailConfirmed,
            });

            if (!saved) {
                throw new Error("Không thể lưu thông tin callback");
            }

            console.log("Callback saved:", {
                paypalId: pending.paypalId,
                trackingId,
                merchantId,
                permissionsGranted,
                consentStatus,
                emailConfirmed,
            });

            return paypalController.redirectCallback(res, {
                status: "success",
                trackingId,
            });

        } catch (error) {
            console.error(
                "PayPal callback:",
                error.response?.data || error.message
            );

            return paypalController.redirectCallback(res, {
                status: "error",
                message: "callback_error",
            });
        }
    },

    // =====================================
    // 5. XÁC MINH TÀI KHOẢN PAYPAL
    // =====================================

    verifyOnboarding: async (req, res) => {
        try {
            const userId = paypalController.getUserId(req);

            if (!userId) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập",
                });
            }

            const trackingId = String(
                req.body?.trackingId || ""
            ).trim();

            if (!trackingId) {
                return res.status(400).json({
                    success: false,
                    message: "Thiếu trackingId",
                });
            }

            // Tìm tài khoản theo trackingId
            const pending = await paypalModel.getByTrackingId(
                trackingId
            );

            if (
                !pending ||
                Number(pending.userId) !== Number(userId) ||
                pending.environment !== paypalController.ENVIRONMENT
            ) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy yêu cầu liên kết",
                });
            }

            // =====================================
            // LẤY HỒ SƠ ĐANG LIÊN KẾT VỚI PAYPAL
            // =====================================

            const targetLink = await paypalModel.getLinkByPaypalId(
                pending.paypalId
            );

            if (!targetLink) {
                return res.status(400).json({
                    success: false,
                    message: "Không tìm thấy hồ sơ cần liên kết với PayPal",
                    data: {
                        paypalId: pending.paypalId,
                        trackingId,
                    },
                });
            }

            // Kiểm tra loại hồ sơ
            if (
                !["BUSINESS", "SHIPPER"].includes(
                    targetLink.targetType
                )
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Loại hồ sơ liên kết không hợp lệ",
                });
            }

            // Kiểm tra quyền sở hữu hồ sơ
            const isOwner = await paypalModel.checkTargetOwner(
                userId,
                targetLink.targetType,
                Number(targetLink.targetId)
            );

            if (!isOwner) {
                return res.status(403).json({
                    success: false,
                    message: "Bạn không có quyền liên kết PayPal với hồ sơ này",
                });
            }

            // Merchant ID thật phải được lưu từ callback
            if (!pending.merchantId) {
                return res.status(400).json({
                    success: false,
                    message:
                        "PayPal chưa trả về Merchant ID. Callback chưa hoàn tất.",
                    data: {
                        paypalId: pending.paypalId,
                        trackingId,
                        status: pending.status,
                    },
                });
            }

            // =====================================
            // TRƯỜNG HỢP ĐÃ LINKED
            // =====================================

            if (pending.status === "LINKED") {
                // Bảo đảm quan hệ vẫn tồn tại
                await paypalModel.linkAccount(
                    pending.paypalId,
                    targetLink.targetType,
                    Number(targetLink.targetId)
                );

                return res.status(200).json({
                    success: true,
                    message: "Tài khoản PayPal đã được xác minh",
                    data: {
                        paypalId: pending.paypalId,
                        trackingId,
                        paypalEmail: pending.paypalEmail || null,
                        merchantId: pending.merchantId,
                        targetType: targetLink.targetType,
                        targetId: targetLink.targetId,
                        status: pending.status,
                        canReceive: paypalController.toBoolean(
                            pending.canReceive
                        ),
                        emailConfirmed: paypalController.toBoolean(
                            pending.emailConfirmed
                        ),
                    },
                });
            }

            // Kiểm tra trạng thái
            if (
                !["PENDING", "RESTRICTED"].includes(pending.status)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Trạng thái tài khoản không hợp lệ",
                });
            }

            // =====================================
            // KIỂM TRA QUYỀN VÀ CONSENT
            // =====================================

            const permissionsGranted =
                paypalController.toBoolean(
                    pending.permissionsGranted
                );

            const consentStatus =
                paypalController.toBoolean(
                    pending.consentStatus
                );

            if (!permissionsGranted || !consentStatus) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Tài khoản chưa cấp đủ quyền hoặc chưa xác nhận đồng ý chia sẻ dữ liệu.",
                    data: {
                        paypalId: pending.paypalId,
                        permissionsGranted,
                        consentStatus,
                    },
                });
            }

            // =====================================
            // LẤY THÔNG TIN MERCHANT TỪ PAYPAL
            // =====================================

            const merchant = await paypal.getMerchantStatus(
                pending.merchantId
            );

            if (!merchant || typeof merchant !== "object") {
                throw new Error(
                    "PayPal không trả về thông tin Merchant"
                );
            }

            // Lấy email nếu PayPal trả về
            const paypalEmail =
                typeof merchant.primary_email === "string" &&
                merchant.primary_email.trim()
                    ? merchant.primary_email.trim().toLowerCase()
                    : pending.paypalEmail || null;

            // Trạng thái xác nhận email
            const emailConfirmed =
                merchant.primary_email_confirmed !== undefined
                    ? paypalController.toBoolean(
                        merchant.primary_email_confirmed
                    )
                    : paypalController.toBoolean(
                        pending.emailConfirmed
                    );

            // Kiểm tra khả năng nhận thanh toán
            const paymentsReceivable =
                paypalController.toBoolean(
                    merchant.payments_receivable
                );

            // Lấy danh sách quyền OAuth
            const integrations = Array.isArray(
                merchant.oauth_integrations
            )
                ? merchant.oauth_integrations
                : [];

            const scopes = integrations.flatMap((integration) =>
                (integration.oauth_third_party || []).flatMap(
                    (item) => item.scopes || []
                )
            );

            const hasPaymentPermission = scopes.some(
                (scope) =>
                    typeof scope === "string" &&
                    scope.toLowerCase().includes("payments/")
            );

            console.log("PayPal Merchant response:", {
                merchantId: pending.merchantId,
                paypalEmail,
                emailConfirmed,
                paymentsReceivable,
                hasPaymentPermission,
                scopes,
            });

            // =====================================
            // CHƯA ĐƯỢC PHÉP NHẬN THANH TOÁN
            // =====================================

            if (!paymentsReceivable) {
                await paypalModel.updateMerchantStatus(
                    pending.paypalId,
                    {
                        paypalEmail,
                        merchantId: pending.merchantId,
                        status: "RESTRICTED",
                        canReceive: false,
                        emailConfirmed,
                    }
                );

                return res.status(400).json({
                    success: false,
                    message:
                        "Tài khoản PayPal hiện chưa được phép nhận thanh toán",
                    data: {
                        paypalId: pending.paypalId,
                        paypalEmail,
                        merchantId: pending.merchantId,
                        status: "RESTRICTED",
                        canReceive: false,
                        emailConfirmed,
                        paymentsReceivable,
                        hasPaymentPermission,
                    },
                });
            }

            // =====================================
            // KIỂM TRA MERCHANT ĐÃ TỒN TẠI
            // =====================================

            const existed = await paypalModel.findByMerchant(
                userId,
                pending.merchantId,
                paypalController.ENVIRONMENT
            );

            if (
                existed &&
                Number(existed.paypalId) !== Number(pending.paypalId)
            ) {
                // Liên kết tài khoản PayPal cũ với hồ sơ hiện tại
                await paypalModel.linkAccount(
                    existed.paypalId,
                    targetLink.targetType,
                    Number(targetLink.targetId)
                );

                // Xóa yêu cầu onboarding mới nếu vẫn đang PENDING
                await paypalModel.deletePending(
                    pending.paypalId
                );

                return res.status(200).json({
                    success: true,
                    isDuplicate: true,
                    message: "Tài khoản PayPal đã được liên kết trước đó",
                    data: {
                        paypalId: existed.paypalId,
                        paypalEmail: existed.paypalEmail || null,
                        merchantId: existed.merchantId,
                        targetType: targetLink.targetType,
                        targetId: targetLink.targetId,
                        status: existed.status,
                        canReceive: paypalController.toBoolean(
                            existed.canReceive
                        ),
                    },
                });
            }

            // =====================================
            // CẬP NHẬT TÀI KHOẢN THÀNH LINKED
            // =====================================

            const updated = await paypalModel.updateMerchantStatus(
                pending.paypalId,
                {
                    paypalEmail,
                    merchantId: pending.merchantId,
                    status: "LINKED",
                    canReceive: true,
                    emailConfirmed,
                }
            );

            if (!updated) {
                throw new Error(
                    "Không thể cập nhật tài khoản PayPal"
                );
            }

            // =====================================
            // BẢO ĐẢM QUAN HỆ PAYPAL - HỒ SƠ
            // =====================================

            await paypalModel.linkAccount(
                pending.paypalId,
                targetLink.targetType,
                Number(targetLink.targetId)
            );

            console.log("PayPal account linked successfully:", {
                paypalId: pending.paypalId,
                merchantId: pending.merchantId,
                targetType: targetLink.targetType,
                targetId: targetLink.targetId,
            });

            return res.status(200).json({
                success: true,
                isDuplicate: false,
                message: "Liên kết PayPal thành công",
                data: {
                    paypalId: pending.paypalId,
                    trackingId,
                    paypalEmail,
                    merchantId: pending.merchantId,
                    targetType: targetLink.targetType,
                    targetId: targetLink.targetId,
                    status: "LINKED",
                    canReceive: true,
                    emailConfirmed,
                },
            });

        } catch (error) {
            console.error(
                "verifyOnboarding:",
                error.response?.data || error.message
            );

            return res.status(500).json({
                success: false,
                message: "Không thể xác minh tài khoản PayPal",
                error: paypalController.getErrorMessage(error),
            });
        }
    },

    // =====================================
    // 6. LIÊN KẾT TÀI KHOẢN PAYPAL ĐÃ CÓ
    // =====================================

    linkExisting: async (req, res, targetType) => {
        try {
            const userId = paypalController.getUserId(req);

            if (!userId) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập",
                });
            }

            const targetId = Number(req.params.targetId);
            const paypalId = Number(req.params.paypalId);

            if (
                !paypalController.isValidId(targetId) ||
                !paypalController.isValidId(paypalId)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "ID không hợp lệ",
                });
            }

            // Kiểm tra quyền sở hữu hồ sơ
            const isOwner = await paypalModel.checkTargetOwner(
                userId,
                targetType,
                targetId
            );

            if (!isOwner) {
                return res.status(403).json({
                    success: false,
                    message: "Bạn không có quyền sử dụng hồ sơ này",
                });
            }

            // Kiểm tra tài khoản PayPal thuộc người dùng
            const account = await paypalModel.getOwnedAccount(
                userId,
                paypalId
            );

            if (
                !account ||
                account.status !== "LINKED" ||
                !paypalController.toBoolean(account.canReceive) ||
                !paypalController.toBoolean(account.isActive) ||
                account.environment !== paypalController.ENVIRONMENT
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Tài khoản PayPal chưa đủ điều kiện nhận tiền",
                });
            }

            // Liên kết tài khoản với hồ sơ
            await paypalModel.linkAccount(
                paypalId,
                targetType,
                targetId
            );

            // Lấy lại thông tin sau khi liên kết
            const linkedAccount = await paypalModel.getTargetLink(
                targetType,
                targetId
            );

            if (
                !linkedAccount ||
                Number(linkedAccount.paypalId) !== paypalId
            ) {
                throw new Error(
                    "Không thể xác nhận tài khoản PayPal đã được liên kết"
                );
            }

            return res.status(200).json({
                success: true,
                message: "Đã liên kết tài khoản PayPal thành công",
                data: linkedAccount,
            });

        } catch (error) {
            console.error(
                "linkExisting:",
                error.response?.data || error.message
            );

            return res.status(500).json({
                success: false,
                message: "Không thể liên kết tài khoản PayPal",
                error: paypalController.getErrorMessage(error),
            });
        }
    },

    linkBusiness: (req, res) =>
        paypalController.linkExisting(req, res, "BUSINESS"),

    linkShipper: (req, res) =>
        paypalController.linkExisting(req, res, "SHIPPER"),

    // =====================================
    // 7. LẤY TÀI KHOẢN PAYPAL ĐANG SỬ DỤNG
    // =====================================

    getTargetAccount: async (req, res, targetType) => {
        try {
            const userId = paypalController.getUserId(req);

            if (!userId) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập",
                });
            }

            const targetId = Number(req.params.targetId);

            if (!paypalController.isValidId(targetId)) {
                return res.status(400).json({
                    success: false,
                    message: "ID hồ sơ không hợp lệ",
                });
            }

            // Kiểm tra quyền sở hữu
            const isOwner = await paypalModel.checkTargetOwner(
                userId,
                targetType,
                targetId
            );

            if (!isOwner) {
                return res.status(403).json({
                    success: false,
                    message: "Bạn không có quyền truy cập hồ sơ này",
                });
            }

            // Lấy tài khoản PayPal qua bảng paypallinks
            const account = await paypalModel.getTargetLink(
                targetType,
                targetId
            );

            return res.status(200).json({
                success: true,
                data: account || null,
            });

        } catch (error) {
            console.error(
                "getTargetAccount:",
                error.response?.data || error.message
            );

            return res.status(500).json({
                success: false,
                message: "Không thể lấy tài khoản PayPal",
            });
        }
    },

    getBusinessAccount: (req, res) =>
        paypalController.getTargetAccount(req, res, "BUSINESS"),

    getShipperAccount: (req, res) =>
        paypalController.getTargetAccount(req, res, "SHIPPER"),
};

module.exports = paypalController;
