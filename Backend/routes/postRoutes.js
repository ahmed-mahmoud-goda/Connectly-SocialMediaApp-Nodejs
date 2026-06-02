const express = require('express');
const { protect } = require('../controllers/authController');
const { createPost, getAllPosts, getUserPosts, toggleSavePost, deletePost, toggleLikePost, addComment } = require('../controllers/postController');
const upload = require('../configs/multer');

const router = express.Router();

router.route("/")
    .post(protect, upload.single("image"), createPost)
    .get(protect, getAllPosts)

router.route("/user/:id")
    .get(protect, getUserPosts)

router.route("/:id")
    .delete(protect, deletePost)

router.route("/:id/save")
    .post(protect, toggleSavePost)

router.route("/:id/like")
    .post(protect, toggleLikePost)

router.route("/:id/comments")  
    .post(protect, addComment)

module.exports = router