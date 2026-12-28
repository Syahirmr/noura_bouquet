/**
 * Noura Bouquet — Google Sheets Auto-Sync Receiver (v2.2)
 *
 * SETUP:
 * 1. Open Extensions -> Apps Script in your Noura Bouquet workbook.
 * 2. Paste this file into Code.gs.
 * 3. Go to Project Settings -> Script Properties -> add `SYNC_SECRET`
 *    matching your server's `GOOGLE_SHEETS_SYNC_SECRET` env var.
 * 4. Deploy -> New deployment (or Manage deployments -> Edit -> New version -> Deploy)
 *    as Web App (Execute as: Me, Who has access: Anyone).
 * 5. Copy the `/exec` URL to `GOOGLE_SHEETS_WEBHOOK_URL` on Vercel / `.env.local`.
 *
 * NOTE: Never hardcode secrets or webhook URLs inside this script.
 */

var SUMMARY_SHEET_NAME = "Ringkasan";
var MANAGED_SHEETS = [
  "Ringkasan",
  "Daftar Order",
  "Belanja & Struk",
  "Stok Bahan",
  "Kloter FIFO",
  "Resep Buket",
  "Bahan Rusak",
];

var FORMAT_CURRENCY = '"Rp"#,##0;-"Rp"#,##0;"Rp"0';
var FORMAT_DECIMAL = "#,##0.####";
var FORMAT_INTEGER = "#,##0";
var FORMAT_PERCENT = "0.0%";
var FORMAT_YEAR = "0";

var THEME_HEADER_BG = "#5B0F1B";
var THEME_HEADER_FG = "#FFF8F9";
var THEME_SUBHEADER_BG = "#F7E5E9";
var THEME_SUBHEADER_FG = "#3E0911";
var THEME_ZEBRA_BG = "#FCF8F9";
var THEME_BORDER = "#E8CFD5";

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

function doGet() {
  return jsonResponse({ ok: true, service: "noura-bouquet-sheets-sync-v2.2" });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    return jsonResponse({ ok: false, error: "Sync sedang sibuk, coba lagi." });
  }

  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ ok: false, error: "Payload kosong." });
    }

    var payload = JSON.parse(e.postData.contents);
    var props = PropertiesService.getScriptProperties();
    var expectedSecret = (props.getProperty("SYNC_SECRET") || "").trim();

    if (!expectedSecret || !payload || payload.secret !== expectedSecret) {
      return jsonResponse({ ok: false, error: "Unauthorized." });
    }

    // Out-of-order protection: ignore stale snapshots from slower parallel calls
    var incomingMs = Number(payload.syncedAtMs || 0);
    var lastSyncMs = Number(props.getProperty("LAST_SYNC_MS") || 0);
    if (incomingMs > 0 && lastSyncMs > 0 && incomingMs < lastSyncMs) {
      return jsonResponse({ ok: true, skipped: "stale_snapshot" });
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();

    // 1. Write Summary ("Ringkasan") tab
    if (payload.summary) {
      writeSummarySheet_(ss, payload.summary);
    }

    // 2. Write each managed data tab in payload.sheets
    var tabs = Array.isArray(payload.sheets) ? payload.sheets : [];
    for (var i = 0; i < tabs.length; i++) {
      var tab = tabs[i];
      if (!tab || !tab.name || MANAGED_SHEETS.indexOf(tab.name) === -1) {
        continue;
      }
      writeDataSheet_(ss, tab);
    }

    // 3. Reorder managed tabs cleanly using dynamic targetPos (preserves user custom tabs)
    reorderManagedSheets_(ss);

    if (incomingMs > 0) {
      props.setProperty("LAST_SYNC_MS", String(incomingMs));
    }

    SpreadsheetApp.flush();
    return jsonResponse({
      ok: true,
      version: "2.2",
      syncedAtWib: payload.summary ? payload.summary.syncedAtWib : "",
    });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: err && err.message ? String(err.message) : "Internal error",
    });
  } finally {
    lock.releaseLock();
  }
}

function getOrCreateSheet_(ss, name) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  return sheet;
}

