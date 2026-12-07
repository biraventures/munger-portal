export type AdminRole =
  | "tax_daroga"
  | "tax_surveyor"
  | "mig_surveyor"
  | "tax_collector"
  | "mutation_nodal_clerk"
  | "deputy_commissioner"
  | "commissioner"
  | "stall_prabhari"
  | "city_manager"
  | "assistant_town_planning_supervisor"
  | "assistant_architect"
  | "je_mechanical"
  | "ae_mechanical"
  | "establishment_clerk"
  | "agency_team_leader"
  | "agency_project_manager"
  | "abhilekh_prabhari"
  | "agency_operator"
  | "map_section_nodal_clerk"
  | "garden_counter"
  | "crematorium_counter"
  | "crematorium_prabhari"
  | "community_hall_prabhari";

export const ADMIN_ROLES: AdminRole[] = [
  "tax_daroga",
  "tax_surveyor",
  "mig_surveyor",
  "tax_collector",
  "mutation_nodal_clerk",
  "deputy_commissioner",
  "commissioner",
  "stall_prabhari",
  "city_manager",
  "assistant_town_planning_supervisor",
  "assistant_architect",
  "je_mechanical",
  "ae_mechanical",
  "establishment_clerk",
  "agency_team_leader",
  "agency_project_manager",
  "abhilekh_prabhari",
  "agency_operator",
  "map_section_nodal_clerk",
  "garden_counter",
  "crematorium_counter",
  "crematorium_prabhari",
  "community_hall_prabhari",
];

export const ADMIN_ROLE_LABELS: Record<AdminRole, string> = {
  tax_daroga: "Tax Daroga",
  tax_surveyor: "Tax Surveyor",
  mig_surveyor: "MIG Surveyor",
  tax_collector: "Tax Collector",
  mutation_nodal_clerk: "Mutation Nodal Clerk",
  deputy_commissioner: "Deputy Municipal Commissioner",
  commissioner: "Municipal Commissioner",
  stall_prabhari: "Stall Prabhari (Trade Licence Nodal)",
  city_manager: "City Manager",
  assistant_town_planning_supervisor: "Assistant Town Planning Supervisor",
  assistant_architect: "Assistant Architect",
  je_mechanical: "JE - Mechanical",
  ae_mechanical: "AE - Mechanical",
  establishment_clerk: "Establishment Clerk",
  agency_team_leader: "Agency Team Leader",
  agency_project_manager: "Agency Project Manager",
  abhilekh_prabhari: "Abhilekh Prabhari",
  agency_operator: "Agency Operator",
  map_section_nodal_clerk: "Map Section Nodal Clerk",
  garden_counter: "Garden Counter",
  crematorium_counter: "Crematorium Counter",
  crematorium_prabhari: "Crematorium Prabhari",
  community_hall_prabhari: "Community Hall Prabhari",
};

/**
 * Fixed order a PROPERTY mutation request moves through — mirrors
 * physical file movement. Only the admin whose role matches a request's
 * current_stage may approve/reject it at that point. The request's own
 * final_stage (set by classifyPropertyChange — see
 * changeClassification.service.ts) determines which approval actually
 * applies the change; not every request needs to reach the end of this
 * list.
 */
/** The mutation chain (Dec 2026: it ends with the City Manager - no DMC / Commissioner stage; migration 211). */
export const APPROVAL_STAGE_ORDER: AdminRole[] = ["tax_daroga", "tax_surveyor", "mutation_nodal_clerk", "city_manager"];
/** Every desk a property change can wait at, for the "pending at each desk" counts - the mutation chain plus the City
 * Manager, who has changes of use / back-dated floor changes (USE_CHANGE_STAGE_ORDER). Display only, not routing. */
export const PENDING_DESK_ORDER: AdminRole[] = ["tax_daroga", "tax_surveyor", "mutation_nodal_clerk", "city_manager", "deputy_commissioner", "commissioner"];

/**
 * The next desk. The Tax Surveyor's field report is part of a MUTATION only (owner change, migration 140); every other
 * edit goes from the Tax Daroga straight to the Mutation Nodal Clerk.
 */
/** A change of use / back-dated floor change: Tax Daroga -> City Manager (final). */
export const USE_CHANGE_STAGE_ORDER: AdminRole[] = ["tax_daroga", "city_manager"];

export function nextApprovalStage(stage: AdminRole, tier?: string | null): AdminRole | null {
  const order =
    tier === "use_change" ? USE_CHANGE_STAGE_ORDER : tier === "mutation" ? APPROVAL_STAGE_ORDER : APPROVAL_STAGE_ORDER.filter((s) => s !== "tax_surveyor");
  const idx = order.indexOf(stage);
  return idx >= 0 && idx < order.length - 1 ? order[idx + 1]! : null;
}

/**
 * Fixed order a SHOP agreement request moves through — a separate chain
 * from property mutations, sharing three of the same officers
 * (Tax Daroga, Deputy Commissioner, Commissioner) alongside two roles
 * specific to shop/estate management. Tax Daroga's step here is
 * specifically an NOC (No Objection Certificate) check — see
 * shopAgreement.service.ts for what that means in practice.
 */
