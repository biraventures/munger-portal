"use client";

import { OperatorHeader } from "@/components/operator-header";
import { useOperatorGuard } from "@/lib/use-operator-guard";
import { PropertySurveyWorklist } from "@/components/property-survey-worklist";

export default function PropertySurveyPage() {
  const operator = useOperatorGuard();

  if (!operator) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">Loading…</div>;
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <OperatorHeader operator={operator} />
      <PropertySurveyWorklist />
    </div>
  );
}
