const Business = require("../models/businessesModel");
const cloudinary = require("../configs/cloudinary");
const { geocodeAddress } = require("../utils/geocoding");
const { Readable } = require("stream");
const { pool } = require("../configs/database");

// =====================================================
// 1. UPLOAD ẢNH LÊN CLOUDINARY
// =====================================================

function uploadImage(file, publicId) {
    return new Promise((resolve, reject) => {
        if (!file) return reject(new Error("Không tìm thấy ảnh"));

        const stream = cloudinary.uploader.upload_stream(
            {
                folder: "businessesprofile",
                public_id: publicId,
                resource_type: "image",
                type: "authenticated",
                overwrite: false
            },
            (error, result) => {
                if (error) return reject(error);
                if (!result) return reject(new Error("Upload ảnh thất bại"));
                resolve(result);
            }
        );

        Readable.from(file.buffer).pipe(stream);
    });
}

// =====================================================
// 2. XÓA ẢNH CLOUDINARY
// =====================================================

async function deleteImages(publicIds) {
    for (const publicId of [...new Set(publicIds.filter(Boolean))]) {
        try {
            await cloudinary.uploader.destroy(publicId, {
                resource_type: "image",
                type: "authenticated"
            });
        } catch (error) {
            console.error("Không thể xóa ảnh:", publicId, error.message);
        }
    }
}

// =====================================================
// 3. ĐỌC DỮ LIỆU JSON
// =====================================================

function parseJSON(value, defaultValue, fieldName) {
    if (value === undefined || value === null || value === "") {
        return defaultValue;
    }

    try {
        const result = typeof value === "string" ? JSON.parse(value) : value;

        if (Array.isArray(defaultValue) && !Array.isArray(result)) {
            throw new Error();
        }

        if (
            defaultValue === null &&
            (!result || typeof result !== "object" || Array.isArray(result))
        ) {
            throw new Error();
        }

        return result;
    } catch {
        const error = new Error(`Dữ liệu ${fieldName} không hợp lệ`);
        error.statusCode = 400;
        throw error;
    }
}

// =====================================================
// 4. LẤY TỌA ĐỘ TỪ ĐỊA CHỈ
// =====================================================

async function getCoordinates(address, latitudeValue, longitudeValue, forceGeocode = false) {
    if (!forceGeocode) {
        const latitude = latitudeValue === "" || latitudeValue == null
            ? null : Number(latitudeValue);

        const longitude = longitudeValue === "" || longitudeValue == null
            ? null : Number(longitudeValue);

        if ((latitude === null) !== (longitude === null)) {
            const error = new Error(
                "Vui lòng nhập đầy đủ kinh độ và vĩ độ hoặc để trống cả hai"
            );
            error.statusCode = 400;
            throw error;
        }

        if (latitude !== null) {
            if (
                !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
                !Number.isFinite(longitude) || longitude < -180 || longitude > 180
            ) {
                const error = new Error("Tọa độ không hợp lệ");
                error.statusCode = 400;
                throw error;
            }

            return { latitude, longitude };
        }
    }

    try {
        const result = await geocodeAddress(address);
        const latitude = Number(result?.latitude);
        const longitude = Number(result?.longitude);

        if (
            Number.isFinite(latitude) && latitude >= -90 && latitude <= 90 &&
            Number.isFinite(longitude) && longitude >= -180 && longitude <= 180
        ) {
            return { latitude, longitude };
        }
    } catch (error) {
        console.error("Lỗi lấy tọa độ:", error.message);
    }

    return {
        latitude: null,
        longitude: null
    };
}

// =====================================================
// 5. BUSINESS CONTROLLER
// =====================================================

