import Link from "next/link";
import { Mic, Search, ArrowRight } from "lucide-react";
import { createOrder } from "@/app/actions";
import { Notice } from "@/components/notice";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/auth";
import { singleRel } from "@/lib/types";
import { OrderGarmentFields } from "@/components/order-garment-fields";

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string; q?: string }>;
}) {
  await requireStaff();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().toLowerCase();
  const supabase = await createClient();

  const [{ data: customers }, orderResult] = await Promise.all([
    supabase.from("customers").select("id,name,mobile").order("name").limit(500),
    supabase
      .from("orders")
      .select(
        "id,order_number,tracking_id,title,order_type,status,expected_delivery,booking_date,balance_due,customers(name,mobile),order_items(id,garment_name,quantity,status)"
      )
      .order("created_at", { ascending: false })
      .limit(150),
  ]);

  const allOrders = orderResult.data ?? [];
  const orders = q
    ? allOrders.filter((o) => {
        const cust = singleRel(o.customers);
        return (
          o.order_number.toLowerCase().includes(q) ||
          o.title.toLowerCase().includes(q) ||
          (cust?.name ?? "").toLowerCase().includes(q) ||
          (cust?.mobile ?? "").includes(q)
        );
      })
    : allOrders;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.18em] text-champagne-700">
            ORDER BOOK &amp; GARMENTS
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-wine-900">Orders</h1>
        </div>
        <Link href="/voice-booking" className="btn btn-gold text-sm">
          <Mic size={17} /> New Order – Speak
        </Link>
      </div>

      <Notice error={sp.error ?? orderResult.error?.message} saved={sp.saved} />

      {/* Search Bar */}
      <form method="get" className="panel flex flex-col gap-3 p-4 sm:flex-row">
        <div className="relative flex-1">
          <Search
            size={16}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400"
          />
          <input
            name="q"
            defaultValue={sp.q ?? ""}
            placeholder="Search by Order ID (e.g. DS-2026-000001), customer name, or mobile..."
            className="field pl-10 text-sm"
          />
        </div>
        <button className="btn btn-primary px-6 text-sm">Search</button>
        {q && (
          <Link href="/orders" className="btn btn-secondary text-sm">
            Clear
          </Link>
        )}
      </form>

      {/* Orders Table */}
      <section className="panel overflow-hidden">
        <div className="border-b border-[#efe7dc] px-5 py-4 sm:px-6">
          <h2 className="font-serif text-xl font-semibold text-wine-900">
            {q ? `Search results (${orders.length})` : `All Orders (${orders.length})`}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-ivory-100 text-xs uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-5 py-3">Order &amp; Garments</th>
                <th className="px-5 py-3">Customer</th>
                <th className="px-5 py-3">Stage</th>
                <th className="px-5 py-3">Delivery</th>
                <th className="px-5 py-3">Balance</th>
                <th className="px-5 py-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const cust = singleRel(o.customers);
                return (
                  <tr key={o.id} className="border-t border-[#f2ebe1] hover:bg-ivory-50">
                    <td className="px-5 py-4">
                      <Link
                        href={`/orders/${o.id}`}
                        className="font-bold text-wine-800 hover:underline"
                      >
                        {o.order_number}
                      </Link>
                      <p className="mt-0.5 text-xs text-stone-500">
                        {o.title} · {o.order_type ?? "Custom Made"}
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {(o.order_items ?? []).map((item: any) => (
                          <span
                            key={item.id}
                            className="rounded-md bg-ivory-100 px-2 py-0.5 text-[11px] text-stone-700"
                          >
                            {item.garment_name} ({item.status})
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <span className="font-medium">{cust?.name ?? "—"}</span>
                      <span className="mt-0.5 block text-xs text-stone-500">{cust?.mobile}</span>
                    </td>
                    <td className="px-5 py-4">
                      <span className="rounded-full bg-wine-50 px-3 py-1 text-xs font-semibold text-wine-800">
                        {o.status}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-stone-600">{o.expected_delivery ?? "—"}</td>
                    <td className="px-5 py-4 font-semibold">
                      ₹{Number(o.balance_due ?? 0).toLocaleString("en-IN")}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <Link
                        href={`/orders/${o.id}`}
                        className="btn btn-secondary px-3 py-1.5 text-xs"
                      >
                        Open <ArrowRight size={13} />
                      </Link>
                    </td>
                  </tr>
                );
              })}
              {!orders.length && (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-stone-500">
                    No matching orders found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Manual Fallback Booking Form */}
      <details className="panel p-5 sm:p-6">
        <summary className="cursor-pointer font-serif text-lg font-semibold text-wine-900">
          Manual Order Entry (Fallback)
        </summary>
        <form action={createOrder} className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm font-medium">
            Customer
            <select className="field mt-1.5" name="customer_id" required defaultValue="">
              <option value="" disabled>
                Select customer
              </option>
              {customers?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.mobile}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium">
            Expected delivery
            <input
              className="field mt-1.5"
              name="expected_delivery"
              type="date"
              min={new Date().toISOString().slice(0, 10)}
            />
          </label>
          <label className="text-sm font-medium sm:col-span-2">
            Internal booking note
            <input
              className="field mt-1.5"
              name="description"
              maxLength={1000}
              placeholder="Private notes for the studio"
            />
          </label>
          <OrderGarmentFields />
          <div className="sm:col-span-2 lg:col-span-4">
            <button
              disabled={!customers?.length}
              className="btn btn-primary disabled:opacity-50"
            >
              Create order
            </button>
          </div>
        </form>
      </details>
    </div>
  );
}
