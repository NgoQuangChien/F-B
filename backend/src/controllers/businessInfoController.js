
const BusinessInfo = require("../models/businessInfoModel");
const cloudinary = require("../configs/cloudinary");
const { Readable } = require("stream");
const { randomUUID } = require("crypto");

// =====================================================
// 1. UPLOAD ẢNH CLOUDINARY
// =====================================================

function uploadImage(file, publicId) {
    return new Promise((resolve, reject) => {
        if (!file?.buffer) {
            return reject(new Error("Không tìm thấy ảnh hợp lệ"));
        }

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

                if (!result) {
                    return reject(new Error("Upload ảnh thất bại"));
                }

                resolve(result);
            }
        );

        // Đưa nguyên Buffer vào stream
        Readable.from([file.buffer]).pipe(stream);
    });
}

// =====================================================
// 2. XÓA ẢNH CLOUDINARY
// =====================================================

async function deleteImages(publicIds = []) {
    const uniqueIds = [...new Set(publicIds.filter(Boolean))];

    for (const publicId of uniqueIds) {
        try {
            await cloudinary.uploader.destroy(publicId, {
                resource_type: "image",
                type: "authenticated"
            });
        } catch (error) {
            console.error(
                "Không thể xóa ảnh Cloudinary:",
                publicId,
                error.message
            );
        }
    }
}

// =====================================================
// 3. KIỂM TRA ID
// =====================================================

const isValidId = (value) => {
    return /^\d+$/.test(String(value)) && Number(value) > 0;
};

// =====================================================
// 4. CHUẨN HÓA BOOLEAN
// =====================================================

const toBoolean = (value) => {
    return (
        value === true ||
        value === 1 ||
        value === "1" ||
        value === "true"
    );
};

// =====================================================
// 5. KIỂM TRA QUYỀN CHỦ QUÁN
// =====================================================

const checkOwner = async (req, res) => {
    const { businessId } = req.params;
    const userId = req.user?.userId;

    if (!isValidId(businessId)) {
        res.status(400).json({
            success: false,
            message: "Mã quán không hợp lệ"
        });
        return false;
    }

    if (!userId) {
        res.status(401).json({
            success: false,
            message: "Vui lòng đăng nhập"
        });
        return false;
    }

    const isOwner = await BusinessInfo.checkOwner(
        Number(businessId),
        userId
    );

    if (!isOwner) {
        res.status(403).json({
            success: false,
            message: "Bạn không có quyền quản lý quán này"
        });
        return false;
    }

    return true;
};

// =====================================================
// 6. KIỂM TRA GIỜ HOẠT ĐỘNG
// =====================================================

const validateHours = (hours) => {
    if (!Array.isArray(hours) || hours.length !== 14) {
        return false;
    }

    const validShifts = ["morning", "afternoon"];
    const combinations = new Set();

    const validTime = (time) => {
        return (
            typeof time === "string" &&
            /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time)
        );
    };

    const toMinutes = (time) => {
        const [hour, minute] = time.split(":").map(Number);
        return hour * 60 + minute;
    };

    for (const hour of hours) {
        const day = Number(hour.dayOfWeek);
        const isClosed = toBoolean(hour.isClosed);

        if (
            !Number.isInteger(day) ||
            day < 1 ||
            day > 7 ||
            !validShifts.includes(hour.shift)
        ) {
            return false;
        }

        const key = `${day}-${hour.shift}`;

        if (combinations.has(key)) {
            return false;
        }

        combinations.add(key);

        if (!isClosed) {
            if (
                !validTime(hour.openTime) ||
                !validTime(hour.closeTime)
            ) {
                return false;
            }

            if (
                toMinutes(hour.openTime) >=
                toMinutes(hour.closeTime)
            ) {
                return false;
            }
        }
    }

    return combinations.size === 14;
};

// =====================================================
// 7. KIỂM TRA CẤU HÌNH TIỀN CỌC
// =====================================================

const validDepositUnits = [
    "FIXED",
    "PERSON",
    "HOUR",
    "RESOURCE"
];

const validateDeposit = (depositUnit, depositValue) => {
    const unit = depositUnit || "FIXED";
    const value = Number(depositValue ?? 0);

    if (!validDepositUnits.includes(unit)) {
        return {
            valid: false,
            message: "Đơn vị tính tiền cọc không hợp lệ"
        };
    }

    if (!Number.isFinite(value) || value < 0) {
        return {
            valid: false,
            message: "Số tiền cọc phải là số hợp lệ và không được âm"
        };
    }

    return {
        valid: true,
        depositUnit: unit,
        depositValue: value
    };
};

