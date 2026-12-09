import type { PoolClient } from "pg";
import { pool } from "../config/db";
import { ApiError } from "../utils/ApiError";
import { getCurrentAssessmentYearStartNum } from "../utils/assessmentYear";
import { propertySaveRepository } from "../repositories/propertySave.repository";
import type { AdminTokenPayload } from "../types/admin.types";

/**
 * Correcting the date of a recorded tax payment (migration 215). The Tax Daroga asks for the correct date (with the
 * reason); the Municipal Commissioner approves it directly and the receipt's date changes - so the day's collection,
 * registers and reports show it on the day it was actually paid.
 *
 * To find the receipts to correct, "doubtful" lists receipts of the initial upload (not collected on this portal) whose
 * date is later than a receipt numbered after them - receipt numbers run in order of date, so such a date is almost
 * certainly wrong (e.g. 12-08-2026 read as 8 December 2026). For a day-month mix-up the swapped date is suggested.
 */

const IST_DATE = `(t.txn_date AT TIME ZONE 'Asia/Kolkata')::date`;

/** Receipts whose date looks wrong, with a suggested date when it is a day-month mix-up. */
export async function doubtfulReceipts() {
  const { rows } = await pool.query<{
    receipt_no: string;
    holding_no: string;
    owner_name: string | null;
    txn_date: string;
    amount: number;
    later_min: string | null;
    earlier_max: string | null;
    cancelled: boolean;
    pending: boolean;
  }>(
    `WITH r AS (
       SELECT t.receipt_no, t.holding_no, ${IST_DATE} AS d, t.amount_received::float8 AS amount, t.cancelled, t.collected_by_username,
              NULLIF(regexp_replace(t.receipt_no, '[^0-9]', '', 'g'), '')::numeric AS n
         FROM transactions t
        WHERE COALESCE(t.status, 'success') NOT IN ('pending', 'failed') AND t.receipt_no ~ '^[0-9]+$'
     ), w AS (
       SELECT r.*, min(d) OVER (ORDER BY n ROWS BETWEEN 1 FOLLOWING AND UNBOUNDED FOLLOWING) AS later_min,
                   max(d) OVER (ORDER BY n ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS earlier_max
         FROM r
     )
     SELECT w.receipt_no, w.holding_no, p.owner_name, to_char(w.d, 'YYYY-MM-DD') AS txn_date, w.amount,
            to_char(w.later_min, 'YYYY-MM-DD') AS later_min, to_char(w.earlier_max, 'YYYY-MM-DD') AS earlier_max, w.cancelled,
            EXISTS (SELECT 1 FROM payment_date_corrections c WHERE c.receipt_no = w.receipt_no AND c.kind = 'date' AND c.status = 'pending') AS pending
       FROM w LEFT JOIN properties p ON p.holding_no = w.holding_no
      WHERE w.collected_by_username IS NULL
        AND (w.d > w.later_min OR w.d > (now() AT TIME ZONE 'Asia/Kolkata')::date)
      ORDER BY w.n
      LIMIT 2000`,
  );
  return rows.map((r) => {
    const [y, m, d] = r.txn_date.split("-").map(Number) as [number, number, number];
    let suggested: string | null = null;
    if (d <= 12 && d !== m) {
      const s = `${y}-${String(d).padStart(2, "0")}-${String(m).padStart(2, "0")}`;
      // Suggested only when it is not later than the receipts numbered after it.
      if (!r.later_min || s <= r.later_min) suggested = s;
    }
    return { ...r, suggested };
  });
}

/** Receipts that do not say which year(s) they paid for (no years, no demand notice) - to record the years. */
export async function yearMissingReceipts() {
  const { rows } = await pool.query(
    `SELECT t.receipt_no, t.holding_no, p.owner_name, to_char(${IST_DATE}, 'YYYY-MM-DD') AS txn_date, t.amount_received::float8 AS amount,
            p.tax_paid_till_year, t.cancelled,
            EXISTS (SELECT 1 FROM payment_date_corrections c WHERE c.receipt_no = t.receipt_no AND c.kind = 'year' AND c.status = 'pending') AS pending
       FROM transactions t LEFT JOIN properties p ON p.holding_no = t.holding_no
      WHERE COALESCE(btrim(t.arrear_periods_paid), '') = '' AND t.demand_no IS NULL AND t.arrear_stages_paid IS NULL
        AND COALESCE(t.status, 'success') NOT IN ('pending', 'failed') AND NOT t.cancelled
      ORDER BY NULLIF(regexp_replace(t.receipt_no, '[^0-9]', '', 'g'), '')::numeric NULLS LAST, t.receipt_no
      LIMIT 3000`,
  );
  return rows;
}

