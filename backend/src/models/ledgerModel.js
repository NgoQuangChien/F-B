
const { pool } = require("../configs/database");

// =====================================================
// CẤU HÌNH
// =====================================================

const ACCOUNT_STATUS = {
    ACTIVE: "ACTIVE",
    INACTIVE: "INACTIVE"
};

const ENTRY_STATUS = {
    COMPLETED: "COMPLETED",
    FAILED: "FAILED",
    CANCELLED: "CANCELLED"
};

const ENTRY_TYPE = {
    ORDER_INCOME: "ORDER_INCOME",
    SHIPPER_INCOME: "SHIPPER_INCOME",
    WITHDRAWAL: "WITHDRAWAL",
    REFUND_ADJUSTMENT: "REFUND_ADJUSTMENT",
    MANUAL_ADJUSTMENT: "MANUAL_ADJUSTMENT",
    WITHDRAWAL_REVERSAL: "WITHDRAWAL_REVERSAL"
};

const ACCOUNT_TYPE = {
    WALLET: "WALLET"
};

const roundMoney = (value) => {
    const number = Number(value || 0);

    if (!Number.isFinite(number) || number < 0) {
        throw new Error("Số tiền không hợp lệ");
    }

    return Number(number.toFixed(2));
};

const normalizeOwnerType = (value) => {
    const ownerType = String(value || "").trim().toUpperCase();

    if (!["PLATFORM", "BUSINESS", "SHIPPER"].includes(ownerType)) {
        throw new Error("Loại chủ tài khoản không hợp lệ");
    }

    return ownerType;
};

const normalizeAccountCode = (ownerType, ownerId, accountType) => {
    return `${ownerType}_${ownerId}_${accountType}`;
};

const validateOwnerId = (ownerId) => {
    const id = Number(ownerId);

    if (!Number.isInteger(id) || id <= 0) {
        throw new Error("ownerId không hợp lệ");
    }

    return id;
};

const validateAmount = (amountVND, amountUSD) => {
    const vnd = roundMoney(amountVND);
    const usd = roundMoney(amountUSD);

    if (vnd <= 0 && usd <= 0) {
        throw new Error("Số tiền giao dịch phải lớn hơn 0");
    }

    return { vnd, usd };
};

// =====================================================
// MODEL
// =====================================================

