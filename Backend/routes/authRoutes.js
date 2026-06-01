const express = require('express');
const { signup, protect, verifyAccount, resendOTP, login, logout, forgotPassword, resetPassword, changePassword } = require('../controllers/authController');

const router = express.Router();

router.post('/signup', signup);
router.post('/verify', verifyAccount);
router.post('/resend-otp', resendOTP);                 
router.post('/login', login);
router.post('/logout', logout);
router.post('/forgot-password', forgotPassword);
router.patch('/reset-password', resetPassword);
router.patch('/change-password', protect, changePassword)

module.exports = router