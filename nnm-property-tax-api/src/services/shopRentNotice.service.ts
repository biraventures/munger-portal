import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { pool } from "../config/db";
import { env } from "../config/env";
import { ApiError } from "../utils/ApiError";
import { photoOrDocumentExt } from "../utils/uploadLimits";
import { shopAgreementRepository } from "../repositories/shop.repository";
import { shopRentEscalationPeriodRepository } from "../repositories/shopRentEscalationPeriod.repository";
import { summarizePendingRent } from "./rentCalculation.service";
import { generateRentDemand, getDemandNoticeForPrint, type PrintableShopDemand } from "./shopRentDemand.service";
import type { AdminTokenPayload } from "../types/admin.types";

/**
 * Shop rent notices issued and served by the Stall Prabhari (migration 213): market-wise summary, the market's shops
 * with their rent notice and service status, generating the notices, recording the service (receiving copy, or what
 * went wrong) and the follow-up notice generated for a service that did not go through.
 */

export const SERVICE_OUTCOMES = ["served", "refused", "disputed", "shop_closed", "other_person"] as const;
export type ServiceOutcome = (typeof SERVICE_OUTCOMES)[number];

const NO_MARKET = "(No market)";

/**
 * Market - total shops - agreement document saved (approved by the Commissioner) - agreement document waiting for
 * approval - no agreement document.
 */
export async function marketSummary() {
  const { rows } = await pool.query<{
    market: string;
    total: number;
    with_document: number;
    awaiting_approval: number;
    without_document: number;
  }>(
    `WITH s AS (
       SELECT COALESCE(NULLIF(btrim(sh.market_name), ''), '${NO_MARKET}') AS market,
              EXISTS (SELECT 1 FROM shop_agreement_documents d WHERE d.shop_no = sh.shop_no) AS saved,
              EXISTS (SELECT 1 FROM shop_agreement_document_requests r WHERE r.shop_no = sh.shop_no AND r.status = 'pending') AS pending
         FROM shops sh
     )
     SELECT market, count(*)::int AS total,
            count(*) FILTER (WHERE saved)::int AS with_document,
            count(*) FILTER (WHERE NOT saved AND pending)::int AS awaiting_approval,
            count(*) FILTER (WHERE NOT saved AND NOT pending)::int AS without_document
       FROM s GROUP BY market ORDER BY (market = '${NO_MARKET}'), market`,
  );
  return rows;
}

export interface MarketShopRow {
  shop_no: string;
  market_shop_number: string | null;
  location: string | null;
  status: string | null;
  holder_name: string | null;
  holder_mobile: string | null;
  agreement: "active" | "in_approval" | "none";
  rent_due: number | null;
  /** The shop's open rent notice (unpaid, not cancelled / superseded), if any. */
  demand_no: string | null;
  demand_date: string | null;
  demand_total: string | null;
  /** The latest service attempt on that notice. */
  service_id: number | null;
  service_outcome: ServiceOutcome | null;
  served_on: string | null;
  followup_notice_no: string | null;
  followup_received: boolean;
}

/** The market's shops, each with its agreement, rent due now, open rent notice and how its service went. */
export async function listMarketShops(market: string): Promise<MarketShopRow[]> {
  const { rows } = await pool.query<Omit<MarketShopRow, "rent_due"> & { followup_received: boolean }>(
    `SELECT sh.shop_no, sh.market_shop_number, sh.location, sh.status,
            a.holder_name, a.holder_mobile,
            CASE WHEN a.id IS NOT NULL THEN 'active'
                 WHEN EXISTS (SELECT 1 FROM shop_agreement_change_requests r WHERE r.shop_no = sh.shop_no AND r.status = 'pending') THEN 'in_approval'
                 ELSE 'none' END AS agreement,
            d.demand_no, to_char(d.demand_date AT TIME ZONE 'Asia/Kolkata', 'DD-MM-YYYY') AS demand_date, d.total_amount_demanded AS demand_total,
            sv.id AS service_id, sv.outcome AS service_outcome, to_char(sv.served_on, 'DD-MM-YYYY') AS served_on,
            sv.followup_notice_no, (sv.followup_receiving_path IS NOT NULL) AS followup_received
       FROM shops sh
       LEFT JOIN LATERAL (SELECT * FROM shop_agreements a WHERE a.shop_no = sh.shop_no AND a.status = 'active' ORDER BY a.id DESC LIMIT 1) a ON TRUE
       LEFT JOIN LATERAL (SELECT * FROM shop_rent_demands d WHERE d.shop_no = sh.shop_no AND NOT d.settled AND NOT d.cancelled AND NOT d.superseded
                           ORDER BY d.demand_date DESC LIMIT 1) d ON TRUE
       LEFT JOIN LATERAL (SELECT * FROM shop_rent_notice_services s WHERE s.demand_no = d.demand_no ORDER BY s.recorded_at DESC LIMIT 1) sv ON TRUE
      WHERE COALESCE(NULLIF(btrim(sh.market_name), ''), '${NO_MARKET}') = $1
      ORDER BY NULLIF(regexp_replace(COALESCE(sh.market_shop_number, sh.shop_no), '[^0-9]', '', 'g'), '')::numeric NULLS LAST, sh.shop_no`,
    [market],
  );
  const out: MarketShopRow[] = [];
  for (const r of rows) {
    let due: number | null = null;
    if (r.agreement === "active") {
      try {
        const agreement = await shopAgreementRepository.findActiveByShopNo(r.shop_no);
        const periods = await shopRentEscalationPeriodRepository.listForShop(r.shop_no);
        if (agreement) due = summarizePendingRent(agreement, new Date(), periods).totalPending;
      } catch {
        due = null; // incomplete agreement - shown as "-"
      }
    }
    out.push({ ...r, rent_due: due });
  }
  return out;
}

