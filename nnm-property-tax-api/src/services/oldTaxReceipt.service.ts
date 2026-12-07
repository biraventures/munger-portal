import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { pool } from "../config/db";
import { env } from "../config/env";
import { ApiError } from "../utils/ApiError";
import { photoOrDocumentExt } from "../utils/uploadLimits";
import { getCurrentAssessmentYearStartNum, parseYearStartOrNull } from "../utils/assessmentYear";
import { propertyRepository } from "../repositories/property.repository";
import { propertySaveRepository } from "../repositories/propertySave.repository";
import { settlementHold } from "./historicalPayment.service";
import type { AdminTokenPayload } from "../types/admin.types";
import type { PropertyRow } from "../types/property.types";

/**
 * Tax paid earlier but never entered in this system (migration 214). The Tax Daroga records the old bill - number, date,
 * the assessment years it paid for, the then ARV, the holding tax (and any user charge / late fee) and the total paid,
 * with a photo / scan of the bill - and those years are settled at once:
 *   - the tax history gets an override stage for those years with the bill's ARV and tax (so the record shows what was
 *     actually billed, whatever today's calculation says);
 *   - "tax paid till" moves to the last year on the bill (and the user charge paid-till, when the bill included it);
 *   - open demand notices are closed (they were billed without this payment);
 *   - the payment shows in the holding's payment history and the change in its history.
 * The years must follow on from "tax paid till" (or the holding's creation year): an earlier bill is entered first.
 */

export const ENTER_ROLES = ["tax_daroga"] as const;
export const VIEW_ROLES = ["tax_daroga", "city_manager", "deputy_commissioner", "commissioner"] as const;

