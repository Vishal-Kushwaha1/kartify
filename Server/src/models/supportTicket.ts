import { pgTable } from "drizzle-orm/pg-core";
import * as t from "drizzle-orm/pg-core";
import { user } from "./user.js";

export const ticketStatusEnum = t.pgEnum("ticket_status", [
  "open",
  "in_progress",
  "resolved",
]);

export const ticketCategoryEnum = t.pgEnum("ticket_category", [
  "order",
  "payment",
  "product",
  "account",
  "other",
]);

export const supportTicket = pgTable("support_ticket", {
  id: t.uuid("id").primaryKey().defaultRandom(),
  userId: t
    .text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  role: t.text("role").notNull().default("user"),
  subject: t.text("subject").notNull(),
  category: ticketCategoryEnum("category").notNull().default("other"),
  message: t.text("message").notNull(),
  orderId: t.text("order_id"),
  status: ticketStatusEnum("status").notNull().default("open"),
  adminReply: t.text("admin_reply"),
  createdAt: t
    .timestamp("created_at", { precision: 6, withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: t
    .timestamp("updated_at", { precision: 6, withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
