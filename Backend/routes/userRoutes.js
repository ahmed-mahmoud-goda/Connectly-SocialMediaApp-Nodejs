const express = require('express');
const { getProfile,editProfile, suggestedUsers, toggleFollow, deleteUser, searchUsers } = require('../controllers/userController');
const { protect } = require('../controllers/authController');
const { upload } = require('../configs/multer');

const router = express.Router();

router.route('/suggested-users')
        .get(protect, suggestedUsers);

router.route('/me')
        .delete(protect, deleteUser);

router.route('/search')
        .get(protect, searchUsers);

router.route('/:id')
        .get(getProfile)
        .patch(protect, upload.single("profilePicture"),editProfile);

router.route('/:id/follow')
        .post(protect, toggleFollow);

module.exports = router;