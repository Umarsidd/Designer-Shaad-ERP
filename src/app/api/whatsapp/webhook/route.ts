import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Official Meta WhatsApp Cloud API Webhook verification
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  const expectedToken = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;
  if (mode === "subscribe" && expectedToken && token === expectedToken) {
    return new Response(challenge ?? "", { status: 200 });
  }
  return NextResponse.json({ error: "Verification failed" }, { status: 403 });
}

// Official Meta WhatsApp delivery status webhook
export async function POST(request: Request) {
  let payload: {
    entry?: {
      changes?: {
        value?: {
          statuses?: { id: string; status: string; errors?: { message?: string }[] }[];
        };
      }[];
    }[];
  };

  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const admin = createAdminClient();
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const st of change.value?.statuses ?? []) {
        const mapped =
          st.status === "sent" || st.status === "delivered" || st.status === "read" || st.status === "failed"
            ? st.status
            : null;
        if (mapped && st.id) {
          await admin
            .from("whatsapp_notifications")
            .update({
              status: mapped,
              error_message: st.errors?.[0]?.message ?? null,
              updated_at: new Date().toISOString(),
            })
            .eq("provider_message_id", st.id);
        }
      }
    }
  }

  return NextResponse.json({ received: true });
}
