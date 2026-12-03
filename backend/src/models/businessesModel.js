
const { pool } = require("../configs/database");

// =====================================================
// 1. HÀM LẤY THÔNG TIN LIÊN QUAN CỦA QUÁN
// =====================================================

const getBusinessInfo = async (business) => {
    if (!business) return null;

    const businessId = business.businessId;

    const [businessTypes] = await pool.execute(
        `
        SELECT
            bt.businessTypeId,
            bt.businessTypeName
        FROM businesstypemappings btm
        JOIN businesstypes bt
            ON bt.businessTypeId = btm.businessTypeId
        WHERE btm.businessId = ?
        `,
        [businessId]
    );

    const [images] = await pool.execute(
        `
        SELECT *
        FROM businessimages
        WHERE businessId = ?
          AND imageType = 'gallery'
        ORDER BY sortOrder ASC, imageId ASC
        `,
        [businessId]
    );

    return {
        ...business,

        // THÔNG TIN ĐÁNH GIÁ
        rating: Number(business.rating) || 0,
        reviewCount: Number(business.reviewCount) || 0,

        businessTypes,
        images
    };
};


// =====================================================
// 2. HÀM XỬ LÝ DANH SÁCH LOẠI HÌNH KINH DOANH
// =====================================================

const getBusinessTypeIds = async (
    connection,
    selectedIds,
    newTypeName
) => {
    let typeIds = [...new Set(
        (selectedIds || []).map(Number)
    )];

    // Nếu người dùng nhập loại hình mới
    if (newTypeName && newTypeName.trim() !== "") {
        const name = newTypeName.trim();

        const [rows] = await connection.execute(
            `
            SELECT businessTypeId
            FROM businesstypes
            WHERE LOWER(TRIM(businessTypeName)) = LOWER(TRIM(?))
            LIMIT 1
            `,
            [name]
        );

        let newTypeId;

        if (rows.length > 0) {
            newTypeId = rows[0].businessTypeId;
        } else {
            const [result] = await connection.execute(
                `
                INSERT INTO businesstypes (
                    businessTypeName,
                    createdAt,
                    updatedAt
                )
                VALUES (?, NOW(), NOW())
                `,
                [name]
            );

            newTypeId = result.insertId;
        }

        typeIds.push(Number(newTypeId));
    }

    typeIds = [...new Set(typeIds)];

    if (typeIds.length === 0) {
        throw new Error(
            "Vui lòng chọn ít nhất một loại hình kinh doanh"
        );
    }

    const placeholders = typeIds.map(() => "?").join(",");

    const [typeRows] = await connection.execute(
        `
        SELECT businessTypeId
        FROM businesstypes
        WHERE businessTypeId IN (${placeholders})
        `,
        typeIds
    );

    if (typeRows.length !== typeIds.length) {
        throw new Error(
            "Có loại hình kinh doanh không tồn tại"
        );
    }

    return typeIds;
};


// =====================================================
// BUSINESS MODEL
// =====================================================

