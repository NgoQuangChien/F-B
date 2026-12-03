
const supportModel = require("../models/supportModel");

// =====================================================
// 1. HÀM HỖ TRỢ
// =====================================================

// Lấy danh sách role từ JWT
const getUserRoles = (user) => {
    return (user?.roles || []).map(role =>
        String(
            typeof role === "string"
                ? role
                : role?.roleName || ""
        ).toLowerCase()
    );
};

// Kiểm tra tài khoản có role tương ứng không
const hasRole = (user, type) => {
    const roles = getUserRoles(user);

    if (type === "CUSTOMER") {
        return roles.includes("user");
    }

    if (type === "BUSINESS") {
        return (
            roles.includes("owner") ||
            roles.includes("manage")
        );
    }

    if (type === "SHIPPER") {
        return roles.includes("shipper");
    }

    return false;
};

// Lấy các role mà tài khoản đang có
const getAvailableReporterTypes = (user) => {
    const types = [];

    if (hasRole(user, "CUSTOMER")) {
        types.push("CUSTOMER");
    }

    if (hasRole(user, "BUSINESS")) {
        types.push("BUSINESS");
    }

    if (hasRole(user, "SHIPPER")) {
        types.push("SHIPPER");
    }

    return types;
};

// Lấy ID tương ứng với loại tài khoản
const getActorId = async (user, type) => {
    if (!user) return null;

    if (type === "CUSTOMER") {
        return user.userId || null;
    }

    if (type === "BUSINESS") {
        return user.businessId || null;
    }

    if (type === "SHIPPER") {
        // Ưu tiên shipperId đã có trong JWT
        if (isValidId(user.shipperId)) {
            return Number(user.shipperId);
        }

        // Nếu JWT không có shipperId thì tra từ userId
        if (isValidId(user.userId)) {
            return await supportModel.getShipperIdByUserId(
                user.userId
            );
        }
    }

    return null;
};

// Kiểm tra ID hợp lệ
const isValidId = (id) => {
    return (
        id !== null &&
        id !== undefined &&
        id !== "" &&
        Number.isInteger(Number(id)) &&
        Number(id) > 0
    );
};

// Lấy ảnh đã upload lên Cloudinary
const getAttachments = (files = []) => {
    return files.map(file => ({
        fileUrl: file.fileUrl,
        publicId: file.publicId || null,
        fileName: file.fileName || null,
        fileType: file.fileType || null,
        fileSize: file.fileSize || null
    })).filter(file => file.fileUrl);
};

// Kiểm tra nội dung chuỗi
const isValidText = (value) => {
    return (
        typeof value === "string" &&
        value.trim().length > 0
    );
};

// Chuẩn hóa loại tài khoản
const normalizeType = (type) => {
    return String(type || "").trim().toUpperCase();
};

// =====================================================
// 2. XÁC ĐỊNH TƯ CÁCH NGƯỜI GỬI THEO ĐƠN HÀNG
// =====================================================

const resolveReporter = async (
    user,
    orderId,
    preferredType = null
) => {
    if (!user) {
        throw new Error("Không xác định được tài khoản");
    }

    const availableTypes = getAvailableReporterTypes(user);

    if (availableTypes.length === 0) {
        throw new Error("Tài khoản không có quyền báo cáo");
    }

    // Lấy thông tin các bên thực tế của đơn hàng
    const parties = await supportModel.getOrderParties(orderId);

    if (!parties) {
        throw new Error("Không tìm thấy đơn hàng");
    }

    const matchedActors = [];

    for (const type of availableTypes) {
        const actorId = await getActorId(user, type);

        if (!isValidId(actorId)) {
            continue;
        }

        const partyKey = {
            CUSTOMER: "customer",
            BUSINESS: "business",
            SHIPPER: "currentShipper"
        }[type];

        const party = parties[partyKey];

        if (
            party &&
            Number(party.id) === Number(actorId)
        ) {
            matchedActors.push({
                type,
                id: Number(actorId)
            });
        }
    }

    // Nếu frontend có chọn tư cách cụ thể
    if (preferredType) {
        const selectedType = normalizeType(preferredType);

        if (!availableTypes.includes(selectedType)) {
            throw new Error(
                "Tài khoản không có quyền sử dụng tư cách báo cáo này"
            );
        }

        const selectedActor = matchedActors.find(
            actor => actor.type === selectedType
        );

        if (!selectedActor) {
            throw new Error(
                `Tài khoản không tham gia đơn hàng này với tư cách ${selectedType}`
            );
        }

        return selectedActor;
    }

    // Không có lựa chọn từ frontend:
    // Nếu chỉ khớp một tư cách thì tự động chọn
    if (matchedActors.length === 1) {
        return matchedActors[0];
    }

    // Không khớp tư cách nào
    if (matchedActors.length === 0) {
        throw new Error(
            "Tài khoản không phải bên tham gia đơn hàng này"
        );
    }

    // Một tài khoản tham gia đơn hàng bằng nhiều tư cách
    throw new Error(
        "Tài khoản có nhiều tư cách trong đơn hàng. Vui lòng chọn reporterType là CUSTOMER, BUSINESS hoặc SHIPPER."
    );
};

