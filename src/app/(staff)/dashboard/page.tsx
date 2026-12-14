import Link from "next/link";
import {
  Mic,
  ArrowUpRight,
  Clock3,
  AlertTriangle,
  CheckCircle2,
  IndianRupee,
  Scissors,
  Workflow,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/auth";
import { singleRel } from "@/lib/types";
import { VoiceStageCommand } from "@/components/voice-stage-command";

export default async function DashboardPage() {
  const profile = await requireStaff();
  const supabase = await createClient();
  const today = new Date().toISOString().slice(0, 10);

  const [{ data: allOrders }, { data: recent }] = await Promise.all([
    supabase
      .from("orders")
      .select("id, status, expected_delivery, balance_due")
      .limit(500),
    supabase
      .from("orders")
      .select("id, order_number, title, order_type, status, expected_delivery, balance_due, created_at, customers(name, mobile)")
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  const orders = allOrders ?? [];
  const activeCount = orders.filter((o) => o.status !== "Delivered").length;
  const dueTodayCount = orders.filter(
    (o) => o.status !== "Delivered" && o.expected_delivery === today
  ).length;
  const overdueCount = orders.filter(
    (o) => o.status !== "Delivered" && o.expected_delivery && o.expected_delivery < today
  ).length;
  const readyCount = orders.filter((o) => o.status === "Ready for Delivery").length;
  const pendingBalance = orders.reduce((sum, o) => sum + Number(o.balance_due ?? 0), 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.18em] text-champagne-700">
            DESIGNER SHAAD · ATELIER CONTROL
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold tracking-tight text-wine-900 sm:text-4xl">
            Good day, {profile.full_name.split(" ")[0]}.
          </h1>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/production" className="btn btn-secondary text-sm">
            <Workflow size={16} /> Production Board
          </Link>
          <Link href="/orders" className="btn btn-secondary text-sm">
            All Orders <ArrowUpRight size={16} />
          </Link>
        </div>
      </div>

      {/* Primary Voice-First Hero Action */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-wine-900 via-wine-800 to-wine-700 p-6 text-white shadow-card sm:p-8">
        <div className="relative z-10 flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-champagne-200/30 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-champagne-200">
              Hindi · Hinglish · English AI
            </span>
            <h2 className="mt-3 font-serif text-2xl font-semibold sm:text-3xl">
              Speak once to create a complete tailoring order.
            </h2>
            <p className="mt-2 text-sm leading-6 text-rose-100/85">
              Tap the microphone and speak naturally. AI extracts customer details, garments,
              measurements, design notes, delivery date, and pricing for quick review.
            </p>
          </div>
          <Link
            href="/voice-booking"
            className="flex w-full shrink-0 items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-champagne-500 to-champagne-600 px-7 py-5 text-base font-bold text-white shadow-gold transition hover:scale-[1.02] md:w-auto"
          >
            <span className="grid h-11 w-11 place-items-center rounded-full bg-white/20">
              <Mic size={24} />
            </span>
            <span>New Order – Speak</span>
          </Link>
        </div>
      </section>

      {/* Quick Voice Stage Command */}
      <VoiceStageCommand />

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="Active Orders" value={activeCount} href="/orders" Icon={Scissors} tone="wine" />
        <Stat label="Due Today" value={dueTodayCount} href="/production" Icon={Clock3} tone="gold" />
        <Stat label="Overdue" value={overdueCount} href="/production" Icon={AlertTriangle} tone="rose" />
        <Stat label="Ready for Delivery" value={readyCount} href="/production" Icon={CheckCircle2} tone="emerald" />
        <Stat
          label="Pending Balance"
          value={`₹${pendingBalance.toLocaleString("en-IN")}`}
          href="/ledger"
          Icon={IndianRupee}
          tone="gold"
        />
      </div>

      {/* Recent Orders */}
      <section className="panel overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#efe7dc] px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-serif text-xl font-semibold text-wine-900">Recent Orders</h2>
            <p className="text-xs text-stone-500">Tap any order to inspect garments, camera photos, or payments</p>
          </div>
          <Link href="/orders" className="text-sm font-semibold text-wine-700 hover:underline">
            View all
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="bg-ivory-100 text-xs uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-6 py-3">Order</th>
                <th className="px-6 py-3">Customer</th>
                <th className="px-6 py-3">Stage</th>
                <th className="px-6 py-3">Due Date</th>
                <th className="px-6 py-3 text-right">Balance</th>
              </tr>
            </thead>
            <tbody>
              {recent?.length ? (
                recent.map((order) => (
                  <tr key={order.id} className="border-t border-[#f2ebe1] hover:bg-ivory-50">
                    <td className="px-6 py-4">
                      <Link href={`/orders/${order.id}`} className="font-bold text-wine-800 hover:underline">
                        {order.order_number}
                      </Link>
                      <span className="mt-0.5 block text-xs text-stone-500">
                        {order.title} · {order.order_type ?? "Custom Made"}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="font-medium">{singleRel(order.customers)?.name ?? "—"}</span>
                      <span className="mt-0.5 block text-xs text-stone-500">
                        {singleRel(order.customers)?.mobile ?? ""}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="rounded-full bg-wine-50 px-3 py-1 text-xs font-semibold text-wine-800">
                        {order.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-stone-600">{order.expected_delivery ?? "Not set"}</td>
                    <td className="px-6 py-4 text-right font-semibold text-stone-800">
                      ₹{Number(order.balance_due ?? 0).toLocaleString("en-IN")}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-stone-500">
                    No orders yet. Tap &ldquo;New Order – Speak&rdquo; above to create your first order.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Stat({
  label,
  value,
  href,
  Icon,
  tone,
}: {
  label: string;
  value: number | string;
  href: string;
  Icon: typeof Scissors;
  tone: "wine" | "gold" | "rose" | "emerald";
}) {
  const toneClass =
    tone === "gold"
      ? "bg-champagne-100 text-champagne-700"
      : tone === "rose"
      ? "bg-rose-50 text-rose-700"
      : tone === "emerald"
      ? "bg-emerald-50 text-emerald-700"
      : "bg-wine-50 text-wine-700";

  return (
    <Link href={href} className="panel flex items-center justify-between p-5 transition hover:-translate-y-0.5">
      <div>
        <p className="text-xs font-medium text-stone-500">{label}</p>
        <b className="mt-1.5 block text-2xl font-bold tracking-tight text-wine-900">{value}</b>
      </div>
      <span className={`grid h-11 w-11 place-items-center rounded-2xl ${toneClass}`}>
        <Icon size={20} />
      </span>
    </Link>
  );
}