const businessController = {

    // =================================================
    // 1. CHỦ QUÁN ĐĂNG KÝ HỒ SƠ
    // =================================================

    register: async (req, res) => {
        const uploadedIds = [];

        try {
            const userId = req.user?.userId;

            if (!userId) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập"
                });
            }

            const body = req.body;

            // 1. Lấy thông tin cơ bản
            const businessName = String(body.businessName || "").trim();
            const address = String(body.address || "").trim();
            const addressLink = String(body.addressLink || "").trim();
            const phone = String(body.phone || "").trim();
            const citizenId = String(body.citizenId || "").trim();
            const introduce = String(body.introduce || "").trim();

            if (
                !businessName || !address || !addressLink ||
                !phone || !citizenId || !introduce
            ) {
                const error = new Error("Vui lòng nhập đầy đủ thông tin hồ sơ");
                error.statusCode = 400;
                throw error;
            }

            // 2. Kiểm tra số điện thoại
            if (!/^[0-9]{10,11}$/.test(phone)) {
                const error = new Error("Số điện thoại phải gồm 10 hoặc 11 chữ số");
                error.statusCode = 400;
                throw error;
            }

            // 3. Kiểm tra CCCD
            if (!/^[0-9]{12}$/.test(citizenId)) {
                const error = new Error("Số CCCD phải gồm đúng 12 chữ số");
                error.statusCode = 400;
                throw error;
            }

            // 4. Lấy các file ảnh
            const imageBusiness = req.files?.imageBusiness?.[0];
            const licenseImage = req.files?.businessLicenseImage?.[0];
            const citizenFront = req.files?.imageCitizenBefore?.[0];
            const citizenBack = req.files?.imageCitizenAfter?.[0];
            const galleryFiles = req.files?.businessImages || [];

            if (!imageBusiness || !licenseImage || !citizenFront || !citizenBack) {
                const error = new Error(
                    "Vui lòng tải ảnh đại diện, giấy phép kinh doanh và đầy đủ hai mặt CCCD"
                );
                error.statusCode = 400;
                throw error;
            }

            if (galleryFiles.length === 0 || galleryFiles.length > 10) {
                const error = new Error("Vui lòng tải từ 1 đến 10 ảnh thư viện");
                error.statusCode = 400;
                throw error;
            }

            // 5. Xử lý loại hình kinh doanh
            const businessTypeIds = parseJSON(
                body.businessTypeIds,
                [],
                "businessTypeIds"
            ).map(Number);

            if (businessTypeIds.some(id => !Number.isInteger(id) || id <= 0)) {
                const error = new Error("Danh sách loại hình kinh doanh không hợp lệ");
                error.statusCode = 400;
                throw error;
            }

            const newBusinessTypeName =
                String(body.newBusinessTypeName || "").trim() || null;

            if (
                newBusinessTypeName &&
                (newBusinessTypeName.length < 2 || newBusinessTypeName.length > 100)
            ) {
                const error = new Error(
                    "Tên loại hình mới phải từ 2 đến 100 ký tự"
                );
                error.statusCode = 400;
                throw error;
            }

            if (businessTypeIds.length === 0 && !newBusinessTypeName) {
                const error = new Error(
                    "Vui lòng chọn ít nhất một loại hình kinh doanh hoặc nhập loại hình mới"
                );
                error.statusCode = 400;
                throw error;
            }

            // 7. Kiểm tra quán trùng lặp
            const exists = await Business.checkBusinessExists(
                businessName,
                address
            );

            if (exists) {
                const error = new Error(
                    "Cơ sở kinh doanh này đã tồn tại trong hệ thống"
                );
                error.statusCode = 409;
                throw error;
            }

            // 8. Lấy email tài khoản
            const [users] = await pool.execute(
                "SELECT email FROM users WHERE userId = ? LIMIT 1",
                [userId]
            );

            if (!users.length || !users[0].email) {
                const error = new Error("Không tìm thấy email tài khoản");
                error.statusCode = 404;
                throw error;
            }

            // 9. Lấy tọa độ
            const coordinates = await getCoordinates(
                address,
                body.latitude,
                body.longitude
            );

            const prefix = `business-${userId}-new-${Date.now()}`;

            // 10. Upload ảnh đại diện
            const businessImageResult = await uploadImage(
                imageBusiness,
                `${prefix}-business`
            );

            uploadedIds.push(businessImageResult.public_id);

            // 11. Upload giấy phép kinh doanh
            const licenseResult = await uploadImage(
                licenseImage,
                `${prefix}-license`
            );

            uploadedIds.push(licenseResult.public_id);

            // 12. Upload CCCD mặt trước
            const frontResult = await uploadImage(
                citizenFront,
                `${prefix}-citizen-front`
            );

            uploadedIds.push(frontResult.public_id);

            // 13. Upload CCCD mặt sau
            const backResult = await uploadImage(
                citizenBack,
                `${prefix}-citizen-back`
            );

            uploadedIds.push(backResult.public_id);

            // 14. Upload ảnh thư viện
            const images = [];

            for (let i = 0; i < galleryFiles.length; i++) {
                const result = await uploadImage(
                    galleryFiles[i],
                    `${prefix}-gallery-${i + 1}`
                );

                uploadedIds.push(result.public_id);

                images.push({
                    imageUrl: result.secure_url,
                    publicId: result.public_id,
                    sortOrder: i
                });
            }

            // 15. Lưu database
            const businessId = await Business.createProfile({
                userId,
                businessName,
                address,
                addressLink,
                phone,
                citizenId,
                introduce,
                ...coordinates,
                openStatus: body.openStatus || null,

                imageBusiness: businessImageResult.secure_url,
                businessLicenseImage: licenseResult.secure_url,
                imageCitizenBefore: frontResult.secure_url,
                imageCitizenAfter: backResult.secure_url,

                email: String(users[0].email).trim(),

                businessTypeIds: [...new Set(businessTypeIds)],
                newBusinessTypeName,
                images
            });

            return res.status(201).json({
                success: true,
                message: "Đăng ký hồ sơ quán thành công. Vui lòng chờ admin duyệt.",
                businessId,
                status: "pending"
            });

        } catch (error) {
            await deleteImages(uploadedIds);

            if (error.statusCode) {
                return res.status(error.statusCode).json({
                    success: false,
                    message: error.message
                });
            }

            if (
                error.code === "ER_DUP_ENTRY" ||
                error.code === "BUSINESS_TYPE_EXISTS"
            ) {
                return res.status(409).json({
                    success: false,
                    message: error.code === "BUSINESS_TYPE_EXISTS"
                        ? "Loại hình kinh doanh này đã tồn tại"
                        : "Thông tin hồ sơ hoặc loại hình kinh doanh đã tồn tại"
                });
            }

            console.error("Lỗi đăng ký hồ sơ quán:", error);

            return res.status(500).json({
                success: false,
                message: error.message || "Không thể đăng ký hồ sơ quán"
            });
        }
    },

        // =================================================
    // 2. CẬP NHẬT HỒ SƠ QUÁN
    // =================================================

    updateProfile: async (req, res) => {
        const uploadedIds = [];
        let databaseUpdated = false;

        try {
            const userId = req.user?.userId;
            const businessId = Number(req.params.businessId);

            if (!userId) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập"
                });
            }

            if (!Number.isInteger(businessId) || businessId <= 0) {
                const error = new Error("businessId không hợp lệ");
                error.statusCode = 400;
                throw error;
            }

            // 1. Kiểm tra quyền sở hữu
            const oldBusiness = await Business.getByIdForOwner(
                businessId,
                userId
            );

            if (!oldBusiness) {
                const error = new Error(
                    "Không tìm thấy hồ sơ hoặc bạn không có quyền cập nhật"
                );
                error.statusCode = 404;
                throw error;
            }

            const body = req.body;

            // 2. Lấy thông tin cơ bản
            const businessName = String(body.businessName || "").trim();
            const address = String(body.address || "").trim();
            const addressLink = String(body.addressLink || "").trim();
            const phone = String(body.phone || "").trim();
            const citizenId = String(body.citizenId || "").trim();
            const introduce = String(body.introduce || "").trim();

            if (
                !businessName || !address || !addressLink ||
                !phone || !citizenId || !introduce
            ) {
                const error = new Error("Vui lòng nhập đầy đủ thông tin hồ sơ");
                error.statusCode = 400;
                throw error;
            }

            if (!/^[0-9]{10,11}$/.test(phone)) {
                const error = new Error(
                    "Số điện thoại phải gồm 10 hoặc 11 chữ số"
                );
                error.statusCode = 400;
                throw error;
            }

            if (!/^[0-9]{12}$/.test(citizenId)) {
                const error = new Error("Số CCCD phải gồm đúng 12 chữ số");
                error.statusCode = 400;
                throw error;
            }

            // 3. Xử lý loại hình kinh doanh
            const businessTypeIds = parseJSON(
                body.businessTypeIds,
                [],
                "businessTypeIds"
            ).map(Number);

            if (businessTypeIds.some(id => !Number.isInteger(id) || id <= 0)) {
                const error = new Error(
                    "Danh sách loại hình kinh doanh không hợp lệ"
                );
                error.statusCode = 400;
                throw error;
            }

            const newBusinessTypeName =
                String(body.newBusinessTypeName || "").trim() || null;

            if (
                newBusinessTypeName &&
                (newBusinessTypeName.length < 2 || newBusinessTypeName.length > 100)
            ) {
                const error = new Error(
                    "Tên loại hình mới phải từ 2 đến 100 ký tự"
                );
                error.statusCode = 400;
                throw error;
            }

            if (businessTypeIds.length === 0 && !newBusinessTypeName) {
                const error = new Error(
                    "Vui lòng chọn ít nhất một loại hình kinh doanh hoặc nhập loại hình mới"
                );
                error.statusCode = 400;
                throw error;
            }

            

            // 5. Lấy tọa độ
            // Nếu địa chỉ thay đổi thì lấy lại tọa độ mới
            const coordinates = await getCoordinates(
                address,
                body.latitude,
                body.longitude,
                address !== String(oldBusiness.address || "").trim()
            );

            // 6. Lấy email tài khoản
            const [users] = await pool.execute(
                "SELECT email FROM users WHERE userId = ? LIMIT 1",
                [userId]
            );

            if (!users.length || !users[0].email) {
                const error = new Error("Không tìm thấy email tài khoản");
                error.statusCode = 404;
                throw error;
            }

            const prefix = `business-${userId}-${businessId}-${Date.now()}`;

            // 7. Giữ ảnh cũ nếu không tải ảnh mới
            let imageBusiness = oldBusiness.imageBusiness;
            let businessLicenseImage = oldBusiness.businessLicenseImage;
            let imageCitizenBefore = oldBusiness.imageCitizenBefore;
            let imageCitizenAfter = oldBusiness.imageCitizenAfter;

            const newBusinessImage = req.files?.imageBusiness?.[0];
            const newLicenseImage = req.files?.businessLicenseImage?.[0];
            const newCitizenFront = req.files?.imageCitizenBefore?.[0];
            const newCitizenBack = req.files?.imageCitizenAfter?.[0];

            // 8. Upload ảnh đại diện mới nếu có
            if (newBusinessImage) {
                const result = await uploadImage(
                    newBusinessImage,
                    `${prefix}-business`
                );

                uploadedIds.push(result.public_id);
                imageBusiness = result.secure_url;
            }

            // 9. Upload giấy phép mới nếu có
            if (newLicenseImage) {
                const result = await uploadImage(
                    newLicenseImage,
                    `${prefix}-license`
                );

                uploadedIds.push(result.public_id);
                businessLicenseImage = result.secure_url;
            }

            // 10. Upload CCCD mặt trước mới nếu có
            if (newCitizenFront) {
                const result = await uploadImage(
                    newCitizenFront,
                    `${prefix}-citizen-front`
                );

                uploadedIds.push(result.public_id);
                imageCitizenBefore = result.secure_url;
            }

            // 11. Upload CCCD mặt sau mới nếu có
            if (newCitizenBack) {
                const result = await uploadImage(
                    newCitizenBack,
                    `${prefix}-citizen-back`
                );

                uploadedIds.push(result.public_id);
                imageCitizenAfter = result.secure_url;
            }

            // Kiểm tra các ảnh bắt buộc
            if (
                !imageBusiness || !businessLicenseImage ||
                !imageCitizenBefore || !imageCitizenAfter
            ) {
                const error = new Error(
                    "Hồ sơ hiện tại thiếu ảnh bắt buộc. Vui lòng tải bổ sung ảnh."
                );
                error.statusCode = 400;
                throw error;
            }

            // 12. Lấy danh sách ảnh thư viện cũ còn giữ lại
            const oldGallery = req.body.existingGalleryImages === undefined
                ? (oldBusiness.images || [])
                : parseJSON(
                    req.body.existingGalleryImages,
                    [],
                    "existingGalleryImages"
                );

            const images = [];

            for (const image of oldGallery) {
                if (!image.imageUrl || !image.publicId) {
                    const error = new Error(
                        "Thông tin ảnh thư viện không hợp lệ"
                    );
                    error.statusCode = 400;
                    throw error;
                }

                images.push({
                    imageUrl: String(image.imageUrl).trim(),
                    publicId: String(image.publicId).trim(),
                    sortOrder: images.length
                });
            }

            // 13. Lấy ảnh thư viện mới
            const galleryFiles = req.files?.businessImages || [];

            if (
                images.length + galleryFiles.length === 0 ||
                images.length + galleryFiles.length > 10
            ) {
                const error = new Error(
                    "Thư viện phải có từ 1 đến 10 ảnh"
                );
                error.statusCode = 400;
                throw error;
            }

            // 14. Upload ảnh thư viện mới
            for (const file of galleryFiles) {
                const result = await uploadImage(
                    file,
                    `${prefix}-gallery-${Date.now()}-${images.length + 1}`
                );

                uploadedIds.push(result.public_id);

                images.push({
                    imageUrl: result.secure_url,
                    publicId: result.public_id,
                    sortOrder: images.length
                });
            }

            // 15. Cập nhật database
            await Business.updateProfile(businessId, userId, {
                businessName,
                address,
                addressLink,
                phone,
                citizenId,
                introduce,
                ...coordinates,

                openStatus: body.openStatus || null,

                imageBusiness,
                businessLicenseImage,
                imageCitizenBefore,
                imageCitizenAfter,

                email: String(users[0].email).trim(),

                businessTypeIds: [...new Set(businessTypeIds)],
                newBusinessTypeName,
                images
            });

            databaseUpdated = true;

            // 16. Xóa ảnh thư viện cũ đã bị loại bỏ
            const keptIds = images.map(image => image.publicId);

            const removedIds = (oldBusiness.images || [])
                .filter(image =>
                    image.publicId && !keptIds.includes(image.publicId)
                )
                .map(image => image.publicId);

            await deleteImages(removedIds);

            return res.status(200).json({
                success: true,
                message: "Cập nhật hồ sơ thành công. Hồ sơ đang chờ admin xét duyệt lại.",
                businessId,
                status: "pending"
            });

        } catch (error) {
            // Nếu database chưa cập nhật thì xóa ảnh vừa upload
            if (!databaseUpdated) {
                await deleteImages(uploadedIds);
            }

            if (error.statusCode) {
                return res.status(error.statusCode).json({
                    success: false,
                    message: error.message
                });
            }

            if (
                error.code === "ER_DUP_ENTRY" ||
                error.code === "BUSINESS_TYPE_EXISTS"
            ) {
                return res.status(409).json({
                    success: false,
                    message: error.code === "BUSINESS_TYPE_EXISTS"
                        ? "Loại hình kinh doanh này đã tồn tại"
                        : "Thông tin hồ sơ hoặc loại hình kinh doanh đã tồn tại"
                });
            }

            if (error.code === "BUSINESS_NOT_FOUND") {
                return res.status(404).json({
                    success: false,
                    message: error.message
                });
            }

            console.error("Lỗi cập nhật hồ sơ quán:", error);

            return res.status(500).json({
                success: false,
                message: error.message || "Không thể cập nhật hồ sơ quán"
            });
        }
    },

        // =================================================
    // 3. LẤY DANH SÁCH LOẠI HÌNH KINH DOANH
    // =================================================

    getAllBusinessTypes: async (req, res) => {
        try {
            const data = await Business.getAllBusinessTypes();

            return res.status(200).json({
                success: true,
                message: "Lấy danh sách loại hình kinh doanh thành công",
                data
            });

        } catch (error) {
            console.error("Lỗi lấy danh sách loại hình:", error);

            return res.status(500).json({
                success: false,
                message: "Không thể lấy danh sách loại hình kinh doanh"
            });
        }
    },

    // =================================================
    // 4. LẤY LOẠI HÌNH KINH DOANH CỦA MỘT QUÁN
    // =================================================

    getBusinessTypes: async (req, res) => {
        try {
            const businessId = Number(req.params.businessId);

            if (!Number.isInteger(businessId) || businessId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "businessId không hợp lệ"
                });
            }

            const data = await Business.getBusinessTypes(businessId);

            return res.status(200).json({
                success: true,
                message: "Lấy loại hình kinh doanh của quán thành công",
                data
            });

        } catch (error) {
            console.error("Lỗi lấy loại hình của quán:", error);

            return res.status(500).json({
                success: false,
                message: "Không thể lấy loại hình kinh doanh của quán"
            });
        }
    },

    // =================================================
    // 5. ADMIN LẤY DANH SÁCH HỒ SƠ CHỜ DUYỆT
    // =================================================

    getPending: async (req, res) => {
        try {
            const data = await Business.getPending();

            return res.status(200).json({
                success: true,
                message: "Lấy danh sách hồ sơ thành công",
                data
            });

        } catch (error) {
            console.error("Lỗi lấy danh sách hồ sơ:", error);

            return res.status(500).json({
                success: false,
                message: "Không thể lấy danh sách hồ sơ"
            });
        }
    },

    // =================================================
    // 6. LẤY DANH SÁCH QUÁN ĐÃ ĐƯỢC DUYỆT
    // =================================================

    getAllBusiness: async (req, res) => {
        try {
            const data = await Business.getAllBusiness();

            return res.status(200).json({
                success: true,
                message: "Lấy danh sách quán thành công",
                data
            });

        } catch (error) {
            console.error("Lỗi lấy danh sách quán:", error);

            return res.status(500).json({
                success: false,
                message: "Lỗi server khi lấy danh sách quán"
            });
        }
    },

    // =================================================
    // 7. LẤY DANH SÁCH HỒ SƠ THEO TÀI KHOẢN
    // =================================================

    getBusinessByUserId: async (req, res) => {
        try {
            const userId = req.user?.userId;

            if (!userId) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập"
                });
            }

            const data = await Business.getByUserId(userId);

            return res.status(200).json({
                success: true,
                message: "Lấy danh sách hồ sơ quán thành công",
                data
            });

        } catch (error) {
            console.error("Lỗi lấy hồ sơ theo tài khoản:", error);

            return res.status(500).json({
                success: false,
                message: "Lỗi server"
            });
        }
    },

    // =================================================
    // 8. CHỦ QUÁN LẤY CHI TIẾT HỒ SƠ ĐỂ CHỈNH SỬA
    // =================================================

    getBusinessById: async (req, res) => {
        try {
            const userId = req.user?.userId;
            const businessId = Number(req.params.businessId);

            if (!userId) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập"
                });
            }

            if (!Number.isInteger(businessId) || businessId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "businessId không hợp lệ"
                });
            }

            const data = await Business.getByIdForOwner(
                businessId,
                userId
            );

            if (!data) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy hồ sơ hoặc bạn không có quyền truy cập"
                });
            }

            return res.status(200).json({
                success: true,
                message: "Lấy thông tin hồ sơ quán thành công",
                data
            });

        } catch (error) {
            console.error("Lỗi lấy thông tin hồ sơ quán:", error);

            return res.status(500).json({
                success: false,
                message: "Không thể lấy thông tin hồ sơ quán"
            });
        }
    },

    // =================================================
    // 9. ADMIN DUYỆT HOẶC TỪ CHỐI HỒ SƠ
    // =================================================

    review: async (req, res) => {
        try {
            const businessId = Number(req.params.businessId);
            const { status, rejectionReason } = req.body;
            const adminId = req.user?.userId;

            if (!adminId) {
                return res.status(401).json({
                    success: false,
                    message: "Vui lòng đăng nhập"
                });
            }

            if (!Number.isInteger(businessId) || businessId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "businessId không hợp lệ"
                });
            }

            if (!["approved", "rejected"].includes(status)) {
                return res.status(400).json({
                    success: false,
                    message: "Trạng thái phải là approved hoặc rejected"
                });
            }

            if (
                status === "rejected" &&
                !String(rejectionReason || "").trim()
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Vui lòng nhập lý do từ chối hồ sơ"
                });
            }

            // Gọi model xử lý xét duyệt
            await Business.review({
                businessId,
                adminId,
                status,
                rejectionReason: status === "rejected"
                    ? String(rejectionReason).trim()
                    : null
            });

            return res.status(200).json({
                success: true,
                message: status === "approved"
                    ? "Đã duyệt hồ sơ quán"
                    : "Đã từ chối hồ sơ quán",
                businessId,
                status
            });

        } catch (error) {
            if (error.code === "FORBIDDEN") {
                return res.status(403).json({
                    success: false,
                    message: "Bạn không có quyền admin"
                });
            }

            if (error.code === "BUSINESS_NOT_FOUND") {
                return res.status(404).json({
                    success: false,
                    message: error.message
                });
            }

            if (error.code === "BUSINESS_ALREADY_REVIEWED") {
                return res.status(409).json({
                    success: false,
                    message: error.message
                });
            }

            if (error.code === "OWNER_ROLE_NOT_FOUND") {
                return res.status(500).json({
                    success: false,
                    message: error.message
                });
            }

            console.error("Lỗi xét duyệt hồ sơ quán:", error);

            return res.status(error.statusCode || 500).json({
                success: false,
                message: error.message || "Không thể xét duyệt hồ sơ quán"
            });
        }
    },

    // =================================================
    // 10. LẤY CHI TIẾT QUÁN ĐÃ ĐƯỢC DUYỆT
    // =================================================

    getBusinessDetail: async (req, res) => {
        try {
            const businessId = Number(req.params.businessId);

            if (!Number.isInteger(businessId) || businessId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "businessId không hợp lệ"
                });
            }

            const data = await Business.getBusinessDetail(businessId);

            if (!data) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy thông tin quán"
                });
            }

            return res.status(200).json({
                success: true,
                message: "Lấy thông tin quán thành công",
                data
            });

        } catch (error) {
            console.error("Lỗi lấy thông tin chi tiết quán:", error);

            return res.status(500).json({
                success: false,
                message: "Không thể lấy thông tin quán"
            });
        }
    },

    

    getBusinessStatistics: async (req, res) => {
        try {
            // Gọi Model để lấy dữ liệu thống kê
            const data = await Business.getBusinessStatistics();

            // Trả kết quả về cho Frontend
            return res.status(200).json({
                success: true,
                message: "Thống kê số lượng quán thành công",
                data
            });

        } catch (error) {
            console.error("Lỗi thống kê số lượng quán:", error);

            return res.status(500).json({
                success: false,
                message: "Lỗi server khi thống kê số lượng quán"
            });
        }
    },

};

module.exports = businessController;