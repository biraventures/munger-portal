import { discrepancyHold } from "../services/discrepancyHold.service";
import type { Request, Response } from "express";
import { withEffectivePaidTill } from "../services/paidYearGuard.service";
import { propertyRepository } from "../repositories/property.repository";
import { assertNoMissingTaxYears } from "../services/arrears.service";
import { solidWasteTypeBlock } from "../services/solidWasteGuard.service";
import { listRefreshRuns, startManualRefresh } from "../services/demandRefresh.service";
import { z } from "zod";
import { holdingNoSchema } from "../utils/holdingNoSchema";
import {
  generateDemandNotice,
  reissueWithoutUserCharge,
  getPartPaymentOptions,
  listUnsettledDemandNotices,
  getDemandNoticeForReprint,
  listDemandNoticeHistory,
} from "../services/demandNotice.service";
import { asyncHandler } from "../middleware/asyncHandler";
import { ApiError } from "../utils/ApiError";

const holdingNoParamSchema = z.object({
  holdingNo: holdingNoSchema,
});

/**
 * POST /api/v1/properties/:holdingNo/demand-notice
 * Requires a valid operator session. Logs a demand notice and returns
 * everything needed to render/print it.
 */
export const postGenerateDemandNotice = asyncHandler(async (req: Request, res: Response) => {
  const paramsParsed = holdingNoParamSchema.safeParse(req.params);
  if (!paramsParsed.success) {
    throw ApiError.badRequest("Invalid holding number");
  }
  if (req.admin && req.admin.role !== "tax_collector") {
    throw new ApiError(403, "Only a Tax Collector or operator can generate a demand notice.");
  }

  const generatedBy = req.admin?.displayName ?? req.operator!.displayName;
  const bodyParsed = z
    .object({ partYears: z.coerce.number().int().min(1).max(60).optional(), withoutSolidWaste: z.boolean().optional() })
    .safeParse(req.body ?? {});
  if (!bodyParsed.success) throw ApiError.badRequest("Invalid number of years for part payment");
  // The solid waste user charge is optional: withoutSolidWaste leaves it out (it stays due for the next time).
  const result = await generateDemandNotice(paramsParsed.data.holdingNo, generatedBy, bodyParsed.data.partYears, undefined, {
    withoutSolidWaste: bodyParsed.data.withoutSolidWaste,
  });
  res.status(200).json(result);
});

/**
 * POST /api/v1/properties/:holdingNo/demand-notices/:demandNo/without-user-charge - the counter operator, Tax Collector
 * or agency operator re-issues an open notice without the solid waste user charge (paying it is optional), then
 * collects against the new notice.
 */
export const postReissueWithoutUserCharge = asyncHandler(async (req: Request, res: Response) => {
  const p = z.object({ holdingNo: holdingNoSchema, demandNo: z.string().trim().min(1).max(20) }).safeParse(req.params);
  if (!p.success) throw ApiError.badRequest("Invalid holding or demand number");
  if (req.admin && req.admin.role !== "tax_collector" && req.admin.role !== "agency_operator") {
    throw new ApiError(403, "Only the counter, a Tax Collector or the agency can do this.");
  }
  const by = `${req.admin?.displayName ?? req.operator!.displayName} (without user charge)`.slice(0, 64);
  res.status(200).json(await reissueWithoutUserCharge(p.data.holdingNo, p.data.demandNo, by));
});

/**
 * GET /api/v1/properties/:holdingNo/demand-notices/unsettled
 * Requires a valid operator session. Feeds the counter payment flow's
 * demand-notice picker.
 */
export const getUnsettledDemandNotices = asyncHandler(async (req: Request, res: Response) => {
  const paramsParsed = holdingNoParamSchema.safeParse(req.params);
  if (!paramsParsed.success) {
    throw ApiError.badRequest("Invalid holding number");
  }

  const notices = await listUnsettledDemandNotices(paramsParsed.data.holdingNo);
  // Why no payment can be taken now (shown on the payment form, and the payment refused): a pending year without an
  // assessment (pre-2011 years need the register ARV), or the solid waste user type not yet known.
  const stored = await propertyRepository.findByHoldingNo(paramsParsed.data.holdingNo);
  // Counted from the last year actually paid, like billing and payment themselves.
  const property = stored ? await withEffectivePaidTill(stored) : null;
  let paymentHold: string | null = null;
  if (property) {
    try {
      assertNoMissingTaxYears(property, await propertyRepository.findTaxHistoryByHoldingNo(property.holding_no));
      paymentHold = (await discrepancyHold(property.holding_no)) ?? (await solidWasteTypeBlock(property));
    } catch (err) {
      paymentHold = err instanceof Error ? err.message : "Payment cannot be taken for this holding yet.";
    }
  }
  res.status(200).json({ notices, paymentHold });
});

/**
 * GET /api/v1/properties/:holdingNo/demand-notices/history
 * Requires a valid operator or admin session. Every demand notice ever
 * issued for this holding, settled or not — read-only document history,
 * distinct from the unsettled-only picker above.
 */
export const getDemandNoticeHistory = asyncHandler(async (req: Request, res: Response) => {
  const paramsParsed = holdingNoParamSchema.safeParse(req.params);
  if (!paramsParsed.success) {
    throw ApiError.badRequest("Invalid holding number");
  }

  const history = await listDemandNoticeHistory(paramsParsed.data.holdingNo);
  res.status(200).json({ history });
});

const demandNoParamSchema = z.object({ demandNo: z.string().trim().min(1) });

/**
 * GET /api/v1/properties/demand-notices/:demandNo/print
 * Requires a valid operator or admin session. Read-only reprint of a
 * previously generated demand notice — no field on it can be edited.
 */
export const getDemandNoticeReprint = asyncHandler(async (req: Request, res: Response) => {
  const parsed = demandNoParamSchema.safeParse(req.params);
  if (!parsed.success) throw ApiError.badRequest("Invalid demand number");
  const notice = await getDemandNoticeForReprint(parsed.data.demandNo);
  res.status(200).json(notice);
});

/**
 * POST /api/v1/admin/demand-notices/bulk-generate
 * Admin-only — generates a demand notice for every holding that has
 * Floors data but has never had one, matching Code.gs's
 * bulkGenerateMissingDemandNotices() (run from the Apps Script editor,
 * not the web UI, in the source system — here it's an admin action).
 */
export const postBulkGenerateDemandNotices = asyncHandler(async (req: Request, res: Response) => {
  // Runs as a background job (thousands of holdings take minutes - far longer than a web request may last).
  await startManualRefresh(req.admin ? req.admin.displayName : "System (Bulk Batch)");
  res.status(202).json({ started: true });
});

/** GET /api/v1/admin/demand-notices/refresh-runs - recent runs (automatic and manual) with live progress. */
export const getDemandRefreshRuns = asyncHandler(async (_req: Request, res: Response) => {
  res.status(200).json(await listRefreshRuns());
});
/**
 * GET /api/v1/properties/:holdingNo/part-payment-options
 * Operator or admin. The tax + penalty (as of today) for clearing the first 1..N unpaid years.
 */
export const getPartPaymentOptionsHandler = asyncHandler(async (req: Request, res: Response) => {
  const paramsParsed = holdingNoParamSchema.safeParse(req.params);
  if (!paramsParsed.success) throw ApiError.badRequest("Invalid holding number");
  res.status(200).json(await getPartPaymentOptions(paramsParsed.data.holdingNo));
});
