const User = require("../models/userModel.js");
const customError = require("../utils/customError.js");
const asyncErrorHandler = require("../utils/asyncErrorHandler.js");
const generateOTP = require("../utils/generateOTP.js");
const jwt = require("jsonwebtoken");
const fs = require("fs");
const path = require("path");
const sendEmail = require("../utils/email.js");
const bcrypt = require("bcryptjs");

const loadTemplate = (tempName, replacement) => {
  const tempPath = path.join(__dirname, "../templates", tempName);
  let source = fs.readFileSync(tempPath, "utf-8");
  Object.keys(replacement).forEach((key) => {
    source = source.replaceAll(`{{${key}}}`, replacement[key]);
  });
  return source;
};

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES,
  });
};

const hashOTP = async (otp) => await bcrypt.hash(otp, 12);

const createSendToken = (user, statusCode, res, message) => {
  const token = generateToken(user._id);
  const cookieOptions = {
    expires: new Date(
      Date.now() + process.env.JWT_COOKIE_EXPIRES * 24 * 60 * 60 * 1000,
    ),
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "Lax",
  };
  res.cookie("token", token, cookieOptions);
  user.password = undefined;
  user.otp = undefined;
  res.status(statusCode).json({
    status: "success",
    message,
    token,
    data: {
      user,
    },
  });
};

const protect = asyncErrorHandler(async (req, res, next) => {
  const token = req.cookies.token || req.headers.authorization?.split(" ")[1];
  if (!token) {
    return next(new customError("You are not logged in", 401));
  }

  const decoded = jwt.verify(token, process.env.JWT_SECRET);

  const user = await User.findById(decoded.id);
  if (!user) {
    return next(new customError("User not found", 401));
  }

  if (user.passwordChangedAt) {
    const changedAt = parseInt(user.passwordChangedAt.getTime() / 1000, 10);
    if (decoded.iat < changedAt) {
      return next(
        new customError("Password recently changed. Please log in again.", 401),
      );
    }
  }

  if (!user.isVerified) {
    return next(new customError("Please verify your account", 403));
  }
  req.user = user;
  next();
});

const signup = asyncErrorHandler(async (req, res, next) => {
  const { username, email, password, passwordConfirm } = req.body;

  const otp = generateOTP();
  const otpExpires = Date.now() + 24 * 60 * 60 * 1000;
  const newUser = await User.create({
    username,
    email,
    password,
    passwordConfirm,
    otp: await hashOTP(otp),
    otpExpires,
  });

  const htmlTemplate = loadTemplate("otp.html", {
    title: "OTP Verification",
    username: newUser.username,
    otp,
    message: "Your one-time password (OTP) for account verification is: ",
  });

  try {
    await sendEmail({
      email: newUser.email,
      subject: "OTP for Email Verification",
      html: htmlTemplate,
    });

    createSendToken(
      newUser,
      200,
      res,
      "Registration Successful, Check your email for otp verification",
    );
  } catch (error) {
    await User.findByIdAndDelete(newUser.id);
    return next(
      new customError(
        "There is an error occured during creating the account. Please try again later.",
        500,
      ),
    );
  }
});

const verifyAccount = asyncErrorHandler(async (req, res, next) => {
  const { email, otp } = req.body;
  if (!email || !otp) {
    return next(new customError("Email and OTP are required", 400));
  }
  const user = await User.findOne({ email });
  if (!user) {
    return next(new customError("User not found", 404));
  }
  if (user.isVerified) {
    return next(new customError("Account already verified", 400));
  }
  if (Date.now() > user.otpExpires) {
    return next(
      new customError("OTP has expired. Please request a new OTP", 400),
    );
  }
  if (!(await user.compareOTP(otp, user.otp))) {
    return next(new customError("Invalid OTP", 400));
  }
  user.isVerified = true;
  user.otp = undefined;
  user.otpExpires = undefined;
  await user.save({ validateBeforeSave: false });
  createSendToken(user, 200, res, "Email has been verified");
});

