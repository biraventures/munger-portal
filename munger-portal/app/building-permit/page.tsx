import Link from "next/link";
import { Building2, Info, Search } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

/**
 * Building Plan Permit - offline on this portal: approval is now provided through the departmental portal. Earlier
 * applicants can still track their application, pay the fee and download the permit (/building-permit/status).
 * (The fee calculator and application form - components/building-permit - are kept for if the module is reopened.)
 */
export default function BuildingPermitPage() {
  return (
    <div>
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <h1 className="mb-4 flex items-center gap-2 font-display text-3xl font-semibold text-ink">
          <Building2 className="h-7 w-7 text-nnm-blue" /> Building Plan Permit
        </h1>
        <div role="status" className="mb-6 flex gap-3 rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">
          <Info className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">Building plan approval is now provided through the departmental portal.</p>
            <p className="mt-1">
              New applications are not taken on this portal. Please apply for building plan approval on the departmental portal, or contact
              the Map Section of Nagar Nigam Munger for help.
            </p>
            <p className="mt-2 font-semibold">भवन नक्शा स्वीकृति अब विभागीय पोर्टल के माध्यम से दी जा रही है। कृपया वहीं आवेदन करें।</p>
          </div>
        </div>
        <Link
          href="/building-permit/status"
          className="inline-flex items-center gap-1.5 rounded-md bg-nnm-blue px-4 py-2.5 text-sm font-semibold text-white hover:bg-nnm-blue-dark"
        >
          <Search className="h-4 w-4" /> Applied on this portal earlier? Track it / pay the fee / download the permit
        </Link>
      </main>
      <SiteFooter />
    </div>
  );
}
