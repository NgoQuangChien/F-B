require("dotenv").config();

const express = require("express");
const cors = require("cors");
const http = require("http");
const { initializeSocket } = require("./configs/socket");

const {connectDB, pool} = require("./configs/database");

const {
    runAutoRefund
} = require("./services/autoRefund");


const authRoute = require("./routes/authRoute");
const shipperRoute = require("./routes/shipperRoute");
const businessesRoute = require("./routes/businessesRoute");
const businessInfoRoute = require("./routes/businessInfoRoute");
const dishRoute = require("./routes/dishRoute");
const categoryRoute = require("./routes/categoryRoute");
const bookingRoute = require("./routes/bookingRoute");
const favoriteRoute = require("./routes/favoriteRoute");
const employeeRoute = require("./routes/employeeRoute");
const paypalRoute = require("./routes/paypalRoute");
const orderRoute = require("./routes/orderRoute");
const orderManageRoute = require("./routes/orderManagementRoute");
const paymentRoute = require("./routes/paymentRoute");
const bookingPaymentRoute = require("./routes/bookingPaymentRoute");
const deliveryRoute = require("./routes/deliveryRoute");
const refundRoute = require("./routes/refundRoute");
const supportRoute = require("./routes/supportRoute");
const businessReviewRoute = require("./routes/businessReviewRoute");



const app = express();

app.use(cors({
    origin: "http://localhost:3000",
    credentials: true
}));

app.use(express.json());

//Routes
app.use("/v1/authRoute", authRoute);
app.use("/v1/shipperRoute", shipperRoute);
app.use("/v1/businessesRoute", businessesRoute);
app.use("/v1/businessInfoRoute", businessInfoRoute);
app.use("/v1/dishRoute", dishRoute);
app.use("/v1/categoryRoute", categoryRoute);
app.use("/v1/bookingRoute", bookingRoute);
app.use("/v1/favoriteRoute", favoriteRoute);
app.use("/v1/employeeRoute", employeeRoute);
app.use("/v1/paypalRoute", paypalRoute);
app.use("/v1/paymentRoute", paymentRoute);
app.use("/v1/bookingPaymentRoute", bookingPaymentRoute);
app.use("/v1/orderRoute", orderRoute);
app.use("/v1/orderManageRoute", orderManageRoute);
app.use("/v1/deliveryRoute", deliveryRoute);
app.use("/v1/refundRoute", refundRoute);
app.use("/v1/supportRoute", supportRoute);
app.use("/v1/businessReviewRoute", businessReviewRoute);


// Tạo HTTP server từ Express
const server = http.createServer(app);
// Khởi tạo Socket.IO
initializeSocket(server);
connectDB();
const SERVER = process.env.SER_PORT;

server.listen(SERVER, () => {
    console.log(`Server đang chạy trên cổng ${SERVER}`);
});

runAutoRefund();

setInterval(() => {
    runAutoRefund();
}, 5000);