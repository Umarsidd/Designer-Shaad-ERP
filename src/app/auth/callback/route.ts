import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const url = request.nextUrl.clone();
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next");
  if (!code) return NextResponse.redirect(new URL("/login?error=Invitation%20link%20is%20missing%20or%20expired", request.url));
  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(new URL("/login?error=Invitation%20link%20is%20invalid%20or%20expired", request.url));
  return NextResponse.redirect(new URL(next === "/setup-password" ? next : "/dashboard", request.url));
}