function reorderManagedSheets_(ss) {
  var targetPos = 1;
  for (var i = 0; i < MANAGED_SHEETS.length; i++) {
    var sheet = ss.getSheetByName(MANAGED_SHEETS[i]);
    if (!sheet) continue;
    ss.setActiveSheet(sheet);
    ss.moveActiveSheet(targetPos);
    targetPos++;
  }
}

function writeSummarySheet_(ss, summary) {
  var sheet = getOrCreateSheet_(ss, SUMMARY_SHEET_NAME);
  sheet.clear();

  // Banner title row (Row 1) + blank separator row (Row 2) so Filter/Sort stays clean
  sheet.getRange(1, 1, 1, 8).merge();
  sheet
    .getRange(1, 1)
    .setValue(
      "Noura Bouquet — Ringkasan Keuangan (Sync: " +
        (summary.syncedAtWib || "-") +
        ")",
    )
    .setBackground(THEME_HEADER_BG)
    .setFontColor(THEME_HEADER_FG)
    .setFontWeight("bold")
    .setFontSize(12)
    .setVerticalAlignment("middle");
  sheet.setRowHeight(1, 34);

  // Section 1: KPI Table (Header at Row 3, rows from Row 4)
  var kpiHeaders = ["Indikator Utama", "Nilai", "Keterangan"];
  sheet
    .getRange(3, 1, 1, 3)
    .setValues([kpiHeaders])
    .setBackground(THEME_SUBHEADER_BG)
    .setFontColor(THEME_SUBHEADER_FG)
    .setFontWeight("bold");

  var kpis = Array.isArray(summary.kpis) ? summary.kpis : [];
  if (kpis.length > 0) {
    var kpiValues = [];
    for (var i = 0; i < kpis.length; i++) {
      kpiValues.push([kpis[i].label, kpis[i].value, kpis[i].note || ""]);
    }
    var kpiRange = sheet.getRange(4, 1, kpiValues.length, 3);
    kpiRange.setValues(kpiValues).setWrapStrategy(SpreadsheetApp.WrapStrategy.OVERFLOW);

    for (var r = 0; r < kpis.length; r++) {
      var valCell = sheet.getRange(4 + r, 2);
      var fmt = kpis[r].format;
      if (fmt === "currency") {
        valCell.setNumberFormat(FORMAT_CURRENCY).setFontWeight("bold");
      } else if (fmt === "percent") {
        valCell.setNumberFormat(FORMAT_PERCENT).setFontWeight("bold");
      } else {
        valCell.setNumberFormat(FORMAT_INTEGER).setFontWeight("bold");
      }
      if (r % 2 === 1) {
        sheet.getRange(4 + r, 1, 1, 3).setBackground(THEME_ZEBRA_BG);
      }
    }
    kpiRange.setBorder(true, true, true, true, true, true, THEME_BORDER, SpreadsheetApp.BorderStyle.SOLID);
  }

  // Section 2: Monthly Rollup Table (strictly 8 columns A-H)
  var monthlyStartRow = 4 + kpis.length + 2;
  sheet.getRange(monthlyStartRow, 1, 1, 8).merge();
  sheet
    .getRange(monthlyStartRow, 1)
    .setValue("Rekap Bulanan (Omzet, HPP, Laba Bersih setelah Bahan Rusak, & Belanja)")
    .setBackground(THEME_HEADER_BG)
    .setFontColor(THEME_HEADER_FG)
    .setFontWeight("bold")
    .setVerticalAlignment("middle");
  sheet.setRowHeight(monthlyStartRow, 28);

  var monthlyHeaderRow = monthlyStartRow + 2; // 1 blank row below merged banner
  var monthlyHeaders = [
    "Tahun",
    "Bulan",
    "Order Selesai",
    "Omzet",
    "HPP",
    "Laba Bersih",
    "Margin",
    "Belanja",
  ];
  sheet
    .getRange(monthlyHeaderRow, 1, 1, 8)
    .setValues([monthlyHeaders])
    .setBackground(THEME_SUBHEADER_BG)
    .setFontColor(THEME_SUBHEADER_FG)
    .setFontWeight("bold");

  var monthlyRows = Array.isArray(summary.monthlyRows) ? summary.monthlyRows : [];
  if (monthlyRows.length > 0) {
    var mDataRange = sheet.getRange(monthlyHeaderRow + 1, 1, monthlyRows.length, 8);
    mDataRange
      .setValues(monthlyRows)
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.OVERFLOW)
      .setBorder(true, true, true, true, true, true, THEME_BORDER, SpreadsheetApp.BorderStyle.SOLID);

    sheet.getRange(monthlyHeaderRow + 1, 1, monthlyRows.length, 1).setNumberFormat(FORMAT_YEAR).setHorizontalAlignment("center");
    sheet.getRange(monthlyHeaderRow + 1, 3, monthlyRows.length, 1).setNumberFormat(FORMAT_INTEGER).setHorizontalAlignment("right");
    sheet.getRange(monthlyHeaderRow + 1, 4, monthlyRows.length, 3).setNumberFormat(FORMAT_CURRENCY);
    sheet.getRange(monthlyHeaderRow + 1, 7, monthlyRows.length, 1).setNumberFormat(FORMAT_PERCENT);
    sheet.getRange(monthlyHeaderRow + 1, 8, monthlyRows.length, 1).setNumberFormat(FORMAT_CURRENCY);

    for (var mr = 0; mr < monthlyRows.length; mr++) {
      if (mr % 2 === 1) {
        sheet.getRange(monthlyHeaderRow + 1 + mr, 1, 1, 8).setBackground(THEME_ZEBRA_BG);
      }
    }
  }

  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, 8);
}