export const SHOP_APPROVAL_STAGE_ORDER: AdminRole[] = [
  "stall_prabhari",
  "tax_daroga",
  "city_manager",
  "deputy_commissioner",
  "commissioner",
];

export function nextShopApprovalStage(stage: AdminRole): AdminRole | null {
  const idx = SHOP_APPROVAL_STAGE_ORDER.indexOf(stage);
  return idx >= 0 && idx < SHOP_APPROVAL_STAGE_ORDER.length - 1 ? SHOP_APPROVAL_STAGE_ORDER[idx + 1]! : null;
}

/**
 * Fixed order a Tax Collector's field-discrepancy submission moves
 * through - a Tax Surveyor first (who can verify the correction in
 * the field), then Tax Daroga, City Manager, and finally Deputy
 * Commissioner. Only once the DMC approves is the corrected property
 * data actually applied - see propertyDiscrepancy.service.ts.
 */
export const PROPERTY_DISCREPANCY_APPROVAL_STAGE_ORDER: AdminRole[] = [
  "tax_surveyor",
  "tax_daroga",
  "city_manager",
  "deputy_commissioner",
];

/** An old (MUNG-MIG-) holding entered by a Tax Collector also needs the Municipal Commissioner's approval, last. */
export const OLD_HOLDING_ENTRY_STAGE_ORDER: AdminRole[] = [...PROPERTY_DISCREPANCY_APPROVAL_STAGE_ORDER, "commissioner"];

/** The chain a discrepancy request walks - by its holding (old MUNG-MIG- holdings end with the Commissioner). */
export function discrepancyStagesFor(holdingNo: string): AdminRole[] {
  return holdingNo.startsWith("MUNG-MIG") ? OLD_HOLDING_ENTRY_STAGE_ORDER : PROPERTY_DISCREPANCY_APPROVAL_STAGE_ORDER;
}

export function nextPropertyDiscrepancyStage(stage: AdminRole, holdingNo = ""): AdminRole | null {
  const order = discrepancyStagesFor(holdingNo);
  const idx = order.indexOf(stage);
  return idx >= 0 && idx < order.length - 1 ? order[idx + 1]! : null;
}

/**
 * Fixed order a newly-entered shop moves through before it's publicly
 * listed as available - a separate, shorter chain from
 * SHOP_APPROVAL_STAGE_ORDER (which governs agreement/tenancy
 * approval, not whether the shop record itself should be shown to
 * the public yet). Skips tax_daroga and commissioner deliberately -
 * this is a "does this listing look right" check, not a financial
 * approval, so it doesn't need the full agreement chain.
 */
export const SHOP_PUBLICATION_STAGE_ORDER: AdminRole[] = ["stall_prabhari", "city_manager", "deputy_commissioner"];

export function nextShopPublicationStage(stage: AdminRole): AdminRole | "approved" | null {
  const idx = SHOP_PUBLICATION_STAGE_ORDER.indexOf(stage);
  if (idx < 0) return null;
  return idx < SHOP_PUBLICATION_STAGE_ORDER.length - 1 ? SHOP_PUBLICATION_STAGE_ORDER[idx + 1]! : "approved";
}

/**
 * Fixed order a TRADE LICENSE application (new or renewal) moves
 * through — a third, separate chain. Only 3 stages, and unlike the
 * other two chains, this one's final approval sits at Deputy
 * Commissioner, not Commissioner. City Manager is shared with the shop
 * chain (same officer, different duty); the Stall Prabhari is also the
 * Trade Licence Nodal (the separate role was merged in, migration 196).
 */
// The City Manager is the issuing authority: their approval issues the licence (no DMC stage since Dec 2026, migration 208).
export const TRADE_LICENSE_APPROVAL_STAGE_ORDER: AdminRole[] = ["stall_prabhari", "city_manager"];

export function nextTradeLicenseApprovalStage(stage: AdminRole): AdminRole | null {
  const idx = TRADE_LICENSE_APPROVAL_STAGE_ORDER.indexOf(stage);
  return idx >= 0 && idx < TRADE_LICENSE_APPROVAL_STAGE_ORDER.length - 1 ? TRADE_LICENSE_APPROVAL_STAGE_ORDER[idx + 1]! : null;
}

export interface AdminRow {
  id: number;
  username: string;
  password_hash: string;
  display_name: string;
  role: AdminRole;
  active: boolean;
  email: string | null;
  assigned_city_manager_username: string | null;
  is_demo: boolean;
  /** Auto-generated 6-8 char alphanumeric code, only set for role = 'tax_collector' (see scripts/create-admin.ts). */
  tax_collector_code: string | null;
}

export interface AdminLoginResult {
  token: string;
  admin: {
    id: number;
    username: string;
    displayName: string;
    role: AdminRole;
    isDemo: boolean;
    /** The Tax Collector's own code (tax collectors only). */
    taxCollectorCode?: string | null;
  };
}

/** Payload embedded in the JWT. `type: "admin"` prevents an operator token from being accepted on an admin-only route, and vice versa. */
export interface AdminTokenPayload {
  type: "admin";
  sub: number;
  username: string;
  displayName: string;
  role: AdminRole;
  isDemo: boolean;
}