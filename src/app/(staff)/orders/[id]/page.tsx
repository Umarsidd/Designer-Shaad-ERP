import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, Download, Phone, CalendarDays, IndianRupee } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { singleRel } from "@/lib/types";
import { LiveCameraCapture } from "@/components/live-camera-capture";
import { GarmentQuickStage } from "@/components/garment-quick-stage";

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireStaff();
  const { id } = await params;
  const admin = createAdminClient();

  const { data: order, error } = await admin
    .from("orders")
    .select(
      "*, customers(id, name, mobile, whatsapp, address), order_items(*, garment_stage_updates(*)), garment_photos(*)"
    )
    .eq("id", id)
    .single();

  if (error || !order) notFound();

  const customer = singleRel(order.customers);
  const photos = order.garment_photos ?? [];
  const signedPhotos = await Promise.all(
    photos.map(async (p: any) => {
      const { data: signed } = await admin.storage
        .from("order-references")
        .createSignedUrl(p.storage_path, 3600);
      return { ...p, signed_url: signed?.signedUrl ?? null };
    })
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/orders"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-wine-700 hover:underline"
          >
            <ArrowLeft size={14} /> Back to Orders
          </Link>
          <h1 className="mt-2 font-serif text-3xl font-semibold text-wine-900">
            {order.order_number}
          </h1>
          <p className="text-sm text-stone-500">
            {order.title} · {order.order_type ?? "Custom Made"}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <a
            href={`/api/progress-card/${order.tracking_id}`}
            target="_blank"
            rel="noreferrer"
            className="btn btn-secondary text-xs"
          >
            <Download size={15} /> Progress Card
          </a>
          <Link
            href={`/track/${order.tracking_id}`}
            target="_blank"
            className="btn btn-gold text-xs"
          >
            Customer Tracking <ExternalLink size={15} />
          </Link>
        </div>
      </div>

      {/* Customer & Pricing Summary */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="panel p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-stone-400">Customer</p>
          <p className="mt-1 font-serif text-xl font-semibold text-wine-900">
            {customer?.name ?? "—"}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-stone-600">
            <Phone size={14} /> {customer?.mobile}
          </p>
        </div>
        <div className="panel p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-stone-400">Timeline</p>
          <p className="mt-1 text-sm font-semibold text-wine-800">Status: {order.status}</p>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-stone-600">
            <CalendarDays size={14} /> Due: {order.expected_delivery ?? "Not set"}
          </p>
        </div>
        <div className="panel p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-stone-400">Payment</p>
          <p className="mt-1 flex items-center gap-1 text-lg font-bold text-wine-900">
            <IndianRupee size={16} /> Total: {Number(order.total_amount ?? 0).toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-stone-600">
            Advance: ₹{Number(order.advance_paid ?? 0).toLocaleString("en-IN")} · Balance: ₹
            {Number(order.balance_due ?? 0).toLocaleString("en-IN")}
          </p>
        </div>
      </div>

      {/* Garments with Quick Stage Update & Live Camera */}
      <section className="space-y-4">
        <h2 className="font-serif text-2xl font-semibold text-wine-900">
          Garments &amp; Live Camera
        </h2>
        {(order.order_items ?? []).map((item: any) => {
          const itemPhotos = signedPhotos.filter((p) => p.order_item_id === item.id);
          return (
            <div key={item.id} className="panel p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#efe7dc] pb-4">
                <div>
                  <h3 className="font-serif text-xl font-semibold text-wine-900">
                    {item.garment_name}{" "}
                    <span className="font-sans text-sm font-normal text-stone-500">
                      × {item.quantity}
                    </span>
                  </h3>
                  <p className="mt-1 text-xs text-stone-500">
                    {item.category}
                    {item.colour ? ` · ${item.colour}` : ""}
                    {item.fabric_details ? ` · ${item.fabric_details}` : ""}
                  </p>
                  {item.design_instructions && (
                    <p className="mt-2 text-xs text-stone-700">
                      <b>Design:</b> {item.design_instructions}
                    </p>
                  )}
                  {item.measurements && Object.keys(item.measurements).length > 0 && (
                    <p className="mt-1 text-xs text-stone-700">
                      <b>Measurements:</b>{" "}
                      {Object.entries(item.measurements)
                        .map(([k, v]) => `${k}: ${v}`)
                        .join(" · ")}
                    </p>
                  )}
                </div>
                <span className="rounded-full bg-wine-50 px-3 py-1 text-xs font-bold text-wine-800">
                  {item.status}
                </span>
              </div>

              <div className="mt-4 grid gap-6 lg:grid-cols-2">
                <div>
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-stone-500">
                    Update Production Stage (Auto-WhatsApp)
                  </p>
                  <GarmentQuickStage garmentId={item.id} currentStage={item.status} />
                </div>
                <div>
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-stone-500">
                    Garment Live Camera
                  </p>
                  <LiveCameraCapture
                    orderId={order.id}
                    garmentId={item.id}
                    stageLabel={item.status}
                    initialPhotos={itemPhotos}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
