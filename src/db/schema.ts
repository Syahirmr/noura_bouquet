import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const budgets = pgTable("budgets", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  initialAmount: integer("initial_amount").notNull(),
  startDate: text("start_date").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const receipts = pgTable("receipts", {
  id: serial("id").primaryKey(),
  budgetId: integer("budget_id")
    .notNull()
    .references(() => budgets.id),
  purchaseDate: text("purchase_date").notNull(),
  storeName: text("store_name").notNull(),
  paymentMethod: text("payment_method", {
    enum: ["Transfer", "Cash"],
  }).notNull(),
  fundingSource: text("funding_source").notNull(),
  discountAmount: integer("discount_amount").notNull().default(0),
  totalAmount: integer("total_amount").notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const receiptItems = pgTable("receipt_items", {
  id: serial("id").primaryKey(),
  receiptId: integer("receipt_id")
    .notNull()
    .references(() => receipts.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  category: text("category", {
    enum: ["material", "fee"],
  }).notNull(),
  totalPrice: integer("total_price").notNull(),
  qty: integer("qty"),
  unitPrice: integer("unit_price"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const orders = pgTable("orders", {
  id: serial("id").primaryKey(),
  orderDate: text("order_date").notNull(),
  customerName: text("customer_name").notNull(),
  bouquetName: text("bouquet_name").notNull(),
  sellingPrice: integer("selling_price").notNull(),
  estimatedCogs: integer("estimated_cogs").notNull(),
  status: text("status", {
    enum: ["pending", "done", "cancelled"],
  })
    .notNull()
    .default("pending"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const profileSettings = pgTable("profile_settings", {
  id: serial("id").primaryKey(),
  displayName: text("display_name").notNull().default("Bebezaa."),
  subtitle: text("subtitle").notNull().default("Noura Bouquet · Studio"),
  noteText: text("note_text").default("Semangat ngerangkai hari ini"),
  quoteText: text("quote_text").default(
    "Pelan-pelan, setiap tangkai jadi cerita.",
  ),
  avatarData: text("avatar_data"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type Budget = typeof budgets.$inferSelect;
export type NewBudget = typeof budgets.$inferInsert;

export type Receipt = typeof receipts.$inferSelect;
export type NewReceipt = typeof receipts.$inferInsert;

export type ReceiptItem = typeof receiptItems.$inferSelect;
export type NewReceiptItem = typeof receiptItems.$inferInsert;

export type Order = typeof orders.$inferSelect;
export type NewOrder = typeof orders.$inferInsert;

export type ProfileSetting = typeof profileSettings.$inferSelect;
export type NewProfileSetting = typeof profileSettings.$inferInsert;
