import type { Pool, PoolClient } from "pg";
import { pool } from "../config/db";
import type { ShopAgreementDocumentRequestRow, ShopAgreementDocumentRequestMeta } from "../types/shop.types";

const META_COLUMNS =
  "id, shop_no, file_name, file_size, is_change, uploaded_by, uploaded_at, status, current_stage, decided_at, rejected_by, rejected_role, rejection_reason, agreement_number, to_char(agreement_date, 'YYYY-MM-DD') AS agreement_date";

export const shopAgreementDocumentRequestRepository = {
  /** The shop's current pending request, if any - metadata only. A shop has at most one pending request at a time (enforced by create() below replacing rather than adding to any existing pending one). */
  async findPendingByShopNo(shopNo: string): Promise<ShopAgreementDocumentRequestMeta | null> {
    const { rows } = await pool.query<ShopAgreementDocumentRequestMeta>(
      `SELECT ${META_COLUMNS} FROM shop_agreement_document_requests WHERE shop_no = $1 AND status = 'pending'`,
      [shopNo],
    );
    return rows[0] ?? null;
  },

  /** Full row including the PDF bytes - only for the review endpoint where a reviewer needs to actually view the document before deciding. */
  async findFullById(id: number): Promise<ShopAgreementDocumentRequestRow | null> {
    const { rows } = await pool.query<ShopAgreementDocumentRequestRow>(`SELECT *, to_char(agreement_date, 'YYYY-MM-DD') AS agreement_date_text FROM shop_agreement_document_requests WHERE id = $1`, [id]);
    return rows[0] ?? null;
  },

  /** Every pending request currently sitting at the given stage - the reviewer's queue. */
  async listPendingForStage(stage: string): Promise<ShopAgreementDocumentRequestMeta[]> {
    const { rows } = await pool.query<ShopAgreementDocumentRequestMeta>(
      `SELECT ${META_COLUMNS} FROM shop_agreement_document_requests WHERE status = 'pending' AND current_stage = $1 ORDER BY uploaded_at ASC`,
      [stage],
    );
    return rows;
  },

  /** A new pending request (for the Municipal Commissioner) - a shop has at most one at a time (the service refuses a second). */
  async create(input: {
    shopNo: string;
    fileData: Buffer;
    fileName: string;
    fileSize: number;
    isChange: boolean;
    uploadedBy: string;
    agreementNumber: string;
    agreementDate: string;
  }): Promise<ShopAgreementDocumentRequestMeta> {
    const { rows } = await pool.query<ShopAgreementDocumentRequestMeta>(
      `INSERT INTO shop_agreement_document_requests (shop_no, file_data, file_name, file_size, is_change, uploaded_by, agreement_number, agreement_date, current_stage)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'commissioner')
       RETURNING ${META_COLUMNS}`,
      [input.shopNo, input.fileData, input.fileName, input.fileSize, input.isChange, input.uploadedBy, input.agreementNumber, input.agreementDate],
    );
    return rows[0]!;
  },

  /** Moves a request to its next stage - the WHERE on fromStage makes this a no-op (returns null) if someone else already acted on it first. */
  async advanceStage(id: number, fromStage: string, toStage: string): Promise<ShopAgreementDocumentRequestMeta | null> {
    const { rows } = await pool.query<ShopAgreementDocumentRequestMeta>(
      `UPDATE shop_agreement_document_requests SET current_stage = $3
       WHERE id = $1 AND status = 'pending' AND current_stage = $2
       RETURNING ${META_COLUMNS}`,
      [id, fromStage, toStage],
    );
    return rows[0] ?? null;
  },

  /** Marks a request approved at its final stage - same concurrency guard as advanceStage. */
  async approveFinal(id: number, fromStage: string, db: Pool | PoolClient = pool): Promise<ShopAgreementDocumentRequestMeta | null> {
    const { rows } = await db.query<ShopAgreementDocumentRequestMeta>(
      `UPDATE shop_agreement_document_requests SET status = 'approved', decided_at = now()
       WHERE id = $1 AND status = 'pending' AND current_stage = $2
       RETURNING ${META_COLUMNS}`,
      [id, fromStage],
    );
    return rows[0] ?? null;
  },

  async reject(id: number, fromStage: string, rejectedBy: string, rejectedRole: string, reason: string): Promise<ShopAgreementDocumentRequestMeta | null> {
    const { rows } = await pool.query<ShopAgreementDocumentRequestMeta>(
      `UPDATE shop_agreement_document_requests
       SET status = 'rejected', decided_at = now(), rejected_by = $3, rejected_role = $4, rejection_reason = $5
       WHERE id = $1 AND status = 'pending' AND current_stage = $2
       RETURNING ${META_COLUMNS}`,
      [id, fromStage, rejectedBy, rejectedRole, reason],
    );
    return rows[0] ?? null;
  },

  async recordApproval(
    requestId: number,
    stage: string,
    adminUsername: string,
    adminDisplayName: string,
    notes: string | null,
    db: Pool | PoolClient = pool,
  ): Promise<void> {
    await db.query(
      `INSERT INTO shop_agreement_document_approvals (request_id, stage, admin_username, admin_display_name, notes) VALUES ($1,$2,$3,$4,$5)`,
      [requestId, stage, adminUsername, adminDisplayName, notes],
    );
  },
};
