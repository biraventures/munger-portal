import type { Request, Response } from "express";
import { z } from "zod";
import { asyncHandler } from "../middleware/asyncHandler";
import { ApiError } from "../utils/ApiError";
import { lookup, proofFile, recentReceipts, recordOldReceipt } from "../services/oldTaxReceipt.service";

const holdingParam = z.object({ holdingNo: z.string().trim().min(1).max(32) });

/** GET /admin/old-tax-receipts/holding/:holdingNo */
export const getOldReceiptHolding = asyncHandler(async (req: Request, res: Response) => {
  const p = holdingParam.safeParse(req.params);
  if (!p.success) throw ApiError.badRequest("Enter a holding number.");
  res.json(await lookup(p.data.holdingNo));
});

const bodySchema = z.object({
  billNo: z.string().trim().min(1).max(100),
  billDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  yearFrom: z.number().int().min(1900).max(2200),
  yearTo: z.number().int().min(1900).max(2200),
  arv: z.number().nonnegative(),
  holdingTax: z.number().nonnegative(),
  userCharge: z.number().nonnegative().optional(),
  lateFee: z.number().nonnegative().optional(),
  totalPaid: z.number().positive(),
  remarks: z.string().trim().max(1000).nullish(),
  proof: z.object({ base64: z.string().min(1), mime: z.string().min(1).max(100) }),
});

/** POST /admin/old-tax-receipts/holding/:holdingNo - Tax Daroga. */
export const postOldReceipt = asyncHandler(async (req: Request, res: Response) => {
  const p = holdingParam.safeParse(req.params);
  if (!p.success) throw ApiError.badRequest("Enter a holding number.");
  const b = bodySchema.safeParse(req.body);
  if (!b.success) throw ApiError.badRequest("Fill in every detail of the bill.", b.error.flatten().fieldErrors);
  res.json(await recordOldReceipt(req.admin!, p.data.holdingNo, b.data));
});

/** GET /admin/old-tax-receipts/recent */
export const getRecentOldReceipts = asyncHandler(async (_req: Request, res: Response) => {
  res.json({ receipts: await recentReceipts() });
});

/** GET /admin/old-tax-receipts/:id/proof */
export const getOldReceiptProof = asyncHandler(async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw ApiError.badRequest("Invalid bill.");
  res.sendFile(await proofFile(id));
});