// =====================================================
// 8. CHUẨN HÓA DỮ LIỆU TÀI NGUYÊN
// =====================================================

const normalizeResource = (data) => ({
    resourceName: data.resourceName.trim(),
    resourceType: data.resourceType,
    capacity:
        data.capacity === "" ||
        data.capacity === undefined ||
        data.capacity === null
            ? null
            : Number(data.capacity),
    areaName: data.areaName?.trim() || null,
    description: data.description?.trim() || null
});

// =====================================================
// 9. KIỂM TRA DỮ LIỆU TÀI NGUYÊN
// =====================================================

const validateResource = (data) => {
    if (
        typeof data.resourceName !== "string" ||
        !data.resourceName.trim() ||
        typeof data.resourceType !== "string" ||
        !data.resourceType.trim()
    ) {
        return {
            valid: false,
            message: "Vui lòng nhập tên và loại tài nguyên"
        };
    }

    if (
        data.capacity !== undefined &&
        data.capacity !== null &&
        data.capacity !== ""
    ) {
        const capacity = Number(data.capacity);

        if (
            !Number.isInteger(capacity) ||
            capacity < 1
        ) {
            return {
                valid: false,
                message: "Sức chứa phải là số nguyên lớn hơn 0"
            };
        }
    }

    return { valid: true };
};

// =====================================================
// 10. CONTROLLER
// =====================================================

