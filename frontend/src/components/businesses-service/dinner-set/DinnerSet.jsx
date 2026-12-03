
import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import bookingApi from "../../../api/bookingApi";
import bookingPaymentApi from "../../../api/bookingPaymentApi";
import "./dinnerSet.css";

// =====================================================
// LẤY NGÀY HIỆN TẠI THEO MÚI GIỜ VIỆT NAM
// =====================================================
function getToday() {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Ho_Chi_Minh",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(new Date());

    const values = Object.fromEntries(
        parts.map(part => [part.type, part.value])
    );

    return `${values.year}-${values.month}-${values.day}`;
}

// =====================================================
// LẤY GIỜ HIỆN TẠI THEO MÚI GIỜ VIỆT NAM
// =====================================================
function getCurrentTime() {
    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Ho_Chi_Minh",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23"
    }).formatToParts(new Date());

    const values = Object.fromEntries(
        parts.map(part => [part.type, part.value])
    );

    return `${values.hour}:${values.minute}`;
}

// =====================================================
// GIỜ BẮT ĐẦU SỚM NHẤT
// =====================================================
function getMinStartTime(bookingDate) {
    return bookingDate === getToday() ? getCurrentTime() : "00:00";
}

// =====================================================
// KIỂM TRA GIỜ BẮT ĐẦU
// =====================================================
function isValidStartTime(bookingDate, startTime) {
    if (!bookingDate || !startTime) return false;
    if (bookingDate < getToday()) return false;

    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(startTime)) {
        return false;
    }

    if (bookingDate === getToday()) {
        return startTime >= getCurrentTime();
    }

    return true;
}

// =====================================================
// TÍNH GIỜ KẾT THÚC DỰ KIẾN
// =====================================================
function calculateEndTime(startTime, duration) {
    if (!startTime || duration === "") return "";

    const hours = Number(duration);

    if (!Number.isFinite(hours) || hours <= 0 || hours > 24) {
        return "";
    }

    const [hour, minute] = startTime.split(":").map(Number);
    const totalMinutes = hour * 60 + minute + Math.round(hours * 60);

    const endHour = Math.floor(totalMinutes / 60) % 24;
    const endMinute = totalMinutes % 60;

    return (
        `${String(endHour).padStart(2, "0")}:` +
        `${String(endMinute).padStart(2, "0")}`
    );
}

// =====================================================
// ĐỊNH DẠNG TIỀN VIỆT NAM
// =====================================================
function formatVND(amount) {
    return new Intl.NumberFormat("vi-VN").format(amount) + " VNĐ";
}

// =====================================================
// CHUYỂN GIÁ TRỊ BOOLEAN TỪ DATABASE
// =====================================================
function toBoolean(value) {
    return (
        value === true ||
        value === 1 ||
        value === "1" ||
        value === "true"
    );
}

// =====================================================
// FORM MẶC ĐỊNH
// =====================================================
const initialForm = {
    serviceId: "",
    customerName: "",
    customerPhone: "",
    bookingDate: "",
    startTime: "",
    duration: "1",
    serviceOption: "",
    areaPreference: "",
    numberOfPeople: "2",
    requestedResourceQuantity: "1",
    customerNote: ""
};

