export type OrderPaymentStatus = "unpaid" | "dp" | "paid";

export type PickupBucket =
  | "overdue"
  | "today"
  | "tomorrow"
  | "upcoming_7d"
  | "later"
  | "unscheduled";

export type OrderPaymentInput = {
  status: string;
  paymentStatus?: string | null;
  dpAmount?: number | null;
  totalAmount: number;
};

export type OrderBillingInput = {
  id: number;
  customerName: string;
  customerPhone?: string | null;
  bouquetName: string;
  totalAmount?: number;
  sellingPrice?: number;
  status: string;
  paymentStatus?: string | null;
  dpAmount?: number | null;
  pickupDate?: string | null;
  pickupTime?: string | null;
  eventTag?: string | null;
};

export type OrderBillingSummary = {
  id: number;
  bouquetName: string;
  totalAmount: number;
  dpAmount: number;
  remainingBalance: number;
  paymentStatus: OrderPaymentStatus;
  pickupDate: string | null;
  pickupTime: string | null;
  eventTag: string | null;
};

export type CustomerBillingGroup = {
  groupKey: string;
  customerName: string;
  customerPhone: string | null;
  normalizedPhone: string | null;
  orders: OrderBillingSummary[];
  totalOrderAmount: number;
  totalDpAmount: number;
  totalRemaining: number;
  earliestPickupDate: string | null;
  earliestBucket: PickupBucket;
};

const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const SHORT_MONTHS_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

const BUCKET_PRIORITY: Record<PickupBucket, number> = {
  overdue: 0,
  today: 1,
  tomorrow: 2,
  upcoming_7d: 3,
  later: 4,
  unscheduled: 5,
};

const idrFormatter = new Intl.NumberFormat("id-ID");

function formatPlainIdr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rp${idrFormatter.format(safe)}`;
}

function isCompletedOrderStatus(status: string): boolean {
  return status === "done" || status === "completed";
}

function toNonNegativeInt(value: number | null | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value));
}

/**
 * Legacy-safe payment status resolver.
 * Explicit values ("paid" | "dp" | "unpaid") always win; legacy NULL rows
 * infer "paid" for completed ("done" / "completed") orders without requiring DB backfill.
 */
export function resolvePaymentStatus(
  order: OrderPaymentInput,
): OrderPaymentStatus {
  if (
    order.paymentStatus === "paid" ||
    order.paymentStatus === "dp" ||
    order.paymentStatus === "unpaid"
  ) {
    return order.paymentStatus;
  }

  if (isCompletedOrderStatus(order.status)) {
    return "paid";
  }

  const total = toNonNegativeInt(order.totalAmount);
  const dp = toNonNegativeInt(order.dpAmount);

  if (dp > 0 && dp < total) {
    return "dp";
  }
  if (total > 0 && dp >= total) {
    return "paid";
  }
  return "unpaid";
}

export function getRemainingBalance(order: OrderPaymentInput): number {
  if (order.status === "cancelled") return 0;
  if (resolvePaymentStatus(order) === "paid") return 0;

  const total = toNonNegativeInt(order.totalAmount);
  const clampedDp = Math.min(total, toNonNegativeInt(order.dpAmount));
  return Math.max(0, total - clampedDp);
}

/**
 * Strict WIB (Asia/Jakarta) local ISO date "YYYY-MM-DD" without timezone drift.
 */
export function getTodayWibIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function parseIsoUtcMs(isoDate: string): number | null {
  const match = ISO_DATE_REGEX.exec(isoDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const ms = Date.UTC(year, month - 1, day);
  return Number.isFinite(ms) ? ms : null;
}

function diffIsoDays(targetIso: string, baseIso: string): number | null {
  const targetMs = parseIsoUtcMs(targetIso);
  const baseMs = parseIsoUtcMs(baseIso);
  if (targetMs === null || baseMs === null) return null;
  return Math.round((targetMs - baseMs) / 86_400_000);
}

export function classifyPickupBucket(
  pickupDate: string | null | undefined,
  todayWib: string = getTodayWibIso(),
): PickupBucket {
  if (!pickupDate) return "unscheduled";
  const diff = diffIsoDays(pickupDate, todayWib);
  if (diff === null) return "unscheduled";
  if (diff < 0) return "overdue";
  if (diff === 0) return "today";
  if (diff === 1) return "tomorrow";
  if (diff <= 7) return "upcoming_7d";
  return "later";
}

export function formatPickupLabel(
  pickupDate: string | null | undefined,
  pickupTime?: string | null,
  todayWib: string = getTodayWibIso(),
): string {
  const cleanTime = pickupTime?.trim() || null;

  if (!pickupDate) {
    return cleanTime ? cleanTime : "Belum dijadwalkan";
  }

  const match = ISO_DATE_REGEX.exec(pickupDate.trim());
  if (!match) {
    return cleanTime ? `${pickupDate} · ${cleanTime}` : pickupDate;
  }

  const diff = diffIsoDays(pickupDate, todayWib);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const todayYear = Number(todayWib.slice(0, 4));
  const monthLabel = SHORT_MONTHS_ID[month - 1] ?? "";

  let datePart: string;
  if (diff === 0) {
    datePart = "Hari ini";
  } else if (diff === 1) {
    datePart = "Besok";
  } else if (diff === -1) {
    datePart = "Kemarin";
  } else if (year !== todayYear) {
    datePart = `${day} ${monthLabel} ${year}`;
  } else {
    datePart = `${day} ${monthLabel}`;
  }

  return cleanTime ? `${datePart} · ${cleanTime}` : datePart;
}

/**
 * Normalizes Indonesian phone numbers to international digits without "+".
 * Examples: "0812-3456-7890" -> "6281234567890", "+62 812..." -> "62812...", "812..." -> "62812...".
 */
export function normalizeIndonesianPhone(
  raw?: string | null,
): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, "");
  if (!digits) return null;

  if (digits.startsWith("0062")) {
    digits = digits.slice(2);
  } else if (digits.startsWith("0")) {
    digits = `62${digits.slice(1)}`;
  } else if (digits.startsWith("8")) {
    digits = `62${digits}`;
  }

  if (digits.length < 9 || digits.length > 15) {
    return null;
  }
  return digits;
}

export function buildWhatsAppUrl(
  message: string,
  rawPhone?: string | null,
): string {
  const normalized = normalizeIndonesianPhone(rawPhone);
  const encoded = encodeURIComponent(message);
  return normalized
    ? `https://wa.me/${normalized}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

