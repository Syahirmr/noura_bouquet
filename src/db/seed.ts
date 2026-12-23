import { config } from "dotenv";
config({ path: ".env.local" });

import { createDb } from "./index";
import { budgets, receiptItems, receipts } from "./schema";

type SeedItem = {
  name: string;
  totalPrice: number;
  qty: number | null;
  category: "material" | "fee";
};

type SeedReceipt = {
  purchaseDate: string;
  storeName: string;
  paymentMethod: "Transfer" | "Cash";
  fundingSource: string;
  discountAmount: number;
  totalAmount: number;
  items: SeedItem[];
};

const calcUnitPrice = (totalPrice: number, qty: number | null): number | null =>
  qty && qty > 0 ? Math.round(totalPrice / qty) : null;

const SEED_RECEIPTS: SeedReceipt[] = [
  {
    purchaseDate: "2026-12-12",
    storeName: "Tiktokshop",
    paymentMethod: "Transfer",
    fundingSource: "Dana Mpit",
    discountAmount: 0,
    totalAmount: 75500,
    items: [
      { name: "Batang hijau", totalPrice: 13900, qty: 20, category: "material" },
      { name: "Pipe Hijau Daun", totalPrice: 14900, qty: 100, category: "material" },
      { name: "Pipe Pink", totalPrice: 14900, qty: 100, category: "material" },
      { name: "Pipe Pink Muda", totalPrice: 14900, qty: 100, category: "material" },
      { name: "Pipe Putih", totalPrice: 16900, qty: 100, category: "material" },
    ],
  },
  {
    purchaseDate: "2026-12-12",
    storeName: "Cece Favors",
    paymentMethod: "Cash",
    fundingSource: "Tabungan",
    discountAmount: 0,
    totalAmount: 54050,
    items: [
      { name: "Pita Satin", totalPrice: 5300, qty: 1, category: "material" },
      { name: "Pita Fishtail", totalPrice: 8800, qty: 1, category: "material" },
      { name: "Plastik Single Buket", totalPrice: 17000, qty: 50, category: "material" },
      { name: "Bunga Grass rose white", totalPrice: 9450, qty: null, category: "material" },
      { name: "Box Jinjing Kopi", totalPrice: 5100, qty: 1, category: "material" },
      { name: "Box Jinjing Fresh Flower", totalPrice: 8400, qty: 1, category: "material" },
    ],
  },
  {
    purchaseDate: "2026-12-12",
    storeName: "Fokus",
    paymentMethod: "Cash",
    fundingSource: "Tabungan",
    discountAmount: 0,
    totalAmount: 19000,
    items: [
      { name: "Lem Tembak Fokus", totalPrice: 3000, qty: 2, category: "material" },
      { name: "Floral Tape Hijau Fokus", totalPrice: 4500, qty: 1, category: "material" },
      { name: "Cellophane Vintage Craft", totalPrice: 7500, qty: 3, category: "material" },
      { name: "Sterofoam", totalPrice: 2000, qty: 1, category: "material" },
      { name: "Solatip Bening", totalPrice: 2000, qty: 1, category: "material" },
    ],
  },
  {
    purchaseDate: "2026-12-23",
    storeName: "Anekabenang",
    paymentMethod: "Transfer",
    fundingSource: "Jago Bebe",
    discountAmount: 0,
    totalAmount: 66594,
    items: [
      { name: "Lem Tembak", totalPrice: 9999, qty: 10, category: "material" },
      { name: "Putik", totalPrice: 11110, qty: 200, category: "material" },
      { name: "Floral Tape Hijau", totalPrice: 11998, qty: 2, category: "material" },
      { name: "Cellophane Hologram", totalPrice: 14995, qty: 5, category: "material" },
      { name: "Cellophane Light Pink", totalPrice: 5997, qty: 3, category: "material" },
      { name: "Cellophane Nude", totalPrice: 3998, qty: 2, category: "material" },
      { name: "Kertas Tisu", totalPrice: 5997, qty: 3, category: "material" },
      { name: "Biaya Administrasi", totalPrice: 2500, qty: null, category: "fee" },
    ],
  },
];

async function seed() {
  const db = createDb();

  const existing = await db.select({ id: budgets.id }).from(budgets).limit(1);
  if (existing.length > 0) {
    console.log("Seed skipped: budgets table already contains data.");
    return;
  }

  const [budget] = await db
    .insert(budgets)
    .values({
      name: "Modal Awal Des 2026",
      initialAmount: 250000,
      startDate: "2026-12-12",
      isActive: true,
    })
    .returning({ id: budgets.id });

  let totalItems = 0;
  let totalSpent = 0;

  for (const r of SEED_RECEIPTS) {
    const [receipt] = await db
      .insert(receipts)
      .values({
        budgetId: budget.id,
        purchaseDate: r.purchaseDate,
        storeName: r.storeName,
        paymentMethod: r.paymentMethod,
        fundingSource: r.fundingSource,
        discountAmount: r.discountAmount,
        totalAmount: r.totalAmount,
        notes: null,
      })
      .returning({ id: receipts.id });

    await db.insert(receiptItems).values(
      r.items.map((item) => ({
        receiptId: receipt.id,
        name: item.name,
        category: item.category,
        totalPrice: item.totalPrice,
        qty: item.qty,
        unitPrice: calcUnitPrice(item.totalPrice, item.qty),
      })),
    );

    totalItems += r.items.length;
    totalSpent += r.totalAmount;
  }

  console.log(
    `Seed complete: 1 budget, ${SEED_RECEIPTS.length} receipts, ${totalItems} items (total Rp${totalSpent.toLocaleString("id-ID")}).`,
  );
}

seed()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  });
