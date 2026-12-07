import type { Request, Response } from "express";
import { z } from "zod";
import { shopRepository, shopAgreementRepository } from "../repositories/shop.repository";
import { shopEditRequestRepository } from "../repositories/shopEditRequest.repository";
import { shopFlagRepository } from "../repositories/shopFlag.repository";
import { asyncHandler } from "../middleware/asyncHandler";
import { pool } from "../config/db";
import { searchShopByShopNo } from "../services/shopSearch.service";
import { listShopDemandHistory } from "../services/shopRentDemand.service";
import { listShopPaymentHistory } from "../services/shopRentPayment.service";
import { listEscalationPeriodsForShop } from "../services/shopRentEscalationPeriod.service";
import { serviceHistory } from "../services/shopRentNotice.service";
import { ApiError } from "../utils/ApiError";

const shopNoParamSchema = z.object({ shopNo: z.string().trim().min(1).max(32) });

/**
 * GET /api/v1/admin/shops/:shopNo/report - Commissioner/City Manager's
 * combined shop view: the current shop record, every agreement it has
 * ever had (holder history, not just the active one), every edit
 * request raised against it (approved/rejected/pending - the "log of
 * changes made"), and every flag raised against it. Three existing
 * read paths joined into one call rather than a new denormalized
 * table, since none of the underlying data changes shape for this.
 */
export const getShopReportHandler = asyncHandler(async (req: Request, res: Response) => {
  const parsed = shopNoParamSchema.safeParse(req.params);
  if (!parsed.success) throw ApiError.badRequest("Invalid shop number");
  const { shopNo } = parsed.data;

  const shop = await shopRepository.findByShopNo(shopNo);
  if (!shop) throw ApiError.notFound("Shop not found");

  // Everything else about the shop, so the report is complete in one place: rent due now, every demand notice and
  // receipt, inspections, violation notices, rent escalation periods and agreement change requests.
  const q = async <T>(sql: string): Promise<T[]> => (await pool.query(sql, [shopNo])).rows as T[];
  const [agreements, editRequests, flags, search, demands, payments, escalationPeriods, inspections, violations, agreementRequests, noticeServices] =
    await Promise.all([
      shopAgreementRepository.listByShopNo(shopNo),
      shopEditRequestRepository.list({ shopNo }),
      shopFlagRepository.listForShop(shopNo),
      searchShopByShopNo(shopNo),
      listShopDemandHistory(shopNo),
      listShopPaymentHistory(shopNo),
      listEscalationPeriodsForShop(shopNo),
      q(`SELECT id, irregularities, comments, inspected_by, inspected_role, inspected_at FROM shop_inspections WHERE shop_no = $1 ORDER BY inspected_at DESC`),
      q(`SELECT id, violation_category, description, issued_by, issued_date, status, resolved_notes, resolved_at FROM shop_violation_notices WHERE shop_no = $1 ORDER BY issued_date DESC`),
      q(`SELECT id, requested_by, requested_at, status, change_reason, current_stage, reviewed_by, reviewed_role, reviewed_at, review_notes, revert_comment
           FROM shop_agreement_change_requests WHERE shop_no = $1 ORDER BY requested_at DESC`),
      serviceHistory(shopNo),
    ]);

  res.status(200).json({
    shop,
    agreements,
    editRequests,
    flags,
    pendingRent: search.pendingRent ?? null,
    demands,
    payments,
    escalationPeriods,
    inspections,
    violations,
    agreementRequests,
    noticeServices,
  });
});
