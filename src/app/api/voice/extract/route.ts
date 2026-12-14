import { NextResponse } from "next/server";
import { getProfile } from "@/lib/auth";
import { extractOrderWithAI } from "@/lib/voice-extractor";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const profile = await getProfile();
  if (!profile) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  let body: { transcript?: string; language?: string; draftId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const transcript = (body.transcript ?? "").trim();
  if (!transcript || transcript.length < 3) {
    return NextResponse.json({ error: "Please speak or enter booking details first." }, { status: 400 });
  }

  const extracted = await extractOrderWithAI(transcript);
  const supabase = await createClient();

  let draftId = body.draftId ?? null;
  if (draftId) {
    await supabase
      .from("voice_drafts")
      .update({
        transcript,
        language: body.language ?? "hi-IN",
        extracted_json: extracted,
        updated_at: new Date().toISOString(),
      })
      .eq("id", draftId)
      .eq("created_by", profile.id);
  } else {
    const { data: inserted } = await supabase
      .from("voice_drafts")
      .insert({
        created_by: profile.id,
        transcript,
        language: body.language ?? "hi-IN",
        extracted_json: extracted,
      })
      .select("id")
      .single();
    draftId = inserted?.id ?? null;
  }

  return NextResponse.json({ extracted, draftId });
}
