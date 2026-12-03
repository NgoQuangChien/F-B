
const ledgerModel = require("../models/ledgerModel");

// =====================================================
// LẤY OWNER TỪ TOKEN
// =====================================================

const getOwnerFromRequest = (req) => {
    const user = req.user;

    if (!user) {
        throw new Error("UNAUTHORIZED");
    }

    const roles = Array.isArray(user.roles)
        ? user.roles.map((role) => {
            if (typeof role === "string") {
                return role.toLowerCase();
            }

            return String(role?.roleName || "").toLowerCase();
        })
        : [];

    if (roles.includes("business")) {
        const businessId = Number(user.businessId);

        if (!Number.isInteger(businessId) || businessId <= 0) {
            throw new Error("BUSINESS_ID_NOT_FOUND_IN_TOKEN");
        }

        return {
            ownerType: "BUSINESS",
            ownerId: businessId
        };
    }

    if (roles.includes("shipper")) {
        const shipperId = Number(user.shipperId);

        if (!Number.isInteger(shipperId) || shipperId <= 0) {
            throw new Error("SHIPPER_ID_NOT_FOUND_IN_TOKEN");
        }

        return {
            ownerType: "SHIPPER",
            ownerId: shipperId
        };
    }

    throw new Error("FORBIDDEN");
};

const handleError = (res, error) => {
    if (error.message === "UNAUTHORIZED") {
        return res.status(401).json({
            success: false,
            message: "Vui lòng đăng nhập"
        });
    }

    if (
        error.message === "FORBIDDEN" ||
        error.message === "BUSINESS_ID_NOT_FOUND_IN_TOKEN" ||
        error.message === "SHIPPER_ID_NOT_FOUND_IN_TOKEN"
    ) {
        return res.status(403).json({
            success: false,
            message: "Không có quyền truy cập tài khoản sổ cái"
        });
    }

    console.error("LEDGER ERROR:", error);

    return res.status(500).json({
        success: false,
        message: "Lỗi xử lý thông tin tài chính"
    });
};

// =====================================================
// CONTROLLER
// =====================================================

const ledgerController = {

    // =================================================
    // 1. TỔNG QUAN TÀI CHÍNH
    // =================================================

    getSummary: async (req, res) => {
        try {
            const owner = getOwnerFromRequest(req);

            const summary = await ledgerModel.getLedgerSummary({
                ownerType: owner.ownerType,
                ownerId: owner.ownerId
            });

            return res.status(200).json({
                success: true,
                data: summary
            });

        } catch (error) {
            return handleError(res, error);
        }
    },

    // =================================================
    // 2. LỊCH SỬ GIAO DỊCH
    // =================================================

    getEntries: async (req, res) => {
        try {
            const owner = getOwnerFromRequest(req);

            const {
                page = 1,
                limit = 10,
                entryType = null,
                fromDate = null,
                toDate = null
            } = req.query;

            if (
                fromDate &&
                Number.isNaN(Date.parse(fromDate))
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Ngày bắt đầu không hợp lệ"
                });
            }

            if (
                toDate &&
                Number.isNaN(Date.parse(toDate))
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Ngày kết thúc không hợp lệ"
                });
            }

            if (
                fromDate &&
                toDate &&
                new Date(fromDate) > new Date(toDate)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Khoảng thời gian không hợp lệ"
                });
            }

            const result = await ledgerModel.getLedgerEntries({
                ownerType: owner.ownerType,
                ownerId: owner.ownerId,
                page,
                limit,
                entryType,
                fromDate,
                toDate
            });

            return res.status(200).json({
                success: true,
                data: result.entries,
                pagination: result.pagination
            });

        } catch (error) {
            return handleError(res, error);
        }
    },

    // =================================================
    // 3. CHI TIẾT GIAO DỊCH
    // =================================================

    getEntryDetail: async (req, res) => {
        try {
            const owner = getOwnerFromRequest(req);
            const entryId = Number(req.params.entryId);

            if (!Number.isInteger(entryId) || entryId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Mã giao dịch không hợp lệ"
                });
            }

            const entry = await ledgerModel.getLedgerEntryById(entryId);

            if (!entry) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy giao dịch"
                });
            }

            // Chỉ cho xem giao dịch có liên quan đến tài khoản của mình
            const account = await ledgerModel.getAccountByOwner(
                owner.ownerType,
                owner.ownerId
            );

            if (
                !account ||
                (
                    Number(entry.fromAccountId) !== Number(account.accountId) &&
                    Number(entry.toAccountId) !== Number(account.accountId)
                )
            ) {
                return res.status(403).json({
                    success: false,
                    message: "Bạn không có quyền xem giao dịch này"
                });
            }

            return res.status(200).json({
                success: true,
                data: entry
            });

        } catch (error) {
            return handleError(res, error);
        }
    }
};

module.exports = ledgerController;
