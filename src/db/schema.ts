import { sql } from "drizzle-orm";
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export type MiscCostItem = {
  label: string;
  amount: number;
};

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

export const receiptItems = pgTable(
  "receipt_items",
  {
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
  },
  (table) => [index("receipt_items_receipt_idx").on(table.receiptId)],
);

export const fundingSources = pgTable(
  "funding_sources",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    defaultPaymentMethod: text("default_payment_method", {
      enum: ["Transfer", "Cash"],
    })
      .notNull()
      .default("Transfer"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("funding_sources_lower_name_idx").on(
      sql`lower(btrim(${table.name}))`,
    ),
  ],
);

export const inventoryCategories = pgTable("inventory_categories", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  label: text("label").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const inventoryItems = pgTable(
  "inventory_items",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    category: text("category").notNull().default("lainnya"),
    unit: text("unit", {
      enum: ["pcs", "lembar", "tangkai", "meter", "batang", "roll", "pack"],
    })
      .notNull()
      .default("pcs"),
    stockQty: doublePrecision("stock_qty").notNull().default(0),
    minStock: doublePrecision("min_stock").notNull().default(5),
    unitPrice: integer("unit_price").notNull().default(0),
    lastPurchaseTotal: integer("last_purchase_total").notNull().default(0),
    wastePercent: integer("waste_percent").notNull().default(0),
    notes: text("notes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("inventory_items_lower_name_idx").on(
      sql`lower(btrim(${table.name}))`,
    ),
  ],
);

