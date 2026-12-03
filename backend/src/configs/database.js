
const mysql = require('mysql2/promise');// Sử dụng promise để thực hiện truy vấn bất đồng bộ dễ đọc hơn.
const dotenv = require('dotenv');

dotenv.config();

// Tạo một nhóm kết nối đến mysql
const pool = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE,
    port: process.env.DB_PORT,
    connectionLimit: 10, 
    // Số kết nối tối đa trong pool. ví dụ có 15 yêu cầu kết nối cùng lúc thì 10 yêu cầu có thể được cấp kết nối còn 5 yêu cầu phải chờ.
});

// Kiểm tra kết nối theo chuẩn Promise (async/await)
const connectDB = async () => {
    try {
        const connection = await pool.getConnection();
        
        console.log("Kết nối database thành công!");
        
        connection.release();
    } catch (err) {
        console.error("Kết nối database thất bại: ", err.message);
        process.exit(1); 
    }
};

module.exports = { pool, connectDB };