import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { updateBusinessSettings } from "@/app/actions";
import { Notice } from "@/components/notice";
import { isWhatsAppConfigured } from "@/lib/whatsapp";
import { CheckCircle2, AlertTriangle, KeyRound } from "lucide-react";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const supabase = await createClient();
  const [{ data: settings, error }, { data: stages }] = await Promise.all([
    supabase.from("business_settings").select("*").eq("id", 1).maybeSingle(),
    supabase.from("production_stages").select("*").order("sort_order"),
  ]);

  const waConfigured = isWhatsAppConfigured();
  const aiConfigured = Boolean(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-champagne-700">
          STUDIO CONFIGURATION &amp; INTEGRATIONS
        </p>
        <h1 className="mt-1 font-serif text-3xl font-semibold text-wine-900">Settings</h1>
      </div>

      <Notice error={sp.error ?? error?.message} saved={sp.saved} />

      {/* External Integration Status */}
      <section className="panel max-w-4xl p-5 sm:p-6">
        <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-wine-900">
          <KeyRound size={18} /> External Credentials &amp; Live Integration Status
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div
            className={`rounded-2xl border p-4 text-xs ${
              waConfigured
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-amber-200 bg-amber-50 text-amber-900"
            }`}
          >
            <div className="flex items-center gap-2 font-bold">
              {waConfigured ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
              WhatsApp Business Cloud API: {waConfigured ? "Connected" : "Not Configured"}
            </div>
            <p className="mt-2 leading-5">
              Required server environment variables: <code>WHATSAPP_ACCESS_TOKEN</code>,{" "}
              <code>WHATSAPP_PHONE_NUMBER_ID</code>, <code>WHATSAPP_WEBHOOK_VERIFY_TOKEN</code>.
            </p>
          </div>
          <div
            className={`rounded-2xl border p-4 text-xs ${
              aiConfigured
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-stone-200 bg-ivory-50 text-stone-700"
            }`}
          >
            <div className="flex items-center gap-2 font-bold">
              {aiConfigured ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
              AI Voice Extraction: {aiConfigured ? "LLM Connected" : "Local Hinglish Engine Active"}
            </div>
            <p className="mt-2 leading-5">
              Optional LLM keys for enhanced extraction: <code>GEMINI_API_KEY</code> or{" "}
              <code>OPENAI_API_KEY</code>.
            </p>
          </div>
        </div>
      </section>

      {/* Shop Profile & Tax */}
      <section className="panel max-w-4xl p-5 sm:p-7">
        <h2 className="font-serif text-xl font-semibold text-wine-900">Shop Branding &amp; Details</h2>
        <form action={updateBusinessSettings} className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">
            Business name
            <input
              name="business_name"
              className="field mt-1.5"
              maxLength={120}
              required
              defaultValue={settings?.business_name ?? "DESIGNER SHAAD"}
            />
          </label>
          <label className="text-sm font-medium">
            Invoice number prefix
            <input
              name="invoice_prefix"
              className="field mt-1.5"
              maxLength={12}
              defaultValue={settings?.invoice_prefix ?? "DS"}
            />
          </label>
          <label className="text-sm font-medium sm:col-span-2">
            Business address
            <textarea
              name="address"
              className="field mt-1.5 min-h-20"
              maxLength={500}
              defaultValue={settings?.address ?? ""}
            />
          </label>
          <label className="text-sm font-medium">
            Phone
            <input
              name="phone"
              type="tel"
              className="field mt-1.5"
              maxLength={20}
              defaultValue={settings?.phone ?? ""}
            />
          </label>
          <label className="text-sm font-medium">
            Email
            <input
              name="email"
              type="email"
              className="field mt-1.5"
              maxLength={254}
              defaultValue={settings?.email ?? ""}
            />
          </label>
          <label className="text-sm font-medium">
            State code
            <input
              name="state_code"
              className="field mt-1.5"
              inputMode="numeric"
              pattern="[0-9]{2}"
              maxLength={2}
              defaultValue={settings?.state_code ?? ""}
            />
          </label>
          <label className="text-sm font-medium">
            GSTIN
            <input
              name="gstin"
              className="field mt-1.5 uppercase"
              maxLength={15}
              defaultValue={settings?.gstin ?? ""}
            />
          </label>
          <label className="flex items-center gap-2 rounded-xl border border-stone-200 p-3 text-sm font-semibold sm:col-span-2">
            <input
              type="checkbox"
              name="gst_registered"
              defaultChecked={settings?.gst_registered ?? false}
            />{" "}
            Business is registered for GST
          </label>
          <label className="text-sm font-medium sm:col-span-2">
            Invoice terms
            <textarea
              name="invoice_terms"
              className="field mt-1.5 min-h-24"
              maxLength={1000}
              defaultValue={settings?.invoice_terms ?? ""}
            />
          </label>
          <label className="text-sm font-medium">
            Authorized signature name
            <input
              name="signature_name"
              className="field mt-1.5"
              maxLength={120}
              defaultValue={settings?.signature_name ?? ""}
            />
          </label>
          <div className="flex items-end">
            <button className="btn btn-primary">Save business settings</button>
          </div>
        </form>
      </section>

      {/* Configurable 10 Production Stages */}
      <section className="panel max-w-4xl p-5 sm:p-6">
        <h2 className="font-serif text-xl font-semibold text-wine-900">
          Configured Production Stages &amp; Customer Wording
        </h2>
        <p className="mt-1 text-xs text-stone-500">
          Internal stage labels remain separate from customer-facing WhatsApp &amp; tracking wording.
        </p>
        <div className="mt-4 divide-y divide-[#f2ebe1]">
          {(stages ?? []).map((st: any) => (
            <div key={st.id} className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center">
              <div>
                <span className="text-xs font-bold text-wine-800">
                  {st.sort_order}. {st.internal_label}
                </span>
                <p className="text-xs text-stone-600">{st.customer_message}</p>
              </div>
              <span
                className={`self-start rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  st.notify_customer
                    ? "bg-emerald-50 text-emerald-800"
                    : "bg-stone-100 text-stone-500"
                }`}
              >
                {st.notify_customer ? "Auto-WhatsApp On" : "Internal Only"}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
