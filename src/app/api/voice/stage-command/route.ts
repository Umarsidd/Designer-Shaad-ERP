import { NextResponse } from "next/server";
import { getProfile } from "@/lib/auth";
import { parseVoiceStageCommand } from "@/lib/voice-extractor";
import { createAdminClient } from "@/lib/supabase/admin";
import { singleRel } from "@/lib/types";

export async function POST(request: Request) {
  const profile = await getProfile();
  if (!profile) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  let body: { transcript?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const transcript = (body.transcript ?? "").trim();
  if (!transcript) {
    return NextResponse.json({ error: "Transcript is required" }, { status: 400 });
  }

  const parsed = parseVoiceStageCommand(transcript);
  const admin = createAdminClient();

  let query = admin
    .from("orders")
    .select("id, order_number, title, status, customers(name), order_items(id, garment_name, category, status)")
    .order("created_at", { ascending: false })
    .limit(10);

  if (parsed.orderQuery) {
    query = query.ilike("order_number", `%${parsed.orderQuery}%`);
  }

  const { data: orders } = await query;

  const candidates = (orders ?? []).flatMap((order) =>
    (order.order_items ?? []).map((item) => {
      const matchesGarment =
        !parsed.garmentHint ||
        item.garment_name.toLowerCase().includes(parsed.garmentHint.toLowerCase()) ||
        item.category.toLowerCase().includes(parsed.garmentHint.toLowerCase());
      return {
        orderId: order.id,
        orderNumber: order.order_number,
        customerName: singleRel(order.customers)?.name ?? "",
        garmentId: item.id,
        garmentName: item.garment_name,
        currentStage: item.status,
        matchesGarment,
      };
    })
  );

  // Prioritize garment matches
  candidates.sort((a, b) => Number(b.matchesGarment) - Number(a.matchesGarment));

  return NextResponse.json({
    parsed,
    candidates: candidates.slice(0, 8),
  });
}
