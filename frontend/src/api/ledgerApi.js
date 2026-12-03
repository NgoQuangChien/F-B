
import axiosApi from './axios'

const ledgerApi = {
    // Lấy thông tin tổng quan ví tiền của quán hoặc shipper.
    getSummary: (params = {}) => axiosApi.get('ledgerRoute/summary', { params }),

    // Lấy danh sách giao dịch có hỗ trợ phân trang và lọc.
    getEntries: (params = {}) => axiosApi.get('ledgerRoute/entries', { params }),

    // Lấy thông tin chi tiết của một giao dịch.
    getEntryDetail: (entryId) => axiosApi.get(`ledgerRoute/entries/${entryId}`),
}

export default ledgerApi
