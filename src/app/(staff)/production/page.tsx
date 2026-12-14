import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_STAGES, singleRel } from "@/lib/types";
import { VoiceStageCommand } from "@/components/voice-stage-command";
import { GarmentQuickStage } from "@/components/garment-quick-stage";

export default async function ProductionPage() {
  await requireStaff();
  const supabase = await createClient();

  const { data: orders, error } = await supabase
    .from("orders")
    .select(
      "id, order_number, status, expected_delivery, customers(name), order_items(id, garment_name, category, colour, quantity, status, garment_stage_updates(status, note, is_public, created_at))"
    )
    .order("expected_delivery", { ascending: true })
    .limit(250);

  const garments = (orders ?? [])
    .flatMap((order) => (order.order_items ?? []).map((item) => ({ order, item })))
    .sort((a, b) =>
      (a.order.expected_delivery ?? "9999-12-31").localeCompare(
        b.order.expected_delivery ?? "9999-12-31"
      )
    );

  const counts = new Map<string, number>();
  for (const { item } of garments) {
    counts.set(item.status, (counts.get(item.status) ?? 0) + 1);
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-champagne-700">
          10-STAGE PRODUCTION BOARD
        </p>
        <h1 className="mt-1 font-serif text-3xl font-semibold text-wine-900">
          Production Tracking
        </h1>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error.message}
        </div>
      )}

      <VoiceStageCommand />

      {/* Stage Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {DEFAULT_STAGES.map((stage) => (
          <div key={stage} className="panel p-3.5">
            <p className="truncate text-[11px] font-semibold text-stone-500">{stage}</p>
            <b className="mt-1 block text-2xl font-bold text-wine-900">
              {counts.get(stage) ?? 0}
            </b>
          </div>
        ))}
      </div>

      {/* Garment Cards */}
      <section className="grid gap-4 xl:grid-cols-2">
        {garments.map(({ order, item }) => (
          <article key={item.id} className="panel p-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#f0e8dd] pb-3">
              <div>
                <Link
                  href={`/orders/${order.id}`}
                  className="text-xs font-bold text-wine-700 hover:underline"
                >
                  {order.order_number}
                </Link>
                <h2 className="mt-0.5 font-serif text-xl font-semibold text-wine-900">
                  {item.garment_name}{" "}
                  <span className="font-sans text-sm font-normal text-stone-500">
                    × {item.quantity}
                  </span>
                </h2>
                <p className="text-xs text-stone-500">
                  {item.category}
                  {item.colour ? ` · ${item.colour}` : ""} · {singleRel(order.customers)?.name}
                </p>
              </div>
              <div className="text-right">
                <span className="rounded-full bg-wine-50 px-3 py-1 text-xs font-semibold text-wine-800">
                  {item.status}
                </span>
                <p className="mt-1.5 text-xs text-stone-500">
                  Due: {order.expected_delivery ?? "Not set"}
                </p>
              </div>
            </div>

            <div className="mt-4">
              <GarmentQuickStage garmentId={item.id} currentStage={item.status} />
            </div>

            {item.garment_stage_updates?.length > 0 && (
              <details className="mt-4 border-t border-[#f0e8dd] pt-3">
                <summary className="cursor-pointer text-xs font-semibold text-wine-700">
                  Stage history ({item.garment_stage_updates.length})
                </summary>
                <div className="mt-2 space-y-1.5">
                  {item.garment_stage_updates.slice(0, 5).map((entry: any, idx: number) => (
                    <div key={`${entry.created_at}-${idx}`} className="text-xs text-stone-600">
                      <b>{entry.status}</b> · {new Date(entry.created_at).toLocaleString("en-IN")}
                      {entry.note && <p className="text-stone-500">{entry.note}</p>}
                    </div>
                  ))}
                </div>
              </details>
            )}
          </article>
        ))}

        {!garments.length && (
          <div className="panel p-12 text-center text-sm text-stone-500 xl:col-span-2">
            No garments in production yet.
          </div>
        )}
      </section>
    </div>
  );
}