export interface OldReceiptInput {
  billNo: string;
  billDate: string; // YYYY-MM-DD
  yearFrom: number; // assessment year start, e.g. 2021 for 2021-2022
  yearTo: number;
  arv: number;
  holdingTax: number;
  userCharge?: number;
  lateFee?: number;
  totalPaid: number;
  remarks?: string | null;
  proof: { base64: string; mime: string };
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const label = (y: number) => `${y}-${y + 1}`;

/** The first year still unpaid: the year after "tax paid till", or the creation year. */
function firstDueYear(p: PropertyRow): number {
  const creation = parseYearStartOrNull(p.holding_creation_year);
  const paidTill = parseYearStartOrNull(p.tax_paid_till_year);
  if (paidTill !== null) return paidTill + 1;
  if (creation !== null) return creation;
  throw ApiError.badRequest('The holding has neither a "tax paid till" year nor a creation year - set the creation year first.');
}

/** One holding: where its tax stands and the old bills already entered. */
export async function lookup(holdingNo: string) {
  const p = await propertyRepository.findByHoldingNo(holdingNo.trim());
  if (!p) throw ApiError.notFound(`No holding found with number "${holdingNo}".`);
  let dueFrom: number | null = null;
  let blocked: string | null = null;
  try {
    dueFrom = firstDueYear(p);
  } catch (e) {
    blocked = e instanceof Error ? e.message : "Cannot record a bill on this holding yet.";
  }
  const { rows } = await pool.query(
    `SELECT id, bill_no, to_char(bill_date, 'DD-MM-YYYY') AS bill_date, year_from, year_to, arv::float8 AS arv, holding_tax::float8 AS holding_tax,
            user_charge::float8 AS user_charge, late_fee::float8 AS late_fee, total_paid::float8 AS total_paid, remarks,
            previous_tax_paid_till, entered_by_name, entered_at, notices_closed
       FROM old_tax_receipts WHERE holding_no = $1 ORDER BY entered_at DESC`,
    [p.holding_no],
  );
  return {
    holding: {
      holdingNo: p.holding_no,
      ownerName: p.owner_name,
      ward: p.ward,
      address: p.address,
      oldHoldingNo: p.old_holding_no,
      holdingCreationYear: p.holding_creation_year,
      taxPaidTillYear: p.tax_paid_till_year,
      solidWastePaidTillYear: p.solid_waste_paid_till_year ?? null,
    },
    dueFrom,
    dueFromLabel: dueFrom === null ? null : label(dueFrom),
    currentYear: getCurrentAssessmentYearStartNum(),
    blocked: blocked ?? (await settlementHold(p.holding_no)),
    receipts: rows,
  };
}

function clean(i: OldReceiptInput, dueFrom: number) {
  const today = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const billNo = i.billNo?.trim();
  if (!billNo || billNo.length < 1) throw ApiError.badRequest("Enter the bill / receipt number.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.billDate) || Number.isNaN(Date.parse(i.billDate))) throw ApiError.badRequest("Enter the bill date.");
  if (i.billDate > today) throw ApiError.badRequest("The bill date is in the future.");
  if (i.billDate < "1950-01-01") throw ApiError.badRequest("Check the bill date.");
  const current = getCurrentAssessmentYearStartNum();
  if (!Number.isInteger(i.yearFrom) || !Number.isInteger(i.yearTo) || i.yearTo < i.yearFrom)
    throw ApiError.badRequest("Choose the years the bill paid for.");
  if (i.yearTo > current) throw ApiError.badRequest(`The bill cannot pay for a year after ${label(current)}.`);
  if (i.yearFrom < dueFrom)
    throw ApiError.badRequest(
      `Tax of this holding is already settled up to ${label(dueFrom - 1)}. The bill can settle years from ${label(dueFrom)} onwards - check the years.`,
    );
  if (i.yearFrom > dueFrom)
    throw ApiError.badRequest(
      `Tax of ${label(dueFrom)}${i.yearFrom - 1 > dueFrom ? ` to ${label(i.yearFrom - 1)}` : ""} is not settled yet. Enter the bill for ${dueFrom === i.yearFrom - 1 ? "that year" : "those years"} first (bills are entered in order of the years they paid for).`,
    );
  const nums = {
    arv: r2(i.arv),
    holdingTax: r2(i.holdingTax),
    userCharge: r2(i.userCharge ?? 0),
    lateFee: r2(i.lateFee ?? 0),
    totalPaid: r2(i.totalPaid),
  };
  if (!(nums.arv > 0) || nums.arv > 1e10) throw ApiError.badRequest("Enter the ARV as on the bill.");
  if (!(nums.holdingTax > 0) || nums.holdingTax > 1e10) throw ApiError.badRequest("Enter the holding tax as on the bill.");
  if (nums.userCharge < 0 || nums.lateFee < 0) throw ApiError.badRequest("Check the user charge / late fee.");
  if (!(nums.totalPaid > 0)) throw ApiError.badRequest("Enter the total amount paid.");
  if (Math.abs(nums.holdingTax + nums.userCharge + nums.lateFee - nums.totalPaid) > 1)
    throw ApiError.badRequest(
      `Holding tax + user charge + late fee (₹${r2(nums.holdingTax + nums.userCharge + nums.lateFee).toLocaleString("en-IN")}) does not match the total paid (₹${nums.totalPaid.toLocaleString("en-IN")}) - check the bill.`,
    );
  if (!i.proof?.base64) throw ApiError.badRequest("Upload a photo / scan of the old bill.");
  return { billNo: billNo.slice(0, 100), ...nums, remarks: i.remarks?.trim() || null };
}

/** Tax Daroga: records the old bill and settles its years at once. */
export async function recordOldReceipt(admin: AdminTokenPayload, holdingNo: string, input: OldReceiptInput) {
  if (!(ENTER_ROLES as readonly string[]).includes(admin.role)) throw new ApiError(403, "Old tax bills are entered by the Tax Daroga.");
  const p = await propertyRepository.findByHoldingNo(holdingNo.trim());
  if (!p) throw ApiError.notFound(`No holding found with number "${holdingNo}".`);
  const hold = await settlementHold(p.holding_no);
  if (hold) throw ApiError.badRequest(hold);
  const v = clean(input, firstDueYear(p));
  const years = input.yearTo - input.yearFrom + 1;
  const annualTax = r2(v.holdingTax / years);
  const rate = v.arv > 0 ? Math.round((annualTax / v.arv) * 10000) / 10000 : 0;

  const buf = Buffer.from(input.proof.base64, "base64");
  const ext = photoOrDocumentExt(input.proof.mime, buf, true);
  const rel = path.join(
    "old-tax-receipts",
    p.holding_no.replace(/[^A-Za-z0-9_-]/g, "_"),
    `${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${ext}`,
  );
  const full = path.join(env.PHOTO_UPLOAD_DIR, rel);
  await fs.promises.mkdir(path.dirname(full), { recursive: true });
  await fs.promises.writeFile(full, buf, { mode: 0o640 });

  const period = years === 1 ? label(input.yearFrom) : `${label(input.yearFrom)} to ${label(input.yearTo)}`;
  const swPaidTill = parseYearStartOrNull(p.solid_waste_paid_till_year ?? null);
  // The user charge paid-till moves only when the bill included it and it follows on from what is recorded.
  const moveSw = v.userCharge > 0 && (swPaidTill === null ? true : swPaidTill >= input.yearFrom - 1) && (swPaidTill ?? -1) < input.yearTo;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Re-checked under lock so two entries cannot settle the same years.
    const { rows: lock } = await client.query<{ tax_paid_till_year: string | null }>(
      `SELECT tax_paid_till_year FROM properties WHERE holding_no = $1 FOR UPDATE`,
      [p.holding_no],
    );
    if ((lock[0]?.tax_paid_till_year ?? null) !== (p.tax_paid_till_year ?? null))
      throw ApiError.badRequest('The holding\'s "tax paid till" changed just now - open the holding again.');
    const { rows: st } = await client.query<{ id: string }>(
      `INSERT INTO tax_history_stages (holding_no, period_of_assessment, start_year_used, closing_year, arv_in_period, tax_rate_in_period,
                                       annual_tax_amount, years_count, total_amount, override_reason, override_remarks, added_by, added_date, auto_generated)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, now(), FALSE) RETURNING id`,
      [
        p.holding_no,
        period,
        input.yearFrom,
        input.yearTo,
        v.arv,
        rate,
        annualTax,
        years,
        v.holdingTax,
        `Old bill ${v.billNo} dated ${input.billDate}`,
        `Paid on the old bill ${v.billNo} (${input.billDate}): ARV ₹${v.arv.toFixed(2)}, holding tax ₹${v.holdingTax.toFixed(2)} for ${period}. Entered by ${admin.displayName}.`,
        `${admin.displayName} (old bill)`.slice(0, 64),
      ],
    );
    await client.query(
      `UPDATE properties SET tax_paid_till_year = $2${moveSw ? ", solid_waste_paid_till_year = $3" : ""} WHERE holding_no = $1`,
      moveSw ? [p.holding_no, label(input.yearTo), label(input.yearTo)] : [p.holding_no, label(input.yearTo)],
    );
    const { rowCount: closed } = await client.query(
      `UPDATE demand_notices SET superseded = TRUE WHERE holding_no = $1 AND settled = FALSE AND cancelled = FALSE AND superseded = FALSE`,
      [p.holding_no],
    );
    const { rows: ins } = await client.query<{ id: string }>(
      `INSERT INTO old_tax_receipts (holding_no, bill_no, bill_date, year_from, year_to, arv, holding_tax, user_charge, late_fee, total_paid, remarks,
                                     proof_path, previous_tax_paid_till, previous_sw_paid_till, override_stage_id, notices_closed, entered_by_username, entered_by_name)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) RETURNING id`,
      [
        p.holding_no,
        v.billNo,
        input.billDate,
        input.yearFrom,
        input.yearTo,
        v.arv,
        v.holdingTax,
        v.userCharge,
        v.lateFee,
        v.totalPaid,
        v.remarks,
        rel,
        p.tax_paid_till_year,
        p.solid_waste_paid_till_year ?? null,
        st[0]!.id,
        closed ?? 0,
        admin.username,
        admin.displayName,
      ],
    );
    const version = await propertySaveRepository.nextHistoryVersion(p.holding_no, client);
    await propertySaveRepository.insertHistory(
      p.holding_no,
      version,
      "Updated",
      "Old tax bill recorded",
      `Old bill ${v.billNo} dated ${input.billDate}: ₹${v.totalPaid.toFixed(2)} paid for ${period} (ARV ₹${v.arv.toFixed(2)}, holding tax ₹${v.holdingTax.toFixed(2)}${v.userCharge ? `, user charge ₹${v.userCharge.toFixed(2)}` : ""}${v.lateFee ? `, late fee ₹${v.lateFee.toFixed(2)}` : ""}); tax paid till ${p.tax_paid_till_year ?? "blank"} → ${label(input.yearTo)}${moveSw ? `; user charge paid till ${p.solid_waste_paid_till_year ?? "blank"} → ${label(input.yearTo)}` : ""}. Entered by ${admin.displayName}.`,
      admin.displayName,
      { oldTaxReceipt: { id: ins[0]!.id, ...v, billDate: input.billDate, yearFrom: input.yearFrom, yearTo: input.yearTo } },
      client,
    );
    await client.query("COMMIT");
    return { id: Number(ins[0]!.id), taxPaidTillYear: label(input.yearTo), userChargePaidTillMoved: moveSw, noticesClosed: closed ?? 0 };
  } catch (e) {
    await client.query("ROLLBACK");
    await fs.promises.unlink(full).catch(() => undefined);
    if ((e as { code?: string }).code === "23505") throw ApiError.badRequest(`Bill ${v.billNo} is already entered for this holding.`);
    throw e;
  } finally {
    client.release();
  }
}

/** Old bills entered recently (all holdings), for the City Manager / Commissioner to see. */
export async function recentReceipts() {
  const { rows } = await pool.query(
    `SELECT r.id, r.holding_no, p.owner_name, p.ward, r.bill_no, to_char(r.bill_date, 'DD-MM-YYYY') AS bill_date, r.year_from, r.year_to,
            r.arv::float8 AS arv, r.holding_tax::float8 AS holding_tax, r.total_paid::float8 AS total_paid, r.entered_by_name, r.entered_at
       FROM old_tax_receipts r JOIN properties p ON p.holding_no = r.holding_no
      ORDER BY r.entered_at DESC LIMIT 200`,
  );
  return rows;
}

/** The bill's photo / scan. */
export async function proofFile(id: number): Promise<string> {
  const { rows } = await pool.query<{ proof_path: string }>(`SELECT proof_path FROM old_tax_receipts WHERE id = $1`, [id]);
  const rel = rows[0]?.proof_path;
  if (!rel) throw ApiError.notFound("Bill not found.");
  const base = path.resolve(env.PHOTO_UPLOAD_DIR);
  const full = path.resolve(base, rel);
  if (!full.startsWith(base + path.sep) || !fs.existsSync(full)) throw ApiError.notFound("The file is missing on the server.");
  return full;
}

/** Old bills, for the holding's payment history. */
export async function oldReceiptsForHistory(holdingNo: string) {
  const { rows } = await pool.query<{
    id: string;
    bill_no: string;
    bill_date: Date;
    total_paid: string;
    year_from: number;
    year_to: number;
  }>(
    `SELECT id, bill_no, bill_date, total_paid, year_from, year_to FROM old_tax_receipts WHERE holding_no = $1 ORDER BY bill_date DESC, id DESC`,
    [holdingNo],
  );
  return rows;
}
