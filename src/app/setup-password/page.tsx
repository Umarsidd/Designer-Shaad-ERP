import Link from "next/link";
import { redirect } from "next/navigation";
import { Scissors } from "lucide-react";
import { SetupPasswordForm } from "@/components/setup-password-form";
import { createClient } from "@/lib/supabase/server";

export default async function SetupPasswordPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?error=Open%20the%20staff%20invitation%20link%20first");
  return <main className="grid min-h-screen place-items-center px-5"><section className="panel w-full max-w-md p-7 sm:p-9"><Link href="/" className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-wine-700 text-white"><Scissors size={18}/></span><b className="text-xs tracking-[.12em]">DESIGNER SHAAD</b></Link><p className="mt-8 text-xs font-bold uppercase tracking-[.16em] text-wine-700">MANAGER ACCOUNT</p><h1 className="mt-2 text-2xl font-semibold">Set your password</h1><p className="mt-2 text-sm leading-6 text-stone-500">Choose a strong password to finish setting up your studio account.</p><SetupPasswordForm/></section></main>;
}
