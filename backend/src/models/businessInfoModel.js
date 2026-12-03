
const { pool } = require("../configs/database");

const BusinessInfo = {
    // =========================================
    // 1. KIỂM TRA QUYỀN SỞ HỮU
    // =========================================
    checkOwner: async (businessId, userId) => {
        const [rows] = await pool.execute(
            `
            SELECT businessId
            FROM businesses
            WHERE businessId = ? AND userId = ?
            LIMIT 1
            `,
            [businessId, userId]
        );

        return rows.length > 0;
    },

    // =========================================
    // 2. THÔNG TIN CƠ BẢN
    // =========================================
    getBusinessInfo: async (businessId) => {
        const [rows] = await pool.execute(
            `
            SELECT
                businessId,
                userId,
                businessName,
                phone,
                email,
                introduce,
                imageBusiness
            FROM businesses
            WHERE businessId = ?
            LIMIT 1
            `,
            [businessId]
        );

        return rows[0] || null;
    },

    updateBasicInfo: async (businessId, data) => {
        const [result] = await pool.execute(
            `
            UPDATE businesses
            SET
                businessName = ?,
                phone = ?,
                email = ?,
                introduce = ?,
                updatedAt = CURRENT_TIMESTAMP
            WHERE businessId = ?
            `,
            [
                data.businessName,
                data.phone,
                data.email,
                data.introduce,
                businessId
            ]
        );

        return result.affectedRows > 0;
    },

    updateBusinessAvatar: async (businessId, imageUrl) => {
        const [result] = await pool.execute(
            `
            UPDATE businesses
            SET
                imageBusiness = ?,
                updatedAt = CURRENT_TIMESTAMP
            WHERE businessId = ?
            `,
            [imageUrl, businessId]
        );

        return result.affectedRows > 0;
    },

    // =========================================
    // 3. QUẢN LÝ ẢNH VỀ QUÁN
    // =========================================
    getImages: async (businessId) => {
        const [rows] = await pool.execute(
            `
            SELECT
                imageId,
                businessId,
                imageUrl,
                publicId,
                imageType,
                sortOrder,
                createdAt
            FROM businessimages
            WHERE businessId = ?
            ORDER BY sortOrder ASC, imageId ASC
            `,
            [businessId]
        );

        return rows;
    },

    addImage: async (businessId, image) => {
        const [result] = await pool.execute(
            `
            INSERT INTO businessimages
            (
                businessId,
                imageUrl,
                publicId,
                imageType,
                sortOrder
            )
            VALUES (?, ?, ?, ?, ?)
            `,
            [
                businessId,
                image.imageUrl,
                image.publicId,
                image.imageType || "gallery",
                image.sortOrder ?? 0
            ]
        );

        return result.insertId;
    },

    deleteImage: async (businessId, imageId) => {
        const [result] = await pool.execute(
            `
            DELETE FROM businessimages
            WHERE businessId = ?
                AND imageId = ?
            `,
            [businessId, imageId]
        );

        return result.affectedRows > 0;
    },

    // =========================================
    // 4. GIỜ HOẠT ĐỘNG
    // =========================================
    getBusinessHours: async (businessId) => {
        const [rows] = await pool.execute(
            `
            SELECT
                hourId,
                businessId,
                dayOfWeek,
                shift,
                openTime,
                closeTime,
                isClosed
            FROM businesshours
            WHERE businessId = ?
            ORDER BY
                dayOfWeek ASC,
                FIELD(shift, 'morning', 'afternoon')
            `,
            [businessId]
        );

        return rows;
    },

    updateBusinessHours: async (businessId, hours) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            for (const hour of hours) {
                await connection.execute(
                    `
                    INSERT INTO businesshours
                    (
                        businessId,
                        dayOfWeek,
                        shift,
                        openTime,
                        closeTime,
                        isClosed
                    )
                    VALUES (?, ?, ?, ?, ?, ?)
                    ON DUPLICATE KEY UPDATE
                        openTime = VALUES(openTime),
                        closeTime = VALUES(closeTime),
                        isClosed = VALUES(isClosed),
                        updatedAt = CURRENT_TIMESTAMP
                    `,
                    [
                        businessId,
                        hour.dayOfWeek,
                        hour.shift,
                        Number(hour.isClosed) === 1
                            ? null
                            : hour.openTime,
                        Number(hour.isClosed) === 1
                            ? null
                            : hour.closeTime,
                        Number(hour.isClosed) === 1 ? 1 : 0
                    ]
                );
            }

            await connection.commit();

            return true;
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },

    // =========================================
    // 5. LẤY DỊCH VỤ, TIỀN CỌC VÀ TÀI NGUYÊN
    // =========================================
    getServices: async (businessId) => {
        const [rows] = await pool.execute(
            `
            SELECT
                s.serviceId,
                s.businessId,
                s.serviceName,
                s.description,
                s.billingType,
                s.requiresResource,
                s.supportsPeople,
                s.supportsDuration,
                s.status,

                bd.depositId,
                bd.depositUnit,
                bd.depositValue,

                r.resourceId,
                r.resourceName,
                r.resourceType,
                r.capacity,
                r.areaName,
                r.description AS resourceDescription,
                r.status AS resourceStatus

            FROM bookingservice s

            LEFT JOIN bookingdeposit bd
                ON s.serviceId = bd.serviceId

            LEFT JOIN serviceresource r
                ON s.serviceId = r.serviceId

            WHERE s.businessId = ?

            ORDER BY
                s.serviceId DESC,
                r.resourceId ASC
            `,
            [businessId]
        );

        const serviceMap = new Map();

        for (const row of rows) {
            if (!serviceMap.has(row.serviceId)) {
                serviceMap.set(row.serviceId, {
                    serviceId: row.serviceId,
                    businessId: row.businessId,
                    serviceName: row.serviceName,
                    description: row.description,
                    billingType: row.billingType,
                    requiresResource: row.requiresResource,
                    supportsPeople: row.supportsPeople,
                    supportsDuration: row.supportsDuration,
                    status: row.status,

                    deposit: {
                        depositId: row.depositId,
                        depositUnit: row.depositUnit || "FIXED",
                        depositValue: Number(row.depositValue || 0)
                    },

                    resources: []
                });
            }

            if (row.resourceId !== null) {
                serviceMap.get(row.serviceId).resources.push({
                    resourceId: row.resourceId,
                    resourceName: row.resourceName,
                    resourceType: row.resourceType,
                    capacity: row.capacity,
                    areaName: row.areaName,
                    description: row.resourceDescription,
                    status: row.resourceStatus
                });
            }
        }

        return Array.from(serviceMap.values());
    },

    // =========================================
    // 6. THÊM DỊCH VỤ VÀ CẤU HÌNH TIỀN CỌC
    // =========================================
    createService: async (businessId, data) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const depositUnit = data.depositUnit || "FIXED";
            const depositValue = Number(data.depositValue ?? 0);

            const validDepositUnits = [
                "FIXED",
                "PERSON",
                "HOUR",
                "RESOURCE"
            ];

            if (!validDepositUnits.includes(depositUnit)) {
                throw new Error("Đơn vị tính tiền cọc không hợp lệ");
            }

            if (
                !Number.isFinite(depositValue) ||
                depositValue < 0
            ) {
                throw new Error("Số tiền cọc không hợp lệ");
            }

            // Thêm dịch vụ
            const [result] = await connection.execute(
                `
                INSERT INTO bookingservice
                (
                    businessId,
                    serviceName,
                    description,
                    billingType,
                    requiresResource,
                    supportsPeople,
                    supportsDuration
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
                `,
                [
                    businessId,
                    data.serviceName,
                    data.description || null,
                    data.billingType,
                    data.requiresResource ? 1 : 0,
                    data.supportsPeople ? 1 : 0,
                    data.supportsDuration ? 1 : 0
                ]
            );

            const serviceId = result.insertId;

            // Tạo cấu hình tiền cọc cho dịch vụ
            await connection.execute(
                `
                INSERT INTO bookingdeposit
                (
                    serviceId,
                    depositUnit,
                    depositValue
                )
                VALUES (?, ?, ?)
                `,
                [
                    serviceId,
                    depositUnit,
                    depositValue
                ]
            );

            await connection.commit();

            return serviceId;
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },

    // =========================================
    // 7. CẬP NHẬT DỊCH VỤ VÀ TIỀN CỌC
    // =========================================
    updateService: async (businessId, serviceId, data) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            // Kiểm tra dịch vụ thuộc quán
            const [services] = await connection.execute(
                `
                SELECT serviceId
                FROM bookingservice
                WHERE serviceId = ?
                    AND businessId = ?
                LIMIT 1
                `,
                [serviceId, businessId]
            );

            if (services.length === 0) {
                throw new Error("Không tìm thấy dịch vụ của quán");
            }

            // Cập nhật thông tin dịch vụ
            await connection.execute(
                `
                UPDATE bookingservice
                SET
                    serviceName = ?,
                    description = ?,
                    billingType = ?,
                    requiresResource = ?,
                    supportsPeople = ?,
                    supportsDuration = ?,
                    updatedAt = CURRENT_TIMESTAMP
                WHERE serviceId = ?
                    AND businessId = ?
                `,
                [
                    data.serviceName,
                    data.description || null,
                    data.billingType,
                    data.requiresResource ? 1 : 0,
                    data.supportsPeople ? 1 : 0,
                    data.supportsDuration ? 1 : 0,
                    serviceId,
                    businessId
                ]
            );

            // Cập nhật cấu hình tiền cọc nếu được gửi lên
            if (
                data.depositUnit !== undefined ||
                data.depositValue !== undefined
            ) {
                const [deposits] = await connection.execute(
                    `
                    SELECT depositUnit, depositValue
                    FROM bookingdeposit
                    WHERE serviceId = ?
                    LIMIT 1
                    `,
                    [serviceId]
                );

                const depositUnit =
                    data.depositUnit ??
                    deposits[0]?.depositUnit ??
                    "FIXED";

                const depositValue = Number(
                    data.depositValue ??
                    deposits[0]?.depositValue ??
                    0
                );

                const validDepositUnits = [
                    "FIXED",
                    "PERSON",
                    "HOUR",
                    "RESOURCE"
                ];

                if (!validDepositUnits.includes(depositUnit)) {
                    throw new Error(
                        "Đơn vị tính tiền cọc không hợp lệ"
                    );
                }

                if (
                    !Number.isFinite(depositValue) ||
                    depositValue < 0
                ) {
                    throw new Error("Số tiền cọc không hợp lệ");
                }

                // Thêm mới hoặc cập nhật cấu hình
                await connection.execute(
                    `
                    INSERT INTO bookingdeposit
                    (
                        serviceId,
                        depositUnit,
                        depositValue
                    )
                    VALUES (?, ?, ?)
                    ON DUPLICATE KEY UPDATE
                        depositUnit = VALUES(depositUnit),
                        depositValue = VALUES(depositValue),
                        updatedAt = CURRENT_TIMESTAMP
                    `,
                    [
                        serviceId,
                        depositUnit,
                        depositValue
                    ]
                );
            }

            await connection.commit();

            return true;
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },

    // =========================================
    // 8. XÓA DỊCH VỤ
    // =========================================
    deleteService: async (businessId, serviceId) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            // Xóa tài nguyên thuộc dịch vụ
            await connection.execute(
                `
                DELETE r
                FROM serviceresource r
                INNER JOIN bookingservice s
                    ON r.serviceId = s.serviceId
                WHERE s.serviceId = ?
                    AND s.businessId = ?
                `,
                [serviceId, businessId]
            );

            // Xóa dịch vụ
            // bookingdeposit tự xóa nhờ ON DELETE CASCADE
            const [result] = await connection.execute(
                `
                DELETE FROM bookingservice
                WHERE serviceId = ?
                    AND businessId = ?
                `,
                [serviceId, businessId]
            );

            if (result.affectedRows === 0) {
                await connection.rollback();
                return false;
            }

            await connection.commit();

            return true;
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    },

    // =========================================
    // 9. THÊM TÀI NGUYÊN
    // =========================================
    createResource: async (businessId, serviceId, data) => {
        const [result] = await pool.execute(
            `
            INSERT INTO serviceresource
            (
                serviceId,
                resourceName,
                resourceType,
                capacity,
                areaName,
                description
            )
            SELECT
                serviceId,
                ?,
                ?,
                ?,
                ?,
                ?
            FROM bookingservice
            WHERE serviceId = ?
                AND businessId = ?
            `,
            [
                data.resourceName,
                data.resourceType,
                data.capacity ?? null,
                data.areaName || null,
                data.description || null,
                serviceId,
                businessId
            ]
        );

        return result.affectedRows > 0
            ? result.insertId
            : null;
    },

    // =========================================
    // 10. CẬP NHẬT TÀI NGUYÊN
    // =========================================
    updateResource: async (
        businessId,
        serviceId,
        resourceId,
        data
    ) => {
        const [result] = await pool.execute(
            `
            UPDATE serviceresource r
            INNER JOIN bookingservice s
                ON r.serviceId = s.serviceId
            SET
                r.resourceName = ?,
                r.resourceType = ?,
                r.capacity = ?,
                r.areaName = ?,
                r.description = ?
            WHERE r.resourceId = ?
                AND r.serviceId = ?
                AND s.businessId = ?
            `,
            [
                data.resourceName,
                data.resourceType,
                data.capacity ?? null,
                data.areaName || null,
                data.description || null,
                resourceId,
                serviceId,
                businessId
            ]
        );

        return result.affectedRows > 0;
    },

    // =========================================
    // 11. XÓA TÀI NGUYÊN
    // =========================================
    deleteResource: async (
        businessId,
        serviceId,
        resourceId
    ) => {
        const [result] = await pool.execute(
            `
            DELETE r
            FROM serviceresource r
            INNER JOIN bookingservice s
                ON r.serviceId = s.serviceId
            WHERE r.resourceId = ?
                AND r.serviceId = ?
                AND s.businessId = ?
            `,
            [
                resourceId,
                serviceId,
                businessId
            ]
        );

        return result.affectedRows > 0;
    }
};

module.exports = BusinessInfo;
