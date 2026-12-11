import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { MessageCircle, ShieldCheck } from "lucide-react";

export default async function CommunicationsPage(){
  await requireAdmin();const supabase=await createClient();
  const {data:orders}=await supabase.from("orders").select("id,order_number,tracking_id,status,expected_delivery,created_at,customers(id,name,whatsapp)").order("created_at",{ascending:false}).limit(100);
  const customerIds=[...new Set((orders??[]).map(o=>o.customers?.id).filter(Boolean))] as string[];
  const {data:privateRows}=customerIds.length?await supabase.rpc("get_customers_private",{p_customer_ids:customerIds}):{data:[]};
  const consent=new Map(((privateRows??[]) as {id:string;whatsapp_opt_in:boolean;whatsapp_opt_in_at:string|null;whatsapp_opt_out_at:string|null}[]).map(c=>[c.id,c]));
  const base=(process.env.NEXT_PUBLIC_SITE_URL??"http://localhost:3000").replace(/\/$/,"");
  const eligible=(orders??[]).filter(o=>o.customers?.id&&consent.get(o.customers.id)?.whatsapp_opt_in&&o.customers.whatsapp);
  return <><div><p className="text-sm text-stone-500">Consent-aware customer communication</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">WhatsApp drafts</h1></div><div className="mt-5 flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900"><ShieldCheck className="mt-1 shrink-0" size={18}/><p><b>Manual handoff only.</b> Each button opens WhatsApp with a draft for staff to review and send. This does not send automatically and cannot confirm delivery or read status. Customers without recorded opt-in are excluded.</p></div>
    <section className="panel mt-5 overflow-hidden"><div className="p-5"><h2 className="font-semibold">Recent orders with recorded WhatsApp consent</h2><p className="mt-1 text-sm text-stone-500">Up to 100 recent orders. Opt-in and opt-out timestamps are kept on the customer record.</p></div><div className="divide-y divide-stone-100">{eligible.map(order=>{const phone=order.customers!.whatsapp!.replace(/\D/g,"");const trackUrl=`${base}/track/${order.tracking_id}`;const text=`Hello ${order.customers!.name}, your DESIGNER SHAAD order ${order.order_number} is now ${order.status}. Expected delivery: ${order.expected_delivery??"We will confirm soon"}. Track: ${trackUrl}`;const href=`https://wa.me/${phone}?text=${encodeURIComponent(text)}`;return <div key={order.id} className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center"><div><p className="font-semibold">{order.customers!.name} Â· {order.order_number}</p><p className="mt-1 text-sm text-stone-500">{order.status} Â· Due {order.expected_delivery??"not set"}</p><p className="mt-1 font-mono text-[11px] text-stone-400">{order.tracking_id}</p></div><a href={href} target="_blank" rel="noreferrer" className="btn btn-secondary self-start sm:self-auto"><MessageCircle size={16}/> Open WhatsApp draft</a></div>})}{!eligible.length&&<p className="px-5 py-12 text-center text-sm text-stone-500">No recent order has both a WhatsApp number and recorded consent.</p>}</div></section>
  </>;
}
