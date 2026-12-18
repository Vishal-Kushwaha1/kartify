import { pgTable } from "drizzle-orm/pg-core";

import * as t from "drizzle-orm/pg-core";
import { seller } from "./seller.js";
import { user } from "./user.js";

export const product = pgTable(
  "product",
  {
    id: t.uuid("id").primaryKey().defaultRandom(),
    name: t.text("name").notNull(),
    description: t.text("description"),
    price: t
      .numeric("price", { precision: 10, scale: 2, mode: "number" })
      .notNull(),
    stock: t.integer("stock").notNull().default(0),
    category: t.text("category").array(),
    image: t.text("image").array(),
    isActive: t.boolean("is_active").default(true).notNull(),
    embedding: t.vector("embedding", { dimensions: 768 }),
    userId: t
      .text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    sellerId: t
      .uuid("seller_id")
      .notNull()
      .references(() => seller.id, { onDelete: "cascade" }),
    createdAt: t
      .timestamp("created_at", { precision: 6, withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: t
      .timestamp("updated_at", { precision: 6, withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    t
      .index("product_embedding_idx")
      .using("hnsw", table.embedding.op("vector_cosine_ops")),
    t.index("product_active_created_idx").on(table.isActive, table.createdAt),
    t.index("product_seller_idx").on(table.sellerId),
  ],
);

export const publicProductColumns = {
  id: product.id,
  name: product.name,
  description: product.description,
  price: product.price,
  stock: product.stock,
  category: product.category,
  image: product.image,
  isActive: product.isActive,
  userId: product.userId,
  sellerId: product.sellerId,
  createdAt: product.createdAt,
  updatedAt: product.updatedAt,
};