export function groupUnpaidOrdersByCustomer(
  ordersList: OrderBillingInput[],
  todayWib: string = getTodayWibIso(),
): CustomerBillingGroup[] {
  const groups = new Map<string, CustomerBillingGroup>();

  for (const order of ordersList) {
    if (order.status === "cancelled") continue;

    const totalAmount = toNonNegativeInt(
      order.totalAmount ?? order.sellingPrice ?? 0,
    );
    const paymentStatus = resolvePaymentStatus({
      status: order.status,
      paymentStatus: order.paymentStatus,
      dpAmount: order.dpAmount,
      totalAmount,
    });
    const remainingBalance = getRemainingBalance({
      status: order.status,
      paymentStatus,
      dpAmount: order.dpAmount,
      totalAmount,
    });

    if (remainingBalance <= 0) continue;

    const clampedDp = Math.min(totalAmount, toNonNegativeInt(order.dpAmount));
    const normalizedPhone = normalizeIndonesianPhone(order.customerPhone);
    const cleanName = order.customerName.trim() || "Pelanggan";
    const groupKey = normalizedPhone
      ? `phone:${normalizedPhone}`
      : `name:${cleanName.toLowerCase()}`;

    const summary: OrderBillingSummary = {
      id: order.id,
      bouquetName: order.bouquetName,
      totalAmount,
      dpAmount: clampedDp,
      remainingBalance,
      paymentStatus,
      pickupDate: order.pickupDate ?? null,
      pickupTime: order.pickupTime ?? null,
      eventTag: order.eventTag ?? null,
    };

    const existing = groups.get(groupKey);
    if (existing) {
      existing.orders.push(summary);
      existing.totalOrderAmount += totalAmount;
      existing.totalDpAmount += clampedDp;
      existing.totalRemaining += remainingBalance;
      if (!existing.customerPhone && order.customerPhone) {
        existing.customerPhone = order.customerPhone;
      }
      if (
        summary.pickupDate &&
        (!existing.earliestPickupDate ||
          summary.pickupDate < existing.earliestPickupDate)
      ) {
        existing.earliestPickupDate = summary.pickupDate;
      }
    } else {
      groups.set(groupKey, {
        groupKey,
        customerName: cleanName,
        customerPhone: order.customerPhone ?? null,
        normalizedPhone,
        orders: [summary],
        totalOrderAmount: totalAmount,
        totalDpAmount: clampedDp,
        totalRemaining: remainingBalance,
        earliestPickupDate: summary.pickupDate,
        earliestBucket: "unscheduled",
      });
    }
  }

  const result: CustomerBillingGroup[] = [];
  for (const group of groups.values()) {
    group.orders.sort((a, b) => {
      const dateA = a.pickupDate ?? "9999-99-99";
      const dateB = b.pickupDate ?? "9999-99-99";
      if (dateA !== dateB) return dateA.localeCompare(dateB);
      const timeA = a.pickupTime ?? "99:99";
      const timeB = b.pickupTime ?? "99:99";
      if (timeA !== timeB) return timeA.localeCompare(timeB);
      return a.id - b.id;
    });

    group.earliestBucket = classifyPickupBucket(
      group.earliestPickupDate,
      todayWib,
    );
    result.push(group);
  }

  return result.sort((a, b) => {
    const prioDiff =
      BUCKET_PRIORITY[a.earliestBucket] - BUCKET_PRIORITY[b.earliestBucket];
    if (prioDiff !== 0) return prioDiff;

    const dateA = a.earliestPickupDate ?? "9999-99-99";
    const dateB = b.earliestPickupDate ?? "9999-99-99";
    if (dateA !== dateB) return dateA.localeCompare(dateB);

    return b.totalRemaining - a.totalRemaining;
  });
}

