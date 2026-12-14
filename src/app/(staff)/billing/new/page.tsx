import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { InvoiceLineFields } from "@/components/invoice-line-fields";
import { createInvoice } from "@/app/actions";
import { Notice } from "@/components/notice";
import { singleRel } from "@/lib/types";

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<{ type?: string; error?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const type = sp.type === "gst" ? "gst" : "non_gst";
  const supabase = await createClient();
  const [{ data: customers }, { data: settings }, { data: templates }, { data: orders }] = await Promise.all([
    supabase.from("customers").select("id,name,mobile").order("name").limit(500),
    supabase.from("business_settings").select("gst_registered,gstin,state_code").eq("id", 1).maybeSingle(),
    supabase.from("invoice_templates").select("id,name,invoice_type,is_default").eq("is_active", true).eq("invoice_type", type).order("is_default", { ascending: false }),
    supabase.from("orders").select("id,order_number,customer_id,customers(name)").order("created_at", { ascending: false }).limit(300)
  ]);
  const gstReady = Boolean(settings?.gst_registered && settings.gstin && settings.state_code);
  return <>
    <Link href="/billing" className="inline-flex items-center gap-2 text-sm text-stone-500 hover:text-wine-700"><ArrowLeft size={16}/> Billing</Link>
    <div className="mt-4"><p className="text-xs font-bold uppercase tracking-[.16em] text-wine-700">NEW {type === "gst" ? "GST" : "NON-GST"} BILL</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">Create invoice</h1><p className="mt-2 text-sm text-stone-500">Issued invoices keep their original business and item details.</p></div>
    <div className="mt-5"><Notice error={sp.error}/></div>
    {type === "gst" && !gstReady ? <section className="panel mt-5 p-6"><h2 className="font-semibold">GST billing is not configured</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-stone-600">Enter and verify the business&apos;s actual GST registration, GSTIN, and state in Settings first. This ERP will not guess eligibility or tax rates.</p><Link className="btn btn-primary mt-4" href="/settings">Open business settings</Link></section> :
      <section className="panel mt-5 p-5 sm:p-7"><form id="invoice-form" action={createInvoice} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <input type="hidden" name="invoice_type" value={type}/>
        <label className="text-sm font-medium sm:col-span-2">Customer<select required name="customer_id" defaultValue="" className="field mt-1.5"><option value="" disabled>Select customer</option>{customers?.map(c=><option key={c.id} value={c.id}>{c.name} Â· {c.mobile}</option>)}</select></label>
        {type === "gst" && <>
          <label className="text-sm font-medium">Supply treatment<select required name="supply_type" defaultValue="" className="field mt-1.5"><option value="" disabled>Choose verified treatment</option><option value="intra">Intra-state Â· CGST + SGST</option><option value="inter">Inter-state Â· IGST</option></select></label>
          <label className="text-sm font-medium">Place-of-supply state code<input required name="place_of_supply_state_code" inputMode="numeric" pattern="[0-9]{2}" maxLength={2} className="field mt-1.5" placeholder="Actual 2-digit code"/></label>
          <p className="rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-900 sm:col-span-2 lg:col-span-4">Choose the treatment and place-of-supply state using the transaction&apos;s actual GST facts. The ERP records your selection; it does not infer place of supply from the customer&apos;s address.</p>
        </>}
        <label className="text-sm font-medium sm:col-span-2">Related order <span className="font-normal text-stone-400">(optional; enables customer bill link from tracking)</span><select name="order_id" defaultValue="" className="field mt-1.5"><option value="">No order link</option>{orders?.map(order=><option key={order.id} value={order.id}>{order.order_number} Â· {singleRel(order.customers)?.name}</option>)}</select></label>
        <label className="text-sm font-medium">Due date<input type="date" name="due_date" className="field mt-1.5"/></label>
        <label className="text-sm font-medium">Invoice template<select name="template_id" defaultValue={templates?.find(t=>t.is_default)?.id??""} className="field mt-1.5"><option value="">System layout</option>{templates?.map(t=><option key={t.id} value={t.id}>{t.name}{t.is_default?" (default)":""}</option>)}</select></label>
        <div className="sm:col-span-2 lg:col-span-4"><h2 className="font-semibold">Line items</h2><p className="mt-1 text-xs text-stone-500">Quantities, discounts, and rates are recalculated and validated in PostgreSQL. Enter the applicable item tax rates.</p></div>
        <InvoiceLineFields gst={type === "gst"}/>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-4"><button className="btn btn-primary">Issue {type === "gst" ? "GST" : "Non-GST"} invoice</button><Link href="/billing" className="btn btn-secondary">Cancel</Link><p className="text-xs text-stone-400">Issued bills cannot be silently deleted; cancellation records a reason.</p></div>
      </form></section>}
  </>;
}
