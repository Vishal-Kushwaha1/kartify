import { desc, eq } from "drizzle-orm";
import { db } from "../db/db.js";
import { supportTicket } from "../models/supportTicket.js";
import { user as userTable } from "../models/user.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const createTicket = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const { subject, category, message, orderId } = req.body as {
    subject?: string;
    category?: "order" | "payment" | "product" | "account" | "other";
    message?: string;
    orderId?: string;
  };

  if (!subject?.trim() || !message?.trim()) {
    throw new ApiError(400, "Subject and message are required");
  }

  const validCategories = ["order", "payment", "product", "account", "other"];
  const safeCategory =
    category && validCategories.includes(category) ? category : "other";

  const [created] = await db
    .insert(supportTicket)
    .values({
      userId: user.id,
      role: user.role || "user",
      subject: subject.trim(),
      category: safeCategory,
      message: message.trim(),
      orderId: orderId?.trim() || null,
    })
    .returning();

  return res
    .status(201)
    .json(new ApiResponse(201, created, "Support ticket created"));
});

export const getMyTickets = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) throw new ApiError(401, "Unauthorized");

  const tickets = await db
    .select()
    .from(supportTicket)
    .where(eq(supportTicket.userId, user.id))
    .orderBy(desc(supportTicket.createdAt));

  return res.json(new ApiResponse(200, tickets, "Tickets fetched"));
});

export const getAllTicketsAdmin = asyncHandler(async (_req, res) => {
  const rows = await db
    .select({
      ticket: supportTicket,
      user: {
        id: userTable.id,
        name: userTable.name,
        email: userTable.email,
        role: userTable.role,
      },
    })
    .from(supportTicket)
    .leftJoin(userTable, eq(supportTicket.userId, userTable.id))
    .orderBy(desc(supportTicket.createdAt));

  return res.json(new ApiResponse(200, rows, "All support tickets fetched"));
});

export const replyToTicketAdmin = asyncHandler(async (req, res) => {
  const { id } = req.params as { id: string };
  const { status, adminReply } = req.body as {
    status?: "open" | "in_progress" | "resolved";
    adminReply?: string;
  };

  if (!id) throw new ApiError(400, "Ticket ID is required");

  const updates: Partial<typeof supportTicket.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (status && ["open", "in_progress", "resolved"].includes(status)) {
    updates.status = status;
  }
  if (adminReply !== undefined) {
    updates.adminReply = adminReply.trim();
  }

  const [updated] = await db
    .update(supportTicket)
    .set(updates)
    .where(eq(supportTicket.id, id))
    .returning();

  if (!updated) throw new ApiError(404, "Ticket not found");

  return res.json(new ApiResponse(200, updated, "Ticket updated"));
});
