import { NextResponse } from "next/server";
import { getProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { randomUUID } from "crypto";

export async function POST(request: Request) {
  const profile = await getProfile();
  if (!profile) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const formData = await request.formData();
  const file = formData.get("file");
  const orderId = String(formData.get("orderId") ?? "").trim();
  const garmentId = String(formData.get("garmentId") ?? "").trim() || null;
  const stageLabel = String(formData.get("stageLabel") ?? "").trim() || null;
  const caption = String(formData.get("caption") ?? "").trim() || null;
  const isCustomerShareable = formData.get("isCustomerShareable") === "true";

  if (!(file instanceof File) || !orderId) {
    return NextResponse.json({ error: "Photo file and orderId are required" }, { status: 400 });
  }

  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const folder = garmentId ? `${orderId}/${garmentId}` : `${orderId}/order`;
  const storagePath = `${folder}/${randomUUID()}.${ext}`;

  const admin = createAdminClient();
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error: uploadErr } = await admin.storage
    .from("order-references")
    .upload(storagePath, buffer, { contentType: file.type || "image/jpeg", upsert: false });

  if (uploadErr) {
    return NextResponse.json({ error: uploadErr.message }, { status: 500 });
  }

  const { data: photoRow, error: dbErr } = await admin
    .from("garment_photos")
    .insert({
      order_id: orderId,
      order_item_id: garmentId,
      stage_label: stageLabel,
      storage_path: storagePath,
      caption,
      is_customer_shareable: isCustomerShareable,
      created_by: profile.id,
    })
    .select("id, storage_path, is_customer_shareable, caption, stage_label, created_at")
    .single();

  if (dbErr) {
    return NextResponse.json({ error: dbErr.message }, { status: 500 });
  }

  const { data: signed } = await admin.storage
    .from("order-references")
    .createSignedUrl(storagePath, 60 * 60);

  await admin.from("audit_logs").insert({
    actor_id: profile.id,
    action: "garment_photo_captured",
    entity: "garment_photo",
    entity_id: photoRow.id,
    details: { order_id: orderId, garment_id: garmentId, is_customer_shareable: isCustomerShareable },
  });

  return NextResponse.json({
    photo: { ...photoRow, signed_url: signed?.signedUrl ?? null },
  });
}
