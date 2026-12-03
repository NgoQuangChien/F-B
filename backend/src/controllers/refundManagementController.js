
const refundManagementModel = require("../models/refundManagementModel");

const refundManagementController = {

    // ==========================================
    // KIỂM TRA QUYỀN ADMIN
    // ==========================================
    isAdmin: (user) => {
        return (user?.roles || []).some(role => {
            const roleName = String(role.roleName || "")
                .trim()
                .toLowerCase();

            return [
                "admin",
                "administrator",
                "quản trị viên"
            ].includes(roleName);
        });
    },


    // ==========================================
    // LẤY DANH SÁCH HOÀN TIỀN
    // ==========================================
    getAllRefunds: async (req, res) => {
        try {
            if (!req.user?.userId) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập"
                });
            }

            if (!refundManagementController.isAdmin(req.user)) {
                return res.status(403).json({
                    success: false,
                    message: "Bạn không có quyền xem danh sách hoàn tiền"
                });
            }

            const page = Number(req.query.page || 1);
            const limit = Number(req.query.limit || 10);

            if (
                !Number.isInteger(page) ||
                page < 1 ||
                !Number.isInteger(limit) ||
                limit < 1 ||
                limit > 100
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Thông tin phân trang không hợp lệ"
                });
            }

            const incidentId = req.query.incidentId
                ? Number(req.query.incidentId)
                : null;

            const paymentId = req.query.paymentId
                ? Number(req.query.paymentId)
                : null;

            if (
                (incidentId !== null &&
                    (!Number.isInteger(incidentId) || incidentId <= 0)) ||
                (paymentId !== null &&
                    (!Number.isInteger(paymentId) || paymentId <= 0))
            ) {
                return res.status(400).json({
                    success: false,
                    message: "incidentId hoặc paymentId không hợp lệ"
                });
            }

            const result = await refundManagementModel.getAllRefunds({
                page,
                limit,
                refundStatus: String(req.query.refundStatus || "").trim(),
                keyword: String(req.query.keyword || "").trim(),
                incidentId,
                paymentId
            });

            return res.status(200).json({
                success: true,
                message: "Lấy danh sách hoàn tiền thành công",
                data: result.refunds,
                pagination: result.pagination
            });

        } catch (error) {
            console.error("Get all refunds error:", error);

            return res.status(500).json({
                success: false,
                message: "Không thể lấy danh sách hoàn tiền"
            });
        }
    },


    // ==========================================
    // LẤY CHI TIẾT HOÀN TIỀN
    // ==========================================
    getRefundDetail: async (req, res) => {
        try {
            if (!req.user?.userId) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập"
                });
            }

            if (!refundManagementController.isAdmin(req.user)) {
                return res.status(403).json({
                    success: false,
                    message: "Bạn không có quyền xem chi tiết hoàn tiền"
                });
            }

            const refundId = Number(req.params.refundId);

            if (!Number.isInteger(refundId) || refundId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "refundId không hợp lệ"
                });
            }

            const refund = await refundManagementModel.getRefundDetail(
                refundId
            );

            if (!refund) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy yêu cầu hoàn tiền"
                });
            }

            return res.status(200).json({
                success: true,
                message: "Lấy chi tiết hoàn tiền thành công",
                data: refund
            });

        } catch (error) {
            console.error("Get refund detail error:", error);

            return res.status(500).json({
                success: false,
                message: "Không thể lấy chi tiết hoàn tiền"
            });
        }
    }

};

module.exports = refundManagementController;
