import { NextResponse } from "next/server";
import { getProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeIndianWhatsApp } from "@/lib/whatsapp";

export async function POST(request: Request) {
  const profile = await getProfile();
  if (!profile || profile.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  let body: { notificationId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body.notificationId) {
    return NextResponse.json({ error: "notificationId is required" }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: notif, error } = await admin
    .from("whatsapp_notifications")
    .select("*")
    .eq("id", body.notificationId)
    .single();

  if (error || !notif) {
    return NextResponse.json({ error: "Notification record not found" }, { status: 404 });
  }

  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) {
    await admin
      .from("whatsapp_notifications")
      .update({
        status: "not_configured",
        error_message: "WhatsApp not configured: set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID",
        retry_count: (notif.retry_count ?? 0) + 1,
        updated_at: new Date().toISOString(),
      })
      .eq("id", notif.id);
    return NextResponse.json({
      status: "not_configured",
      error: "WhatsApp Business API credentials are not configured.",
    });
  }

  const normalizedPhone = normalizeIndianWhatsApp(notif.recipient_phone);
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: normalizedPhone,
        type: "text",
        text: { preview_url: true, body: notif.message_body },
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      const errMsg = data?.error?.message ?? `HTTP ${res.status}`;
      await admin
        .from("whatsapp_notifications")
        .update({
          status: "failed",
          error_message: errMsg,
          retry_count: (notif.retry_count ?? 0) + 1,
          updated_at: new Date().toISOString(),
        })
        .eq("id", notif.id);
      return NextResponse.json({ status: "failed", error: errMsg });
    }

    await admin
      .from("whatsapp_notifications")
      .update({
        status: "sent",
        provider_message_id: data?.messages?.[0]?.id ?? null,
        error_message: null,
        sent_at: new Date().toISOString(),
        retry_count: (notif.retry_count ?? 0) + 1,
        updated_at: new Date().toISOString(),
      })
      .eq("id", notif.id);

    return NextResponse.json({ status: "sent" });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Network error";
    await admin
      .from("whatsapp_notifications")
      .update({
        status: "failed",
        error_message: errMsg,
        retry_count: (notif.retry_count ?? 0) + 1,
        updated_at: new Date().toISOString(),
      })
      .eq("id", notif.id);
    return NextResponse.json({ status: "failed", error: errMsg });
  }
}
