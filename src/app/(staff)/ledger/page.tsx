import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PrintButton } from "@/components/print-button";

const money = (n:number)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2}).format(n||0);
export default async function LedgerPage({searchParams}:{searchParams:Promise<{customer?:string;from?:string;to?:string}>}) {
  await requireAdmin(); const sp=await searchParams; const supabase=await createClient();
  const [{data:customers},{data:invoices},{data:payments}]=await Promise.all([
    supabase.from("customers").select("id,name,mobile").order("name").limit(1000),
    supabase.from("invoices").select("id,invoice_number,customer_id,customer_name,invoice_date,grand_total,status").order("invoice_date",{ascending:false}).limit(5000),
    supabase.from("payments").select("id,receipt_number,invoice_id,amount,mode,received_at").order("received_at",{ascending:false}).limit(10000)
  ]);
  const selected=customers?.find(c=>c.id===sp.customer);
  const customerIds=selected?[selected.id]:(customers??[]).map(c=>c.id);
  const {data:privateRows}=customerIds.length?await supabase.rpc("get_customers_private",{p_customer_ids:customerIds}):{data:[]};
  const privateById=new Map(((privateRows??[]) as {id:string;opening_balance:number}[]).map(c=>[c.id,Number(c.opening_balance)]));
  const opening=selected?privateById.get(selected.id)??0:[...privateById.values()].reduce((a,b)=>a+b,0);
  const invoiceById=new Map((invoices??[]).map(i=>[i.id,i]));
  const inScope=(date:string)=> (!sp.from||date.slice(0,10)>=sp.from)&&(!sp.to||date.slice(0,10)<=sp.to);
  const rows:{date:string;kind:string;ref:string;customer:string;debit:number;credit:number;href?:string}[]=[];
  for(const invoice of invoices??[]) if(invoice.status==="issued"&&(!selected||invoice.customer_id===selected.id)&&inScope(invoice.invoice_date)) rows.push({date:invoice.invoice_date,kind:"Invoice",ref:invoice.invoice_number,customer:invoice.customer_name,debit:Number(invoice.grand_total),credit:0,href:`/billing/invoices/${invoice.id}`});
  for(const payment of payments??[]){const invoice=invoiceById.get(payment.invoice_id);if(invoice&&invoice.status==="issued"&&(!selected||invoice.customer_id===selected.id)&&inScope(payment.received_at))rows.push({date:payment.received_at,kind:`Payment Â· ${payment.mode}`,ref:`${payment.receipt_number} Â· ${invoice.invoice_number}`,customer:invoice.customer_name,debit:0,credit:Number(payment.amount),href:`/billing/invoices/${invoice.id}`});}
  rows.sort((a,b)=>a.date.localeCompare(b.date));
  const debit=rows.reduce((n,r)=>n+r.debit,0); const credit=rows.reduce((n,r)=>n+r.credit,0); const closing=opening+debit-credit;
  const exportHref=`/api/ledger/export?${new URLSearchParams({...(sp.customer?{customer:sp.customer}:{}),...(sp.from?{from:sp.from}:{}),...(sp.to?{to:sp.to}:{})}).toString()}`;
  return <><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm text-stone-500">Invoices, collections, and outstanding balance</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">Customer ledger</h1></div><div className="flex gap-2 print:hidden"><a className="btn btn-secondary" href={exportHref}>Export CSV</a><PrintButton/></div></div>
    <form className="panel mt-5 grid gap-3 p-4 sm:grid-cols-4"><label className="text-xs font-semibold">Customer<select name="customer" className="field mt-1" defaultValue={sp.customer??""}><option value="">All customers</option>{customers?.map(c=><option key={c.id} value={c.id}>{c.name} Â· {c.mobile}</option>)}</select></label><label className="text-xs font-semibold">From<input name="from" type="date" className="field mt-1" defaultValue={sp.from}/></label><label className="text-xs font-semibold">To<input name="to" type="date" className="field mt-1" defaultValue={sp.to}/></label><button className="btn btn-primary self-end">Apply filters</button></form>
    <div className="mt-4 grid gap-3 sm:grid-cols-4"><LedgerCard label="Opening balance" value={money(opening)}/><LedgerCard label="Invoice debits" value={money(debit)}/><LedgerCard label="Payments credited" value={money(credit)}/><LedgerCard label="Outstanding balance" value={money(closing)}/></div>
    <section className="panel mt-5 overflow-hidden"><div className="p-5"><h2 className="font-semibold">{selected?`${selected.name}'s account`:"Transactions"}</h2><p className="mt-1 text-sm text-stone-500">Cancelled invoices and payments against cancelled invoices are excluded from current balance.</p></div><div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-stone-50 text-xs uppercase text-stone-500"><tr><th className="px-5 py-3">Date</th><th className="px-5 py-3">Entry</th><th className="px-5 py-3">Reference</th><th className="px-5 py-3 text-right">Debit</th><th className="px-5 py-3 text-right">Credit</th><th className="px-5 py-3 text-right">Running balance</th></tr></thead><tbody>{opening!==0&&<tr className="border-t border-stone-100"><td className="px-5 py-3">â€”</td><td className="px-5 py-3">Opening balance</td><td className="px-5 py-3">Forward balance</td><td className="px-5 py-3 text-right">{opening>0?money(opening):"â€”"}</td><td className="px-5 py-3 text-right">{opening<0?money(Math.abs(opening)):"â€”"}</td><td className="px-5 py-3 text-right">{money(opening)}</td></tr>}{rows.map((row,i)=>{const balance=opening+rows.slice(0,i+1).reduce((n,r)=>n+r.debit-r.credit,0);return <tr key={`${row.ref}-${row.date}`} className="border-t border-stone-100"><td className="px-5 py-3">{new Date(row.date).toLocaleDateString("en-IN")}</td><td className="px-5 py-3">{row.kind}</td><td className="px-5 py-3">{row.href?<Link href={row.href} className="text-wine-700 underline">{row.ref}</Link>:row.ref}</td><td className="px-5 py-3 text-right">{row.debit?money(row.debit):"â€”"}</td><td className="px-5 py-3 text-right">{row.credit?money(row.credit):"â€”"}</td><td className="px-5 py-3 text-right font-semibold">{money(balance)}</td></tr>})}{!rows.length&&opening===0&&<tr><td colSpan={6} className="px-5 py-12 text-center text-stone-500">No ledger entries match these filters.</td></tr>}</tbody></table></div></section>
  </>;
}
function LedgerCard({label,value}:{label:string;value:string}){return <div className="panel p-4"><p className="text-xs text-stone-500">{label}</p><b className="mt-2 block text-lg">{value}</b></div>}
