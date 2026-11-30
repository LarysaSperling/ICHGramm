import express from "express";

import authMiddleware from "../middlewares/authMiddleware.js";
import validateObjectId from "../middlewares/validateObjectId.js";
import upload from "../middlewares/uploadMiddleware.js";
import validationMiddleware from "../middlewares/validationMiddleware.js";
import {
  searchUsersValidator,
  updateProfileValidator,
} from "../validators/userValidator.js";

import {
  getProfile,
  updateProfile,
  searchUsers,
  getMyPosts,
  getUserById,
  toggleSavedPost,
  getSavedPosts,
  getShareUsers,
} from "../controllers/userController.js";

const router = express.Router();

router.param("postId", validateObjectId);
router.param("id", validateObjectId);

router.get(
  "/profile",
  authMiddleware,
  getProfile,
);

router.put(
  "/profile",
  authMiddleware,
  // Before the validators: it reads the fields of the multipart form.
  // The file stays in memory until updateProfile uploads it.
  upload.single("avatar"),
  updateProfileValidator,
  validationMiddleware,
  updateProfile,
);

router.get(
  "/profile/posts",
  authMiddleware,
  getMyPosts,
);

router.get(
  "/me/posts",
  authMiddleware,
  getMyPosts,
);

router.get(
  "/search",
  authMiddleware,
  searchUsersValidator,
  validationMiddleware,
  searchUsers,
);

router.get(
  "/share-list",
  authMiddleware,
  getShareUsers,
);

router.get(
  "/saved",
  authMiddleware,
  getSavedPosts,
);

router.post(
  "/saved/:postId",
  authMiddleware,
  toggleSavedPost,
);

router.get(
  "/:id",
  authMiddleware,
  getUserById,
);

export default router;