const BusinessInfoController = {

    // =================================================
    // 1. LẤY TOÀN BỘ THÔNG TIN QUÁN
    // =================================================

    getBusinessInfo: async (req, res) => {
        try {
            const { businessId } = req.params;

            if (!(await checkOwner(req, res))) return;

            const business = await BusinessInfo.getBusinessInfo(
                businessId
            );

            if (!business) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy quán"
                });
            }

            const [
                images,
                hours,
                services
            ] = await Promise.all([
                BusinessInfo.getImages(businessId),
                BusinessInfo.getBusinessHours(businessId),
                BusinessInfo.getServices(businessId)
            ]);

            return res.status(200).json({
                success: true,
                message: "Lấy thông tin quán thành công",
                data: {
                    ...business,
                    avatar: business.imageBusiness,
                    images,
                    gallery: images,
                    hours,
                    services
                }
            });

        } catch (error) {
            console.error("getBusinessInfo:", error);

            return res.status(500).json({
                success: false,
                message: "Lỗi lấy thông tin quán"
            });
        }
    },

    // =================================================
    // 2. CẬP NHẬT THÔNG TIN CƠ BẢN
    // =================================================

    updateBasicInfo: async (req, res) => {
        try {
            const { businessId } = req.params;

            if (!(await checkOwner(req, res))) return;

            const {
                businessName,
                phone,
                email,
                introduce
            } = req.body;

            if (
                typeof businessName !== "string" ||
                !businessName.trim() ||
                typeof phone !== "string" ||
                !phone.trim() ||
                typeof email !== "string" ||
                !email.trim()
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Vui lòng nhập đầy đủ tên quán, số điện thoại và email"
                });
            }

            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

            if (!emailRegex.test(email.trim())) {
                return res.status(400).json({
                    success: false,
                    message: "Email không hợp lệ"
                });
            }

            const updated = await BusinessInfo.updateBasicInfo(
                businessId,
                {
                    businessName: businessName.trim(),
                    phone: phone.trim(),
                    email: email.trim(),
                    introduce:
                        typeof introduce === "string"
                            ? introduce.trim()
                            : ""
                }
            );

            if (!updated) {
                return res.status(400).json({
                    success: false,
                    message: "Không thể cập nhật thông tin quán"
                });
            }

            return res.status(200).json({
                success: true,
                message: "Cập nhật thông tin quán thành công"
            });

        } catch (error) {
            console.error("updateBasicInfo:", error);

            return res.status(500).json({
                success: false,
                message: "Lỗi cập nhật thông tin quán"
            });
        }
    },

    // =================================================
    // 3. UPLOAD / THAY ẢNH ĐẠI DIỆN
    // =================================================

    uploadAvatar: async (req, res) => {
        let uploadedImage = null;

        try {
            const { businessId } = req.params;

            if (!(await checkOwner(req, res))) return;

            if (!req.file?.buffer) {
                return res.status(400).json({
                    success: false,
                    message: "Vui lòng chọn ảnh đại diện"
                });
            }

            uploadedImage = await uploadImage(
                req.file,
                `business_${businessId}_avatar_${randomUUID()}`
            );

            const updated = await BusinessInfo.updateBusinessAvatar(
                businessId,
                uploadedImage.secure_url
            );

            if (!updated) {
                await deleteImages([uploadedImage.public_id]);

                return res.status(400).json({
                    success: false,
                    message: "Cập nhật ảnh đại diện thất bại"
                });
            }

            return res.status(200).json({
                success: true,
                message: "Cập nhật ảnh đại diện thành công",
                data: {
                    imageBusiness: uploadedImage.secure_url
                }
            });

        } catch (error) {
            if (uploadedImage?.public_id) {
                await deleteImages([uploadedImage.public_id]);
            }

            console.error("uploadAvatar:", error);

            return res.status(500).json({
                success: false,
                message: "Lỗi cập nhật ảnh đại diện"
            });
        }
    },

    // =================================================
    // 4. UPLOAD NHIỀU ẢNH VỀ QUÁN
    // =================================================

    uploadGallery: async (req, res) => {
        const uploadedImages = [];
        const insertedImageIds = [];

        try {
            const { businessId } = req.params;

            if (!(await checkOwner(req, res))) return;

            const files = req.files || [];

            if (files.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: "Vui lòng chọn ảnh về quán"
                });
            }

            const currentImages = await BusinessInfo.getImages(
                businessId
            );

            if (currentImages.length + files.length > 10) {
                return res.status(400).json({
                    success: false,
                    message: "Thư viện chỉ được tối đa 10 ảnh"
                });
            }

            // Upload ảnh lên Cloudinary
            for (const file of files) {
                const image = await uploadImage(
                    file,
                    `business_${businessId}_gallery_${randomUUID()}`
                );

                uploadedImages.push(image);
            }

            // Lưu thông tin ảnh vào database
            for (let i = 0; i < uploadedImages.length; i++) {
                const image = uploadedImages[i];

                const imageId = await BusinessInfo.addImage(
                    businessId,
                    {
                        imageUrl: image.secure_url,
                        publicId: image.public_id,
                        imageType: "gallery",
                        sortOrder: currentImages.length + i + 1
                    }
                );

                if (!imageId) {
                    throw new Error("Không thể lưu ảnh vào database");
                }

                insertedImageIds.push(imageId);
            }

            return res.status(201).json({
                success: true,
                message: "Thêm ảnh về quán thành công",
                data: uploadedImages.map((image, index) => ({
                    imageId: insertedImageIds[index],
                    imageUrl: image.secure_url,
                    publicId: image.public_id,
                    imageType: "gallery"
                }))
            });

        } catch (error) {
            // Xóa các bản ghi đã lưu nếu có lỗi
            for (const imageId of insertedImageIds) {
                try {
                    await BusinessInfo.deleteImage(
                        req.params.businessId,
                        imageId
                    );
                } catch (deleteError) {
                    console.error(
                        "Không thể hoàn tác ảnh:",
                        deleteError
                    );
                }
            }

            // Xóa ảnh trên Cloudinary
            await deleteImages(
                uploadedImages.map(image => image.public_id)
            );

            console.error("uploadGallery:", error);

            return res.status(500).json({
                success: false,
                message: "Lỗi tải ảnh về quán"
            });
        }
    },

    // =================================================
    // 5. XÓA ẢNH VỀ QUÁN
    // =================================================

    deleteImage: async (req, res) => {
        try {
            const { businessId, imageId } = req.params;

            if (!(await checkOwner(req, res))) return;

            if (!isValidId(imageId)) {
                return res.status(400).json({
                    success: false,
                    message: "Mã ảnh không hợp lệ"
                });
            }

            const images = await BusinessInfo.getImages(businessId);

            const image = images.find(
                item => Number(item.imageId) === Number(imageId)
            );

            if (!image) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy ảnh về quán"
                });
            }

            const deleted = await BusinessInfo.deleteImage(
                businessId,
                imageId
            );

            if (!deleted) {
                return res.status(400).json({
                    success: false,
                    message: "Xóa ảnh thất bại"
                });
            }

            if (image.publicId) {
                await deleteImages([image.publicId]);
            }

            return res.status(200).json({
                success: true,
                message: "Xóa ảnh về quán thành công"
            });

        } catch (error) {
            console.error("deleteImage:", error);

            return res.status(500).json({
                success: false,
                message: "Lỗi xóa ảnh về quán"
            });
        }
    },

    // =================================================
    // 6. CẬP NHẬT GIỜ HOẠT ĐỘNG
    // =================================================

    updateBusinessHours: async (req, res) => {
        try {
            const { businessId } = req.params;
            const { hours } = req.body;

            if (!(await checkOwner(req, res))) return;

            if (!validateHours(hours)) {
                return res.status(400).json({
                    success: false,
                    message: "Giờ hoạt động không hợp lệ. Cần đủ 7 ngày và 2 ca mỗi ngày."
                });
            }

            const normalizedHours = hours.map(hour => {
                const isClosed = toBoolean(hour.isClosed);

                return {
                    dayOfWeek: Number(hour.dayOfWeek),
                    shift: hour.shift,
                    isClosed,
                    openTime: isClosed ? null : hour.openTime,
                    closeTime: isClosed ? null : hour.closeTime
                };
            });

            await BusinessInfo.updateBusinessHours(
                businessId,
                normalizedHours
            );

            return res.status(200).json({
                success: true,
                message: "Cập nhật giờ hoạt động thành công"
            });

        } catch (error) {
            console.error("updateBusinessHours:", error);

            return res.status(500).json({
                success: false,
                message: "Lỗi cập nhật giờ hoạt động"
            });
        }
    },

    // =================================================
    // 7. THÊM DỊCH VỤ VÀ CẤU HÌNH TIỀN CỌC
    // =================================================

    createService: async (req, res) => {
        try {
            const { businessId } = req.params;

            if (!(await checkOwner(req, res))) return;

            const {
                serviceName,
                description,
                billingType,
                requiresResource,
                supportsPeople,
                supportsDuration,
                depositUnit,
                depositValue
            } = req.body;

            if (
                typeof serviceName !== "string" ||
                !serviceName.trim() ||
                !billingType
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Vui lòng nhập tên dịch vụ và hình thức tính phí"
                });
            }

            // Kiểm tra tiền cọc
            const deposit = validateDeposit(
                depositUnit,
                depositValue
            );

            if (!deposit.valid) {
                return res.status(400).json({
                    success: false,
                    message: deposit.message
                });
            }

            const serviceId = await BusinessInfo.createService(
                businessId,
                {
                    serviceName: serviceName.trim(),
                    description:
                        typeof description === "string"
                            ? description.trim()
                            : null,
                    billingType,
                    requiresResource: toBoolean(requiresResource),
                    supportsPeople: toBoolean(supportsPeople),
                    supportsDuration: toBoolean(supportsDuration),

                    // Cấu hình tiền cọc
                    depositUnit: deposit.depositUnit,
                    depositValue: deposit.depositValue
                }
            );

            return res.status(201).json({
                success: true,
                message: "Thêm dịch vụ thành công",
                data: { serviceId }
            });

        } catch (error) {
            console.error("createService:", error);

            return res.status(500).json({
                success: false,
                message: "Lỗi thêm dịch vụ"
            });
        }
    },

    // =================================================
    // 8. CẬP NHẬT DỊCH VỤ VÀ CẤU HÌNH TIỀN CỌC
    // =================================================

    updateService: async (req, res) => {
        try {
            const { businessId, serviceId } = req.params;

            if (!(await checkOwner(req, res))) return;

            if (!isValidId(serviceId)) {
                return res.status(400).json({
                    success: false,
                    message: "Mã dịch vụ không hợp lệ"
                });
            }

            const {
                serviceName,
                description,
                billingType,
                requiresResource,
                supportsPeople,
                supportsDuration,
                depositUnit,
                depositValue
            } = req.body;

            if (
                typeof serviceName !== "string" ||
                !serviceName.trim() ||
                !billingType
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Vui lòng nhập tên dịch vụ và hình thức tính phí"
                });
            }

            // Kiểm tra tiền cọc
            const deposit = validateDeposit(
                depositUnit,
                depositValue
            );

            if (!deposit.valid) {
                return res.status(400).json({
                    success: false,
                    message: deposit.message
                });
            }

            const updated = await BusinessInfo.updateService(
                businessId,
                serviceId,
                {
                    serviceName: serviceName.trim(),
                    description:
                        typeof description === "string"
                            ? description.trim()
                            : null,
                    billingType,
                    requiresResource: toBoolean(requiresResource),
                    supportsPeople: toBoolean(supportsPeople),
                    supportsDuration: toBoolean(supportsDuration),

                    // Cập nhật cấu hình tiền cọc
                    depositUnit: deposit.depositUnit,
                    depositValue: deposit.depositValue
                }
            );

            if (!updated) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy dịch vụ"
                });
            }

            return res.status(200).json({
                success: true,
                message: "Cập nhật dịch vụ thành công"
            });

        } catch (error) {
            console.error("updateService:", error);

            return res.status(500).json({
                success: false,
                message: "Lỗi cập nhật dịch vụ"
            });
        }
    },

    // =================================================
    // 9. XÓA DỊCH VỤ
    // =================================================

    deleteService: async (req, res) => {
        try {
            const { businessId, serviceId } = req.params;

            if (!(await checkOwner(req, res))) return;

            if (!isValidId(serviceId)) {
                return res.status(400).json({
                    success: false,
                    message: "Mã dịch vụ không hợp lệ"
                });
            }

            const deleted = await BusinessInfo.deleteService(
                businessId,
                serviceId
            );

            if (!deleted) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy dịch vụ"
                });
            }

            return res.status(200).json({
                success: true,
                message: "Xóa dịch vụ thành công"
            });

        } catch (error) {
            console.error("deleteService:", error);

            return res.status(500).json({
                success: false,
                message: "Lỗi xóa dịch vụ"
            });
        }
    },

    // =================================================
    // 10. THÊM TÀI NGUYÊN
    // =================================================

    createResource: async (req, res) => {
        try {
            const { businessId, serviceId } = req.params;

            if (!(await checkOwner(req, res))) return;

            if (!isValidId(serviceId)) {
                return res.status(400).json({
                    success: false,
                    message: "Mã dịch vụ không hợp lệ"
                });
            }

            const {
                resourceName,
                resourceType,
                capacity,
                areaName,
                description
            } = req.body;

            const validation = validateResource({
                resourceName,
                resourceType,
                capacity
            });

            if (!validation.valid) {
                return res.status(400).json({
                    success: false,
                    message: validation.message
                });
            }

            const resourceId = await BusinessInfo.createResource(
                businessId,
                serviceId,
                normalizeResource({
                    resourceName,
                    resourceType,
                    capacity,
                    areaName,
                    description
                })
            );

            if (!resourceId) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy dịch vụ thuộc quán"
                });
            }

            return res.status(201).json({
                success: true,
                message: "Thêm tài nguyên thành công",
                data: { resourceId }
            });

        } catch (error) {
            console.error("createResource:", error);

            return res.status(500).json({
                success: false,
                message: "Lỗi thêm tài nguyên"
            });
        }
    },

    // =================================================
    // 11. CẬP NHẬT TÀI NGUYÊN
    // =================================================

    updateResource: async (req, res) => {
        try {
            const {
                businessId,
                serviceId,
                resourceId
            } = req.params;

            if (!(await checkOwner(req, res))) return;

            if (
                !isValidId(serviceId) ||
                !isValidId(resourceId)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Mã dịch vụ hoặc tài nguyên không hợp lệ"
                });
            }

            const {
                resourceName,
                resourceType,
                capacity,
                areaName,
                description
            } = req.body;

            const validation = validateResource({
                resourceName,
                resourceType,
                capacity
            });

            if (!validation.valid) {
                return res.status(400).json({
                    success: false,
                    message: validation.message
                });
            }

            const updated = await BusinessInfo.updateResource(
                businessId,
                serviceId,
                resourceId,
                normalizeResource({
                    resourceName,
                    resourceType,
                    capacity,
                    areaName,
                    description
                })
            );

            if (!updated) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy tài nguyên thuộc dịch vụ"
                });
            }

            return res.status(200).json({
                success: true,
                message: "Cập nhật tài nguyên thành công"
            });

        } catch (error) {
            console.error("updateResource:", error);

            return res.status(500).json({
                success: false,
                message: "Lỗi cập nhật tài nguyên"
            });
        }
    },

    // =================================================
    // 12. XÓA TÀI NGUYÊN
    // =================================================

    deleteResource: async (req, res) => {
        try {
            const {
                businessId,
                serviceId,
                resourceId
            } = req.params;

            if (!(await checkOwner(req, res))) return;

            if (
                !isValidId(serviceId) ||
                !isValidId(resourceId)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Mã dịch vụ hoặc tài nguyên không hợp lệ"
                });
            }

            const deleted = await BusinessInfo.deleteResource(
                businessId,
                serviceId,
                resourceId
            );

            if (!deleted) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy tài nguyên"
                });
            }

            return res.status(200).json({
                success: true,
                message: "Xóa tài nguyên thành công"
            });

        } catch (error) {
            console.error("deleteResource:", error);

            return res.status(500).json({
                success: false,
                message: "Lỗi xóa tài nguyên"
            });
        }
    }
};

module.exports = BusinessInfoController;
