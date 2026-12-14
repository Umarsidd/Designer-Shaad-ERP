import { NextResponse } from "next/server";
import { getProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { dispatchWhatsAppNotification } from "@/lib/whatsapp";
import type { VoiceExtractedOrder } from "@/lib/types";

export async function POST(request: Request) {
  const profile = await getProfile();
  if (!profile) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  let body: {
    order: VoiceExtractedOrder;
    transcript?: string;
    draftId?: string | null;
    whatsappOptIn?: boolean;
    confirmAdvancePaid?: boolean;
    sendBookingWhatsApp?: boolean;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const ord = body.order;
  if (!ord) return NextResponse.json({ error: "Order payload is required" }, { status: 400 });

  const customerName = (ord.customer_name ?? "").trim();
  const mobile = (ord.mobile ?? "").replace(/\D/g, "");
  const whatsapp = (ord.whatsapp || ord.mobile || "").replace(/\D/g, "");

  if (!customerName) {
    return NextResponse.json({ error: "Customer name is required" }, { status: 400 });
  }
  if (!/^[0-9]{8,15}$/.test(mobile)) {
    return NextResponse.json({ error: "Valid 8–15 digit mobile number is required" }, { status: 400 });
  }
  if (!ord.garments || ord.garments.length === 0) {
    return NextResponse.json({ error: "At least one garment is required" }, { status: 400 });
  }

  const admin = createAdminClient();

  // 1. Find existing customer by mobile or create new
  const { data: existingCust } = await admin
    .from("customers")
    .select("id, whatsapp_opt_in")
    .or(`mobile.eq.${mobile},mobile.eq.${mobile.slice(-10)}`)
    .limit(1)
    .maybeSingle();

  let customerId = existingCust?.id ?? null;
  const optIn = Boolean(body.whatsappOptIn);

  if (!customerId) {
    const { data: createdCust, error: custErr } = await admin
      .from("customers")
      .insert({
        name: customerName.slice(0, 120),
        mobile,
        whatsapp: whatsapp || mobile,
        preferred_language: ord.preferred_language || "Hinglish",
        whatsapp_opt_in: optIn,
        whatsapp_opt_in_at: optIn ? new Date().toISOString() : null,
        created_by: profile.id,
      })
      .select("id")
      .single();
    if (custErr || !createdCust) {
      return NextResponse.json({ error: custErr?.message ?? "Failed to create customer" }, { status: 500 });
    }
    customerId = createdCust.id;
  } else if (optIn && !existingCust?.whatsapp_opt_in) {
    await admin
      .from("customers")
      .update({
        whatsapp: whatsapp || mobile,
        whatsapp_opt_in: true,
        whatsapp_opt_in_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", customerId);
  }

  // 2. Pricing calculation (never treat spoken advance as paid unless Admin confirmed it)
  const totalAmount = Math.max(0, Number(ord.total_amount ?? 0) || 0);
  const discountAmount = Math.max(0, Number(ord.discount_amount ?? 0) || 0);
  const confirmedAdvance = body.confirmAdvancePaid ? Math.max(0, Number(ord.advance_paid ?? 0) || 0) : 0;
  const balanceDue = Math.max(0, totalAmount - discountAmount - confirmedAdvance);

  const firstGarment = ord.garments[0]?.garment_name?.trim() || "Tailoring Order";
  const orderTitle =
    ord.garments.length > 1 ? `${firstGarment} +${ord.garments.length - 1} more` : firstGarment;

  const validDate =
    ord.expected_delivery && /^\d{4}-\d{2}-\d{2}$/.test(ord.expected_delivery)
      ? ord.expected_delivery
      : null;

  const { data: createdOrder, error: orderErr } = await admin
    .from("orders")
    .insert({
      customer_id: customerId,
      title: orderTitle.slice(0, 160),
      description: ord.notes?.slice(0, 1000) || null,
      order_type: ord.order_type || "Custom Made",
      status: "Order Received",
      expected_delivery: validDate,
      urgency: ord.urgency || "Normal",
      total_amount: totalAmount,
      discount_amount: discountAmount,
      advance_paid: confirmedAdvance,
      balance_due: balanceDue,
      payment_mode: confirmedAdvance > 0 ? ord.payment_mode || "cash" : null,
      material_checklist: ord.material_checklist ?? {},
      voice_transcript: body.transcript ?? null,
      created_by: profile.id,
    })
    .select("id, order_number, tracking_id, expected_delivery")
    .single();

  if (orderErr || !createdOrder) {
    return NextResponse.json({ error: orderErr?.message ?? "Failed to create order" }, { status: 500 });
  }

  // 3. Insert garments
  const garmentRows = ord.garments.map((g) => ({
    order_id: createdOrder.id,
    garment_name: (g.garment_name || "Garment").trim().slice(0, 160),
    category: (g.category || "Custom").trim().slice(0, 80),
    colour: g.colour?.trim() || null,
    fabric_details: g.fabric_details?.trim().slice(0, 500) || null,
    measurements: g.measurements ?? {},
    design_instructions: g.design_instructions?.trim().slice(0, 1000) || null,
    quantity: Math.max(1, Math.min(100, Number(g.quantity) || 1)),
    item_price: Math.max(0, Number(g.item_price ?? 0) || 0),
    status: "Order Received",
  }));

  const { error: itemsErr } = await admin.from("order_items").insert(garmentRows);
  if (itemsErr) {
    return NextResponse.json({ error: itemsErr.message }, { status: 500 });
  }

  // 4. Mark draft as committed
  if (body.draftId) {
    await admin
      .from("voice_drafts")
      .update({ status: "committed", updated_at: new Date().toISOString() })
      .eq("id", body.draftId);
  }

  // 5. Audit log
  await admin.from("audit_logs").insert({
    actor_id: profile.id,
    action: "voice_order_booked",
    entity: "order",
    entity_id: createdOrder.id,
    details: {
      order_number: createdOrder.order_number,
      garment_count: garmentRows.length,
      total_amount: totalAmount,
      advance_paid: confirmedAdvance,
    },
  });

  // 6. Optional WhatsApp booking confirmation
  let whatsappResult: unknown = null;
  if (body.sendBookingWhatsApp !== false) {
    whatsappResult = await dispatchWhatsAppNotification({
      orderId: createdOrder.id,
      orderNumber: createdOrder.order_number,
      trackingId: createdOrder.tracking_id,
      stageLabel: "Order Received",
      customerId,
      customerName,
      customerPhone: whatsapp || mobile,
      whatsappOptIn: optIn || Boolean(existingCust?.whatsapp_opt_in),
      expectedDelivery: createdOrder.expected_delivery,
      garmentName: orderTitle,
      eventType: "booking_confirmation",
      actorId: profile.id,
      idempotencyKey: `booking:${createdOrder.id}`,
    });
  }

  return NextResponse.json({
    id: createdOrder.id,
    order_number: createdOrder.order_number,
    tracking_id: createdOrder.tracking_id,
    whatsapp: whatsappResult,
  });
}
