
export const getAccessToken = () => {
    return sessionStorage.getItem("accessToken");
};

export const isLoggedIn = () => {
    const token = getAccessToken();

    if (!token) return false;

    try {
        const payload = JSON.parse(
            decodeURIComponent(
                atob(token.split(".")[1]
                    .replace(/-/g, "+")
                    .replace(/_/g, "/"))
                    .split("")
                    .map(char =>
                        "%" + char.charCodeAt(0)
                            .toString(16)
                            .padStart(2, "0")
                    )
                    .join("")
            )
        );

        if (payload.exp && payload.exp * 1000 <= Date.now()) {
            sessionStorage.removeItem("accessToken");
            sessionStorage.removeItem("user");
            return false;
        }

        return true;
    } catch {
        sessionStorage.removeItem("accessToken");
        sessionStorage.removeItem("user");
        return false;
    }
};

export const requireLogin = (navigate) => {
    if (isLoggedIn()) return true;

    alert("Vui lòng đăng nhập để sử dụng chức năng này!");

    return false;
};
