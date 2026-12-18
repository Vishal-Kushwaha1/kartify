import express from "express";
import {
  applyForSeller,
  getSellerById,
  updateProfile,
  updateSellerStore,
} from "../controllers/user.js";
import {
  attachUserSession,
  isEmailVerified,
  isUserActive,
} from "../middleware/auth.js";
import { upload } from "../utils/multer.js";
import { isSeller } from "../middleware/role.js";

const router = express.Router();

router.post(
  "/applyForSeller",
  attachUserSession,
  isEmailVerified,
  isUserActive,
  upload.fields([
    { name: "gstCertificate", maxCount: 1 },
    { name: "shopImage", maxCount: 1 },
  ]),
  applyForSeller,
);

router.patch("/profile", attachUserSession, isUserActive, updateProfile);
router.get("/store", attachUserSession, isSeller, getSellerById);
router.patch("/store", attachUserSession, isSeller, updateSellerStore);

export default router;