// =====================================================
// 3. LẤY DANH SÁCH ID THEO TẤT CẢ ROLE
// =====================================================

const getAllActorIdentities = async (user) => {
    const types = getAvailableReporterTypes(user);
    const identities = [];

    for (const type of types) {
        const id = await getActorId(user, type);

        if (isValidId(id)) {
            identities.push({
                type,
                id: Number(id)
            });
        }
    }

    return identities;
};

// =====================================================
// SUPPORT CONTROLLER
// =====================================================

const supportController = {

    // =================================================
    // 1. TẠO BÁO CÁO SỰ CỐ
    // POST /supportRoute
    // =================================================

    createRequest: async (req, res) => {
        try {
            const user = req.user;

            if (!user) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập"
                });
            }

            const {
                orderId,
                reporterType: preferredType,
                issueStage,
                reason,
                description
            } = req.body;

            if (
                !isValidId(orderId) ||
                !["DELIVERING", "COMPLETED"].includes(issueStage) ||
                !isValidText(reason) ||
                !isValidText(description)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Vui lòng nhập đầy đủ thông tin báo cáo hợp lệ"
                });
            }

            // Xác định người gửi theo đơn hàng thực tế
            const reporter = await resolveReporter(
                user,
                Number(orderId),
                preferredType
            );

            const attachments = getAttachments(
                req.uploadedImages || []
            );

            const result = await supportModel.createRequest({
                orderId: Number(orderId),
                reporterType: reporter.type,
                reporterId: reporter.id,
                issueStage,
                reason: reason.trim(),
                description: description.trim(),
                attachments
            });

            return res.status(201).json({
                success: true,
                message: result.message,
                requestId: result.requestId,
                reporterType: reporter.type,
                reporterId: reporter.id
            });

        } catch (error) {
            console.error(
                "Create support request error:",
                error
            );

            return res.status(400).json({
                success: false,
                message: error.message ||
                    "Không thể tạo báo cáo sự cố"
            });
        }
    },

    // =================================================
    // 2. NGƯỜI DÙNG XEM TẤT CẢ BÁO CÁO CỦA MÌNH
    // GET /supportRoute/my-requests
    // =================================================

    getMyRequests: async (req, res) => {
        try {
            const user = req.user;

            if (!user) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập"
                });
            }

            // Lấy danh tính theo tất cả role
            const identities = await getAllActorIdentities(user);

            if (identities.length === 0) {
                return res.status(403).json({
                    success: false,
                    message: "Không có quyền xem báo cáo"
                });
            }

            // Lấy báo cáo của từng tư cách
            const results = await Promise.all(
                identities.map(actor =>
                    supportModel.getMyRequests(
                        actor.type,
                        actor.id
                    )
                )
            );

            const requests = results
                .flat()
                .sort((a, b) =>
                    new Date(b.createdAt) -
                    new Date(a.createdAt)
                );

            return res.status(200).json({
                success: true,
                data: requests
            });

        } catch (error) {
            console.error(
                "Get my support requests error:",
                error
            );

            return res.status(500).json({
                success: false,
                message: error.message ||
                    "Không thể lấy danh sách báo cáo"
            });
        }
    },

    // =================================================
    // 3. ADMIN XEM TẤT CẢ BÁO CÁO
    // GET /supportRoute/admin
    // =================================================

    getAllRequests: async (req, res) => {
        try {
            const status = req.query.status || null;

            const requests = await supportModel.getAllRequests(
                status
            );

            return res.status(200).json({
                success: true,
                data: requests
            });

        } catch (error) {
            console.error(
                "Get all support requests error:",
                error
            );

            return res.status(500).json({
                success: false,
                message: error.message ||
                    "Không thể lấy danh sách báo cáo"
            });
        }
    },

    // =================================================
    // 4. LẤY CHI TIẾT BÁO CÁO
    // GET /supportRoute/:requestId
    // =================================================

    getRequestById: async (req, res) => {
        try {
            const { requestId } = req.params;

            if (!isValidId(requestId)) {
                return res.status(400).json({
                    success: false,
                    message: "Mã báo cáo không hợp lệ"
                });
            }

            const request = await supportModel.getRequestById(
                Number(requestId)
            );

            if (!request) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy báo cáo sự cố"
                });
            }

            return res.status(200).json({
                success: true,
                data: request
            });

        } catch (error) {
            console.error(
                "Get support request detail error:",
                error
            );

            return res.status(500).json({
                success: false,
                message: error.message ||
                    "Không thể lấy chi tiết báo cáo"
            });
        }
    },

    // =================================================
    // 5. ADMIN GỬI YÊU CẦU XÁC MINH
    // POST /supportRoute/:requestId/verifications
    // =================================================

    createVerification: async (req, res) => {
        try {
            const { requestId } = req.params;

            const {
                targetType,
                targetId,
                requestContent
            } = req.body;

            const normalizedTargetType = normalizeType(
                targetType
            );

            const allowedTypes = [
                "CUSTOMER",
                "BUSINESS",
                "SHIPPER"
            ];

            if (
                !isValidId(requestId) ||
                !allowedTypes.includes(normalizedTargetType) ||
                !isValidId(targetId) ||
                !isValidText(requestContent)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Thông tin yêu cầu xác minh không hợp lệ"
                });
            }

            if (
                !req.user ||
                !isValidId(req.user.userId)
            ) {
                return res.status(401).json({
                    success: false,
                    message: "Không xác định được tài khoản Admin"
                });
            }

            const result = await supportModel.createVerification({
                requestId: Number(requestId),
                requestedBy: Number(req.user.userId),
                targetType: normalizedTargetType,
                targetId: Number(targetId),
                requestContent: requestContent.trim()
            });

            return res.status(201).json({
                success: true,
                message: result.message,
                verificationId: result.verificationId
            });

        } catch (error) {
            console.error(
                "Create verification error:",
                error
            );

            return res.status(400).json({
                success: false,
                message: error.message ||
                    "Không thể gửi yêu cầu xác minh"
            });
        }
    },

    // =================================================
    // 6. LẤY TẤT CẢ YÊU CẦU XÁC MINH CỦA MÌNH
    // GET /supportRoute/my-verifications
    // =================================================

    
    getMyVerifications: async (req, res) => {
        try {
            const user = req.user;

            if (!user) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập"
                });
            }

            let identities = [];

            // QUÁN: Lấy businessId đã được checkBusinessAccess xác thực
            if (req.businessId) {
                identities = [{
                    type: "BUSINESS",
                    id: Number(req.businessId)
                }];
            } else {
                // KHÁCH HÀNG / SHIPPER: Giữ nguyên cách lấy danh tính cũ
                identities = await getAllActorIdentities(user);
            }

            if (identities.length === 0) {
                return res.status(403).json({
                    success: false,
                    message: "Không xác định được thông tin tài khoản"
                });
            }

            const results = await Promise.all(
                identities.map(actor =>
                    supportModel.getMyVerifications(
                        actor.type,
                        actor.id
                    )
                )
            );

            const verifications = results
                .flat()
                .sort((a, b) =>
                    new Date(b.createdAt) -
                    new Date(a.createdAt)
                );

            return res.status(200).json({
                success: true,
                data: verifications
            });

        } catch (error) {
            console.error(
                "Get my verifications error:",
                error
            );

            return res.status(500).json({
                success: false,
                message: error.message ||
                    "Không thể lấy danh sách xác minh"
            });
        }
    },


    // =================================================
    // 7. GỬI PHẢN HỒI XÁC MINH
    // POST /supportRoute/verifications/:verificationId/submit
    // =================================================

    
    submitVerification: async (req, res) => {
        try {
            const { verificationId } = req.params;
            const user = req.user;

            if (!user) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập"
                });
            }

            const { targetType: preferredType, responseContent } = req.body;

            if (
                !isValidId(verificationId) ||
                !isValidText(responseContent)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Thông tin phản hồi không hợp lệ"
                });
            }

            let targetType;
            let targetId;

            // QUÁN: Dùng businessId được middleware xác thực
            if (req.businessId) {
                targetType = "BUSINESS";
                targetId = Number(req.businessId);

            } else {
                // KHÁCH HÀNG / SHIPPER: Giữ nguyên logic cũ
                const availableTypes = getAvailableReporterTypes(user);

                if (preferredType) {
                    targetType = normalizeType(preferredType);

                    if (!availableTypes.includes(targetType)) {
                        return res.status(403).json({
                            success: false,
                            message: "Tài khoản không có quyền phản hồi bằng tư cách này"
                        });
                    }

                    targetId = await getActorId(user, targetType);

                } else {
                    if (availableTypes.length !== 1) {
                        return res.status(400).json({
                            success: false,
                            message: "Vui lòng chọn targetType phù hợp với yêu cầu xác minh"
                        });
                    }

                    targetType = availableTypes[0];
                    targetId = await getActorId(user, targetType);
                }
            }

            if (!isValidId(targetId)) {
                return res.status(403).json({
                    success: false,
                    message: "Không xác định được ID tài khoản"
                });
            }

            const attachments = getAttachments(
                req.uploadedImages || []
            );

            const result = await supportModel.submitVerification({
                verificationId: Number(verificationId),
                targetType,
                targetId: Number(targetId),
                responseContent: responseContent.trim(),
                attachments
            });

            return res.status(200).json({
                success: true,
                message: result.message
            });

        } catch (error) {
            console.error(
                "Submit verification error:",
                error
            );

            return res.status(400).json({
                success: false,
                message: error.message ||
                    "Không thể gửi phản hồi"
            });
        }
    },


    // =================================================
    // 8. ADMIN ĐƯA RA KẾT LUẬN VÀ XỬ LÝ HOÀN TIỀN
    // POST /supportRoute/:requestId/decision
    // =================================================

    makeDecision: async (req, res) => {
        try {
            const { requestId } = req.params;

            const {
                resolutionType,
                responsibleType,
                responsibleId,
                decisionReason
            } = req.body;

            // ==========================================
            // 1. CHUẨN HÓA DỮ LIỆU
            // ==========================================

            const normalizedResolutionType = normalizeType(
                resolutionType || "REFUND"
            );

            const normalizedResponsibleType = normalizeType(
                responsibleType
            );

            const normalizedRequestId = Number(requestId);
            const normalizedAdminId = Number(req.user?.userId);

            // ==========================================
            // 2. KIỂM TRA QUYỀN ADMIN
            // ==========================================

            if (
                !req.user ||
                !isValidId(normalizedAdminId)
            ) {
                return res.status(401).json({
                    success: false,
                    message: "Bạn chưa đăng nhập hoặc không có quyền thực hiện"
                });
            }

            // ==========================================
            // 3. KIỂM TRA REQUEST ID
            // ==========================================

            if (!isValidId(normalizedRequestId)) {
                return res.status(400).json({
                    success: false,
                    message: "Mã yêu cầu hỗ trợ không hợp lệ"
                });
            }

            // ==========================================
            // 4. KIỂM TRA LOẠI KẾT LUẬN
            // ==========================================

            const allowedResolutionTypes = [
                "REFUND",
                "FIND_NEW_SHIPPER",
                "WAITING_LATER",
                "CANCEL_ORDER_CUSTOMER"
            ];

            if (
                !allowedResolutionTypes.includes(
                    normalizedResolutionType
                )
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Loại kết luận không hợp lệ"
                });
            }

            // ==========================================
            // 5. KIỂM TRA LÝ DO KẾT LUẬN
            // ==========================================

            if (
                !isValidText(decisionReason) ||
                !decisionReason.trim()
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Vui lòng nhập lý do kết luận"
                });
            }

            // ==========================================
            // 6. XỬ LÝ NGƯỜI CHỊU TRÁCH NHIỆM
            // ==========================================

            let finalResponsibleType = null;
            let finalResponsibleId = null;

            if (normalizedResolutionType === "REFUND") {
                const allowedResponsibleTypes = [
                    "PLATFORM",
                    "BUSINESS",
                    "SHIPPER"
                ];

                if (
                    !allowedResponsibleTypes.includes(
                        normalizedResponsibleType
                    )
                ) {
                    return res.status(400).json({
                        success: false,
                        message: "Đối tượng chịu trách nhiệm hoàn tiền không hợp lệ"
                    });
                }

                // PLATFORM không cần ID cụ thể
                if (normalizedResponsibleType === "PLATFORM") {
                    finalResponsibleType = "PLATFORM";
                    finalResponsibleId = null;
                } else {
                    if (!isValidId(responsibleId)) {
                        return res.status(400).json({
                            success: false,
                            message: "Vui lòng chọn đối tượng chịu trách nhiệm"
                        });
                    }

                    finalResponsibleType = normalizedResponsibleType;
                    finalResponsibleId = Number(responsibleId);
                }
            }

            // Khách hàng chịu trách nhiệm:
            // Không hoàn tiền, chuyển sang CANCEL_ORDER_CUSTOMER.
            if (
                normalizedResolutionType === "CANCEL_ORDER_CUSTOMER"
            ) {
                if (!isValidId(responsibleId)) {
                    return res.status(400).json({
                        success: false,
                        message: "Không xác định được khách hàng chịu trách nhiệm"
                    });
                }

                finalResponsibleType = "CUSTOMER";
                finalResponsibleId = Number(responsibleId);
            }

            // FIND_NEW_SHIPPER và WAITING_LATER:
            // Model tự xác định shipper/khách hàng từ đơn hàng.
            if (
                normalizedResolutionType === "FIND_NEW_SHIPPER" ||
                normalizedResolutionType === "WAITING_LATER"
            ) {
                finalResponsibleType = null;
                finalResponsibleId = null;
            }

            // ==========================================
            // 7. GỌI MODEL XỬ LÝ
            // ==========================================

            const result = await supportModel.makeDecision({
                requestId: normalizedRequestId,
                adminId: normalizedAdminId,
                resolutionType: normalizedResolutionType,
                responsibleType: finalResponsibleType,
                responsibleId: finalResponsibleId,
                decisionReason: decisionReason.trim()
            });

            // ==========================================
            // 8. TRẢ KẾT QUẢ
            // ==========================================

            return res.status(200).json({
                success: true,
                message: result.message,
                data: {
                    resolutionType:
                        result.resolutionType ||
                        normalizedResolutionType,

                    orderId: result.orderId || null,
                    deliveryId: result.deliveryId || null,

                    shipperId: result.shipperId || null,
                    oldShipperId: result.oldShipperId || null,

                    deliveryStatus: result.deliveryStatus || null,
                    orderStatus: result.orderStatus || null,

                    refundAmount: result.refundAmount ?? 0,
                    refundStatus: result.refundStatus || null,
                    refundResult: result.refundResult || null,

                    status: result.status || null
                }
            });

        } catch (error) {
            console.error("Lỗi đưa ra quyết định hỗ trợ:", error);

            // Hoàn tiền đang chờ xử lý
            if (
                error.refundPending ||
                error.status === "REFUND_PENDING"
            ) {
                return res.status(202).json({
                    success: true,
                    message: error.message ||
                        "Yêu cầu hoàn tiền đang được xử lý",
                    data: error.data || null
                });
            }

            return res.status(400).json({
                success: false,
                message: error.message ||
                    "Không thể thực hiện kết luận hỗ trợ"
            });
        }
    },

    // =================================================
    // 9. CẬP NHẬT TRẠNG THÁI HOÀN TIỀN
    // PUT /supportRoute/:requestId/refund-status
    // =================================================

    updateRefundStatus: async (req, res) => {
        try {
            const { requestId } = req.params;
            const { refundStatus } = req.body;

            if (
                !isValidId(requestId) ||
                !["PENDING", "SUCCESS", "FAILED"].includes(
                    refundStatus
                )
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Thông tin hoàn tiền không hợp lệ"
                });
            }

            const result = await supportModel.updateRefundStatus(
                Number(requestId),
                refundStatus
            );

            return res.status(200).json({
                success: true,
                message: result.message
            });

        } catch (error) {
            console.error(
                "Update refund status error:",
                error
            );

            return res.status(400).json({
                success: false,
                message: error.message ||
                    "Không thể cập nhật hoàn tiền"
            });
        }
    }
};

module.exports = supportController;
