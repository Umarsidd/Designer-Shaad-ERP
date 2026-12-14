import { NextResponse } from "next/server";
import { getProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { dispatchWhatsAppNotification } from "@/lib/whatsapp";
import { singleRel } from "@/lib/types";

export async function POST(request: Request) {
  const profile = await getProfile();
  if (!profile) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  let body: {
    garmentId: string;
    stage: string;
    note?: string;
    isPublic?: boolean;
    notifyCustomer?: boolean;
    shareablePhotoPath?: string | null;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { garmentId, stage, note = "", isPublic = true, notifyCustomer = true, shareablePhotoPath = null } = body;
  if (!garmentId || !stage) {
    return NextResponse.json({ error: "garmentId and stage are required" }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: garment, error: gErr } = await admin
    .from("order_items")
    .select("id, order_id, garment_name, status, orders(id, order_number, tracking_id, expected_delivery, customer_id, customers(id, name, whatsapp, mobile, whatsapp_opt_in))")
    .eq("id", garmentId)
    .single();

  if (gErr || !garment) {
    return NextResponse.json({ error: "Garment not found" }, { status: 404 });
  }

  const order = singleRel(garment.orders);
  const customer = order ? singleRel(order.customers) : null;
  if (!order || !customer) {
    return NextResponse.json({ error: "Order or customer not found" }, { status: 404 });
  }

  const duplicateStage = garment.status === stage;

  // 1. Insert garment stage update history
  const { data: stageUpdate, error: suErr } = await admin
    .from("garment_stage_updates")
    .insert({
      order_item_id: garment.id,
      status: stage,
      note: note.trim() || null,
      is_public: isPublic,
      created_by: profile.id,
    })
    .select("id")
    .single();

  if (suErr) {
    return NextResponse.json({ error: suErr.message }, { status: 500 });
  }

  // 2. Update garment status
  await admin
    .from("order_items")
    .update({ status: stage, updated_at: new Date().toISOString() })
    .eq("id", garment.id);

  // 3. Recalculate order-level status: do NOT mark whole order Delivered unless all garments are Delivered
  const { data: allItems } = await admin
    .from("order_items")
    .select("id, status")
    .eq("order_id", order.id);

  const allDelivered = (allItems ?? []).length > 0 && (allItems ?? []).every((i) => i.status === "Delivered");
  const nextOrderStatus = allDelivered ? "Delivered" : stage === "Delivered" ? "Ready for Delivery" : stage;

  // Insert order_updates if public so customer timeline reflects it
  if (isPublic) {
    await admin.from("order_updates").insert({
      order_id: order.id,
      status: nextOrderStatus,
      note: `${garment.garment_name}: ${stage}${note.trim() ? ` — ${note.trim()}` : ""}`,
      is_public: true,
      created_by: profile.id,
    });
  } else {
    await admin
      .from("orders")
      .update({ status: nextOrderStatus, updated_at: new Date().toISOString() })
      .eq("id", order.id);
  }

  // 4. Audit log
  await admin.from("audit_logs").insert({
    actor_id: profile.id,
    action: "garment_stage_updated",
    entity: "order_item",
    entity_id: garment.id,
    details: { order_id: order.id, garment_name: garment.garment_name, from: garment.status, to: stage },
  });

  // 5. WhatsApp notification (avoid duplicate message when same stage is saved twice)
  let whatsappResult: unknown = { skipped: true, reason: "Duplicate stage save suppressed" };
  if (notifyCustomer && isPublic && !duplicateStage) {
    let mediaUrl: string | null = null;
    if (shareablePhotoPath) {
      const { data: signed } = await admin.storage
        .from("order-references")
        .createSignedUrl(shareablePhotoPath, 60 * 60 * 24);
      mediaUrl = signed?.signedUrl ?? null;
    }

    whatsappResult = await dispatchWhatsAppNotification({
      orderId: order.id,
      orderNumber: order.order_number,
      trackingId: order.tracking_id,
      orderItemId: garment.id,
      garmentName: garment.garment_name,
      stageUpdateId: stageUpdate?.id ?? null,
      stageLabel: stage,
      customerId: customer.id,
      customerName: customer.name,
      customerPhone: customer.whatsapp || customer.mobile,
      whatsappOptIn: Boolean(customer.whatsapp_opt_in),
      expectedDelivery: order.expected_delivery,
      mediaUrl,
      mediaPath: shareablePhotoPath,
      eventType: "stage_update",
      actorId: profile.id,
      idempotencyKey: `stage:${garment.id}:${stage}:${new Date().toISOString().slice(0, 13)}`,
    });
  }

  return NextResponse.json({
    ok: true,
    stageUpdateId: stageUpdate?.id,
    orderStatus: nextOrderStatus,
    whatsapp: whatsappResult,
  });
}
