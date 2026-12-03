import React from 'react'
import {useState} from 'react'
import {useNavigate } from 'react-router-dom';
import {FaRegEyeSlash, FaRegEye} from "react-icons/fa6";

import { toast } from 'react-toastify';

import authApi from '../../../api/authApi';

import './login.css'
import '../../auth/auth.css'


function Login ({ onClose, onSwitchToRegister, onLoginSuccess }) {
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [showPassword, setShowPassword] = useState(false)
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault()

        if (!email.trim() || !password.trim()) {
            toast.warning("Vui lòng nhập đầy đủ thông tin!");
            return;
        }

        
        try{
            const authData = {
                email: email,
                password: password,
            };

            const resultLogin = await authApi.login(authData);

            // Lưu token
            sessionStorage.setItem(
                "accessToken",
                resultLogin.data.accessToken
            );

            // Lưu thông tin người dùng
            sessionStorage.setItem(
                "user",
                JSON.stringify(resultLogin.data.user)
            );

            // Lấy danh sách vai trò của tài khoản
            const user = resultLogin.data.user;

            // Lấy danh sách vai trò của người dùng
            const roles = (user.roles || []).map(role =>
                role.roleName.toLowerCase()
            );

            // Xác định trang cần chuyển đến theo vai trò
            if (roles.includes("admin")) {
                navigate("/quan-tri-he-thong");
            } else if (roles.includes("owner")) {
                navigate("/quan-cua-toi");
            }else if (roles.includes("manage")) {
                navigate("/quan-ly-thuc-don");
            } else if (roles.includes("shipper")) {
                navigate("/giao-hang");
            } else {
                navigate("/");
            }

            toast.success(
                resultLogin.data.message || "Đăng nhập thành công!"
            );

            onLoginSuccess(resultLogin.data.user);

            setTimeout( ()=> {
                onClose();
            }, (1000));


        } catch (error) {
            toast.error(
                error.response?.data?.message || "Đăng nhập thất bại!"
            );

            console.error("Lỗi đăng nhập: ", error);
        }
    }

    return (
        <div className="login auth-overlay" onClick={onClose}>
            <div className='form-container' onClick={(e) => e.stopPropagation()}>
                <h1 className='form-title'>Đăng nhập</h1>
                <form onSubmit={handleSubmit} className='form-auth'>
                    <div className = 'form-group'>
                        <label className = 'form-label' htmlFor="email">Email</label>
                        <input 
                            className = 'form-input'
                            type="email" 
                            id="email" 
                            name="email" 
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                        />
                    </div>
                    <div className = 'form-group'>
                        <label className = 'form-label' htmlFor="password">Mật khẩu</label>
                        <div className='pw-container'>
                            <input 
                            className = 'form-input'
                            type={showPassword ? "text" : "password"} 
                            id="password" 
                            name="password" 
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            />
                            <button type='button' className='tongle-pw' onClick={() => setShowPassword(!showPassword)}>
                                {showPassword ?   <FaRegEyeSlash className='icon-eye'/> : <FaRegEye className='icon-eye'/> }
                            </button>
                        </div>
                    </div>
                    <div className = 'form-group'>
                        <button className = 'form-btn'  type="submit">Đăng nhập</button>
                    </div>
                    <div className='form-text'>Bạn chưa có tài khoản? <span className='change-form' onClick={onSwitchToRegister}>Đăng ký ngay</span></div>
                </form>
            </div>
        </div>
    )
}

export default Login