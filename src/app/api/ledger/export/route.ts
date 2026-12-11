import { NextRequest, NextResponse } from "next/server";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

function csv(value: unknown) {
  let text=String(value??"");
  if (/^[=+@\-]/.test(text)) text=`'${text}`;
  return `"${text.replace(/"/g,'""')}"`;
}
export async function GET(request:NextRequest) {
  const profile=await getProfile();
  if (!profile||profile.role!=="admin") return NextResponse.json({error:"Unauthorized"},{status:401});
  const params=request.nextUrl.searchParams; const customerId=params.get("customer"); const from=params.get("from"); const to=params.get("to");
  const supabase=await createClient();
  let query=supabase.from("invoices").select("id,invoice_number,customer_id,customer_name,invoice_date,grand_total,status").order("invoice_date").limit(5000);
  if(customerId)query=query.eq("customer_id",customerId);
  if(from)query=query.gte("invoice_date",from);
  if(to)query=query.lte("invoice_date",to);
  const {data:invoices,error}=await query;
  if(error)return NextResponse.json({error:"Could not export ledger"},{status:500});
  const ids=(invoices??[]).filter(i=>i.status==="issued").map(i=>i.id);
  const {data:payments}=ids.length?await supabase.from("payments").select("receipt_number,invoice_id,amount,mode,received_at").in("invoice_id",ids).order("received_at"): {data:[]};
  const invoiceMap=new Map((invoices??[]).map(i=>[i.id,i]));
  const lines=[ ["Date","Customer","Type","Reference","Debit INR","Credit INR"], ...(invoices??[]).filter(i=>i.status==="issued").map(i=>[i.invoice_date,i.customer_name,"Invoice",i.invoice_number,Number(i.grand_total).toFixed(2),"0.00"]), ...(payments??[]).map(p=>{const invoice=invoiceMap.get(p.invoice_id);return [p.received_at,invoice?.customer_name??"","Payment",`${p.receipt_number} / ${invoice?.invoice_number??""}`,"0.00",Number(p.amount).toFixed(2)];}) ];
  const body=lines.map(line=>line.map(csv).join(",")).join("\r\n");
  return new NextResponse(body,{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":"attachment; filename=designer-shaad-ledger.csv","Cache-Control":"no-store"}});
}
