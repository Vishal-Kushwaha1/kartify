import express from "express";
import {
  chatAssistant,
  generateProductListing,
  getReviewSummary,
} from "../controllers/ai.js";
import { attachUserSession } from "../middleware/auth.js";
import { isSeller } from "../middleware/role.js";

const router = express.Router();

router.post("/chat", chatAssistant);
router.get("/review-summary/:productId", getReviewSummary);
router.post(
  "/generate-listing",
  attachUserSession,
  isSeller,
  generateProductListing,
);

export default router;
