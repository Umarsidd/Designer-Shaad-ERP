import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Simple in-memory sliding-window rate limiter per IP to protect against order enumeration
const attempts = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const rec = attempts.get(ip);
  if (!rec || rec.resetAt < now) {
    attempts.set(ip, { count: 1, resetAt: now + 5 * 60 * 1000 });
    return true;
  }
  if (rec.count >= 15) return false;
  rec.count += 1;
  return true;
}

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!checkRateLimit(ip)) {
    return NextResponse.json(
      { error: "Too many verification attempts. Please wait a few minutes and try again." },
      { status: 429 }
    );
  }

  let body: { orderNumber?: string; mobile?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const orderNumber = (body.orderNumber ?? "").trim();
  const mobile = (body.mobile ?? "").replace(/\D/g, "");

  if (!orderNumber || mobile.length < 8) {
    return NextResponse.json(
      { error: "Please enter both your Order ID and registered mobile number." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("public_verify_and_track", {
    p_order_number: orderNumber,
    p_mobile: mobile,
  });

  if (error || !data) {
    return NextResponse.json(
      { error: "No matching order found for this Order ID and mobile number." },
      { status: 404 }
    );
  }

  return NextResponse.json({ trackingId: data.tracking_id });
}