/** One receipt by number, to correct any receipt (not only the doubtful ones). */
export async function receiptForCorrection(receiptNo: string) {
  const { rows } = await pool.query(
    `SELECT t.receipt_no, t.holding_no, p.owner_name, to_char(${IST_DATE}, 'YYYY-MM-DD') AS txn_date, t.amount_received::float8 AS amount, t.cancelled,
            t.collected_by, t.collected_by_username,
            t.arrear_periods_paid,
            EXISTS (SELECT 1 FROM payment_date_corrections c WHERE c.receipt_no = t.receipt_no AND c.kind = 'date' AND c.status = 'pending') AS pending,
            EXISTS (SELECT 1 FROM payment_date_corrections c WHERE c.receipt_no = t.receipt_no AND c.kind = 'year' AND c.status = 'pending') AS year_pending
       FROM transactions t LEFT JOIN properties p ON p.holding_no = t.holding_no WHERE t.receipt_no = $1`,
    [receiptNo.trim()],
  );
  if (!rows[0]) throw ApiError.notFound(`Receipt ${receiptNo} not found.`);
  return rows[0];
}

export interface CorrectionItem {
  receiptNo: string;
  kind?: "date" | "year";
  newDate?: string;
  yearFrom?: number;
  yearTo?: number;
  reason: string;
}

const yearsLabel = (from: number, to: number) => (from === to ? `${from}-${from + 1}` : `${from}-${from + 1} to ${to}-${to + 1}`);

