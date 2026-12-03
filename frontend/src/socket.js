
import { io } from "socket.io-client";

// Lấy địa chỉ gốc của Backend
const SOCKET_URL = new URL(
    import.meta.env.VITE_API_URL
).origin;

// Tạo một kết nối Socket.IO dùng chung
const socket = io(SOCKET_URL, {
    autoConnect: false,
    transports: ["websocket"],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000
});

// =====================================================
// KẾT NỐI SOCKET SAU KHI ĐĂNG NHẬP
// =====================================================
export const connectSocket = () => {
    const token = sessionStorage.getItem("accessToken");

    if (!token) {
        console.log("Không tìm thấy accessToken!");
        return;
    }

    // Gửi JWT cho Backend xác thực
    socket.auth = {
        token
    };

    if (!socket.connected) {
        socket.connect();
    }
};

// =====================================================
// NGẮT KẾT NỐI SOCKET KHI ĐĂNG XUẤT
// =====================================================
export const disconnectSocket = () => {
    socket.disconnect();
};

export default socket;
