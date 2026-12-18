import express from "express";
import {
  createTicket,
  getAllTicketsAdmin,
  getMyTickets,
  replyToTicketAdmin,
} from "../controllers/support.js";
import { attachUserSession, isUserActive } from "../middleware/auth.js";
import { isAdmin } from "../middleware/role.js";

const router = express.Router();

router.use(attachUserSession, isUserActive);

router.post("/", createTicket);
router.get("/my", getMyTickets);

// Admin routes
router.get("/admin", isAdmin, getAllTicketsAdmin);
router.patch("/admin/:id", isAdmin, replyToTicketAdmin);

export default router;
