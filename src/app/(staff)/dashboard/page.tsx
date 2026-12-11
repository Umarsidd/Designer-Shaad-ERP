import Link from "next/link";
import { ArrowUpRight, ClipboardList, UsersRound, Scissors } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/auth";

export default async function DashboardPage() {
  const profile = await requireStaff();
  const supabase = await createClient();
  const [{ count: customerCount }, { count: orderCount }, { data: recent }] = await Promise.all([
    supabase.from("customers").select("id", { count: "exact", head: true }),
    supabase.from("orders").select("id", { count: "exact", head: true }),
    supabase.from("orders").select("id,order_number,title,status,expected_delivery,created_at,customers(name)").order("created_at", { ascending: false }).limit(5)
  ]);
  return <><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-sm text-stone-500">Your studio at a glance</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">Good day, {profile.full_name.split(" ")[0]}.</h1></div><Link className="btn btn-primary" href="/orders">Book an order <ArrowUpRight size={16}/></Link></div>
    <div className="mt-8 grid gap-4 sm:grid-cols-2"><Stat label="Customers" value={customerCount ?? 0} href="/customers" Icon={UsersRound} caption="Customer records"/><Stat label="Orders booked" value={orderCount ?? 0} href="/orders" Icon={ClipboardList} caption="Across your studio"/></div>
    <section className="panel mt-7 overflow-hidden"><div className="flex items-center justify-between px-5 py-5 sm:px-6"><div><h2 className="font-semibold">Recent orders</h2><p className="mt-1 text-sm text-stone-500">The latest bookings in your workspace</p></div><Link href="/orders" className="text-sm font-semibold text-wine-700">All orders</Link></div><div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-stone-50 text-xs uppercase tracking-wide text-stone-500"><tr><th className="px-6 py-3">Order</th><th className="px-6 py-3">Customer</th><th className="px-6 py-3">Progress</th><th className="px-6 py-3">Due date</th></tr></thead><tbody>{recent?.length ? recent.map(order=><tr key={order.id} className="border-t border-stone-100"><td className="px-6 py-4"><b>{order.order_number}</b><span className="mt-1 block text-xs text-stone-500">{order.title}</span></td><td className="px-6 py-4">{order.customers?.name ?? "â€”"}</td><td className="px-6 py-4"><span className="rounded-full bg-wine-50 px-3 py-1 text-xs font-semibold text-wine-700">{order.status}</span></td><td className="px-6 py-4 text-stone-600">{order.expected_delivery ?? "Not set"}</td></tr>):<tr><td colSpan={4} className="px-6 py-12 text-center text-stone-500">Your first order will show up here.</td></tr>}</tbody></table></div></section>
    <div className="mt-6 rounded-2xl bg-[#f3eee9] p-5 sm:flex sm:items-center sm:justify-between sm:px-6"><div className="flex items-center gap-3"><Scissors className="text-wine-700"/><div><b className="text-sm">One fitting at a time.</b><p className="mt-1 text-sm text-stone-600">Keep each order moving with clear details and updates.</p></div></div><Link href="/customers" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-wine-700 sm:mt-0">Add a customer <ArrowUpRight size={15}/></Link></div>
  </>;
}
function Stat({ label, value, href, Icon, caption }: { label: string; value: number; href: string; Icon: typeof UsersRound; caption: string }) { return <Link href={href} className="panel flex items-center justify-between p-5 transition hover:-translate-y-0.5 sm:p-6"><div><p className="text-sm text-stone-500">{label}</p><b className="mt-2 block text-3xl tracking-tight">{value.toLocaleString("en-IN")}</b><p className="mt-1 text-xs text-stone-500">{caption}</p></div><span className="grid h-12 w-12 place-items-center rounded-2xl bg-wine-50 text-wine-700"><Icon/></span></Link>; }
