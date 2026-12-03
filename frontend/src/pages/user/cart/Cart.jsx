import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import useCart from "../../../stores/useCart";
import cartStore from "../../../stores/cartStore";
import businessApi from "../../../api/businessApi";

import CartItem from "../../../components/order/cart-item/CartItem";
import Checkout from "../../../components/order/checkout/Checkout";

import "./cart.css";

function Cart() {
  const navigate = useNavigate();

  const { carts, totalQuantity, totalAmount } = useCart();

  const [businessNames, setBusinessNames] = useState({});
  const [businessLoading, setBusinessLoading] = useState({});

  // QUẢN LÝ CHECKOUT MODAL
  const [showCheckout, setShowCheckout] = useState(false);
  const [selectedBusinessId, setSelectedBusinessId] = useState(null);

  // LẤY GIỎ HÀNG CỦA QUÁN ĐANG ĐƯỢC CHỌN
  const selectedBusinessCart = carts.find(
    (cart) => String(cart.businessId) === String(selectedBusinessId),
  );

  const selectedItems = selectedBusinessCart?.items || [];

  // ĐỊNH DẠNG GIÁ TIỀN
  const formatPrice = (price) => {
    return Number(price || 0).toLocaleString("vi-VN") + "đ";
  };

  // LẤY TÊN QUÁN
  useEffect(() => {
    let isMounted = true;

    const fetchBusinessNames = async () => {
      for (const businessCart of carts) {
        const businessId = businessCart.businessId;

        if (businessCart.businessName || businessNames[businessId]) {
          continue;
        }

        try {
          setBusinessLoading((prev) => ({
            ...prev,
            [businessId]: true,
          }));

          const response = await businessApi.getBusinessDetail(businessId);

          let businessData = response.data;

          if (businessData?.data) {
            businessData = businessData.data;
          }

          if (businessData?.business) {
            businessData = businessData.business;
          }

          if (Array.isArray(businessData)) {
            businessData = businessData[0] || null;
          }

          const name =
            businessData?.businessName ||
            businessData?.businessesName ||
            businessData?.name ||
            "";

          if (isMounted && name) {
            setBusinessNames((prev) => ({
              ...prev,
              [businessId]: name,
            }));
          }
        } catch (error) {
          console.error(
            "Lỗi lấy thông tin quán:",
            error.response?.data || error.message,
          );
        } finally {
          if (isMounted) {
            setBusinessLoading((prev) => ({
              ...prev,
              [businessId]: false,
            }));
          }
        }
      }
    };

    fetchBusinessNames();

    return () => {
      isMounted = false;
    };
  }, [carts, businessNames]);

  // TỰ ĐỘNG ĐÓNG CHECKOUT NẾU GIỎ HÀNG ĐÃ BỊ XÓA
  useEffect(() => {
    if (showCheckout && (!selectedBusinessCart || selectedItems.length === 0)) {
      setShowCheckout(false);
      setSelectedBusinessId(null);
    }
  }, [showCheckout, selectedBusinessCart, selectedItems.length]);

  // XÓA TẤT CẢ GIỎ HÀNG
  const handleClearCart = () => {
    if (carts.length === 0) {
      return;
    }

    const confirmed = window.confirm("Bạn có chắc muốn xóa toàn bộ giỏ hàng?");

    if (confirmed) {
      cartStore.clearCart();

      setShowCheckout(false);
      setSelectedBusinessId(null);
    }
  };

  // XÓA GIỎ HÀNG CỦA MỘT QUÁN
  const handleRemoveBusinessCart = (businessId, businessName) => {
    const confirmed = window.confirm(
      `Bạn có chắc muốn xóa toàn bộ món của "${businessName}"?`,
    );

    if (!confirmed) {
      return;
    }

    const result = cartStore.removeBusinessCart(businessId);

    if (!result.success) {
      alert(result.message);
      return;
    }

    if (String(selectedBusinessId) === String(businessId)) {
      setShowCheckout(false);
      setSelectedBusinessId(null);
    }
  };

  // MỞ CHECKOUT MODAL
  const handleCheckout = (businessId, items) => {
    if (!items || items.length === 0) {
      alert("Giỏ hàng đang trống.");
      return;
    }

    setSelectedBusinessId(businessId);
    setShowCheckout(true);
  };

  // ĐÓNG CHECKOUT MODAL
  const handleCloseCheckout = () => {
    setShowCheckout(false);
    setSelectedBusinessId(null);
  };

  // GIỎ HÀNG TRỐNG
  if (carts.length === 0) {
    return (
      <div className="cart-page">
        <div className="cart-empty">
          <div className="cart-empty-icon">🛒</div>

          <h2>Giỏ hàng của bạn đang trống</h2>

          <p>
            Hãy khám phá thực đơn và thêm những món ăn yêu thích vào giỏ hàng
            nhé!
          </p>

          <button type="button" onClick={() => navigate("/")}>
            Tiếp tục
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="cart-page">
      <div className="cart-container">
        {/* TIÊU ĐỀ */}
        <div className="cart-title">
          <div>
            <h2>Giỏ hàng của bạn</h2>

            <p>
              Bạn đang có {totalQuantity} sản phẩm từ {carts.length} quán.
            </p>
          </div>

          <button
            type="button"
            className="cart-clear-btn"
            onClick={handleClearCart}
          >
            Xóa tất cả
          </button>
        </div>

        {/* DANH SÁCH GIỎ HÀNG */}
        <div className="cart-business-list">
          {carts.map((businessCart) => {
            const businessId = businessCart.businessId;
            const items = businessCart.items || [];

            const businessName =
              businessCart.businessName ||
              businessNames[businessId] ||
              (businessLoading[businessId]
                ? "Đang tải tên quán..."
                : "Chưa có tên quán");

            // TÍNH TỔNG SỐ LƯỢNG VÀ TIỀN
            let quantity = 0;
            let amount = 0;

            for (const item of items) {
              quantity += Number(item.quantity || 0);

              amount += Number(item.price || 0) * Number(item.quantity || 0);
            }

            return (
              <div className="cart-business-card" key={businessId}>
                {/* TÊN QUÁN */}
                <div className="cart-business-header">
                  <div>
                    <h3>{businessName}</h3>

                    <span>{items.length} loại món</span>
                  </div>

                  <button
                    type="button"
                    className="cart-remove-business"
                    onClick={() =>
                      handleRemoveBusinessCart(businessId, businessName)
                    }
                  >
                    Xóa quán
                  </button>
                </div>

                {/* NỘI DUNG: MÓN ĂN + ĐƠN HÀNG */}
                <div className="cart-business-content">
                  {/* DANH SÁCH MÓN */}
                  <div className="cart-list">
                    {items.map((item) => (
                      <CartItem
                        key={`${businessId}-${item.dishId}-${item.dishSizeId ?? "default"}`}
                        item={{
                          ...item,
                          businessId,
                        }}
                      />
                    ))}
                  </div>

                  {/* THÔNG TIN ĐƠN HÀNG */}
                  <div className="cart-summary">
                    <h4>Thông tin đơn hàng</h4>

                    <div className="cart-summary-row">
                      <span>Số lượng</span>

                      <strong>{quantity} món</strong>
                    </div>

                    <div className="cart-summary-row">
                      <span>Số loại món</span>

                      <strong>{items.length}</strong>
                    </div>

                    <div className="cart-summary-row">
                      <span>Tạm tính</span>

                      <strong>{formatPrice(amount)}</strong>
                    </div>

                    <div className="cart-summary-total">
                      <span>Tổng tiền</span>

                      <strong>{formatPrice(amount)}</strong>
                    </div>

                    <button
                      type="button"
                      className="cart-checkout-btn"
                      onClick={() => handleCheckout(businessId, items)}
                    >
                      Đặt hàng
                    </button>

                    <button
                      type="button"
                      className="cart-continue-btn"
                      onClick={() =>
                        navigate(
                          `/thong-tin-chi-tiet-quan/${businessId}/thuc-don`,
                        )
                      }
                    >
                      Tiếp tục chọn món
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* TỔNG TIỀN TẤT CẢ GIỎ HÀNG */}
        <div className="cart-summary-total-all">
          <span>Tổng tiền tất cả giỏ hàng</span>

          <strong>{formatPrice(totalAmount)}</strong>
        </div>
      </div>

      {/* CHECKOUT MODAL */}
      {showCheckout && selectedBusinessCart && (
        <Checkout
          isOpen={true}
          businessId={selectedBusinessId}
          orderType="cart"
          items={selectedItems}
          onClose={handleCloseCheckout}
        />
      )}
    </div>
  );
}

export default Cart;
