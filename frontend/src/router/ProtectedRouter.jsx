
import { useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";

// ==========================================
// ĐỌC THÔNG TIN TÀI KHOẢN
// ==========================================

const getStoredUser = () => {
    try {
        const user =
            sessionStorage.getItem("user") ||
            localStorage.getItem("user");

        return user ? JSON.parse(user) : null;
    } catch (error) {
        console.error("Không thể đọc thông tin tài khoản:", error);
        return null;
    }
};

// ==========================================
// GIẢI MÃ JWT
// ==========================================

const decodeToken = (token) => {
    try {
        const payload = token.split(".")[1];

        if (!payload) return null;

        const base64 = payload
            .replace(/-/g, "+")
            .replace(/_/g, "/");

        const decoded = atob(base64);

        return JSON.parse(
            decodeURIComponent(
                Array.from(decoded)
                    .map(char =>
                        "%" +
                        char.charCodeAt(0)
                            .toString(16)
                            .padStart(2, "0")
                    )
                    .join("")
            )
        );
    } catch (error) {
        return null;
    }
};

// ==========================================
// LẤY ROLE
// ==========================================

const getRoles = (user, tokenPayload) => {
    const roles =
        user?.roles ||
        tokenPayload?.roles ||
        [];

    if (!Array.isArray(roles)) return [];

    return roles
        .map(role =>
            String(
                typeof role === "string"
                    ? role
                    : role?.roleName || ""
            ).trim().toLowerCase()
        )
        .filter(Boolean);
};

// ==========================================
// THÔNG BÁO TRƯỚC KHI CHUYỂN TRANG
// ==========================================

function RedirectWithMessage({ message, location }) {
    useEffect(() => {
        alert(message);
    }, [message]);

    return (
        <Navigate
            to="/"
            replace
            state={{
                from: location,
                authRequired: true,
                authMessage: message
            }}
        />
    );
}

// ==========================================
// KIỂM TRA ĐĂNG NHẬP VÀ QUYỀN
// ==========================================

function ProtectedRoute({ allowedRoles = [], children }) {
    const location = useLocation();

    const token = sessionStorage.getItem("accessToken")

    // ======================================
    // 1. CHƯA ĐĂNG NHẬP
    // ======================================

    if (!token) {
        return (
            <RedirectWithMessage
                message="Vui lòng đăng nhập để truy cập trang này."
                location={location}
            />
        );
    }

    const tokenPayload = decodeToken(token);

    // ======================================
    // 2. TOKEN KHÔNG HỢP LỆ HOẶC HẾT HẠN
    // ======================================

    if (
        !tokenPayload ||
        (
            tokenPayload.exp &&
            tokenPayload.exp * 1000 <= Date.now()
        )
    ) {
        sessionStorage.removeItem("accessToken");
        localStorage.removeItem("accessToken");

        return (
            <RedirectWithMessage
                message="Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại."
                location={location}
            />
        );
    }

    // ======================================
    // 3. LẤY THÔNG TIN NGƯỜI DÙNG
    // ======================================

    const user = getStoredUser();

    const roles = getRoles(user, tokenPayload);

    // ======================================
    // 4. KIỂM TRA QUYỀN TRUY CẬP
    // ======================================

    if (
        allowedRoles.length > 0 &&
        !allowedRoles.some(role =>
            roles.includes(String(role).toLowerCase())
        )
    ) {
        return (
            <RedirectWithMessage
                message="Bạn không có quyền truy cập trang này."
                location={location}
            />
        );
    }

    // ======================================
    // 5. CHO PHÉP TRUY CẬP
    // ======================================

    if (!children) {
        return <Outlet />;
    }

    return children;
}

export default ProtectedRoute;
