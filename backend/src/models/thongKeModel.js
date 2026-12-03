const {pool} = require('../config/database');

const thongKeModel = {
    allBusiness: async () => {
        const [rows] = await pool.query('SELECT COUNT(*) AS total FROM businesses');
        return rows[0].total;
    },

    getBusinessBy
}