function writeDataSheet_(ss, tab) {
  var sheet = getOrCreateSheet_(ss, tab.name);
  sheet.clear();

  var headers = Array.isArray(tab.headers) ? tab.headers : [];
  var rows = Array.isArray(tab.rows) ? tab.rows : [];
  var colCount = headers.length;
  if (colCount === 0) return;

  // Row 1: Merged Banner; Row 2: Blank row; Row 3: Table Headers (Filter/Sort friendly)
  sheet.getRange(1, 1, 1, colCount).merge();
  sheet
    .getRange(1, 1)
    .setValue("Noura Bouquet — " + tab.name)
    .setBackground(THEME_HEADER_BG)
    .setFontColor(THEME_HEADER_FG)
    .setFontWeight("bold")
    .setFontSize(11)
    .setVerticalAlignment("middle");
  sheet.setRowHeight(1, 30);

  sheet
    .getRange(3, 1, 1, colCount)
    .setValues([headers])
    .setBackground(THEME_SUBHEADER_BG)
    .setFontColor(THEME_SUBHEADER_FG)
    .setFontWeight("bold");

  if (rows.length > 0) {
    var dataRange = sheet.getRange(4, 1, rows.length, colCount);
    dataRange
      .setValues(rows)
      .setWrapStrategy(SpreadsheetApp.WrapStrategy.OVERFLOW)
      .setBorder(true, true, true, true, true, true, THEME_BORDER, SpreadsheetApp.BorderStyle.SOLID);

    var formats = tab.formats || {};
    for (var colKey in formats) {
      if (!Object.prototype.hasOwnProperty.call(formats, colKey)) continue;
      var colIdx = Number(colKey);
      if (!colIdx || colIdx < 1 || colIdx > colCount) continue;

      var colRange = sheet.getRange(4, colIdx, rows.length, 1);
      var fmtType = formats[colKey];

      if (fmtType === "currency") {
        colRange.setNumberFormat(FORMAT_CURRENCY);
      } else if (fmtType === "number") {
        colRange.setNumberFormat(FORMAT_DECIMAL);
      } else if (fmtType === "integer") {
        colRange.setNumberFormat(FORMAT_INTEGER);
      } else if (fmtType === "year") {
        colRange.setNumberFormat(FORMAT_YEAR).setHorizontalAlignment("center");
      } else if (fmtType === "percent") {
        colRange.setNumberFormat(FORMAT_PERCENT);
      } else if (fmtType === "center") {
        colRange.setHorizontalAlignment("center");
      } else if (fmtType === "wrap") {
        colRange.setWrapStrategy(SpreadsheetApp.WrapStrategy.OVERFLOW);
      }
    }

    for (var r = 0; r < rows.length; r++) {
      if (r % 2 === 1) {
        sheet.getRange(4 + r, 1, 1, colCount).setBackground(THEME_ZEBRA_BG);
      }
    }
  }

  sheet.setFrozenRows(3);
  sheet.autoResizeColumns(1, colCount);
}
