import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CalendarDays,
  Check,
  Clock3,
  Scissors,
  ShieldCheck,
  Download,
  Phone,
  AlertCircle,
} from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_STAGES } from "@/lib/types";
import { PrintButton } from "@/components/print-button";

type TrackingResult = {
  order_id: string;
  order_number: string;
  tracking_id: string;
  order_type: string;
  customer_name: string;
  title: string;
  status: string;
  expected_delivery: string | null;
  booking_date: string;
  updated_at: string;
  garments: {
    id: string;
    name: string;
    category: string;
    colour: string | null;
    fabric_details: string | null;
    quantity: number;
    status: string;
  }[];
  timeline: { status: string; note: string | null; created_at: string }[];
  shareable_photos: {
    id: string;
    stage_label: string | null;
    storage_path: string;
    caption: string | null;
    created_at: string;
  }[];
  shop: {
    business_name?: string;
    shop_tagline?: string;
    phone?: string;
    address?: string;
    show_expected_delivery_public?: boolean;
    show_photos_public?: boolean;
    allow_progress_card_download?: boolean;
  } | null;
};

export default async function TrackPage({
  params,
}: {
  params: Promise<{ trackingId: string }>;
}) {
  const { trackingId: rawTrackingId } = await params;
  const trackingId = rawTrackingId.trim().toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(trackingId)) notFound();

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("public_track_order", { p_tracking_id: trackingId });
  if (error || !data) notFound();

  const order = data as TrackingResult;
  const currentStageIdx = Math.max(
    0,
    DEFAULT_STAGES.findIndex((s) => s.toLowerCase() === order.status.toLowerCase())
  );

  const today = new Date().toISOString().slice(0, 10);
  const isDelayed =
    order.status !== "Delivered" &&
    Boolean(order.expected_delivery && order.expected_delivery < today);

  // Generate short-lived signed URLs ONLY for customer-shareable photos
  const photosWithUrls =
    order.shop?.show_photos_public === false
      ? []
      : await Promise.all(
          (order.shareable_photos ?? []).map(async (p) => {
            const { data: signed } = await admin.storage
              .from("order-references")
              .createSignedUrl(p.storage_path, 3600);
            return { ...p, url: signed?.signedUrl ?? null };
          })
        );

  return (
    <main className="min-h-screen bg-ivory-100 pb-12">
      <header className="border-b border-[#ebe2d6] bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-5 py-4 sm:px-8">
          <Link href="/" className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-wine-800 text-champagne-200">
              <Scissors size={18} />
            </span>
            <div>
              <b className="block font-serif text-sm tracking-[.14em] text-wine-900">
                {order.shop?.business_name || "DESIGNER SHAAD"}
              </b>
              <small className="text-[11px] text-stone-500">
                {order.shop?.shop_tagline || "Bespoke Tailoring & Couture"}
              </small>
            </div>
          </Link>
          <Link href="/track" className="text-xs font-semibold text-wine-700 hover:underline">
            Track another order
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-6 px-5 py-8 sm:px-8">
        {/* Status Banner */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-[.18em] text-champagne-700">
              ORDER {order.order_number}
            </span>
            <h1 className="mt-1 font-serif text-3xl font-semibold text-wine-900 sm:text-4xl">
              {order.customer_name}
            </h1>
            <p className="mt-1 text-sm text-stone-600">{order.title}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-wine-800 px-4 py-1.5 text-xs font-bold text-white">
              {order.status}
            </span>
            {order.shop?.allow_progress_card_download !== false && (
              <a
                href={`/api/progress-card/${order.tracking_id}`}
                download={`DesignerShaad-${order.order_number}.svg`}
                className="btn btn-gold px-4 py-2 text-xs"
              >
                <Download size={14} /> Progress Card
              </a>
            )}
            <PrintButton />
          </div>
        </div>

        {/* Key Dates */}
        <section className="panel grid gap-4 p-5 sm:grid-cols-3">
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-wine-50 text-wine-700">
              <CalendarDays size={17} />
            </span>
            <div>
              <p className="text-xs text-stone-500">Booked On</p>
              <p className="mt-0.5 text-sm font-semibold">
                {new Date(`${order.booking_date}T00:00:00`).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-champagne-100 text-champagne-700">
              <Clock3 size={17} />
            </span>
            <div>
              <p className="text-xs text-stone-500">Last Updated</p>
              <p className="mt-0.5 text-sm font-semibold">
                {new Date(order.updated_at).toLocaleString("en-IN", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
              <Check size={17} />
            </span>
            <div>
              <p className="text-xs text-stone-500">Expected Delivery</p>
              <p className="mt-0.5 text-sm font-semibold">
                {order.shop?.show_expected_delivery_public === false
                  ? "Confirmed by studio"
                  : order.expected_delivery
                  ? new Date(`${order.expected_delivery}T00:00:00`).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })
                  : "Will be confirmed soon"}
              </p>
              {isDelayed && (
                <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-amber-700">
                  <AlertCircle size={11} /> Subject to change
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Visual 10-Stage Progress Bar */}
        <section className="panel p-5 sm:p-6">
          <h2 className="font-serif text-xl font-semibold text-wine-900">
            Production Stage Timeline
          </h2>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {DEFAULT_STAGES.map((stage, i) => {
              const done = i <= currentStageIdx;
              const active = i === currentStageIdx;
              return (
                <div
                  key={stage}
                  className={`rounded-xl border p-3 text-center transition ${
                    active
                      ? "border-champagne-500 bg-champagne-50 shadow-sm"
                      : done
                      ? "border-wine-200 bg-wine-50/60"
                      : "border-[#efe7dc] bg-white opacity-60"
                  }`}
                >
                  <div
                    className={`mx-auto grid h-6 w-6 place-items-center rounded-full text-[11px] font-bold ${
                      active
                        ? "bg-champagne-500 text-white"
                        : done
                        ? "bg-wine-700 text-white"
                        : "bg-stone-200 text-stone-600"
                    }`}
                  >
                    {done ? <Check size={12} /> : i + 1}
                  </div>
                  <p className="mt-2 text-xs font-semibold text-wine-900">{stage}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Independent Garment Progress */}
        {order.garments?.length > 0 && (
          <section className="panel p-5 sm:p-6">
            <h2 className="font-serif text-xl font-semibold text-wine-900">
              Garment-Wise Progress
            </h2>
            <div className="mt-4 divide-y divide-[#f2ebe1]">
              {order.garments.map((g) => (
                <div
                  key={g.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                >
                  <div>
                    <p className="font-semibold text-wine-900">
                      {g.name}{" "}
                      <span className="text-xs font-normal text-stone-500">× {g.quantity}</span>
                    </p>
                    <p className="text-xs text-stone-500">
                      {g.category}
                      {g.colour ? ` · ${g.colour}` : ""}
                      {g.fabric_details ? ` · ${g.fabric_details}` : ""}
                    </p>
                  </div>
                  <span className="rounded-full bg-wine-50 px-3 py-1 text-xs font-bold text-wine-800">
                    {g.status}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Customer-Shareable Photos */}
        {photosWithUrls.length > 0 && (
          <section className="panel p-5 sm:p-6">
            <h2 className="font-serif text-xl font-semibold text-wine-900">
              Garment Progress Photos
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
              {photosWithUrls.map((p) => (
                <div key={p.id} className="overflow-hidden rounded-2xl border border-[#ebe2d6]">
                  {p.url && (
                    <img
                      src={p.url}
                      alt={p.caption ?? "Garment progress"}
                      className="h-48 w-full object-cover"
                    />
                  )}
                  <div className="p-3 text-xs">
                    {p.stage_label && (
                      <span className="font-bold text-wine-700">{p.stage_label}</span>
                    )}
                    {p.caption && <p className="mt-1 text-stone-600">{p.caption}</p>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Update Log */}
        {order.timeline?.length > 0 && (
          <section className="panel p-5 sm:p-6">
            <h2 className="font-serif text-xl font-semibold text-wine-900">Activity Updates</h2>
            <ol className="mt-4 space-y-3">
              {order.timeline.map((item, idx) => (
                <li key={idx} className="flex items-start gap-3 text-sm">
                  <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-wine-700" />
                  <div>
                    <p className="font-semibold text-wine-900">{item.status}</p>
                    {item.note && <p className="text-xs text-stone-600">{item.note}</p>}
                    <p className="text-[11px] text-stone-400">
                      {new Date(item.created_at).toLocaleString("en-IN", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* Shop Contact & Privacy Notice */}
        <footer className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-[#ebe2d6] bg-white p-5 text-xs text-stone-600 sm:flex-row">
          <div className="flex items-center gap-2">
            <ShieldCheck size={16} className="text-wine-700" />
            <span>Only approved progress details are shown here. Private notes are protected.</span>
          </div>
          {order.shop?.phone && (
            <a
              href={`tel:${order.shop.phone}`}
              className="inline-flex items-center gap-1.5 font-semibold text-wine-800 hover:underline"
            >
              <Phone size={14} /> Studio: {order.shop.phone}
            </a>
          )}
        </footer>
      </div>
    </main>
  );
}