function DinnerSet({ businessId, onClose }) {
    const [services, setServices] = useState([]);
    const [loadingServices, setLoadingServices] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [formData, setFormData] = useState(initialForm);

    // =================================================
    // 1. LẤY DANH SÁCH DỊCH VỤ
    // =================================================
    useEffect(() => {
        let isMounted = true;

        const fetchServices = async () => {
            if (!businessId || !Number.isInteger(Number(businessId))) {
                toast.error("Không tìm thấy mã quán hợp lệ.");
                setLoadingServices(false);
                return;
            }

            try {
                setLoadingServices(true);

                const response =
                    await bookingApi.getServicesByBusinessId(businessId);

                const result = response.data;

                if (!result?.success) {
                    throw new Error(
                        result?.message || "Không thể lấy danh sách dịch vụ."
                    );
                }

                const serviceList = Array.isArray(result.data)
                    ? result.data
                    : [];

                if (!isMounted) return;

                setServices(serviceList);

                if (serviceList.length > 0) {
                    setFormData(previous => ({
                        ...previous,
                        serviceId: String(serviceList[0].serviceId)
                    }));
                }
            } catch (err) {
                console.error("Lỗi lấy dịch vụ:", err);

                if (isMounted) {
                    toast.error(
                        err.response?.data?.message ||
                        err.message ||
                        "Không thể tải danh sách dịch vụ."
                    );
                }
            } finally {
                if (isMounted) {
                    setLoadingServices(false);
                }
            }
        };

        fetchServices();

        return () => {
            isMounted = false;
        };
    }, [businessId]);

    // =================================================
    // 2. DỊCH VỤ ĐƯỢC CHỌN
    // =================================================
    const selectedService = useMemo(() => {
        return services.find(
            service =>
                String(service.serviceId) === String(formData.serviceId)
        );
    }, [services, formData.serviceId]);

    const isHourly = selectedService?.billingType === "hourly";

    const hasStartTime = ["hourly", "slot"].includes(
        selectedService?.billingType
    );

    const supportsPeople = toBoolean(selectedService?.supportsPeople);
    const requiresResource = toBoolean(selectedService?.requiresResource);
    const supportsDuration = toBoolean(selectedService?.supportsDuration);

    const hasDuration = isHourly || supportsDuration;

    // =================================================
    // 3. XÁC ĐỊNH Ô SỐ LƯỢNG CẦN HIỂN THỊ
    // =================================================
    const showPeopleInput = supportsPeople;

    const showResourceQuantityInput =
        requiresResource && !supportsPeople;

    const resourceUnitName =
        selectedService?.resourceUnitName?.trim() || "tài nguyên";

    const resourceQuantityLabel =
        `Số lượng ${resourceUnitName.toLowerCase()}`;

    // =================================================
    // 4. TÍNH GIỜ KẾT THÚC DỰ KIẾN
    // =================================================
    const endTime = hasDuration
        ? calculateEndTime(formData.startTime, formData.duration)
        : "";

    // =================================================
    // 5. CẤU HÌNH TIỀN ĐẶT CỌC
    // =================================================
    const depositUnit = selectedService?.depositUnit;
    const depositValue = Number(selectedService?.depositValue ?? 0);

    // =================================================
    // 6. TÍNH TIỀN ĐẶT CỌC DỰ KIẾN
    // =================================================
    const depositEstimate = useMemo(() => {
        if (!selectedService) {
            return {
                amount: null,
                message: "Vui lòng chọn dịch vụ."
            };
        }

        if (!depositUnit || selectedService.depositValue == null) {
            return {
                amount: null,
                message: "Dịch vụ chưa có cấu hình tiền đặt cọc."
            };
        }

        if (!Number.isFinite(depositValue) || depositValue < 0) {
            return {
                amount: null,
                message: "Cấu hình tiền đặt cọc không hợp lệ."
            };
        }

        if (depositValue === 0) {
            return {
                amount: 0,
                message: "Dịch vụ không yêu cầu đặt cọc."
            };
        }

        switch (depositUnit) {
            case "FIXED":
                return {
                    amount: depositValue,
                    message: ""
                };

            case "PERSON": {
                const people = supportsPeople
                    ? Number(formData.numberOfPeople)
                    : 1;

                if (
                    !Number.isInteger(people) ||
                    people < 1 ||
                    people > 1000
                ) {
                    return {
                        amount: null,
                        message: "Vui lòng nhập số lượng người hợp lệ."
                    };
                }

                return {
                    amount: depositValue * people,
                    message: ""
                };
            }

            case "HOUR": {
                if (!hasDuration) {
                    return {
                        amount: null,
                        message: "Dịch vụ chưa hỗ trợ chọn thời lượng."
                    };
                }

                const hours = Number(formData.duration);

                if (
                    !Number.isFinite(hours) ||
                    hours <= 0 ||
                    hours > 24
                ) {
                    return {
                        amount: null,
                        message: "Vui lòng chọn thời lượng hợp lệ."
                    };
                }

                return {
                    amount: depositValue * hours,
                    message: ""
                };
            }

            case "RESOURCE":
                return {
                    amount: null,
                    message: "Quán sẽ xác định tiền cọc sau khi phân bổ tài nguyên."
                };

            default:
                return {
                    amount: null,
                    message: "Không xác định được cách tính tiền đặt cọc."
                };
        }
    }, [
        selectedService,
        depositUnit,
        depositValue,
        supportsPeople,
        hasDuration,
        formData.numberOfPeople,
        formData.duration
    ]);

    // =================================================
    // 7. ĐỔI DỊCH VỤ
    // =================================================
    const handleServiceChange = event => {
        const { value } = event.target;

        setFormData(previous => ({
            ...previous,
            serviceId: value,
            startTime: "",
            duration: "1",
            numberOfPeople: "2",
            requestedResourceQuantity: "1",
            serviceOption: "",
            areaPreference: ""
        }));
    };

    // =================================================
    // 8. CẬP NHẬT FORM
    // =================================================
    const handleChange = event => {
        const { name, value } = event.target;

        if (name === "bookingDate") {
            if (value && value < getToday()) {
                toast.error("Không thể chọn ngày đã qua.");

                setFormData(previous => ({
                    ...previous,
                    bookingDate: "",
                    startTime: ""
                }));

                return;
            }

            setFormData(previous => {
                const next = {
                    ...previous,
                    bookingDate: value
                };

                if (
                    value === getToday() &&
                    previous.startTime &&
                    previous.startTime < getCurrentTime()
                ) {
                    next.startTime = "";
                }

                return next;
            });

            return;
        }

        setFormData(previous => ({
            ...previous,
            [name]: value
        }));
    };

    // =================================================
    // 9. KIỂM TRA GIỜ KHI RỜI KHỎI INPUT
    // =================================================
    const handleStartTimeBlur = () => {
        if (!formData.startTime) return;

        if (
            !isValidStartTime(
                formData.bookingDate,
                formData.startTime
            )
        ) {
            toast.error(
                "Giờ bắt đầu không hợp lệ hoặc đã qua. Vui lòng chọn giờ khác."
            );

            setFormData(previous => ({
                ...previous,
                startTime: ""
            }));
        }
    };

    // =================================================
    // 10. KHÓA CUỘN VÀ XỬ LÝ PHÍM ESC
    // =================================================
    useEffect(() => {
        const previousOverflow = document.body.style.overflow;

        document.body.style.overflow = "hidden";

        const handleKeyDown = event => {
            if (event.key === "Escape" && !submitting) {
                onClose?.();
            }
        };

        window.addEventListener("keydown", handleKeyDown);

        return () => {
            document.body.style.overflow = previousOverflow;
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, [onClose, submitting]);

    // =================================================
    // 11. ĐÓNG MODAL
    // =================================================
    const handleClose = () => {
        if (!submitting) {
            onClose?.();
        }
    };

    // =================================================
    // 12. TẠO BOOKING VÀ CHUYỂN SANG PAYPAL
    // =================================================
    const handleSubmit = async event => {
        event.preventDefault();

        if (submitting) return;

        if (!selectedService) {
            toast.error("Vui lòng chọn dịch vụ.");
            return;
        }

        if (!formData.customerName.trim()) {
            toast.error("Vui lòng nhập họ và tên.");
            return;
        }

        if (
            !/^[0-9+\s.-]{9,15}$/.test(formData.customerPhone.trim())
        ) {
            toast.error("Số điện thoại không hợp lệ.");
            return;
        }

        if (!formData.bookingDate) {
            toast.error("Vui lòng chọn ngày đặt.");
            return;
        }

        if (formData.bookingDate < getToday()) {
            toast.error("Ngày đặt không được ở trong quá khứ.");
            return;
        }

        if (hasStartTime) {
            if (!formData.startTime) {
                toast.error("Vui lòng chọn giờ bắt đầu.");
                return;
            }

            if (
                !isValidStartTime(
                    formData.bookingDate,
                    formData.startTime
                )
            ) {
                toast.error("Giờ bắt đầu không hợp lệ hoặc đã qua.");
                return;
            }
        }

        // Kiểm tra thời lượng
        if (hasDuration) {
            const duration = Number(formData.duration);

            if (
                !Number.isFinite(duration) ||
                duration < 0.5 ||
                duration > 24
            ) {
                toast.error(
                    "Vui lòng nhập thời gian sử dụng từ 0.5 đến 24 giờ."
                );
                return;
            }

            if (!endTime) {
                toast.error("Không thể tính giờ kết thúc dự kiến.");
                return;
            }
        }

        // Kiểm tra số người
        if (showPeopleInput) {
            const people = Number(formData.numberOfPeople);

            if (
                !Number.isInteger(people) ||
                people < 1 ||
                people > 1000
            ) {
                toast.error("Số lượng người không hợp lệ.");
                return;
            }
        }

        // Kiểm tra số lượng tài nguyên
        if (showResourceQuantityInput) {
            const quantity = Number(
                formData.requestedResourceQuantity
            );

            if (
                !Number.isInteger(quantity) ||
                quantity < 1 ||
                quantity > 1000
            ) {
                toast.error(
                    `Số lượng ${resourceUnitName} không hợp lệ.`
                );
                return;
            }
        }

        // Chỉ cho phép tiếp tục khi đã có cách tính tiền cọc.
        // RESOURCE được backend tính dựa trên tài nguyên thực tế.
        if (
            depositEstimate.amount === null &&
            depositUnit !== "RESOURCE"
        ) {
            toast.error(
                depositEstimate.message ||
                "Không xác định được tiền đặt cọc."
            );
            return;
        }

        if (depositEstimate.amount === 0) {
            toast.error(
                "Dịch vụ này không có tiền đặt cọc. Vui lòng kiểm tra cấu hình đặt cọc của quán."
            );
            return;
        }

        const bookingData = {
            businessId: Number(businessId),
            serviceId: Number(selectedService.serviceId),

            customerName: formData.customerName.trim(),
            customerPhone: formData.customerPhone.trim(),

            bookingDate: formData.bookingDate,

            startTime: hasStartTime
                ? formData.startTime
                : null,

            endTime: hasDuration
                ? endTime
                : null,

            duration: hasDuration
                ? Number(formData.duration)
                : null,

            numberOfPeople: showPeopleInput
                ? Number(formData.numberOfPeople)
                : null,

            requestedResourceQuantity: showResourceQuantityInput
                ? Number(formData.requestedResourceQuantity)
                : 1,

            serviceOption:
                formData.serviceOption.trim() || null,

            areaPreference:
                formData.areaPreference.trim() || null,

            customerNote:
                formData.customerNote.trim() || null
        };

        try {
            setSubmitting(true);

            // BƯỚC 1: TẠO BOOKING
            // Backend phải tạo Booking với trạng thái pending_payment.
            const bookingResponse =
                await bookingApi.createBooking(bookingData);

            if (!bookingResponse.data?.success) {
                throw new Error(
                    bookingResponse.data?.message ||
                    "Không thể tạo yêu cầu đặt dịch vụ."
                );
            }

            const bookingResult = bookingResponse.data.data;

            const bookingId =
                bookingResult?.bookingId ??
                bookingResult?.booking?.bookingId;

            if (!bookingId || !Number.isInteger(Number(bookingId))) {
                throw new Error(
                    "Không nhận được mã Booking từ máy chủ."
                );
            }

            // BƯỚC 2: TẠO PAYPAL ORDER CHO BOOKING
            const paymentResponse =
                await bookingPaymentApi.createPayment({
                    bookingId: Number(bookingId)
                });

            if (!paymentResponse.data?.success) {
                throw new Error(
                    paymentResponse.data?.message ||
                    "Không thể tạo giao dịch thanh toán."
                );
            }

            const paymentResult = paymentResponse.data.data;

            // Nếu backend trả về trạng thái đã được duyệt,
            // gọi Capture để backend kiểm tra giao dịch.
            if (
                paymentResult?.shouldCapture === true &&
                paymentResult?.paymentId
            ) {
                const captureResponse =
                    await bookingPaymentApi.capturePayment({
                        paymentId: paymentResult.paymentId
                    });

                if (!captureResponse.data?.success) {
                    throw new Error(
                        captureResponse.data?.message ||
                        "Không thể xác nhận thanh toán."
                    );
                }

                toast.success("Thanh toán tiền đặt cọc thành công!");

                onClose?.();
                return;
            }

            // BƯỚC 3: CHUYỂN KHÁCH SANG PAYPAL
            const approveUrl = paymentResult?.approveUrl;

            if (!approveUrl) {
                throw new Error(
                    "Không nhận được đường dẫn thanh toán PayPal."
                );
            }

            // Chuyển trang sang PayPal Sandbox.
            window.location.href = approveUrl;

        } catch (err) {
            console.error("Lỗi tạo Booking hoặc thanh toán:", err);

            toast.error(
                err.response?.data?.message ||
                err.message ||
                "Không thể thực hiện thanh toán tiền đặt cọc."
            );

            setSubmitting(false);
        }
    };

    // =================================================
    // 13. GIAO DIỆN
    // =================================================
    return (
        <div
            className="booking-modal-overlay"
            onMouseDown={event => {
                if (event.target === event.currentTarget) {
                    handleClose();
                }
            }}
        >
            <div
                className="booking-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="booking-modal-title"
            >
                <button
                    type="button"
                    className="booking-modal-close"
                    onClick={handleClose}
                    disabled={submitting}
                    aria-label="Đóng"
                >
                    &times;
                </button>

                <div className="booking-modal-header">
                    <h2 id="booking-modal-title">Đặt dịch vụ</h2>
                    <p>
                        Vui lòng điền thông tin và chọn thời gian phù hợp.
                    </p>
                </div>

                {loadingServices ? (
                    <div className="booking-message">
                        Đang tải danh sách dịch vụ...
                    </div>
                ) : services.length === 0 ? (
                    <div className="booking-empty">
                        <p>Quán hiện chưa cung cấp dịch vụ đặt chỗ.</p>

                        <button
                            type="button"
                            className="booking-cancel-btn"
                            onClick={handleClose}
                        >
                            Đóng
                        </button>
                    </div>
                ) : (
                    <form
                        className="booking-form"
                        onSubmit={handleSubmit}
                    >
                        <div className="booking-form-grid">

                            <div className="booking-form-group">
                                <label htmlFor="customerName">
                                    Tên khách hàng
                                </label>

                                <input
                                    id="customerName"
                                    name="customerName"
                                    value={formData.customerName}
                                    onChange={handleChange}
                                    placeholder="Nhập họ và tên"
                                    maxLength={150}
                                    required
                                />
                            </div>

                            <div className="booking-form-group">
                                <label htmlFor="customerPhone">
                                    Số điện thoại
                                </label>

                                <input
                                    id="customerPhone"
                                    name="customerPhone"
                                    type="tel"
                                    value={formData.customerPhone}
                                    onChange={handleChange}
                                    placeholder="Nhập số điện thoại"
                                    pattern="[0-9+\\s.\\-]{9,15}"
                                    required
                                />
                            </div>

                            <div className="booking-form-group">
                                <label htmlFor="serviceId">
                                    Loại dịch vụ
                                </label>

                                <select
                                    id="serviceId"
                                    name="serviceId"
                                    value={formData.serviceId}
                                    onChange={handleServiceChange}
                                    disabled={services.length === 1}
                                    required
                                >
                                    {services.map(service => (
                                        <option
                                            key={service.serviceId}
                                            value={String(service.serviceId)}
                                        >
                                            {service.serviceName}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="booking-form-group">
                                <label htmlFor="bookingDate">
                                    Ngày đặt
                                </label>

                                <input
                                    id="bookingDate"
                                    type="date"
                                    name="bookingDate"
                                    value={formData.bookingDate}
                                    onChange={handleChange}
                                    min={getToday()}
                                    required
                                />
                            </div>

                            {hasStartTime && (
                                <div className="booking-form-group">
                                    <label htmlFor="startTime">
                                        Giờ bắt đầu
                                    </label>

                                    <input
                                        id="startTime"
                                        type="time"
                                        name="startTime"
                                        value={formData.startTime}
                                        onChange={handleChange}
                                        onBlur={handleStartTimeBlur}
                                        min={getMinStartTime(formData.bookingDate)}
                                        step="60"
                                        required
                                        disabled={!formData.bookingDate}
                                    />

                                    <small>
                                        {formData.bookingDate === getToday()
                                            ? "Chỉ được chọn giờ từ thời điểm hiện tại trở đi."
                                            : "Bạn có thể chọn giờ bắt đầu phù hợp."}
                                    </small>
                                </div>
                            )}

                            {hasDuration && (
                                <div className="booking-form-group">
                                    <label htmlFor="duration">
                                        Thời gian sử dụng (giờ)
                                    </label>

                                    <input
                                        id="duration"
                                        type="number"
                                        name="duration"
                                        value={formData.duration}
                                        onChange={handleChange}
                                        min="0.5"
                                        max="24"
                                        step="0.5"
                                        placeholder="Ví dụ: 1.5, 2.5, 3.5"
                                        required
                                    />

                                    <small>
                                        Có thể nhập thời gian từ 0.5 đến 24 giờ.
                                    </small>
                                </div>
                            )}

                            {hasDuration && (
                                <div className="booking-form-group">
                                    <label htmlFor="endTime">
                                        Giờ kết thúc dự kiến
                                    </label>

                                    <input
                                        id="endTime"
                                        type="text"
                                        value={endTime || "Chưa xác định"}
                                        readOnly
                                    />
                                </div>
                            )}

                            {showPeopleInput && (
                                <div className="booking-form-group">
                                    <label htmlFor="numberOfPeople">
                                        Số lượng người
                                    </label>

                                    <input
                                        id="numberOfPeople"
                                        type="number"
                                        name="numberOfPeople"
                                        value={formData.numberOfPeople}
                                        onChange={handleChange}
                                        min="1"
                                        max="1000"
                                        step="1"
                                        placeholder="Nhập số người"
                                        required
                                    />

                                    {requiresResource && (
                                        <small>
                                            Quán sẽ tự phân bổ bàn, phòng hoặc tài nguyên phù hợp với số người.
                                        </small>
                                    )}
                                </div>
                            )}

                            {showResourceQuantityInput && (
                                <div className="booking-form-group">
                                    <label htmlFor="requestedResourceQuantity">
                                        {resourceQuantityLabel}
                                    </label>

                                    <input
                                        id="requestedResourceQuantity"
                                        type="number"
                                        name="requestedResourceQuantity"
                                        value={formData.requestedResourceQuantity}
                                        onChange={handleChange}
                                        min="1"
                                        max="1000"
                                        step="1"
                                        placeholder={`Nhập số lượng ${resourceUnitName}`}
                                        required
                                    />

                                    <small>
                                        Quán sẽ phân bổ {resourceUnitName} cụ thể sau khi xác nhận đặt chỗ.
                                    </small>
                                </div>
                            )}

                            <div className="booking-form-group">
                                <label htmlFor="serviceOption">
                                    Yêu cầu loại tài nguyên (không bắt buộc)
                                </label>

                                <input
                                    id="serviceOption"
                                    name="serviceOption"
                                    value={formData.serviceOption}
                                    onChange={handleChange}
                                    placeholder="Ví dụ: VIP, loại cao cấp..."
                                    maxLength={150}
                                />
                            </div>

                            <div className="booking-form-group">
                                <label htmlFor="areaPreference">
                                    Không gian mong muốn
                                </label>

                                <input
                                    id="areaPreference"
                                    name="areaPreference"
                                    value={formData.areaPreference}
                                    onChange={handleChange}
                                    placeholder="Trong nhà, ngoài trời..."
                                    maxLength={150}
                                />
                            </div>

                            <div className="booking-form-group booking-form-group-full booking-deposit-preview">
                                <label htmlFor="depositAmount">
                                    Tiền đặt cọc dự kiến
                                </label>

                                <input
                                    id="depositAmount"
                                    type="text"
                                    value={
                                        depositEstimate.amount !== null
                                            ? formatVND(depositEstimate.amount)
                                            : depositEstimate.message
                                    }
                                    readOnly
                                />

                                <small>
                                    Số tiền chính thức được backend tính lại theo cấu hình đặt cọc của quán trước khi tạo giao dịch.
                                </small>
                            </div>

                            <div className="booking-form-group booking-form-group-full">
                                <label htmlFor="customerNote">
                                    Ghi chú
                                </label>

                                <textarea
                                    id="customerNote"
                                    name="customerNote"
                                    value={formData.customerNote}
                                    onChange={handleChange}
                                    placeholder="Nhập yêu cầu thêm nếu có..."
                                    rows={3}
                                    maxLength={1000}
                                />
                            </div>
                        </div>

                        <div className="booking-form-actions">
                            <button
                                type="button"
                                className="booking-cancel-btn"
                                onClick={handleClose}
                                disabled={submitting}
                            >
                                Hủy
                            </button>

                            <button
                                type="submit"
                                className="booking-submit-btn"
                                disabled={submitting}
                            >
                                {submitting
                                    ? "Đang chuyển đến PayPal..."
                                    : "Thanh toán tiền đặt cọc"}
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
}

export default DinnerSet;