const businessModel = {

    // =================================================
    // 1. TẠO HỒ SƠ QUÁN
    // =================================================

    createProfile: async (data) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const businessTypeIds = await getBusinessTypeIds(
                connection,
                data.businessTypeIds,
                data.newBusinessTypeName
            );

            const images = data.images || [];

            const [businessResult] = await connection.execute(
                `
                INSERT INTO businesses (
                    userId,
                    businessName,
                    imageBusiness,
                    businessLicenseImage,
                    address,
                    addressLink,
                    phone,
                    email,
                    citizenId,
                    imageCitizenBefore,
                    imageCitizenAfter,
                    introduce,
                    latitude,
                    longitude,
                    openStatus,
                    status
                )
                VALUES (
                    ?, ?, ?, ?, ?, ?, ?, ?,
                    ?, ?, ?, ?, ?, ?, ?, 'pending'
                )
                `,
                [
                    data.userId,
                    data.businessName,
                    data.imageBusiness,
                    data.businessLicenseImage,
                    data.address,
                    data.addressLink,
                    data.phone,
                    data.email,
                    data.citizenId,
                    data.imageCitizenBefore,
                    data.imageCitizenAfter,
                    data.introduce,
                    data.latitude ?? null,
                    data.longitude ?? null,
                    data.openStatus ?? null
                ]
            );

            const businessId = businessResult.insertId;

            const typeValues = businessTypeIds.map(typeId => [
                businessId,
                typeId
            ]);

            await connection.query(
                `
                INSERT INTO businesstypemappings (
                    businessId,
                    businessTypeId
                )
                VALUES ?
                `,
                [typeValues]
            );

            if (images.length > 0) {
                const imageValues = images.map((image, index) => [
                    businessId,
                    image.imageUrl,
                    image.publicId,
                    "gallery",
                    0,
                    image.sortOrder ?? index
                ]);

                await connection.query(
                    `
                    INSERT INTO businessimages (
                        businessId,
                        imageUrl,
                        publicId,
                        imageType,
                        isPrimary,
                        sortOrder
                    )
                    VALUES ?
                    `,
                    [imageValues]
                );
            }

            await connection.commit();

            return businessId;

        } catch (error) {
            await connection.rollback();
            throw error;

        } finally {
            connection.release();
        }
    },


    // =================================================
    // 2. LẤY DANH SÁCH QUÁN THEO TÀI KHOẢN CHỦ QUÁN
    // =================================================

    getByUserId: async (userId) => {
        const [rows] = await pool.execute(
            `
            SELECT *
            FROM businesses
            WHERE userId = ?
            ORDER BY businessId DESC
            `,
            [userId]
        );

        const businesses = [];

        for (const business of rows) {
            businesses.push(
                await getBusinessInfo(business)
            );
        }

        return businesses;
    },


    // =================================================
    // 3. LẤY HỒ SƠ THEO CCCD
    // =================================================

    getByCitizenId: async (citizenId) => {
        const [rows] = await pool.execute(
            `
            SELECT *
            FROM businesses
            WHERE citizenId = ?
            LIMIT 1
            `,
            [citizenId]
        );

        if (!rows[0]) return null;

        return getBusinessInfo(rows[0]);
    },


    // =================================================
    // 4. KIỂM TRA QUÁN ĐÃ TỒN TẠI
    // =================================================

    checkBusinessExists: async (businessName, address) => {
        const [rows] = await pool.execute(
            `
            SELECT
                businessId,
                businessName,
                address,
                userId,
                status,
                rating,
                reviewCount
            FROM businesses
            WHERE LOWER(TRIM(businessName)) = LOWER(TRIM(?))
              AND LOWER(TRIM(address)) = LOWER(TRIM(?))
            LIMIT 1
            `,
            [businessName, address]
        );

        return rows[0] || null;
    },


    // =================================================
    // 5. LẤY TẤT CẢ LOẠI HÌNH KINH DOANH
    // =================================================

    getAllBusinessTypes: async () => {
        const [rows] = await pool.execute(
            `
            SELECT
                businessTypeId,
                businessTypeName
            FROM businesstypes
            ORDER BY businessTypeId ASC
            `
        );

        return rows;
    },


    // =================================================
    // 6. THÊM LOẠI HÌNH KINH DOANH
    // =================================================

    createBusinessType: async (
        businessTypeName,
        description = null
    ) => {
        const name = String(businessTypeName).trim();

        if (!name) {
            throw new Error(
                "Tên loại hình kinh doanh không được để trống"
            );
        }

        const [rows] = await pool.execute(
            `
            SELECT businessTypeId
            FROM businesstypes
            WHERE LOWER(TRIM(businessTypeName)) = LOWER(TRIM(?))
            LIMIT 1
            `,
            [name]
        );

        if (rows.length > 0) {
            const error = new Error(
                "Loại hình kinh doanh này đã tồn tại"
            );
            error.code = "BUSINESS_TYPE_EXISTS";
            throw error;
        }

        const [result] = await pool.execute(
            `
            INSERT INTO businesstypes (
                businessTypeName,
                description,
                status,
                createdAt,
                updatedAt
            )
            VALUES (?, ?, 'active', NOW(), NOW())
            `,
            [name, description?.trim() || null]
        );

        return {
            businessTypeId: result.insertId,
            businessTypeName: name,
            description: description?.trim() || null,
            status: "active"
        };
    },


    // =================================================
    // 7. LẤY LOẠI HÌNH KINH DOANH CỦA MỘT QUÁN
    // =================================================

    getBusinessTypes: async (businessId) => {
        const [rows] = await pool.execute(
            `
            SELECT
                bt.businessTypeId,
                bt.businessTypeName
            FROM businesstypemappings btm
            JOIN businesstypes bt
                ON bt.businessTypeId = btm.businessTypeId
            WHERE btm.businessId = ?
            ORDER BY bt.businessTypeId ASC
            `,
            [businessId]
        );

        return rows;
    },


    // =================================================
    // 8. LẤY TÀI KHOẢN NGÂN HÀNG CỦA QUÁN
    // =================================================


    // =================================================
    // 9. LẤY ẢNH THƯ VIỆN CỦA QUÁN
    // =================================================

    getBusinessImages: async (businessId) => {
        const [rows] = await pool.execute(
            `
            SELECT *
            FROM businessimages
            WHERE businessId = ?
              AND imageType = 'gallery'
            ORDER BY sortOrder ASC, imageId ASC
            `,
            [businessId]
        );

        return rows;
    },


    // =================================================
    // 10. LẤY CHI TIẾT HỒ SƠ ĐỂ ADMIN XÉT DUYỆT
    // =================================================

    getByIdForReview: async (businessId) => {
        const [rows] = await pool.execute(
            `
            SELECT
                b.*,
                u.fullname,
                u.email AS accountEmail
            FROM businesses b
            JOIN users u
                ON u.userId = b.userId
            WHERE b.businessId = ?
            LIMIT 1
            `,
            [businessId]
        );

        if (rows.length === 0) {
            return null;
        }

        return getBusinessInfo(rows[0]);
    },


    // =================================================
    // 11. LẤY CHI TIẾT HỒ SƠ ĐỂ CHỦ QUÁN CHỈNH SỬA
    // =================================================

    getByIdForOwner: async (businessId, userId) => {
        const [rows] = await pool.execute(
            `
            SELECT *
            FROM businesses
            WHERE businessId = ?
              AND userId = ?
            LIMIT 1
            `,
            [businessId, userId]
        );

        if (rows.length === 0) {
            return null;
        }

        return getBusinessInfo(rows[0]);
    },


    // =================================================
    // 12. CẬP NHẬT HỒ SƠ QUÁN
    // =================================================

    updateProfile: async (businessId, userId, data) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            const [businessRows] = await connection.execute(
                `
                SELECT *
                FROM businesses
                WHERE businessId = ?
                  AND userId = ?
                LIMIT 1
                FOR UPDATE
                `,
                [businessId, userId]
            );

            if (businessRows.length === 0) {
                const error = new Error(
                    "Không tìm thấy hồ sơ hoặc bạn không có quyền chỉnh sửa"
                );
                error.code = "BUSINESS_NOT_FOUND";
                throw error;
            }

            const oldBusiness = businessRows[0];

            const imageBusiness =
                data.imageBusiness || oldBusiness.imageBusiness;

            const businessLicenseImage =
                data.businessLicenseImage || oldBusiness.businessLicenseImage;

            const imageCitizenBefore =
                data.imageCitizenBefore || oldBusiness.imageCitizenBefore;

            const imageCitizenAfter =
                data.imageCitizenAfter || oldBusiness.imageCitizenAfter;

            const businessTypeIds = await getBusinessTypeIds(
                connection,
                data.businessTypeIds,
                data.newBusinessTypeName
            );

            const [updateResult] = await connection.execute(
                `
                UPDATE businesses
                SET
                    businessName = ?,
                    imageBusiness = ?,
                    businessLicenseImage = ?,
                    address = ?,
                    addressLink = ?,
                    phone = ?,
                    email = ?,
                    citizenId = ?,
                    imageCitizenBefore = ?,
                    imageCitizenAfter = ?,
                    introduce = ?,
                    latitude = ?,
                    longitude = ?,
                    openStatus = ?,
                    status = 'pending',
                    rejectionReason = NULL,
                    approvedAt = NULL,
                    updatedAt = NOW()
                WHERE businessId = ?
                  AND userId = ?
                `,
                [
                    data.businessName,
                    imageBusiness,
                    businessLicenseImage,
                    data.address,
                    data.addressLink,
                    data.phone,
                    data.email,
                    data.citizenId,
                    imageCitizenBefore,
                    imageCitizenAfter,
                    data.introduce,
                    data.latitude ?? null,
                    data.longitude ?? null,
                    data.openStatus ?? null,
                    businessId,
                    userId
                ]
            );

            if (updateResult.affectedRows !== 1) {
                throw new Error(
                    "Không thể cập nhật hồ sơ quán"
                );
            }

            // Xóa loại hình kinh doanh cũ
            await connection.execute(
                `
                DELETE FROM businesstypemappings
                WHERE businessId = ?
                `,
                [businessId]
            );

            // Thêm loại hình kinh doanh mới
            const typeValues = businessTypeIds.map(typeId => [
                businessId,
                typeId
            ]);

            await connection.query(
                `
                INSERT INTO businesstypemappings (
                    businessId,
                    businessTypeId
                )
                VALUES ?
                `,
                [typeValues]
            );

            // Cập nhật ảnh thư viện
            await connection.execute(
                `
                DELETE FROM businessimages
                WHERE businessId = ?
                  AND imageType = 'gallery'
                `,
                [businessId]
            );

            const images = data.images || [];

            if (images.length > 0) {
                const imageValues = images.map((image, index) => [
                    businessId,
                    image.imageUrl,
                    image.publicId,
                    "gallery",
                    0,
                    image.sortOrder ?? index
                ]);

                await connection.query(
                    `
                    INSERT INTO businessimages (
                        businessId,
                        imageUrl,
                        publicId,
                        imageType,
                        isPrimary,
                        sortOrder
                    )
                    VALUES ?
                    `,
                    [imageValues]
                );
            }

            await connection.commit();

            return {
                success: true,
                businessId,
                status: "pending",
                message:
                    "Cập nhật hồ sơ thành công. Hồ sơ đang chờ xét duyệt."
            };

        } catch (error) {
            await connection.rollback();
            throw error;

        } finally {
            connection.release();
        }
    },


    // =================================================
    // 13. LẤY DANH SÁCH HỒ SƠ CHỜ DUYỆT
    // =================================================

    getPending: async () => {
        const [rows] = await pool.execute(
            `
            SELECT
                b.*,
                u.fullname,
                u.email AS accountEmail
            FROM businesses b
            JOIN users u
                ON u.userId = b.userId
            WHERE b.status = 'pending'
            ORDER BY b.createdAt ASC
            `
        );

        const businesses = [];

        for (const business of rows) {
            businesses.push(
                await getBusinessInfo(business)
            );
        }

        return businesses;
    },


    // =================================================
    // 14. LẤY DANH SÁCH QUÁN ĐÃ ĐƯỢC DUYỆT
    // CÓ RATING VÀ REVIEW COUNT
    // =================================================

    getAllBusiness: async () => {
        const [rows] = await pool.execute(
            `
            SELECT
                businessId,
                businessName,
                imageBusiness,
                address,
                addressLink,
                phone,
                email,
                introduce,
                latitude,
                longitude,
                openStatus,
                status,
                rating,
                reviewCount,
                createdAt,
                approvedAt
            FROM businesses
            WHERE status = 'approved'
            ORDER BY businessId DESC
            `
        );

        const businesses = [];

        for (const business of rows) {
            businesses.push(
                await getBusinessInfo(business)
            );
        }

        return businesses;
    },


    // =================================================
    // 15. ADMIN DUYỆT HOẶC TỪ CHỐI HỒ SƠ
    // =================================================

    review: async ({
        businessId,
        adminId,
        status,
        rejectionReason = null
    }) => {
        const connection = await pool.getConnection();

        try {
            await connection.beginTransaction();

            if (
                status !== "approved" &&
                status !== "rejected"
            ) {
                const error = new Error(
                    "Trạng thái xét duyệt không hợp lệ"
                );
                error.code = "INVALID_STATUS";
                throw error;
            }

            if (
                status === "rejected" &&
                !rejectionReason?.trim()
            ) {
                const error = new Error(
                    "Vui lòng nhập lý do từ chối hồ sơ"
                );
                error.code = "REJECTION_REASON_REQUIRED";
                throw error;
            }

            // Kiểm tra quyền admin
            const [adminRows] = await connection.execute(
                `
                SELECT u.userId
                FROM users u
                JOIN userroles ur
                    ON ur.userId = u.userId
                JOIN roles r
                    ON r.roleId = ur.roleId
                WHERE u.userId = ?
                  AND r.roleName = 'admin'
                LIMIT 1
                `,
                [adminId]
            );

            if (adminRows.length === 0) {
                const error = new Error(
                    "Tài khoản không có quyền admin"
                );
                error.code = "FORBIDDEN";
                throw error;
            }

            const [businessRows] = await connection.execute(
                `
                SELECT businessId, userId, status
                FROM businesses
                WHERE businessId = ?
                LIMIT 1
                FOR UPDATE
                `,
                [businessId]
            );

            if (businessRows.length === 0) {
                const error = new Error(
                    "Không tìm thấy hồ sơ quán"
                );
                error.code = "BUSINESS_NOT_FOUND";
                throw error;
            }

            const business = businessRows[0];

            if (business.status !== "pending") {
                const error = new Error(
                    "Hồ sơ không ở trạng thái chờ duyệt"
                );
                error.code = "BUSINESS_ALREADY_REVIEWED";
                throw error;
            }

            await connection.execute(
                `
                UPDATE businesses
                SET
                    status = ?,
                    rejectionReason = ?,
                    approvedAt = CASE
                        WHEN ? = 'approved' THEN NOW()
                        ELSE NULL
                    END,
                    updatedAt = NOW()
                WHERE businessId = ?
                `,
                [
                    status,
                    status === "rejected"
                        ? rejectionReason.trim()
                        : null,
                    status,
                    businessId
                ]
            );

            // Nếu được duyệt thì thêm role owner
            if (status === "approved") {
                const [roleRows] = await connection.execute(
                    `
                    SELECT roleId
                    FROM roles
                    WHERE roleName = 'owner'
                    LIMIT 1
                    `
                );

                if (roleRows.length === 0) {
                    throw new Error(
                        "Không tìm thấy role owner"
                    );
                }

                const userId = business.userId;
                const roleId = roleRows[0].roleId;

                await connection.execute(
                    `
                    INSERT INTO userroles (userId, roleId)
                    SELECT ?, ?
                    WHERE NOT EXISTS (
                        SELECT 1
                        FROM userroles
                        WHERE userId = ?
                          AND roleId = ?
                    )
                    `,
                    [userId, roleId, userId, roleId]
                );
            }

            await connection.commit();

            return {
                success: true,
                businessId,
                status,
                message: status === "approved"
                    ? "Duyệt hồ sơ quán thành công"
                    : "Từ chối hồ sơ quán thành công"
            };

        } catch (error) {
            await connection.rollback();
            throw error;

        } finally {
            connection.release();
        }
    },


    // =================================================
    // 16. LẤY CHI TIẾT QUÁN ĐÃ ĐƯỢC DUYỆT
    // CÓ RATING VÀ REVIEW COUNT
    // =================================================

    getBusinessDetail: async (businessId) => {
        const [rows] = await pool.execute(
            `
            SELECT
                businessId,
                userId,
                businessName,
                imageBusiness,
                address,
                addressLink,
                phone,
                email,
                introduce,
                latitude,
                longitude,
                openStatus,
                status,
                rating,
                reviewCount,
                createdAt,
                approvedAt
            FROM businesses
            WHERE businessId = ?
              AND status = 'approved'
            LIMIT 1
            `,
            [businessId]
        );

        if (rows.length === 0) {
            return null;
        }

        return getBusinessInfo(rows[0]);
    },


// =================================================
// THỐNG KÊ SỐ LƯỢNG QUÁN THEO LOẠI HÌNH KINH DOANH
// =================================================

getBusinessStatistics: async () => {

    const [totalRows] = await pool.execute(
        `
        SELECT COUNT(*) AS totalBusinesses
        FROM businesses
        WHERE status = 'approved'
        `
    );

    const [typeRows] = await pool.execute(
        `
        SELECT
            bt.businessTypeId,
            bt.businessTypeName,
            COUNT(DISTINCT b.businessId) AS total
        FROM businesstypes bt

        LEFT JOIN businesstypemappings btm
            ON bt.businessTypeId = btm.businessTypeId

        LEFT JOIN businesses b
            ON btm.businessId = b.businessId
            AND b.status = 'approved'

        GROUP BY
            bt.businessTypeId,
            bt.businessTypeName

        ORDER BY bt.businessTypeId ASC
        `
    );

    const businessTypes = typeRows.filter(item => Number(item.total) > 0);

  
    return {
        totalBusinesses: totalRows[0].totalBusinesses,
        businessTypes
    };  
},


};

module.exports = businessModel;
