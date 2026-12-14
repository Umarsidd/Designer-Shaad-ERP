import { NextRequest, NextResponse } from "next/server";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { singleRel } from "@/lib/types";

const quote=(v:unknown)=>{let s=String(v??"");if(/^[=+@\-]/.test(s))s=`'${s}`;return `"${s.replace(/"/g,'""')}"`;};
export async function GET(request:NextRequest){
  const profile=await getProfile();if(!profile||profile.role!=="admin")return NextResponse.json({error:"Unauthorized"},{status:401});
  const params=request.nextUrl.searchParams;const type=params.get("type")??"sales";const from=params.get("from");const to=params.get("to");const supabase=await createClient();
  const make=(headers:string[],rows:unknown[][])=>new NextResponse([headers,...rows].map(r=>r.map(quote).join(",")).join("\r\n"),{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":`attachment; filename=designer-shaad-${type}.csv`,"Cache-Control":"no-store"}});
  if(type==="inventory"){
    const {data,error}=await supabase.from("inventory_items").select("name,category,quantity,unit,low_stock_threshold,purchase_price,supplier,is_active").order("name");if(error)return NextResponse.json({error:"Export failed"},{status:500});
    return make(["Item","Category","Quantity","Unit","Low stock at","Purchase price INR","Supplier","Active"],(data??[]).map(i=>[i.name,i.category,i.quantity,i.unit,i.low_stock_threshold,i.purchase_price,i.supplier,i.is_active]));
  }
  if(type==="orders"){
    let q=supabase.from("orders").select("order_number,status,booking_date,expected_delivery,customers(name)").order("booking_date").limit(5000);if(from)q=q.gte("booking_date",from);if(to)q=q.lte("booking_date",to);const {data,error}=await q;if(error)return NextResponse.json({error:"Export failed"},{status:500});
    return make(["Order","Status","Booked","Expected delivery","Customer"],(data??[]).map(o=>[o.order_number,o.status,o.booking_date,o.expected_delivery,singleRel(o.customers)?.name]));
  }
  let q=supabase.from("invoices").select("id,invoice_number,invoice_type,status,invoice_date,customer_name,grand_total,amount_received,cgst_total,sgst_total,igst_total").order("invoice_date").limit(5000);if(from)q=q.gte("invoice_date",from);if(to)q=q.lte("invoice_date",to);const {data:invoices,error}=await q;if(error)return NextResponse.json({error:"Export failed"},{status:500});
  if(type==="cancelled")return make(["Invoice","Date","Customer","Amount","Reason"],(invoices??[]).filter(i=>i.status==="cancelled").map(i=>[i.invoice_number,i.invoice_date,i.customer_name,i.grand_total,"See invoice cancellation audit trail"]));
  if(type==="dues")return make(["Invoice","Date","Customer","Total INR","Received INR","Balance INR"],(invoices??[]).filter(i=>i.status==="issued"&&Number(i.grand_total)>Number(i.amount_received)).map(i=>[i.invoice_number,i.invoice_date,i.customer_name,i.grand_total,i.amount_received,Number(i.grand_total)-Number(i.amount_received)]));
  if(type==="collections"){
    const {data:payments,error:paymentError}=await supabase.from("payments").select("receipt_number,invoice_id,amount,mode,received_at").order("received_at").limit(10000);if(paymentError)return NextResponse.json({error:"Export failed"},{status:500});const map=new Map((invoices??[]).map(i=>[i.id,i]));
    return make(["Receipt","Date","Invoice","Customer","Mode","Amount INR"],(payments??[]).filter(p=>{const d=p.received_at.slice(0,10);return (!from||d>=from)&&(!to||d<=to);}).map(p=>{const i=map.get(p.invoice_id);return [p.receipt_number,p.received_at,i?.invoice_number,i?.customer_name,p.mode,p.amount];}));
  }
  return make(["Invoice","Type","Date","Status","Customer","Grand total INR","Received INR","CGST","SGST","IGST"],(invoices??[]).map(i=>[i.invoice_number,i.invoice_type,i.invoice_date,i.status,i.customer_name,i.grand_total,i.amount_received,i.cgst_total,i.sgst_total,i.igst_total]));
}