const ledgerModel = {
    ENTRY_TYPE,
    ENTRY_STATUS,
    ACCOUNT_STATUS,
    ACCOUNT_TYPE,

    // =================================================
    // 1. TÌM TÀI KHOẢN THEO CHỦ SỞ HỮU
    // =================================================

    getAccountByOwner: async (
        ownerType,
        ownerId,
        accountType = ACCOUNT_TYPE.WALLET,
        executor = pool
    ) => {
        ownerType = normalizeOwnerType(ownerType);
        ownerId = validateOwnerId(ownerId);

        const [rows] = await executor.execute(
            `SELECT *
             FROM ledgeraccounts
             WHERE ownerType = ?
               AND ownerId = ?
               AND accountType = ?
             LIMIT 1`,
            [ownerType, ownerId, accountType]
        );

        return rows[0] || null;
    },

    // =================================================
    // 2. TẠO HOẶC LẤY TÀI KHOẢN
    // =================================================

    getOrCreateAccount: async ({
        ownerType,
        ownerId,
        accountName,
        accountType = ACCOUNT_TYPE.WALLET
    }) => {
        const connection = await pool.getConnection();

        try {
            ownerType = normalizeOwnerType(ownerType);
            ownerId = validateOwnerId(ownerId);

            const accountCode = normalizeAccountCode(
                ownerType,
                ownerId,
                accountType
            );

            await connection.beginTransaction();

            const [existingRows] = await connection.execute(
                `SELECT *
                 FROM ledgeraccounts
                 WHERE accountCode = ?
                 LIMIT 1
                 FOR UPDATE`,
                [accountCode]
            );

            if (existingRows.length > 0) {
                await connection.commit();
                return existingRows[0];
            }

            const defaultName =
                accountName ||
                `${ownerType} ${ownerId}`;

            const [result] = await connection.execute(
                `INSERT INTO ledgeraccounts (
                    accountCode,
                    accountName,
                    ownerType,
                    ownerId,
                    accountType,
                    accountStatus,
                    balance,
                    balanceUSD,
                    createdAt,
                    updatedAt
                ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, NOW(), NOW())`,
                [
                    accountCode,
                    defaultName,
                    ownerType,
                    ownerId,
                    accountType,
                    ACCOUNT_STATUS.ACTIVE
                ]
            );

            const [rows] = await connection.execute(
                `SELECT *
                 FROM ledgeraccounts
                 WHERE accountId = ?
                 LIMIT 1`,
                [result.insertId]
            );

            await connection.commit();

            return rows[0];

        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },

    // =================================================
    // 3. LẤY SỐ DƯ TÀI KHOẢN
    // =================================================

    getAccountBalance: async ({
        ownerType,
        ownerId,
        accountType = ACCOUNT_TYPE.WALLET
    }) => {
        const account = await ledgerModel.getAccountByOwner(
            ownerType,
            ownerId,
            accountType
        );

        if (!account) {
            return {
                balance: 0,
                balanceUSD: 0
            };
        }

        return {
            accountId: account.accountId,
            balance: Number(account.balance || 0),
            balanceUSD: Number(account.balanceUSD || 0)
        };
    },

    // =================================================
    // 4. GHI NHẬN GIAO DỊCH CHUYỂN TIỀN
    // =================================================

    createLedgerEntry: async ({
        fromAccountId,
        toAccountId,
        amountVND = 0,
        amountUSD = 0,
        entryType,
        referenceType = null,
        referenceId = null,
        description = null,
        requestId,
        createdBy = null,
        allowNegative = false
    }) => {
        const { vnd, usd } = validateAmount(amountVND, amountUSD);

        if (!entryType) {
            throw new Error("Thiếu entryType");
        }

        if (!requestId || !String(requestId).trim()) {
            throw new Error("Thiếu requestId để chống giao dịch trùng");
        }

        if (!fromAccountId || !toAccountId) {
            throw new Error("Giao dịch phải có tài khoản nguồn và tài khoản đích");
        }

        if (Number(fromAccountId) === Number(toAccountId)) {
            throw new Error("Tài khoản nguồn và đích không được trùng nhau");
        }

        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            // Kiểm tra giao dịch đã tồn tại
            const [duplicateRows] = await connection.execute(
                `SELECT *
                 FROM ledgerentries
                 WHERE requestId = ?
                 LIMIT 1
                 FOR UPDATE`,
                [String(requestId)]
            );

            if (duplicateRows.length > 0) {
                await connection.commit();

                return {
                    duplicate: true,
                    entry: duplicateRows[0]
                };
            }

            // Khóa hai tài khoản theo thứ tự ID để hạn chế deadlock
            const accountIds = [
                Number(fromAccountId),
                Number(toAccountId)
            ].sort((a, b) => a - b);

            const placeholders = accountIds.map(() => "?").join(",");

            const [accounts] = await connection.execute(
                `SELECT *
                 FROM ledgeraccounts
                 WHERE accountId IN (${placeholders})
                 ORDER BY accountId
                 FOR UPDATE`,
                accountIds
            );

            if (accounts.length !== 2) {
                throw new Error("Không tìm thấy tài khoản nguồn hoặc tài khoản đích");
            }

            const accountMap = new Map(
                accounts.map((account) => [
                    Number(account.accountId),
                    account
                ])
            );

            const fromAccount = accountMap.get(Number(fromAccountId));
            const toAccount = accountMap.get(Number(toAccountId));

            if (
                fromAccount.accountStatus !== ACCOUNT_STATUS.ACTIVE ||
                toAccount.accountStatus !== ACCOUNT_STATUS.ACTIVE
            ) {
                throw new Error("Tài khoản sổ cái đang bị khóa hoặc ngừng hoạt động");
            }

            if (!allowNegative) {
                if (
                    Number(fromAccount.balance || 0) < vnd ||
                    Number(fromAccount.balanceUSD || 0) < usd
                ) {
                    throw new Error("Số dư tài khoản nguồn không đủ");
                }
            }

            // Ghi lịch sử giao dịch
            const [insertResult] = await connection.execute(
                `INSERT INTO ledgerentries (
                    fromAccountId,
                    toAccountId,
                    amountVND,
                    amountUSD,
                    entryType,
                    referenceType,
                    referenceId,
                    entryStatus,
                    description,
                    requestId,
                    createdBy,
                    createdAt
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
                [
                    fromAccountId,
                    toAccountId,
                    vnd,
                    usd,
                    entryType,
                    referenceType,
                    referenceId,
                    ENTRY_STATUS.COMPLETED,
                    description,
                    String(requestId),
                    createdBy
                ]
            );

            // Trừ tài khoản nguồn
            await connection.execute(
                `UPDATE ledgeraccounts
                 SET balance = balance - ?,
                     balanceUSD = balanceUSD - ?,
                     updatedAt = NOW()
                 WHERE accountId = ?`,
                [vnd, usd, fromAccountId]
            );

            // Cộng tài khoản đích
            await connection.execute(
                `UPDATE ledgeraccounts
                 SET balance = balance + ?,
                     balanceUSD = balanceUSD + ?,
                     updatedAt = NOW()
                 WHERE accountId = ?`,
                [vnd, usd, toAccountId]
            );

            const [entryRows] = await connection.execute(
                `SELECT *
                 FROM ledgerentries
                 WHERE entryId = ?
                 LIMIT 1`,
                [insertResult.insertId]
            );

            await connection.commit();

            return {
                duplicate: false,
                entry: entryRows[0]
            };

        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },

    // =================================================
    // 5. ĐIỀU CHỈNH SỐ DƯ
    // =================================================

    adjustBalance: async ({
        ownerType,
        ownerId,
        amountVND = 0,
        amountUSD = 0,
        direction,
        entryType = ENTRY_TYPE.MANUAL_ADJUSTMENT,
        description,
        requestId,
        createdBy,
        platformOwnerId = 1
    }) => {
        ownerType = normalizeOwnerType(ownerType);
        ownerId = validateOwnerId(ownerId);

        if (!["CREDIT", "DEBIT"].includes(direction)) {
            throw new Error("direction phải là CREDIT hoặc DEBIT");
        }

        const ownerAccount = await ledgerModel.getOrCreateAccount({
            ownerType,
            ownerId
        });

        const platformAccount = await ledgerModel.getOrCreateAccount({
            ownerType: "PLATFORM",
            ownerId: platformOwnerId,
            accountName: "Tài khoản nền tảng"
        });

        const isCredit = direction === "CREDIT";

        return ledgerModel.createLedgerEntry({
            fromAccountId: isCredit
                ? platformAccount.accountId
                : ownerAccount.accountId,

            toAccountId: isCredit
                ? ownerAccount.accountId
                : platformAccount.accountId,

            amountVND,
            amountUSD,
            entryType,
            referenceType: "ADJUSTMENT",
            description,
            requestId,
            createdBy,
            allowNegative: false
        });
    },

    // =================================================
    // 6. THỐNG KÊ TỔNG QUAN TÀI CHÍNH
    // =================================================

    getLedgerSummary: async ({
        ownerType,
        ownerId,
        fromDate = null,
        toDate = null
    }) => {
        const account = await ledgerModel.getAccountByOwner(
            ownerType,
            ownerId
        );

        if (!account) {
            return {
                accountId: null,
                balance: 0,
                balanceUSD: 0,
                totalIncome: 0,
                totalExpense: 0,
                totalIncomeUSD: 0,
                totalExpenseUSD: 0
            };
        }

        const conditions = [
            "entryStatus = ?",
            "(toAccountId = ? OR fromAccountId = ?)"
        ];

        const params = [
            ENTRY_STATUS.COMPLETED,
            account.accountId,
            account.accountId
        ];

        if (fromDate) {
            conditions.push("createdAt >= ?");
            params.push(fromDate);
        }

        if (toDate) {
            conditions.push("createdAt < DATE_ADD(?, INTERVAL 1 DAY)");
            params.push(toDate);
        }

        const [rows] = await pool.execute(
            `SELECT
                COALESCE(SUM(
                    CASE WHEN toAccountId = ?
                    THEN amountVND ELSE 0 END
                ), 0) AS totalIncome,

                COALESCE(SUM(
                    CASE WHEN fromAccountId = ?
                    THEN amountVND ELSE 0 END
                ), 0) AS totalExpense,

                COALESCE(SUM(
                    CASE WHEN toAccountId = ?
                    THEN amountUSD ELSE 0 END
                ), 0) AS totalIncomeUSD,

                COALESCE(SUM(
                    CASE WHEN fromAccountId = ?
                    THEN amountUSD ELSE 0 END
                ), 0) AS totalExpenseUSD

             FROM ledgerentries
             WHERE ${conditions.join(" AND ")}`,
            [
                account.accountId,
                account.accountId,
                account.accountId,
                account.accountId,
                ...params
            ]
        );

        return {
            accountId: account.accountId,
            balance: Number(account.balance || 0),
            balanceUSD: Number(account.balanceUSD || 0),
            totalIncome: Number(rows[0].totalIncome || 0),
            totalExpense: Number(rows[0].totalExpense || 0),
            totalIncomeUSD: Number(rows[0].totalIncomeUSD || 0),
            totalExpenseUSD: Number(rows[0].totalExpenseUSD || 0)
        };
    },

    // =================================================
    // 7. LẤY LỊCH SỬ GIAO DỊCH
    // =================================================

    getLedgerEntries: async ({
        ownerType,
        ownerId,
        page = 1,
        limit = 10,
        entryType = null,
        fromDate = null,
        toDate = null
    }) => {
        ownerType = normalizeOwnerType(ownerType);
        ownerId = validateOwnerId(ownerId);

        page = Math.max(1, Number.parseInt(page, 10) || 1);
        limit = Math.min(
            100,
            Math.max(1, Number.parseInt(limit, 10) || 10)
        );

        const offset = (page - 1) * limit;

        const account = await ledgerModel.getAccountByOwner(
            ownerType,
            ownerId
        );

        if (!account) {
            return {
                entries: [],
                pagination: {
                    page,
                    limit,
                    total: 0,
                    totalPages: 0
                }
            };
        }

        const conditions = [
            "(le.fromAccountId = ? OR le.toAccountId = ?)"
        ];

        const params = [
            account.accountId,
            account.accountId
        ];

        if (entryType) {
            conditions.push("le.entryType = ?");
            params.push(entryType);
        }

        if (fromDate) {
            conditions.push("le.createdAt >= ?");
            params.push(fromDate);
        }

        if (toDate) {
            conditions.push("le.createdAt < DATE_ADD(?, INTERVAL 1 DAY)");
            params.push(toDate);
        }

        const whereSql = conditions.join(" AND ");

        const [countRows] = await pool.execute(
            `SELECT COUNT(*) AS total
             FROM ledgerentries le
             WHERE ${whereSql}`,
            params
        );

        const [entries] = await pool.execute(
            `SELECT
                le.*,
                fa.accountName AS fromAccountName,
                fa.ownerType AS fromOwnerType,
                fa.ownerId AS fromOwnerId,
                ta.accountName AS toAccountName,
                ta.ownerType AS toOwnerType,
                ta.ownerId AS toOwnerId,
                CASE
                    WHEN le.toAccountId = ? THEN 'IN'
                    ELSE 'OUT'
                END AS direction
             FROM ledgerentries le
             LEFT JOIN ledgeraccounts fa
                ON fa.accountId = le.fromAccountId
             LEFT JOIN ledgeraccounts ta
                ON ta.accountId = le.toAccountId
             WHERE ${whereSql}
             ORDER BY le.createdAt DESC, le.entryId DESC
             LIMIT ${limit} OFFSET ${offset}`,
            [account.accountId, ...params]
        );

        const total = Number(countRows[0].total || 0);

        return {
            entries,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        };
    },

    // =================================================
    // 8. LẤY CHI TIẾT GIAO DỊCH
    // =================================================

    getLedgerEntryById: async (entryId) => {
        const [rows] = await pool.execute(
            `SELECT
                le.*,
                fa.accountName AS fromAccountName,
                fa.ownerType AS fromOwnerType,
                fa.ownerId AS fromOwnerId,
                ta.accountName AS toAccountName,
                ta.ownerType AS toOwnerType,
                ta.ownerId AS toOwnerId
             FROM ledgerentries le
             LEFT JOIN ledgeraccounts fa
                ON fa.accountId = le.fromAccountId
             LEFT JOIN ledgeraccounts ta
                ON ta.accountId = le.toAccountId
             WHERE le.entryId = ?
             LIMIT 1`,
            [entryId]
        );

        return rows[0] || null;
    },

    // =================================================
    // 9. KIỂM TRA REQUEST ID
    // =================================================

    getLedgerEntryByRequestId: async (requestId, executor = pool) => {
        const [rows] = await executor.execute(
            `SELECT *
             FROM ledgerentries
             WHERE requestId = ?
             LIMIT 1`,
            [requestId]
        );

        return rows[0] || null;
    },

    // =================================================
    // 10. ĐỐI SOÁT SỐ DƯ VỚI LỊCH SỬ GIAO DỊCH
    // =================================================

    reconcileAccountBalance: async ({
        ownerType,
        ownerId
    }) => {
        const account = await ledgerModel.getAccountByOwner(
            ownerType,
            ownerId
        );

        if (!account) {
            throw new Error("Không tìm thấy tài khoản sổ cái");
        }

        const [rows] = await pool.execute(
            `SELECT
                COALESCE(SUM(
                    CASE
                        WHEN toAccountId = ? THEN amountVND
                        WHEN fromAccountId = ? THEN -amountVND
                        ELSE 0
                    END
                ), 0) AS calculatedBalance,

                COALESCE(SUM(
                    CASE
                        WHEN toAccountId = ? THEN amountUSD
                        WHEN fromAccountId = ? THEN -amountUSD
                        ELSE 0
                    END
                ), 0) AS calculatedBalanceUSD

             FROM ledgerentries
             WHERE entryStatus = ?
               AND (fromAccountId = ? OR toAccountId = ?)`,
            [
                account.accountId,
                account.accountId,
                account.accountId,
                account.accountId,
                ENTRY_STATUS.COMPLETED,
                account.accountId,
                account.accountId
            ]
        );

        return {
            accountId: account.accountId,
            storedBalance: Number(account.balance || 0),
            calculatedBalance: Number(rows[0].calculatedBalance || 0),
            storedBalanceUSD: Number(account.balanceUSD || 0),
            calculatedBalanceUSD: Number(rows[0].calculatedBalanceUSD || 0),
            isMatched:
                Number(account.balance || 0) ===
                    Number(rows[0].calculatedBalance || 0) &&
                Number(account.balanceUSD || 0) ===
                    Number(rows[0].calculatedBalanceUSD || 0)
        };
    }
};

module.exports = ledgerModel;
