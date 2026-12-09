"use client";

import { AlertCircle } from "lucide-react";
import { AdminHeader } from "@/components/admin-header";
import { useAdminGuard } from "@/lib/use-admin-guard";
import { getAdminToken } from "@/lib/admin-auth";
import { PropertySurveyWorklist } from "@/components/property-survey-worklist";

const ROLES = ["tax_surveyor", "tax_daroga", "city_manager", "commissioner"];

/** The operator's Property Survey Worklist, for the Tax Daroga, City Manager and Commissioner. */
export default function AdminPropertySurveyWorklistPage() {
  const admin = useAdminGuard();

  if (!admin) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">Loading…</div>;
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <AdminHeader admin={admin} />
      {ROLES.includes(admin.role) ? (
        <PropertySurveyWorklist adminToken={getAdminToken()} />
      ) : (
        <main className="mx-auto max-w-2xl px-6 py-10">
          <div role="alert" className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" /> The survey worklist is for the Tax Surveyor, Tax Daroga, City Manager and
            Commissioner.
          </div>
        </main>
      )}
    </div>
  );
}
