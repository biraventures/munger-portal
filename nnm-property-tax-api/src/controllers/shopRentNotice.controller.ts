import type { Request, Response } from "express";
import { z } from "zod";
import { asyncHandler } from "../middleware/asyncHandler";
import { ApiError } from "../utils/ApiError";
import {
  SERVICE_OUTCOMES,
  followupNotice,
  generateNotices,
  listMarketShops,
  marketSummary,
  noticesForPrint,
  recordService,
  serviceFile,
  serviceHistory,
  uploadFollowupReceiving,
} from "../services/shopRentNotice.service";

function parse<T extends z.ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  const r = schema.safeParse(data);
  if (!r.success) throw ApiError.badRequest("Invalid input", r.error.flatten().fieldErrors);
  return r.data;
}
const fileSchema = z.object({ base64: z.string().min(1), mime: z.string().min(1).max(100) });
const idParam = (req: Request) => parse(z.object({ id: z.string().regex(/^\d+$/) }), req.params).id;

/** GET /admin/shop-rent-notices/market-summary */
export const getMarketSummary = asyncHandler(async (_req: Request, res: Response) => {
  res.json({ markets: await marketSummary() });
});

/** GET /admin/shop-rent-notices/shops?market= */
export const getMarketShops = asyncHandler(async (req: Request, res: Response) => {
  const { market } = parse(z.object({ market: z.string().trim().min(1).max(255) }), req.query);
  res.json({ shops: await listMarketShops(market) });
});

/** POST /admin/shop-rent-notices/generate { market } | { shopNos } - Stall Prabhari. */
export const postGenerateNotices = asyncHandler(async (req: Request, res: Response) => {
  const b = parse(
    z.object({
      market: z.string().trim().min(1).max(255).optional(),
      shopNos: z.array(z.string().trim().min(1).max(32)).max(1000).optional(),
    }),
    req.body,
  );
  res.json(await generateNotices(req.admin!, b));
});

/** POST /admin/shop-rent-notices/print { demandNos } */
export const postNoticesForPrint = asyncHandler(async (req: Request, res: Response) => {
  const b = parse(z.object({ demandNos: z.array(z.string().trim().min(1).max(32)).min(1).max(500) }), req.body);
  res.json({ notices: await noticesForPrint(b.demandNos) });
});

/** POST /admin/shop-rent-notices/:demandNo/service - Stall Prabhari. */
export const postRecordService = asyncHandler(async (req: Request, res: Response) => {
  const { demandNo } = parse(z.object({ demandNo: z.string().trim().min(1).max(32) }), req.params);
  const b = parse(
    z.object({
      outcome: z.enum(SERVICE_OUTCOMES),
      file: fileSchema.nullish(),
      otherPersonName: z.string().trim().max(255).nullish(),
      notes: z.string().trim().max(1000).nullish(),
      servedOn: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .nullish(),
    }),
    req.body,
  );
  res.json(await recordService(demandNo, b, req.admin!));
});

/** GET /admin/shop-rent-notices/followup/:id */
export const getFollowupNotice = asyncHandler(async (req: Request, res: Response) => {
  res.json(await followupNotice(idParam(req)));
});

/** POST /admin/shop-rent-notices/followup/:id/receiving - Stall Prabhari. */
export const postFollowupReceiving = asyncHandler(async (req: Request, res: Response) => {
  const b = parse(z.object({ file: fileSchema }), req.body);
  await uploadFollowupReceiving(idParam(req), b.file, req.admin!);
  res.json({ ok: true });
});

/** GET /admin/shop-rent-notices/service/:id/file?which=photo|followup */
export const getServiceFile = asyncHandler(async (req: Request, res: Response) => {
  const which = req.query.which === "followup" ? "followup" : "photo";
  res.sendFile(await serviceFile(idParam(req), which));
});

/** GET /admin/shop-rent-notices/history/:shopNo */
export const getServiceHistory = asyncHandler(async (req: Request, res: Response) => {
  const { shopNo } = parse(z.object({ shopNo: z.string().trim().min(1).max(32) }), req.params);
  res.json({ services: await serviceHistory(shopNo) });
});
