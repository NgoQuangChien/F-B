
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const { pool } = require("./database");

let io;


const normalizeRoles = (roles) => {
    if (!Array.isArray(roles)) {
        return [];
    }

    return roles
        .map((role) => {
            if (typeof role === "string") {
                return role.toLowerCase();
            }

            if (role && typeof role.roleName === "string") {
                return role.roleName.toLowerCase();
            }

            return null;
        })
        .filter(Boolean);
};

// =====================================================
// KHỞI TẠO SOCKET.IO
// =====================================================

const initializeSocket = (server) => {
    io = new Server(server, {
        cors: {
            origin: "http://localhost:3000",
            methods: ["GET", "POST", "PUT", "DELETE"],
            credentials: true
        }
    });

    // =================================================
    // 1. XÁC THỰC JWT
    // =================================================

    io.use((socket, next) => {
        try {
            const token = socket.handshake.auth?.token;

            if (!token) {
                return next(new Error("Vui lòng đăng nhập!"));
            }

            const decoded = jwt.verify(token, process.env.JWT);

            const userId = Number(decoded.userId);

            if (!Number.isSafeInteger(userId) || userId <= 0) {
                return next(
                    new Error("Token không chứa userId hợp lệ!")
                );
            }

            socket.user = {
                userId,
                email: decoded.email,
                roles: normalizeRoles(decoded.roles)
            };

            next();

        } catch (error) {
            console.error(
                "Socket xác thực thất bại:",
                error.message
            );

            next(
                new Error("Token không hợp lệ hoặc đã hết hạn!")
            );
        }
    });

    // =================================================
    // 2. KẾT NỐI
    // =================================================

    io.on("connection", (socket) => {
        const { userId, roles } = socket.user;

        const isShipper = roles.includes("shipper");
        const isAdmin = roles.includes("admin");

        // =================================================
        // 2.1. PHÒNG RIÊNG TÀI KHOẢN
        // =================================================

        socket.join(`user_${userId}`);

        // =================================================
        // 2.2. PHÒNG SHIPPER
        // =================================================

        if (isShipper) {
            socket.join("shippers");
            socket.join(`shipper_${userId}`);

            console.log(
                `Shipper ${userId} tham gia phòng nhận đơn`
            );
        }

        // =================================================
        // 2.3. PHÒNG ADMIN
        // =================================================

        if (isAdmin) {
            socket.join("admins");

            console.log(
                `Admin ${userId} tham gia phòng quản trị`
            );
        }

        console.log(
            `Tài khoản ${userId} kết nối Socket.IO:`,
            socket.id,
            "| Roles:",
            roles
        );

        // =================================================
        // 3. CHỦ QUÁN VÀ NHÂN VIÊN THAM GIA PHÒNG QUÁN
        // =================================================

        socket.on("joinBusiness", async (businessId, callback) => {
            try {
                const id = Number(businessId);

                if (!Number.isSafeInteger(id) || id <= 0) {
                    throw new Error("Mã quán không hợp lệ");
                }

                // -----------------------------------------
                // Kiểm tra chủ quán
                // -----------------------------------------

                const [businesses] = await pool.execute(
                    `SELECT businessId
                     FROM Businesses
                     WHERE businessId = ?
                       AND userId = ?
                     LIMIT 1`,
                    [id, userId]
                );

                const isOwner = businesses.length > 0;

                // -----------------------------------------
                // Nếu không phải chủ quán, kiểm tra nhân viên
                // -----------------------------------------

                let isEmployee = false;

                if (!isOwner) {
                    const [employees] = await pool.execute(
                        `SELECT employeeId
                         FROM employees
                         WHERE userId = ?
                           AND businessId = ?
                           AND status = 'active'
                         LIMIT 1`,
                        [userId, id]
                    );

                    isEmployee = employees.length > 0;
                }

                // -----------------------------------------
                // Kiểm tra quyền
                // -----------------------------------------

                if (!isOwner && !isEmployee) {
                    throw new Error(
                        "Bạn không có quyền nhận thông báo của quán này"
                    );
                }

                // -----------------------------------------
                // Tham gia phòng
                // -----------------------------------------

                const roomName = `business_${id}`;

                await socket.join(roomName);

                console.log(
                    `Tài khoản ${userId} (${isOwner ? "Chủ quán" : "Nhân viên"}) tham gia ${roomName}`
                );

                if (typeof callback === "function") {
                    callback({
                        success: true,
                        businessId: id,
                        role: isOwner ? "owner" : "manage",
                        message: "Tham gia phòng quán thành công"
                    });
                }

            } catch (error) {
                console.error(
                    "Lỗi tham gia phòng quán:",
                    error.message
                );

                if (typeof callback === "function") {
                    callback({
                        success: false,
                        message: error.message
                    });
                }
            }
        });

        // =================================================
        // 4. RỜI PHÒNG QUÁN
        // =================================================

        socket.on("leaveBusiness", (businessId, callback) => {
            const id = Number(businessId);

            if (!Number.isSafeInteger(id) || id <= 0) {
                if (typeof callback === "function") {
                    callback({
                        success: false,
                        message: "Mã quán không hợp lệ"
                    });
                }

                return;
            }

            socket.leave(`business_${id}`);

            console.log(
                `Tài khoản ${userId} rời phòng business_${id}`
            );

            if (typeof callback === "function") {
                callback({
                    success: true,
                    businessId: id,
                    message: "Đã rời phòng quán"
                });
            }
        });

        // =================================================
        // 5. NGẮT KẾT NỐI
        // =================================================

        socket.on("disconnect", (reason) => {
            console.log(
                `Tài khoản ${userId} ngắt kết nối:`,
                reason
            );
        });
    });

    console.log("Socket.IO đã được khởi tạo!");

    return io;
};

// =====================================================
// LẤY SOCKET.IO
// =====================================================

const getIO = () => {
    if (!io) {
        throw new Error("Socket.IO chưa được khởi tạo!");
    }

    return io;
};

// =====================================================
// LOẠI NHÂN VIÊN KHỎI PHÒNG QUÁN
// Gọi sau khi cập nhật employees.status = inactive
// =====================================================

const removeEmployeeFromBusiness = async (userId, businessId) => {
    if (!io) {
        return;
    }

    const roomName = `business_${Number(businessId)}`;
    const userRoom = io.sockets.adapter.rooms.get(`user_${Number(userId)}`);

    if (!userRoom) {
        return;
    }

    for (const socketId of userRoom) {
        const socket = io.sockets.sockets.get(socketId);

        if (socket) {
            await socket.leave(roomName);
        }
    }

    console.log(
        `Đã loại nhân viên ${userId} khỏi phòng ${roomName}`
    );
};



module.exports = {
    initializeSocket,
    getIO,
    removeEmployeeFromBusiness
};
