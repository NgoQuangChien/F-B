
const express = require("express");
const router = express.Router();

const ledgerController = require("../controllers/ledgerController");
const authMiddleware = require("../middlewares/auth");


// Tổng quan tài chính
router.get("/summary", authMiddleware,ledgerController.getSummary);

// Lịch sử giao dịch
router.get("/entries", authMiddleware,ledgerController.getEntries);

// Chi tiết giao dịch
router.get("/entries/:entryId", authMiddleware, ledgerController.getEntryDetail);

module.exports = router;
