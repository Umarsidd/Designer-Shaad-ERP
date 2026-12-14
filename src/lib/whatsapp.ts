import { createAdminClient } from "@/lib/supabase/admin";
import { STAGE_CUSTOMER_MESSAGES } from "./types";

export function isWhatsAppConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

export function normalizeIndianWhatsApp(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export type DispatchStageNotificationInput = {
  orderId: string;
  orderNumber: string;
  trackingId: string;
  orderItemId?: string | null;
  garmentName?: string | null;
  stageUpdateId?: string | null;
  stageLabel: string;
  customerId: string;
  customerName: string;
  customerPhone: string | null;
  whatsappOptIn: boolean;
  expectedDelivery?: string | null;
  mediaUrl?: string | null;
  mediaPath?: string | null;
  eventType?: "booking_confirmation" | "stage_update" | "photo_update" | "manual_retry";
  actorId?: string | null;
  idempotencyKey?: string;
};

export async function dispatchWhatsAppNotification(input: DispatchStageNotificationInput) {
  const admin = createAdminClient();
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const trackUrl = `${base}/track/${input.trackingId}`;

  // Fetch custom stage message from DB if configured
  const { data: stageCfg } = await admin
    .from("production_stages")
    .select("customer_message, notify_customer")
    .eq("internal_label", input.stageLabel)
    .maybeSingle();

  if (stageCfg && stageCfg.notify_customer === false && input.eventType === "stage_update") {
    return { skipped: true, reason: "Notifications disabled for this stage in settings." };
  }

  // Idempotency check: prevent duplicate notifications for repeated saves
  if (input.idempotencyKey) {
    const { data: existing } = await admin
      .from("whatsapp_notifications")
      .select("id, status")
      .eq("idempotency_key", input.idempotencyKey)
      .maybeSingle();
    if (existing) {
      return { duplicate: true, notificationId: existing.id, status: existing.status };
    }
  }

  const stageMsg =
    stageCfg?.customer_message ??
    STAGE_CUSTOMER_MESSAGES[input.stageLabel] ??
    `Your order stage is now: ${input.stageLabel}.`;

  const garmentLine = input.garmentName ? `Garment: ${input.garmentName}\n` : "";
  const deliveryLine = input.expectedDelivery ? `Expected Delivery: ${input.expectedDelivery}\n` : "";

  const messageBody =
    input.eventType === "booking_confirmation"
      ? `Namaste ${input.customerName},\nThank you for booking with DESIGNER SHAAD.\nOrder ID: ${input.orderNumber}\n${garmentLine}${deliveryLine}Track your order anytime: ${trackUrl}`
      : `Namaste ${input.customerName},\nUpdate for DESIGNER SHAAD Order ${input.orderNumber}:\n${garmentLine}Current Stage: ${input.stageLabel}\n${stageMsg}\n${deliveryLine}Live Progress: ${trackUrl}`;

  if (!input.whatsappOptIn || !input.customerPhone) {
    const { data: row } = await admin
      .from("whatsapp_notifications")
      .insert({
        order_id: input.orderId,
        order_item_id: input.orderItemId ?? null,
        stage_update_id: input.stageUpdateId ?? null,
        customer_id: input.customerId,
        recipient_phone: input.customerPhone ?? "",
        event_type: input.eventType ?? "stage_update",
        stage_label: input.stageLabel,
        message_body: messageBody,
        media_path: input.mediaPath ?? null,
        status: "skipped_no_opt_in",
        idempotency_key: input.idempotencyKey ?? null,
        error_message: !input.customerPhone
          ? "Customer WhatsApp number not provided"
          : "Customer WhatsApp opt-in is not active",
        created_by: input.actorId ?? null,
      })
      .select("id, status")
      .single();
    return { status: "skipped_no_opt_in", notificationId: row?.id };
  }

  const normalizedPhone = normalizeIndianWhatsApp(input.customerPhone);
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

  if (!token || !phoneNumberId) {
    const { data: row } = await admin
      .from("whatsapp_notifications")
      .insert({
        order_id: input.orderId,
        order_item_id: input.orderItemId ?? null,
        stage_update_id: input.stageUpdateId ?? null,
        customer_id: input.customerId,
        recipient_phone: normalizedPhone,
        event_type: input.eventType ?? "stage_update",
        stage_label: input.stageLabel,
        message_body: messageBody,
        media_path: input.mediaPath ?? null,
        status: "not_configured",
        idempotency_key: input.idempotencyKey ?? null,
        error_message: "WhatsApp not configured: set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID",
        created_by: input.actorId ?? null,
      })
      .select("id, status")
      .single();
    return { status: "not_configured", notificationId: row?.id };
  }

  // Send via official Meta WhatsApp Business Cloud API
  try {
    const payload = input.mediaUrl
      ? {
          messaging_product: "whatsapp",
          to: normalizedPhone,
          type: "image",
          image: { link: input.mediaUrl, caption: messageBody },
        }
      : {
          messaging_product: "whatsapp",
          to: normalizedPhone,
          type: "text",
          text: { preview_url: true, body: messageBody },
        };

    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (!res.ok) {
      const errMsg = data?.error?.message ?? `WhatsApp API HTTP ${res.status}`;
      const { data: row } = await admin
        .from("whatsapp_notifications")
        .insert({
          order_id: input.orderId,
          order_item_id: input.orderItemId ?? null,
          stage_update_id: input.stageUpdateId ?? null,
          customer_id: input.customerId,
          recipient_phone: normalizedPhone,
          event_type: input.eventType ?? "stage_update",
          stage_label: input.stageLabel,
          message_body: messageBody,
          media_path: input.mediaPath ?? null,
          status: "failed",
          idempotency_key: input.idempotencyKey ?? null,
          error_message: errMsg,
          created_by: input.actorId ?? null,
        })
        .select("id, status")
        .single();
      return { status: "failed", error: errMsg, notificationId: row?.id };
    }

    const providerId = data?.messages?.[0]?.id ?? null;
    const { data: row } = await admin
      .from("whatsapp_notifications")
      .insert({
        order_id: input.orderId,
        order_item_id: input.orderItemId ?? null,
        stage_update_id: input.stageUpdateId ?? null,
        customer_id: input.customerId,
        recipient_phone: normalizedPhone,
        event_type: input.eventType ?? "stage_update",
        stage_label: input.stageLabel,
        message_body: messageBody,
        media_path: input.mediaPath ?? null,
        status: "sent",
        provider_message_id: providerId,
        idempotency_key: input.idempotencyKey ?? null,
        sent_at: new Date().toISOString(),
        created_by: input.actorId ?? null,
      })
      .select("id, status")
      .single();
    return { status: "sent", providerMessageId: providerId, notificationId: row?.id };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Network error contacting WhatsApp API";
    const { data: row } = await admin
      .from("whatsapp_notifications")
      .insert({
        order_id: input.orderId,
        order_item_id: input.orderItemId ?? null,
        stage_update_id: input.stageUpdateId ?? null,
        customer_id: input.customerId,
        recipient_phone: normalizedPhone,
        event_type: input.eventType ?? "stage_update",
        stage_label: input.stageLabel,
        message_body: messageBody,
        media_path: input.mediaPath ?? null,
        status: "failed",
        idempotency_key: input.idempotencyKey ?? null,
        error_message: errMsg,
        created_by: input.actorId ?? null,
      })
      .select("id, status")
      .single();
    return { status: "failed", error: errMsg, notificationId: row?.id };
  }
}