const resendOTP = asyncErrorHandler(async (req, res, next) => {
  const { email } = req.body;
  if (!email) {
    return next(new customError("Email is required", 400));
  }
  const user = await User.findOne({ email });
  if (!user) {
    return next(new customError("User not found", 404));
  }
  if (user.isVerified) {
    return next(new customError("Account already verified", 400));
  }
  const otp = generateOTP();
  user.otp = await hashOTP(otp);
  user.otpExpires = Date.now() + 24 * 60 * 60 * 1000;
  await user.save({ validateBeforeSave: false });

  const htmlTemplate = loadTemplate("otp.html", {
    title: "OTP Verification",
    username: user.username,
    otp,
    message: "Your one-time password (OTP) for account verification is: ",
  });
  try {
    await sendEmail({
      email: user.email,
      subject: "OTP for Email Verification",
      html: htmlTemplate,
    });
    res
      .status(200)
      .json({
        status: "success",
        message: "A new OTP has been sent to your Email",
      });
  } catch (error) {
    user.otp = undefined;
    user.otpExpires = undefined;
    await user.save({ validateBeforeSave: false });
    return next(
      new customError("Error sending OTP. Please try again later.", 500),
    );
  }
});

const login = asyncErrorHandler(async (req, res, next) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return next(new customError("Please enter your email and password", 400));
  }
  const user = await User.findOne({ email: email }).select("+password");

  if (!user || !(await user.comparePassword(password))) {
    return next(new customError("Incorrect email or password", 400));
  }
  if (!user.isVerified) {
    return next(new customError("Account not verified", 403));
  }
  createSendToken(user, 200, res, "Login Successful");
});

const logout = asyncErrorHandler(async (req, res, next) => {
  res.cookie("token", "loggedout", {
    expires: new Date(Date.now() + 10 * 1000),
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "Lax",
  });
  res.status(200).json({
    status: "success",
    message: "Logged out successfully.",
  });
});

const forgotPassword = asyncErrorHandler(async (req, res, next) => {
  const { email } = req.body;
  const user = await User.findOne({ email });
  if (!user) {
    return next(new customError("No user found", 404));
  }
  const otp = generateOTP();
  const resetExpires = Date.now() + 24 * 60 * 60 * 1000;
  user.resetPasswordOTP = await hashOTP(otp);
  user.resetPasswordOTPExpires = resetExpires;
  await user.save({ validateBeforeSave: false });

  const htmlTemplate = loadTemplate("otp.html", {
    title: "Reset Password OTP",
    username: user.username,
    otp,
    message: "Your password reset OTP is:",
  });

  try {
    await sendEmail({
      email: user.email,
      subject: "Password reset OTP (Valid for 24 hours)",
      html: htmlTemplate,
    });
    res.status(200).json({
      status: "success",
      message: "Password reset otp is sent to your email",
    });
  } catch (err) {
    user.resetPasswordOTP = undefined;
    user.resetPasswordOTPExpires = undefined;
    await user.save({ validateBeforeSave: false });
    return next(
      new customError(
        "There was an error sending the email. Try again later.",
        500,
      ),
    );
  }
});

const resetPassword = asyncErrorHandler(async (req, res, next) => {
  const { email, otp, password, passwordConfirm } = req.body;
  const user = await User.findOne({
    email,
    resetPasswordOTPExpires: { $gt: Date.now() },
  });
  if (!user || !(await user.compareOTP(otp, user.resetPasswordOTP))) {
    return next(new customError("Invalid or expired OTP", 400));
  }

  user.password = password;
  user.passwordConfirm = passwordConfirm;
  user.resetPasswordOTP = undefined;
  user.resetPasswordOTPExpires = undefined;

  await user.save();
  createSendToken(user, 200, res, "Password reset successfully");
});

const changePassword = asyncErrorHandler(async (req, res, next) => {
  const { currentPassword, newPassword, newPasswordConfirm } = req.body;

  const user = await User.findById(req.user._id).select("+password");
  if (!user) {
    return next(new customError("User not found", 404));
  }
  if (!(await user.comparePassword(currentPassword))) {
    return next(new customError("Incorrect current password", 400));
  }

  user.password = newPassword;
  user.passwordConfirm = newPasswordConfirm;

  await user.save();
  createSendToken(user, 200, res, "Password changed successfully");
});

module.exports = {
  protect,
  signup,
  verifyAccount,
  resendOTP,
  login,
  logout,
  forgotPassword,
  resetPassword,
  changePassword,
};
