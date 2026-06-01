const mongoose = require("mongoose");
const validator = require("validator");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: [true, "Please add Username"],
      unique: true,
      trim: true,
      minlength: 3,
      maxlength: 30,
      index: true,
    },
    email: {
      type: String,
      required: [true, "Please add Email"],
      unique: true,
      lowercase: true,
      validate: [validator.isEmail, "Please provide valid Email"],
    },
    password: {
      type: String,
      required: [true, "Please provide Password"],
      minlength: [8, "Minimum Length is 8 characters"],
      select: false,
    },
    passwordConfirm: {
      type: String,
      required: [true, "Please confirm your Password"],
      validate: {
        validator: function (el) {
          if (el === undefined) return true;
          return el === this.password;
        },
        message: "Password not the same",
      },
    },
    passwordChangedAt: {
      type: Date,
    },
    profilePicture: {
      type: String,
    },
    bio: {
      type: String,
      maxlength: 150,
      default: "",
    },
    followers: [
        { type: mongoose.Schema.Types.ObjectId, ref: "User" }
    ],
    following: [
        { type: mongoose.Schema.Types.ObjectId, ref: "User" }
    ],
    posts: [
        { type: mongoose.Schema.Types.ObjectId, ref: "Post" }
    ],
    savedPosts: [
        { type: mongoose.Schema.Types.ObjectId, ref: "Post" }
    ],
    isVerified: {
      type: Boolean,
      default: false,
    },
    otp: {
      type: String,
      default: null,
    },
    otpExpires: {
      type: Date,
      default: null,
    },
    resetPasswordOTP: {
      type: String,
      default: null,
    },
    resetPasswordOTPExpires: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

userSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  this.password = await bcrypt.hash(this.password, 12);
  this.passwordConfirm = undefined;
  if (!this.isNew) {
    this.passwordChangedAt = Date.now() - 1000;
  }
  next();
});

userSchema.methods.comparePassword = async function (pass) {
  return await bcrypt.compare(pass, this.password);
};

userSchema.methods.compareOTP = async function(otp,storedOTP){
  return await bcrypt.compare(otp,storedOTP);
}

const User = mongoose.model("User", userSchema);
module.exports = User;
