const geocodeAddress = async (address) => {
    if (!address || !String(address).trim()) {
        return null;
    }

    try {
        const params = new URLSearchParams({
            q: `${address}, Việt Nam`,
            format: "jsonv2",
            limit: "1",
            countrycodes: "vn"
        });

        const response = await fetch(
            `https://nominatim.openstreetmap.org/search?${params}`,
            {
                headers: {
                    "User-Agent": "FoodEntertainmentWebsite/1.0"
                }
            }
        );

        if (!response.ok) {
            throw new Error("Không thể kết nối dịch vụ tìm tọa độ");
        }

        const results = await response.json();

        if (!results.length) {
            return null;
        }

        return {
            latitude: Number(results[0].lat),
            longitude: Number(results[0].lon)
        };
    } catch (error) {
        console.error("Lỗi chuyển địa chỉ thành tọa độ:", error);
        return null;
    }
};

module.exports = { geocodeAddress };