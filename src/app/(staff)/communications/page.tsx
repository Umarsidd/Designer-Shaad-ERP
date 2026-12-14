import Link from "next/link";
import { AlertTriangle, CheckCircle2, MessageCircle } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { isWhatsAppConfigured } from "@/lib/whatsapp";
import { singleRel } from "@/lib/types";
import { WhatsAppRetryButton } from "@/components/whatsapp-retry-button";

export default async function CommunicationsPage() {
  await requireAdmin();
  const admin = createAdminClient();
  const configured = isWhatsAppConfigured();

  const { data: logs } = await admin
    .from("whatsapp_notifications")
    .select("*, orders(order_number), customers(name)")
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-champagne-700">
          OFFICIAL WHATSAPP BUSINESS API
        </p>
        <h1 className="mt-1 font-serif text-3xl font-semibold text-wine-900">
          Customer Communication Log
        </h1>
      </div>

      {!configured ? (
        <div className="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 shrink-0" size={18} />
          <div>
            <b>WhatsApp not configured.</b> Stage updates are saved and queued here, but automatic
            delivery requires <code>WHATSAPP_ACCESS_TOKEN</code> and{" "}
            <code>WHATSAPP_PHONE_NUMBER_ID</code> in your server environment variables.{" "}
            <Link href="/settings" className="font-semibold underline">
              View setup checklist in Settings
            </Link>
            .
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <CheckCircle2 size={18} />
          <span>
            <b>WhatsApp Business Cloud API connected.</b> Customer-facing stage updates are
            dispatched automatically for opted-in customers.
          </span>
        </div>
      )}

      <section className="panel overflow-hidden">
        <div className="border-b border-[#efe7dc] px-5 py-4 sm:px-6">
          <h2 className="font-serif text-xl font-semibold text-wine-900">
            Notification Queue &amp; Delivery History
          </h2>
          <p className="text-xs text-stone-500">
            Showing the latest 100 automatic WhatsApp notifications with retry controls
          </p>
        </div>

        <div className="divide-y divide-[#f2ebe1]">
          {logs?.length ? (
            logs.map((log: any) => {
              const order = singleRel(log.orders);
              const customer = singleRel(log.customers);
              const badgeClass =
                log.status === "sent" || log.status === "delivered" || log.status === "read"
                  ? "bg-emerald-50 text-emerald-800"
                  : log.status === "failed"
                  ? "bg-rose-50 text-rose-800"
                  : log.status === "not_configured"
                  ? "bg-amber-50 text-amber-800"
                  : "bg-stone-100 text-stone-700";

              return (
                <div
                  key={log.id}
                  className="flex flex-col justify-between gap-4 px-5 py-4 sm:flex-row sm:items-start sm:px-6"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-wine-900">
                        {order?.order_number ?? "Order"}
                      </span>
                      <span className="text-sm text-stone-600">
                        · {customer?.name ?? "Customer"} ({log.recipient_phone || "No phone"})
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${badgeClass}`}>
                        {log.status.replace(/_/g, " ")}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap rounded-xl bg-ivory-50 p-3 text-xs text-stone-700">
                      {log.message_body}
                    </p>
                    {log.error_message && (
                      <p className="text-xs font-medium text-rose-700">Error: {log.error_message}</p>
                    )}
                    <p className="text-[11px] text-stone-400">
                      {new Date(log.created_at).toLocaleString("en-IN")} · Retries: {log.retry_count}
                    </p>
                  </div>

                  {(log.status === "failed" || log.status === "not_configured" || log.status === "pending") && (
                    <WhatsAppRetryButton notificationId={log.id} />
                  )}
                </div>
              );
            })
          ) : (
            <div className="px-6 py-12 text-center text-sm text-stone-500">
              <MessageCircle className="mx-auto mb-2 text-stone-300" size={28} />
              No WhatsApp notifications logged yet. Updates appear here when orders are booked or
              stages change.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