/** Tax Daroga: asks for the correct date, or the year(s) paid for, of recorded payments (one or many at once). */
export async function requestCorrections(admin: AdminTokenPayload, items: CorrectionItem[]) {
  if (admin.role !== "tax_daroga") throw new ApiError(403, "Payment corrections are requested by the Tax Daroga.");
  const today = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const currentYear = getCurrentAssessmentYearStartNum();
  const done: string[] = [];
  const errors: { receiptNo: string; error: string }[] = [];
  for (const it of items) {
    const kind = it.kind ?? "date";
    try {
      if (!it.reason?.trim()) throw new Error("Write the reason.");
      const { rows } = await pool.query<{ holding_no: string; txn_date: Date; d: string; arrear_periods_paid: string | null }>(
        `SELECT holding_no, txn_date, to_char((txn_date AT TIME ZONE 'Asia/Kolkata')::date, 'YYYY-MM-DD') AS d, arrear_periods_paid FROM transactions WHERE receipt_no = $1`,
        [it.receiptNo],
      );
      const t = rows[0];
      if (!t) throw new Error("Receipt not found.");
      if (kind === "date") {
        if (!it.newDate || !/^\d{4}-\d{2}-\d{2}$/.test(it.newDate) || Number.isNaN(Date.parse(it.newDate)))
          throw new Error("Enter the correct date.");
        if (it.newDate > today) throw new Error("The correct date cannot be in the future.");
        if (it.newDate < "2000-01-01") throw new Error("Check the date.");
        if (t.d === it.newDate) throw new Error("The receipt already has this date.");
      } else {
        const f = it.yearFrom,
          to = it.yearTo ?? it.yearFrom;
        if (!f || !to || !Number.isInteger(f) || !Number.isInteger(to) || to < f) throw new Error("Choose the year(s) paid for.");
        if (f < 1950 || to > currentYear) throw new Error(`The years must be between 1950-1951 and ${currentYear}-${currentYear + 1}.`);
      }
      await pool.query(
        `INSERT INTO payment_date_corrections (receipt_no, holding_no, kind, old_date, new_date, old_years, year_from, year_to, reason, requested_by_username, requested_by_name)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          it.receiptNo,
          t.holding_no,
          kind,
          t.txn_date,
          kind === "date" ? it.newDate : null,
          t.arrear_periods_paid,
          kind === "year" ? it.yearFrom : null,
          kind === "year" ? (it.yearTo ?? it.yearFrom) : null,
          it.reason.trim().slice(0, 1000),
          admin.username,
          admin.displayName,
        ],
      );
      done.push(it.receiptNo);
    } catch (e) {
      const msg =
        (e as { code?: string }).code === "23505"
          ? `A ${kind === "date" ? "date" : "year"} correction for this receipt is already waiting for the Commissioner.`
          : e instanceof Error
            ? e.message
            : "Could not save.";
      errors.push({ receiptNo: it.receiptNo, error: msg });
    }
  }
  return { requested: done.length, errors };
}

/** Requests (pending first), for the Tax Daroga and the Commissioner. */
export async function listCorrections(status: "pending" | "decided") {
  const { rows } = await pool.query(
    `SELECT c.id, c.receipt_no, c.holding_no, c.kind, c.old_years, c.year_from, c.year_to, p.owner_name,
            to_char((c.old_date AT TIME ZONE 'Asia/Kolkata')::date, 'YYYY-MM-DD') AS old_date,
            to_char(c.new_date, 'YYYY-MM-DD') AS new_date, c.reason, c.status, c.requested_by_name, c.requested_at, c.decided_by_name, c.decided_at,
            c.decision_remarks, t.amount_received::float8 AS amount
       FROM payment_date_corrections c
       JOIN transactions t ON t.receipt_no = c.receipt_no
       LEFT JOIN properties p ON p.holding_no = c.holding_no
      WHERE ${status === "pending" ? "c.status = 'pending'" : "c.status <> 'pending'"}
      ORDER BY ${status === "pending" ? "c.requested_at" : "c.decided_at DESC"}
      LIMIT 1000`,
  );
  return rows;
}

/** Every correction asked for on a holding's receipts (newest first) - shown against each payment in the property report. */
export async function correctionsForHolding(holdingNo: string) {
  const { rows } = await pool.query(
    `SELECT id, receipt_no, kind, to_char(new_date, 'YYYY-MM-DD') AS new_date, year_from, year_to, reason, status,
            requested_by_name, requested_at, decided_by_name, decided_at, decision_remarks
       FROM payment_date_corrections WHERE holding_no = $1 ORDER BY requested_at DESC`,
    [holdingNo],
  );
  return rows;
}

/**
 * Holdings to correct: the latest valid payment does not say which year it paid for (no years recorded, no demand
 * notice, no arrear stages) - flagged so the Tax Daroga records the year (or the date) from the property report.
 */
export async function flaggedHoldings(ward?: string | null) {
  const { rows } = await pool.query(
    `WITH last AS (
       SELECT DISTINCT ON (t.holding_no) t.holding_no, t.receipt_no, t.txn_date, t.amount_received, t.demand_no, t.arrear_periods_paid, t.arrear_stages_paid
         FROM transactions t
        WHERE NOT t.cancelled AND COALESCE(t.status, 'success') = 'success'
        ORDER BY t.holding_no, t.txn_date DESC, t.id DESC
     )
     SELECT l.holding_no, p.owner_name, p.ward, p.tax_paid_till_year, l.receipt_no,
            to_char((l.txn_date AT TIME ZONE 'Asia/Kolkata')::date, 'YYYY-MM-DD') AS txn_date, l.amount_received::float8 AS amount,
            EXISTS (SELECT 1 FROM payment_date_corrections c WHERE c.receipt_no = l.receipt_no AND c.status = 'pending') AS pending
       FROM last l JOIN properties p ON p.holding_no = l.holding_no
      WHERE l.demand_no IS NULL AND COALESCE(btrim(l.arrear_periods_paid), '') = '' AND l.arrear_stages_paid IS NULL
        AND ($1::text IS NULL OR p.ward = $1)
      ORDER BY p.ward NULLS LAST, l.holding_no
      LIMIT 5000`,
    [ward || null],
  );
  return rows;
}

/** Holdings with corrections waiting for the Municipal Commissioner (one row per holding). */
export async function pendingHoldings() {
  const { rows } = await pool.query(
    `SELECT c.holding_no, p.owner_name, p.ward, count(*)::int AS corrections, min(c.requested_at) AS since,
            string_agg(DISTINCT c.receipt_no, ', ') AS receipts
       FROM payment_date_corrections c LEFT JOIN properties p ON p.holding_no = c.holding_no
      WHERE c.status = 'pending'
      GROUP BY c.holding_no, p.owner_name, p.ward
      ORDER BY min(c.requested_at)`,
  );
  return rows;
}

export async function pendingCount(): Promise<number> {
  const { rows } = await pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM payment_date_corrections WHERE status = 'pending'`);
  return rows[0]?.n ?? 0;
}

/**
 * After a receipt's years are recorded: "tax paid till" moves to the last year paid when the receipt follows on from it
 * (its first year is not after the year after "tax paid till", or "tax paid till" is blank); unpaid demand notices are
 * then closed. A receipt that leaves a gap of unpaid years does not move it.
 */
async function advancePaidTill(client: PoolClient, holdingNo: string, from: number, to: number): Promise<{ moved: boolean; note: string }> {
  const { rows } = await client.query<{ tax_paid_till_year: string | null }>(`SELECT tax_paid_till_year FROM properties WHERE holding_no = $1 FOR UPDATE`, [holdingNo]);
  const current = rows[0]?.tax_paid_till_year ?? null;
  const start = current ? Number(String(current).slice(0, 4)) : null;
  if (start !== null && Number.isFinite(start) && start >= to) return { moved: false, note: ` Tax paid till stays ${current}.` };
  if (start !== null && Number.isFinite(start) && from > start + 1)
    return {
      moved: false,
      note: ` Tax paid till stays ${current}: ${start + 1}-${start + 2}${from - 1 > start + 1 ? ` to ${from - 1}-${from}` : ""} is not paid.`,
    };
  const label = `${to}-${to + 1}`;
  await client.query(`UPDATE properties SET tax_paid_till_year = $2 WHERE holding_no = $1`, [holdingNo, label]);
  await client.query(`UPDATE demand_notices SET superseded = TRUE WHERE holding_no = $1 AND settled = FALSE AND cancelled = FALSE AND superseded = FALSE`, [holdingNo]);
  return { moved: true, note: ` Tax paid till ${current ?? "blank"} → ${label}.` };
}

/** Commissioner: approve (the receipt's date changes, keeping its time of day) or reject - one or many at once. */
export async function decideCorrections(admin: AdminTokenPayload, ids: number[], approve: boolean, remarks: string | null) {
  if (admin.role !== "commissioner") throw new ApiError(403, "Payment date corrections are approved by the Municipal Commissioner.");
  if (!approve && !remarks?.trim()) throw ApiError.badRequest("Write why the correction is rejected.");
  let decided = 0;
  for (const id of ids) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query<{
        receipt_no: string;
        holding_no: string;
        kind: "date" | "year";
        old_date: Date;
        new_date: string | null;
        old_years: string | null;
        year_from: number | null;
        year_to: number | null;
        reason: string;
        requested_by_name: string;
      }>(
        `SELECT receipt_no, holding_no, kind, old_date, to_char(new_date, 'YYYY-MM-DD') AS new_date, old_years, year_from, year_to, reason, requested_by_name
           FROM payment_date_corrections WHERE id = $1 AND status = 'pending' FOR UPDATE`,
        [id],
      );
      const c = rows[0];
      if (!c) {
        await client.query("ROLLBACK");
        continue;
      }
      if (approve && c.kind === "year") {
        const years = yearsLabel(c.year_from!, c.year_to!);
        await client.query(`UPDATE transactions SET arrear_periods_paid = $2 WHERE receipt_no = $1`, [c.receipt_no, `Paid for ${years}`]);
        const moved = await advancePaidTill(client, c.holding_no, c.year_from!, c.year_to!);
        const version = await propertySaveRepository.nextHistoryVersion(c.holding_no, client);
        await propertySaveRepository.insertHistory(
          c.holding_no,
          version,
          "Updated",
          "Year of payment recorded",
          `Receipt ${c.receipt_no}: paid for ${years}${c.old_years ? ` (was "${c.old_years}")` : ""}.${moved.note} Reason: ${c.reason}. Requested by ${c.requested_by_name}, approved by ${admin.displayName}.`,
          admin.displayName,
          { paymentYearCorrection: { id, receiptNo: c.receipt_no, years, oldYears: c.old_years, reason: c.reason } },
          client,
        );
      } else if (approve) {
        // The new day at the same Indian time of day as before (so the order of the day's receipts is kept).
        await client.query(
          `UPDATE transactions
              SET txn_date = (($2::date + ((txn_date AT TIME ZONE 'Asia/Kolkata')::time)) AT TIME ZONE 'Asia/Kolkata')
            WHERE receipt_no = $1`,
          [c.receipt_no, c.new_date],
        );
        const version = await propertySaveRepository.nextHistoryVersion(c.holding_no, client);
        const old = new Date(c.old_date.getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
        await propertySaveRepository.insertHistory(
          c.holding_no,
          version,
          "Updated",
          "Payment date corrected",
          `Receipt ${c.receipt_no}: date ${old} → ${c.new_date}. Reason: ${c.reason}. Requested by ${c.requested_by_name}, approved by ${admin.displayName}.`,
          admin.displayName,
          { paymentDateCorrection: { id, receiptNo: c.receipt_no, oldDate: old, newDate: c.new_date, reason: c.reason } },
          client,
        );
      }
      await client.query(
        `UPDATE payment_date_corrections SET status = $2, decided_by_name = $3, decided_at = now(), decision_remarks = $4 WHERE id = $1`,
        [id, approve ? "approved" : "rejected", admin.displayName, remarks?.trim() || null],
      );
      await client.query("COMMIT");
      decided++;
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  }
  return { decided };
}
