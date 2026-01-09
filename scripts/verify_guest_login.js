const axios = require('axios');
const API_URL = 'http://localhost:3000/auth';

async function testGuestLogin() {
    try {
        console.log('Testing Guest Login...');
        const res = await axios.post(`${API_URL}/guest`);
        console.log('Status:', res.status);
        console.log('User Role:', res.data.user.role);

        if (res.data.user.role === 'GUEST') {
            console.log('PASS: Guest role assigned correctly.');
        } else {
            console.error('FAIL: Guest role is', res.data.user.role);
            process.exit(1);
        }
    } catch (err) {
        console.error('Guest Login Failed:', err.response?.data || err.message);
        process.exit(1);
    }
}

testGuestLogin();
