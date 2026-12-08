import type { Pool, PoolClient } from "pg";
import { pool } from "../config/db";
import type { ShopAgreementDocumentRow, ShopAgreementDocumentMeta } from "../types/shop.types";

/**
 * Approved shop agreement documents - permanent (migration 217): a shop keeps every agreement it has had, each with its
 * number and date; rows are only ever added, never changed or deleted (a trigger refuses it). The current agreement is
 * the latest by agreement date.
 */
const META = "id, shop_no, file_name, file_size, uploaded_by, uploaded_at, agreement_number, to_char(agreement_date, 'YYYY-MM-DD') AS agreement_date, approved_by, approved_at";
const ORDER = "agreement_date DESC NULLS LAST, id DESC";

export const shopAgreementDocumentRepository = {
  /** The current (latest) agreement's metadata - no PDF bytes. */
  async findMetaByShopNo(shopNo: string): Promise<ShopAgreementDocumentMeta | null> {
    const { rows } = await pool.query<ShopAgreementDocumentMeta>(`SELECT ${META} FROM shop_agreement_documents WHERE shop_no = $1 ORDER BY ${ORDER} LIMIT 1`, [shopNo]);
    return rows[0] ?? null;
  },

  /** Every agreement of the shop, latest first - no PDF bytes. */
  async listMetaByShopNo(shopNo: string): Promise<ShopAgreementDocumentMeta[]> {
    const { rows } = await pool.query<ShopAgreementDocumentMeta>(`SELECT ${META} FROM shop_agreement_documents WHERE shop_no = $1 ORDER BY ${ORDER}`, [shopNo]);
    return rows;
  },

  /** The current (latest) agreement with its PDF bytes. */
  async findFullByShopNo(shopNo: string): Promise<ShopAgreementDocumentRow | null> {
    const { rows } = await pool.query<ShopAgreementDocumentRow>(`SELECT * FROM shop_agreement_documents WHERE shop_no = $1 ORDER BY ${ORDER} LIMIT 1`, [shopNo]);
    return rows[0] ?? null;
  },

  /** One agreement (of the shop) with its PDF bytes. */
  async findFullById(shopNo: string, id: number): Promise<ShopAgreementDocumentRow | null> {
    const { rows } = await pool.query<ShopAgreementDocumentRow>(`SELECT * FROM shop_agreement_documents WHERE shop_no = $1 AND id = $2`, [shopNo, id]);
    return rows[0] ?? null;
  },

  /** Adds an approved agreement - never replaces one. */
  async insert(input: {
    shopNo: string;
    fileData: Buffer;
    fileName: string;
    fileSize: number;
    uploadedBy: string;
    uploadedAt: Date;
    agreementNumber: string | null;
    agreementDate: string | null;
    approvedBy: string;
    requestId: number;
  }, db: Pool | PoolClient = pool): Promise<ShopAgreementDocumentMeta> {
    const { rows } = await db.query<ShopAgreementDocumentMeta>(
      `INSERT INTO shop_agreement_documents (shop_no, file_data, file_name, file_size, uploaded_by, uploaded_at, agreement_number, agreement_date, approved_by, approved_at, request_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9, now(), $10)
       RETURNING ${META}`,
      [input.shopNo, input.fileData, input.fileName, input.fileSize, input.uploadedBy, input.uploadedAt, input.agreementNumber, input.agreementDate, input.approvedBy, input.requestId],
    );
    return rows[0]!;
  },
};