function assertStallPrabhari(admin: AdminTokenPayload) {
  if (admin.role !== "stall_prabhari") throw new ApiError(403, "Shop rent notices are issued and served by the Stall Prabhari.");
}

/** The shop's open notice if it has one (re-printed, not duplicated), else a new notice for all the rent due. */
async function noticeFor(shopNo: string, by: string): Promise<{ demandNo: string; created: boolean }> {
  const { rows } = await pool.query<{ demand_no: string }>(
    `SELECT demand_no FROM shop_rent_demands WHERE shop_no = $1 AND NOT settled AND NOT cancelled AND NOT superseded ORDER BY demand_date DESC LIMIT 1`,
    [shopNo],
  );
  if (rows[0]) return { demandNo: rows[0].demand_no, created: false };
  const { demand } = await generateRentDemand(shopNo, 1200, by);
  return { demandNo: demand.demand_no, created: true };
}

/** Stall Prabhari: rent notices for the given shops (or every shop of the market with an active agreement). */
export async function generateNotices(admin: AdminTokenPayload, f: { market?: string; shopNos?: string[] }) {
  assertStallPrabhari(admin);
  let shopNos = f.shopNos ?? [];
  if (!shopNos.length && f.market) {
    shopNos = (await listMarketShops(f.market)).filter((s) => s.agreement === "active").map((s) => s.shop_no);
  }
  if (!shopNos.length) throw ApiError.badRequest("Choose the shops (or a market) to issue rent notices for.");
  const by = `${admin.displayName} (Stall Prabhari)`.slice(0, 100);
  const results: { shopNo: string; demandNo?: string; created?: boolean; error?: string }[] = [];
  for (const shopNo of shopNos.slice(0, 1000)) {
    try {
      results.push({ shopNo, ...(await noticeFor(shopNo, by)) });
    } catch (e) {
      results.push({ shopNo, error: e instanceof Error ? e.message : "Could not generate the notice." });
    }
  }
  return { results };
}

/** The notices to print (two to a sheet: the shop's copy and the receiving copy). */
export async function noticesForPrint(demandNos: string[]): Promise<PrintableShopDemand[]> {
  const out: PrintableShopDemand[] = [];
  for (const d of demandNos.slice(0, 500)) out.push(await getDemandNoticeForPrint(d));
  return out;
}

async function saveFile(folder: string, name: string, file: { base64: string; mime: string }): Promise<string> {
  const buf = Buffer.from(file.base64, "base64");
  const ext = photoOrDocumentExt(file.mime, buf, true);
  const rel = path.join(folder, `${name}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${ext}`);
  const full = path.join(env.PHOTO_UPLOAD_DIR, rel);
  await fs.promises.mkdir(path.dirname(full), { recursive: true });
  await fs.promises.writeFile(full, buf);
  return rel;
}

/**
 * Stall Prabhari: what happened when the notice was taken for service. "served" needs the signed receiving copy;
 * "other_person" needs a photo of the person in the shop. Anything other than "served" generates the follow-up notice.
 */
export async function recordService(
  demandNo: string,
  input: {
    outcome: ServiceOutcome;
    file?: { base64: string; mime: string } | null;
    otherPersonName?: string | null;
    notes?: string | null;
    servedOn?: string | null;
  },
  admin: AdminTokenPayload,
) {
  assertStallPrabhari(admin);
  const { rows } = await pool.query<{ shop_no: string; settled: boolean; cancelled: boolean; superseded: boolean }>(
    `SELECT shop_no, settled, cancelled, superseded FROM shop_rent_demands WHERE demand_no = $1`,
    [demandNo],
  );
  const d = rows[0];
  if (!d) throw ApiError.notFound(`Rent notice ${demandNo} not found.`);
  if (d.cancelled || d.superseded) throw ApiError.badRequest("This rent notice is no longer in force.");
  if ((input.outcome === "served" || input.outcome === "other_person") && !input.file) {
    throw ApiError.badRequest(
      input.outcome === "served"
        ? "Upload the signed receiving copy of the notice."
        : "Upload a photo of the person found sitting in the shop.",
    );
  }
  if (input.outcome === "disputed" && !input.notes?.trim()) throw ApiError.badRequest("Write what the allottee disputes.");
  const photo = input.file ? await saveFile("shop-rent-notices", `${input.outcome}-${demandNo}`, input.file) : null;
  const year = new Date().getFullYear();
  const { rows: seq } = await pool.query<{ id: string }>(`SELECT nextval('shop_rent_notice_services_id_seq')::text AS id`);
  const id = seq[0]!.id;
  const followupNo = input.outcome === "served" ? null : `SRF/${id}/${year}`;
  await pool.query(
    `INSERT INTO shop_rent_notice_services (id, demand_no, shop_no, outcome, photo_path, other_person_name, notes, served_on, recorded_by_username, recorded_by_name, followup_notice_no)
     VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE($8::date, CURRENT_DATE), $9, $10, $11)`,
    [
      id,
      demandNo,
      d.shop_no,
      input.outcome,
      photo,
      input.otherPersonName?.trim() || null,
      input.notes?.trim() || null,
      input.servedOn || null,
      admin.username,
      admin.displayName,
      followupNo,
    ],
  );
  return { id: Number(id), followupNoticeNo: followupNo };
}

