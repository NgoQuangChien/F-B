import { useRoutes } from "react-router-dom";

import Home from "../pages/home/Home";

// Admin
import ProfileModeration from "../pages/admin/profile-moderation/ProfileModeration";
import ManageSupport from "../pages/admin/manage-support/ManageSupport";
import Statistical from "../pages/admin/statistical/Statistical";

// Businesses
import MyBusinesses from "../pages/businesses/my-businesses/MyBusinesses";
import InfoBusinesses from "../pages/businesses/info-businesses/InfoBusinesses";
import ManagerEmployee from "../pages/businesses/manage-employee/ManageEmployee";
import ManageBooking from "../pages/businesses/manage-booking/ManageBooking";
import ManageMenu from "../pages/businesses/manage-menu/ManageMenu";
import ManageOrder from "../pages/businesses/manage-order/ManageOrder";
import Wallet from "../pages/wallets/wallet/Wallet";

// User
import BusinessesProfile from "../pages/user/businesses-profile/BusinessesProfile";
import ShipperProfile from "../pages/user/shipper-profile/ShipperProfile";
import MyOrder from "../pages/user/my-order/MyOrder";
import Introduce from "../pages/user/businesses-detail/introduce/Introduce";
import Menu from "../pages/user/businesses-detail/menu/Menu";
import Evaluate from "../pages/user/businesses-detail/evaluate/Evaluate";
import Delivery from "../pages/shipper/delivery/Delivery";
import Search from "../pages/user/search/Search";
import Food from "../pages/user/food/Food";
import Favorite from "../pages/user/favorite/Favorite";
import Cart from "../pages/user/cart/Cart";

// PayPal
import PayPalAccount from "../pages/paypal/paypal-account/PaypalAccount";
import PayPalCallback from "../pages/paypal/paypal-callback/PaypalCallback";
import PayPalSuccess from "../pages/paypal/paypal-success/PaypalSuccess";

// Layout
import Layout from "../components/layout/layout/Layout";
import ManagerLayout from "../components/layout/manage-layout/ManageLayout";
import BusinessesDetailLayout from "../components/layout/businesses-detail-layout/BusinessesDetaillayout";

// Route bảo vệ
import ProtectedRoute from "./ProtectedRouter";

function AppRouter() {
  const routes = useRoutes([
    {
      element: <Layout />,
      children: [

        // 1. PUBLIC ROUTES - KHÔNG CẦN ĐĂNG NHẬP
    
        {
          path: "/",
          element: <Home />,
        },
        {
          path: "/thuc-don",
          element: <Menu />,
        },
        {
          path: "/food&drink",
          element: <Food />,
        },
        {
          path: "/tim-kiem",
          element: <Search />,
        },

        // Chi tiết quán
        {
          path: "/thong-tin-chi-tiet-quan/:businessId",
          element: <BusinessesDetailLayout />,
          children: [
            {
              index: true,
              element: <Introduce />,
            },
            {
              path: "thuc-don",
              element: <Menu />,
            },
            {
              path: "danh-gia",
              element: <Evaluate />,
            },
          ],
        },

        // Các trang callback thanh toán
        {
          path: "/paypal/callback",
          element: <PayPalCallback />,
        },
        {
          path: "/paypal/success",
          element: <PayPalSuccess />,
        },
        {
          path: "/booking/payment/success",
          element: <PayPalSuccess />,
        },


        // 2. ROUTES - CẦN ĐĂNG NHẬP


        {
          element: <ProtectedRoute />,
          children: [
            {
              path: "/don-hang-cua-toi",
              element: <MyOrder />,
            },
            {
              path: "/gio-hang",
              element: <Cart />,
            },
            {
              path: "/yeu-thich",
              element: <Favorite />,
            },
            {
              path: "/dang-ky-ho-so-quan",
              element: <BusinessesProfile />,
            },
            {
              path: "/dang-ky-ho-so-giao-hang",
              element: <ShipperProfile />,
            },

            {
                path: "/vi-cua-toi",
                element: <Wallet />,
            },
          ],
          
        },


        // 3. ROUTES - DÀNH CHO OWNER / MANAGE

        {
          element: <ProtectedRoute allowedRoles={["owner", "manage"]} />,
          children: [
            {
              path: "/quan-cua-toi",
              element: <MyBusinesses />,
            },

            {
              path: "/cap-nhat-ho-so-quan/:businessId",
              element: <BusinessesProfile />,
            },

            {
              path: "/lien-ket-pay-pal",
              element: <PayPalAccount />,
            },

            {
              path: "/thong-tin-quan/:id",
              element: <ManagerLayout />,
              children: [
                {
                  index: true,
                  element: <ManageMenu />,
                },
                {
                  path: "thong-tin-quan",
                  element: <InfoBusinesses />,
                },
                {
                  path: "quan-ly-thuc-don",
                  element: <ManageMenu />,
                },
                {
                  path: "quan-ly-dat-cho",
                  element: <ManageBooking />,
                },
                {
                  path: "quan-ly-don-hang",
                  element: <ManageOrder />,
                },
                {
                  path: "quan-ly-nhan-vien",
                  element: <ManagerEmployee />,
                },
                {
                  path: "danh-gia-va-phan-hoi",
                  element: <Evaluate />,
                },
                {
                  path: "lien-ket-pay-pal",
                  element: <PayPalAccount />,
                },
              ],
            },
          ],
        },

   
        // 4. ROUTES - DÀNH CHO SHIPPER


        {
          element: <ProtectedRoute allowedRoles={["shipper"]} />,
          children: [
            {
              path: "/giao-hang",
              element: <Delivery />,
            },
          ],
        },


        // 5. ROUTES - DÀNH CHO ADMIN


        {
          element: <ProtectedRoute allowedRoles={["admin"]} />,
          children: [
            {
              path: "/quan-tri-he-thong",
              children: [
                {
                  index: true,
                  element: <ProfileModeration />,
                },
                {
                  path: "quan-ly-ho-tro",
                  element: <ManageSupport />,
                },

                {
                  path: "thong-ke",
                  element: <Statistical />,
                },
              ],
            },
          ],
        },
      ],
    },
  ]);

  return routes;
}

export default AppRouter;