export const inventoryBatches = pgTable(
  "inventory_batches",
  {
    id: serial("id").primaryKey(),
    inventoryItemId: integer("inventory_item_id")
      .notNull()
      .references(() => inventoryItems.id, { onDelete: "cascade" }),
    receiptId: integer("receipt_id").references(() => receipts.id, {
      onDelete: "set null",
    }),
    purchasedDate: text("purchased_date").notNull(),
    initialQty: doublePrecision("initial_qty").notNull(),
    remainingQty: doublePrecision("remaining_qty").notNull(),
    unitPrice: integer("unit_price").notNull().default(0),
    totalCost: integer("total_cost").notNull().default(0),
    source: text("source", {
      enum: ["receipt", "manual", "backfill"],
    })
      .notNull()
      .default("manual"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("inventory_batches_single_backfill_idx")
      .on(table.inventoryItemId)
      .where(sql`${table.source} = 'backfill'`),
    index("inventory_batches_fifo_lookup_idx").on(
      table.inventoryItemId,
      table.purchasedDate,
      table.id,
    ),
    index("inventory_batches_receipt_idx").on(table.receiptId),
  ],
);

export const materialWasteLogs = pgTable(
  "material_waste_logs",
  {
    id: serial("id").primaryKey(),
    inventoryItemId: integer("inventory_item_id").references(
      () => inventoryItems.id,
      { onDelete: "set null" },
    ),
    itemName: text("item_name").notNull(),
    unit: text("unit").notNull(),
    qty: doublePrecision("qty").notNull(),
    fifoCost: integer("fifo_cost").notNull(),
    allocations: text("allocations"),
    notes: text("notes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("material_waste_logs_created_idx").on(table.createdAt),
    index("material_waste_logs_item_idx").on(table.inventoryItemId),
  ],
);

export const bouquetRecipes = pgTable("bouquet_recipes", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  defaultSellingPrice: integer("default_selling_price").notNull().default(0),
  miscCost: integer("misc_cost").notNull().default(0),
  miscCostItems: jsonb("misc_cost_items")
    .$type<MiscCostItem[]>()
    .notNull()
    .default([]),
  laborMinutes: integer("labor_minutes").notNull().default(0),
  overheadPercent: integer("overhead_percent").notNull().default(0),
  targetMarginPercent: integer("target_margin_percent").notNull().default(50),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const bouquetRecipeItems = pgTable(
  "bouquet_recipe_items",
  {
    id: serial("id").primaryKey(),
    recipeId: integer("recipe_id")
      .notNull()
      .references(() => bouquetRecipes.id, { onDelete: "cascade" }),
    inventoryItemId: integer("inventory_item_id")
      .notNull()
      .references(() => inventoryItems.id, { onDelete: "cascade" }),
    qtyUsed: doublePrecision("qty_used").notNull(),
  },
  (table) => [index("bouquet_recipe_items_recipe_idx").on(table.recipeId)],
);

export const orders = pgTable(
  "orders",
  {
    id: serial("id").primaryKey(),
    orderDate: text("order_date").notNull(),
    customerName: text("customer_name").notNull(),
    bouquetName: text("bouquet_name").notNull(),
    sellingPrice: integer("selling_price").notNull(),
    estimatedCogs: integer("estimated_cogs").notNull(),
    recipeId: integer("recipe_id").references(() => bouquetRecipes.id, {
      onDelete: "set null",
    }),
    miscCost: integer("misc_cost").notNull().default(0),
    miscCostItems: jsonb("misc_cost_items")
      .$type<MiscCostItem[]>()
      .notNull()
      .default([]),
    status: text("status", {
      enum: ["pending", "done", "cancelled"],
    })
      .notNull()
      .default("pending"),
    customerPhone: text("customer_phone"),
    pickupDate: text("pickup_date"),
    pickupTime: text("pickup_time"),
    cardMessage: text("card_message"),
    dpAmount: integer("dp_amount").notNull().default(0),
    paymentStatus: text("payment_status", {
      enum: ["unpaid", "dp", "paid"],
    }),
    eventTag: text("event_tag"),
    notes: text("notes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("orders_status_created_idx").on(table.status, table.createdAt),
    index("orders_pickup_date_idx").on(table.pickupDate),
  ],
);

export const orderMaterialUsages = pgTable(
  "order_material_usages",
  {
    id: serial("id").primaryKey(),
    orderId: integer("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    inventoryItemId: integer("inventory_item_id").references(
      () => inventoryItems.id,
      { onDelete: "set null" },
    ),
    batchId: integer("batch_id").references(() => inventoryBatches.id, {
      onDelete: "set null",
    }),
    batchDateSnapshot: text("batch_date_snapshot"),
    materialName: text("material_name").notNull(),
    unit: text("unit").notNull(),
    qtyUsed: doublePrecision("qty_used").notNull(),
    unitPriceSnapshot: integer("unit_price_snapshot").notNull(),
    stockDeducted: boolean("stock_deducted").notNull().default(true),
  },
  (table) => [
    index("order_material_usages_order_idx").on(table.orderId),
    index("order_material_usages_item_idx").on(table.inventoryItemId),
  ],
);

export const profileSettings = pgTable("profile_settings", {
  id: serial("id").primaryKey(),
  displayName: text("display_name").notNull().default("Bebezaa."),
  subtitle: text("subtitle").notNull().default("Noura Bouquet · Studio"),
  noteText: text("note_text").default("Semangat ngerangkai hari ini"),
  quoteText: text("quote_text").default(
    "Pelan-pelan, setiap tangkai jadi cerita.",
  ),
  avatarData: text("avatar_data"),
  defaultLaborRatePerHour: integer("default_labor_rate_per_hour")
    .notNull()
    .default(20000),
  defaultOverheadPercent: integer("default_overhead_percent")
    .notNull()
    .default(5),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const studioThemes = pgTable("studio_themes", {
  id: integer("id").primaryKey().default(1),
  presetKey: text("preset_key").notNull().default("noura-rose"),
  primaryColor: text("primary_color").notNull().default("#6B1D2E"),
  secondaryColor: text("secondary_color").notNull().default("#9E334B"),
  gradientDirection: text("gradient_direction", {
    enum: ["135deg", "180deg", "90deg", "solid"],
  })
    .notNull()
    .default("135deg"),
  heroOverlayOpacity: integer("hero_overlay_opacity").notNull().default(42),
  heroBlurPx: integer("hero_blur_px").notNull().default(0),
  bodyAmbiance: text("body_ambiance", {
    enum: ["veiled-photo", "soft-tint", "clean"],
  })
    .notNull()
    .default("veiled-photo"),
  wallpaperPosX: integer("wallpaper_pos_x").notNull().default(50),
  wallpaperPosY: integer("wallpaper_pos_y").notNull().default(50),
  backdropOpacity: integer("backdrop_opacity").notNull().default(74),
  wallpaperData: text("wallpaper_data"),
  wallpaperMime: text("wallpaper_mime", {
    enum: ["image/webp", "image/jpeg"],
  }),
  wallpaperVersion: integer("wallpaper_version").notNull().default(0),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type Budget = typeof budgets.$inferSelect;
export type NewBudget = typeof budgets.$inferInsert;

export type Receipt = typeof receipts.$inferSelect;
export type NewReceipt = typeof receipts.$inferInsert;

export type ReceiptItem = typeof receiptItems.$inferSelect;
export type NewReceiptItem = typeof receiptItems.$inferInsert;

export type FundingSourceRow = typeof fundingSources.$inferSelect;
export type NewFundingSourceRow = typeof fundingSources.$inferInsert;

export type InventoryCategoryRow = typeof inventoryCategories.$inferSelect;
export type NewInventoryCategoryRow = typeof inventoryCategories.$inferInsert;

export type InventoryItem = typeof inventoryItems.$inferSelect;
export type NewInventoryItem = typeof inventoryItems.$inferInsert;

export type InventoryBatch = typeof inventoryBatches.$inferSelect;
export type NewInventoryBatch = typeof inventoryBatches.$inferInsert;

export type MaterialWasteLog = typeof materialWasteLogs.$inferSelect;
export type NewMaterialWasteLog = typeof materialWasteLogs.$inferInsert;

export type BouquetRecipe = typeof bouquetRecipes.$inferSelect;
export type NewBouquetRecipe = typeof bouquetRecipes.$inferInsert;

export type BouquetRecipeItem = typeof bouquetRecipeItems.$inferSelect;
export type NewBouquetRecipeItem = typeof bouquetRecipeItems.$inferInsert;

export type Order = typeof orders.$inferSelect;
export type NewOrder = typeof orders.$inferInsert;

export type OrderMaterialUsage = typeof orderMaterialUsages.$inferSelect;
export type NewOrderMaterialUsage = typeof orderMaterialUsages.$inferInsert;

export type ProfileSetting = typeof profileSettings.$inferSelect;
export type NewProfileSetting = typeof profileSettings.$inferInsert;

export type StudioTheme = typeof studioThemes.$inferSelect;
export type NewStudioTheme = typeof studioThemes.$inferInsert;