export interface FollowupNotice {
  serviceId: number;
  noticeNo: string;
  outcome: Exclude<ServiceOutcome, "served">;
  servedOn: string;
  issuedOn: string;
  otherPersonName: string | null;
  notes: string | null;
  issuedBy: string;
  demand: PrintableShopDemand;
}

/** The follow-up notice generated for a service that did not go through (refused, disputed, closed, other person). */
export async function followupNotice(serviceId: string): Promise<FollowupNotice> {
  const { rows } = await pool.query<{
    id: string;
    demand_no: string;
    outcome: Exclude<ServiceOutcome, "served">;
    followup_notice_no: string | null;
    served_on: string;
    issued_on: string;
    other_person_name: string | null;
    notes: string | null;
    recorded_by_name: string;
  }>(
    `SELECT id, demand_no, outcome, followup_notice_no, to_char(served_on, 'DD-MM-YYYY') AS served_on,
            to_char(recorded_at AT TIME ZONE 'Asia/Kolkata', 'DD-MM-YYYY') AS issued_on, other_person_name, notes, recorded_by_name
       FROM shop_rent_notice_services WHERE id = $1`,
    [serviceId],
  );
  const r = rows[0];
  if (!r || !r.followup_notice_no) throw ApiError.notFound("Follow-up notice not found.");
  return {
    serviceId: Number(r.id),
    noticeNo: r.followup_notice_no,
    outcome: r.outcome,
    servedOn: r.served_on,
    issuedOn: r.issued_on,
    otherPersonName: r.other_person_name,
    notes: r.notes,
    issuedBy: r.recorded_by_name,
    demand: await getDemandNoticeForPrint(r.demand_no),
  };
}

/** Stall Prabhari: the signed receiving copy of the follow-up notice. */
export async function uploadFollowupReceiving(serviceId: string, file: { base64: string; mime: string }, admin: AdminTokenPayload) {
  assertStallPrabhari(admin);
  const { rows } = await pool.query<{ followup_notice_no: string | null; followup_receiving_path: string | null }>(
    `SELECT followup_notice_no, followup_receiving_path FROM shop_rent_notice_services WHERE id = $1`,
    [serviceId],
  );
  const r = rows[0];
  if (!r?.followup_notice_no) throw ApiError.notFound("Follow-up notice not found.");
  if (r.followup_receiving_path) throw ApiError.badRequest("The receiving copy of this follow-up notice is already uploaded.");
  const rel = await saveFile("shop-rent-notices", `followup-${serviceId}`, file);
  await pool.query(
    `UPDATE shop_rent_notice_services SET followup_receiving_path = $2, followup_receiving_by = $3, followup_receiving_at = now() WHERE id = $1`,
    [serviceId, rel, admin.displayName],
  );
}

/** Every service attempt on a shop's notices (newest first), for the shop's history. */
export async function serviceHistory(shopNo: string) {
  const { rows } = await pool.query(
    `SELECT id, demand_no, outcome, other_person_name, notes, to_char(served_on, 'DD-MM-YYYY') AS served_on, recorded_by_name, recorded_at,
            followup_notice_no, (photo_path IS NOT NULL) AS has_photo, (followup_receiving_path IS NOT NULL) AS followup_received
       FROM shop_rent_notice_services WHERE shop_no = $1 ORDER BY recorded_at DESC`,
    [shopNo],
  );
  return rows;
}

/** Full path of a stored file: the service photo / receiving copy, or the follow-up notice's receiving copy. */
export async function serviceFile(serviceId: string, which: "photo" | "followup"): Promise<string> {
  const { rows } = await pool.query<{ photo_path: string | null; followup_receiving_path: string | null }>(
    `SELECT photo_path, followup_receiving_path FROM shop_rent_notice_services WHERE id = $1`,
    [serviceId],
  );
  const rel = which === "photo" ? rows[0]?.photo_path : rows[0]?.followup_receiving_path;
  if (!rel) throw ApiError.notFound("No file uploaded.");
  const base = path.resolve(env.PHOTO_UPLOAD_DIR);
  const full = path.resolve(base, rel);
  if (!full.startsWith(base + path.sep)) throw ApiError.notFound("No file uploaded.");
  return full;
}
