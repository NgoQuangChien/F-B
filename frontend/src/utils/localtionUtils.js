// Lấy vị trí hiện tại của người dùng
export const getCurrentLocation = () => {
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
            reject(new Error("Trình duyệt không hỗ trợ định vị"));
            return;
        }

        navigator.geolocation.getCurrentPosition(
            (position) => {
                resolve({
                    latitude: position.coords.latitude,
                    longitude: position.coords.longitude
                });
            },
            (error) => {
                switch (error.code) {
                    case error.PERMISSION_DENIED:
                        reject(new Error("Bạn chưa cấp quyền truy cập vị trí"));
                        break;

                    case error.POSITION_UNAVAILABLE:
                        reject(new Error("Không xác định được vị trí hiện tại"));
                        break;

                    case error.TIMEOUT:
                        reject(new Error("Lấy vị trí quá thời gian cho phép"));
                        break;

                    default:
                        reject(new Error("Có lỗi khi lấy vị trí"));
                }
            },
            {
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 0
            }
        );
    });
};

// Tính khoảng cách giữa hai tọa độ bằng công thức Haversine
export const calculateDistance = (
    lat1,
    lon1,
    lat2,
    lon2
) => {
    const R = 6371;

    const toRad = (value) => value * Math.PI / 180;

    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);

    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) *
        Math.cos(toRad(lat2)) *
        Math.sin(dLon / 2) ** 2;

    const c = 2 * Math.atan2(
        Math.sqrt(a),
        Math.sqrt(1 - a)
    );

    return R * c;
};