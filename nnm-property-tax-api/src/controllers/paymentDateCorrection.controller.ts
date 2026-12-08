import type { Request, Response } from "express";
import { z } from "zod";
import { asyncHandler } from "../middleware/asyncHandler";
import { ApiError } from "../utils/ApiError";
import {
  flaggedHoldings,
  pendingHoldings,
  yearMissingReceipts,
  decideCorrections,
  doubtfulReceipts,
  listCorrections,
  receiptForCorrection,
  requestCorrections,
} from "../services/paymentDateCorrection.service";

/** GET /admin/payment-date-corrections/doubtful */
export const getDoubtful = asyncHandler(async (_req: Request, res: Response) => {
  res.json({ receipts: await doubtfulReceipts() });
});

/** GET /admin/payment-date-corrections/receipt/:receiptNo */
export const getReceipt = asyncHandler(async (req: Request, res: Response) => {
  const p = z.object({ receiptNo: z.string().trim().min(1).max(64) }).safeParse(req.params);
  if (!p.success) throw ApiError.badRequest("Enter a receipt number.");
  res.json(await receiptForCorrection(p.data.receiptNo));
});

/** GET /admin/payment-date-corrections?status=pending|decided */
export const getCorrections = asyncHandler(async (req: Request, res: Response) => {
  res.json({ corrections: await listCorrections(req.query.status === "decided" ? "decided" : "pending") });
});

/** POST /admin/payment-date-corrections { items: [{ receiptNo, newDate, reason }] } - Tax Daroga. */
export const postRequests = asyncHandler(async (req: Request, res: Response) => {
  const b = z
    .object({
      items: z
        .array(
          z.object({
            receiptNo: z.string().trim().min(1).max(64),
            kind: z.enum(["date", "year"]).optional(),
            newDate: z
              .string()
              .regex(/^\d{4}-\d{2}-\d{2}$/)
              .optional(),
            yearFrom: z.number().int().optional(),
            yearTo: z.number().int().optional(),
            reason: z.string().trim().min(1).max(1000),
          }),
        )
        .min(1)
        .max(500),
    })
    .safeParse(req.body);
  if (!b.success) throw ApiError.badRequest("Give the correct date (or years) and the reason for every receipt.");
  res.json(await requestCorrections(req.admin!, b.data.items));
});

/** POST /admin/payment-date-corrections/decide { ids, approve, remarks } - Municipal Commissioner. */
export const postDecide = asyncHandler(async (req: Request, res: Response) => {
  const b = z
    .object({
      ids: z.array(z.coerce.number().int().positive()).min(1).max(500),
      approve: z.boolean(),
      remarks: z.string().trim().max(1000).nullish(),
    })
    .safeParse(req.body);
  if (!b.success) throw ApiError.badRequest("Invalid input.");
  res.json(await decideCorrections(req.admin!, b.data.ids, b.data.approve, b.data.remarks ?? null));
});

/** GET /admin/payment-date-corrections/year-missing */
export const getYearMissing = asyncHandler(async (_req: Request, res: Response) => {
  res.json({ receipts: await yearMissingReceipts() });
});

/** GET /admin/payment-date-corrections/flagged-holdings?ward= - latest payment without the year paid for. */
export const getFlaggedHoldings = asyncHandler(async (req: Request, res: Response) => {
  const ward = typeof req.query.ward === "string" && req.query.ward.trim() ? req.query.ward.trim().slice(0, 16) : null;
  res.json({ holdings: await flaggedHoldings(ward) });
});

/** GET /admin/payment-date-corrections/pending-holdings - holdings with corrections awaiting the Commissioner. */
export const getPendingHoldings = asyncHandler(async (_req: Request, res: Response) => {
  res.json({ holdings: await pendingHoldings() });
});
