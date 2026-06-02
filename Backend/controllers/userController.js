const User = require("../models/userModel.js");
const customError = require("../utils/customError.js");
const asyncErrorHandler = require("../utils/asyncErrorHandler.js");
const getDataUri = require("../utils/datauri.js");
const { uploadToCloudinary } = require("../utils/cloudinary.js");

const getProfile = asyncErrorHandler(async (req, res, next) => {
  const { id } = req.params;

  const user = await User.findById(id)
    .select(
      "-password -otp -otpExpires -resetPasswordOTP -resetPasswordOTPExpires -passwordConfirm",
    )
    .populate({
      path: "posts",
      options: {
        sort: { createdAt: -1 },
      },
    });

  if (!user) {
    return next(new customError("User not found", 404));
  }

  const isOwner = req.user && req.user._id.equals(user._id);
  if (isOwner) {
    await user.populate({
      path: "savedPosts",
      options: { sort: { createdAt: -1 } },
    });
  }

  res.status(200).json({
    status: "success",
    data: {
      user,
    },
  });
});

const editProfile = asyncErrorHandler(async (req, res, next) => {
  const userId = req.user.id;
  const { bio } = req.body;
  const profilePicture = req.file;

  let cloudResponse;
  if (profilePicture) {
    const fileUri = getDataUri(profilePicture);
    cloudResponse = await uploadToCloudinary(fileUri);
  }

  const user = await User.findById(userId).select("-password");
  if (!user) {
    return next(new customError("User not found.", 404));
  }

  if (bio) user.bio = bio;
  if (profilePicture) user.profilePicture = cloudResponse.secure_url;

  await user.save({ validateBeforeSave: false });

  return res.status(200).json({
    status: "success",
    message: "Profile Updated.",
    data: {
      user,
    },
  });
});

const suggestedUsers = asyncErrorHandler(async (req, res, next) => {
  const users = await User.find({
    _id: { $ne: req.user.id, $nin: req.user.following },
  }).select(
    "-password -otp -otpExpires -resetPasswordOTP -resetPasswordOTPExpires -passwordConfirm",
  );

  res.status(200).json({
    status: "success",
    data: {
      users,
    },
  });
});

const toggleFollow = asyncErrorHandler(async (req, res, next) => {
  const targetId = req.params.id;
  if (req.user.id.toString() === targetId) {
    return next(new customError("You cannot follow/unfollow yourself", 400));
  }
  const targetUser = await User.findById(targetId);
  if (!targetUser) {
    return next(new customError("User not found", 404));
  }

  const isFollowing = targetUser.followers.includes(req.user.id);
  if (isFollowing) {
    await User.findByIdAndUpdate(targetId, {
      $pull: { followers: req.user.id },
    });
    await User.findByIdAndUpdate(req.user.id, {
      $pull: { following: targetId },
    });
  } else {
    await User.findByIdAndUpdate(targetId, {
      $push: { followers: req.user.id },
    });
    await User.findByIdAndUpdate(req.user.id, {
      $push: { following: targetId },
    });
  }

  res.status(200).json({
    status: "success",
    message: isFollowing ? "Unfollowed successfully" : "Followed successfully",
  });
});

const deleteUser = asyncErrorHandler(async (req, res, next) => {
  const userId = req.user.id;

  const posts = await Post.find({ user: userId });
  for (const post of posts) {
    if (post.image.publicId) {
      await cloudinary.uploader.destroy(post.image.publicId);
    }
    await Comment.deleteMany({ post: post._id });
  }
  await Post.deleteMany({ user: userId });

  await User.updateMany(
    { followers: userId },
    { $pull: { followers: userId } },
  );
  await User.updateMany(
    { following: userId },
    { $pull: { following: userId } },
  );

  await User.updateMany(
    { savedPosts: { $in: posts.map((p) => p._id) } },
    { $pull: { savedPosts: { $in: posts.map((p) => p._id) } } },
  );

  await User.findByIdAndDelete(userId);

  res.cookie("token", "loggedout", {
    expires: new Date(Date.now() + 10 * 1000),
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "Lax",
  });

  res.status(200).json({
    status: "success",
    message: "Account deleted successfully",
  });
});

const searchUsers = asyncErrorHandler(async (req, res, next) => {
  const { username } = req.query;
  if (!username) {
    return next(new customError("User name is required", 400));
  }

  const users = await User.find({
    username: { $regex: query, $options: "i" },
  }).select("_id username profilePicture");

  res.status(200).json({
    status: "success",
    data: { users },
  });
});

module.exports = {
  getProfile,
  editProfile,
  suggestedUsers,
  toggleFollow,
  deleteUser,
  searchUsers,
};
