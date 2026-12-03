
import React, { useState, useEffect } from "react";
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    LineChart,
    Line,
    PieChart,
    Pie,
    AreaChart,
    Area,
    CartesianGrid,
    XAxis,
    YAxis,
    Tooltip,
    Legend,
    Cell
} from "recharts";

import businessApi from "../../../api/businessApi";
import "./statistical.css";

function Statistical() {
    // Lưu dữ liệu thống kê lấy từ API
    const [statistics, setStatistics] = useState({
        totalBusinesses: 0,
        businessTypes: []
    });

    // Lưu loại biểu đồ đang được chọn
    const [chartType, setChartType] = useState("bar");

    // Trạng thái tải dữ liệu
    const [loading, setLoading] = useState(true);

    // Lưu thông báo lỗi nếu có
    const [error, setError] = useState("");

    // Lấy dữ liệu thống kê từ Backend
    useEffect(() => {
        const fetchStatistics = async () => {
            try {
                setLoading(true);
                setError("");

                const response = await businessApi.getBusinessStatistics();

                // Backend trả về:
                // { success: true, message: "...", data: {...} }
                const result = response.data.data;

                setStatistics({
                    totalBusinesses: Number(result.totalBusinesses) || 0,
                    businessTypes: result.businessTypes || []
                });

            } catch (error) {
                console.error("Lỗi lấy dữ liệu thống kê:", error);
                setError("Không thể tải dữ liệu thống kê.");
            } finally {
                setLoading(false);
            }
        };

        fetchStatistics();
    }, []);

    // Hiển thị biểu đồ dựa theo loại được chọn
    const renderChart = () => {
        const data = statistics.businessTypes;

        // Biểu đồ cột
        if (chartType === "bar") {
            return (
                <BarChart data={data}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="businessTypeName" />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Legend />
                    <Bar
                        dataKey="total"
                        name="Số lượng quán"
                        fill="#ff4848"
                    />
                </BarChart>
            );
        }

        // Biểu đồ đường
        if (chartType === "line") {
            return (
                <LineChart data={data}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="businessTypeName" />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Legend />
                    <Line
                        type="monotone"
                        dataKey="total"
                        name="Số lượng quán"
                        stroke="#16a34a"
                        strokeWidth={3}
                    />
                </LineChart>
            );
        }

        // Biểu đồ tròn
        if (chartType === "pie") {
            return (
                <PieChart>
                    <Pie
                        data={data}
                        dataKey="total"
                        nameKey="businessTypeName"
                        cx="50%"
                        cy="50%"
                        outerRadius={120}
                        label
                    >
                        {data.map((item, index) => (
                            <Cell
                                key={item.businessTypeId}
                                fill={[
                                    "#3b82f6",
                                    "#16a34a",
                                    "#f59e0b",
                                    "#ef4444",
                                    "#8b5cf6",
                                    "#06b6d4"
                                ][index % 6]}
                            />
                        ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                </PieChart>
            );
        }

        // Biểu đồ miền
        if (chartType === "area") {
            return (
                <AreaChart data={data}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="businessTypeName" />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Legend />
                    <Area
                        type="monotone"
                        dataKey="total"
                        name="Số lượng quán"
                        stroke="#8b5cf6"
                        fill="#c4b5fd"
                    />
                </AreaChart>
            );
        }

        return null;
    };

    if (loading) {
        return <div className="statistical">Đang tải dữ liệu...</div>;
    }

    if (error) {
        return <div className="statistical error">{error}</div>;
    }

    return (
        <div className="statistical">
            {/* Tổng số quán */}
            <div className="statistical-total">
                <h3>Tổng số cơ sở kinh doanh</h3>
                <p>{statistics.totalBusinesses}</p>
            </div>

            {/* Khu vực biểu đồ */}
            <div className="statistical-chart">
                <div className="chart-header">
                    <h3>Thống kê theo loại hình kinh doanh</h3>

                    {/* Chọn loại biểu đồ */}
                    <select
                        value={chartType}
                        onChange={(event) => setChartType(event.target.value)}
                    >
                        <option value="bar">Biểu đồ cột</option>
                        <option value="line">Biểu đồ đường</option>
                        <option value="pie">Biểu đồ tròn</option>
                        <option value="area">Biểu đồ miền</option>
                    </select>
                </div>

                {statistics.businessTypes.length > 0 ? (
                    <ResponsiveContainer width="100%" height={400}>
                        {renderChart()}
                    </ResponsiveContainer>
                ) : (
                    <p>Chưa có dữ liệu thống kê.</p>
                )}
            </div>
        </div>
    );
}

export default Statistical;
