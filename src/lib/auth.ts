import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

export async function getProfile(): Promise<Profile | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const activeProfile = await supabase.from("profiles").select("id,full_name,role,is_active").eq("id", user.id).maybeSingle();
  if (!activeProfile.error) return activeProfile.data?.is_active ? activeProfile.data as Profile : null;

  // Older projects may not have applied migration 003, which introduced is_active.
  // Fail closed for every other database error; only fall back for the missing column.
  const missingActiveColumn = activeProfile.error.message.toLowerCase().includes("is_active") &&
    (activeProfile.error.message.toLowerCase().includes("column") || activeProfile.error.code === "PGRST204");
  if (!missingActiveColumn) return null;
  const legacyProfile = await supabase.from("profiles").select("id,full_name,role").eq("id", user.id).maybeSingle();
  return legacyProfile.data ? { ...legacyProfile.data, is_active: true } as Profile : null;
}

export async function requireStaff() {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  return profile;
}

export async function requireAdmin() {
  const profile = await requireStaff();
  if (profile.role !== "admin") redirect("/dashboard");
  return profile;
}