export function buildBillingWhatsAppMessage(
  group: CustomerBillingGroup,
  studioName: string = "Noura Bouquet",
  todayWib: string = getTodayWibIso(),
): string {
  const lines: string[] = [
    `Halo Kak ${group.customerName}, ini dari ${studioName}.`,
    "",
  ];

  if (group.orders.length === 1) {
    const order = group.orders[0];
    lines.push("Berikut rincian pesanan buket Kakak ya:");
    lines.push(`• Pesanan: ${order.bouquetName}`);
    if (order.pickupDate) {
      lines.push(
        `• Jadwal Ambil: ${formatPickupLabel(order.pickupDate, order.pickupTime, todayWib)}`,
      );
    }
    lines.push(`• Total: ${formatPlainIdr(order.totalAmount)}`);
    if (order.dpAmount > 0) {
      lines.push(`• DP Masuk: ${formatPlainIdr(order.dpAmount)}`);
    }
    lines.push(`• *Sisa Pelunasan: ${formatPlainIdr(order.remainingBalance)}*`);
  } else {
    lines.push(
      `Berikut rincian ${group.orders.length} pesanan buket Kakak ya:`,
    );
    group.orders.forEach((order, idx) => {
      const scheduleSuffix = order.pickupDate
        ? ` (${formatPickupLabel(order.pickupDate, order.pickupTime, todayWib)})`
        : "";
      const dpSuffix =
        order.dpAmount > 0
          ? `, DP ${formatPlainIdr(order.dpAmount)}`
          : "";
      lines.push(
        `${idx + 1}. ${order.bouquetName}${scheduleSuffix} — Total ${formatPlainIdr(order.totalAmount)}${dpSuffix}`,
      );
    });
    lines.push("");
    lines.push(`• Total Pesanan: ${formatPlainIdr(group.totalOrderAmount)}`);
    if (group.totalDpAmount > 0) {
      lines.push(`• Total DP Masuk: ${formatPlainIdr(group.totalDpAmount)}`);
    }
    lines.push(`• *Sisa Pelunasan: ${formatPlainIdr(group.totalRemaining)}*`);
  }

  lines.push("");
  lines.push("Terima kasih banyak ya Kak, ditunggu konfirmasinya.");

  return lines.join("\n");
}
