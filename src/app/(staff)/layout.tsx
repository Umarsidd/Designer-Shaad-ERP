import Link from "next/link";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { LayoutDashboard, UsersRound, ClipboardList, LogOut, Scissors, Receipt, Boxes, Workflow, BookOpen, BarChart3, Settings, MessageCircle } from "lucide-react";
import { getProfile } from "@/lib/auth";
import { signOut } from "@/app/actions";

const links = [
  { href: "/dashboard", label: "Overview", Icon: LayoutDashboard },
  { href: "/customers", label: "Customers", Icon: UsersRound },
  { href: "/orders", label: "Orders", Icon: ClipboardList },
  { href: "/production", label: "Production", Icon: Workflow },
  { href: "/billing", label: "Billing", Icon: Receipt, admin: true },
  { href: "/inventory", label: "Inventory", Icon: Boxes, admin: true },
  { href: "/ledger", label: "Customer ledger", Icon: BookOpen, admin: true },
  { href: "/reports", label: "Reports", Icon: BarChart3, admin: true },
  { href: "/billing/templates", label: "Invoice templates", Icon: Receipt, admin: true },
  { href: "/settings", label: "Settings", Icon: Settings, admin: true },
  { href: "/communications", label: "WhatsApp drafts", Icon: MessageCircle, admin: true },
  { href: "/employees", label: "Employees", Icon: UsersRound, admin: true }
];
export default async function StaffLayout({ children }: Readonly<{ children: ReactNode }>) {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  return <div className="min-h-screen md:flex"><aside className="flex shrink-0 flex-col border-b border-stone-200 bg-white px-4 py-4 md:sticky md:top-0 md:h-screen md:w-64 md:border-b-0 md:border-r md:px-5 md:py-6"><Link href="/dashboard" className="flex items-center gap-3 px-2"><span className="grid h-10 w-10 place-items-center rounded-xl bg-wine-700 text-white"><Scissors size={19}/></span><span><b className="block text-xs tracking-[.12em]">DESIGNER SHAAD</b><small className="text-[11px] text-stone-500">Studio workspace</small></span></Link><nav className="mt-5 flex gap-2 overflow-x-auto md:mt-10 md:flex-col">{links.filter((link)=>!link.admin||profile.role==="admin").map(({ href, label, Icon })=><Link key={href} href={href} className="flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-3 text-sm font-medium text-stone-600 hover:bg-wine-50 hover:text-wine-800"><Icon size={18}/>{label}</Link>)}</nav><div className="mt-auto hidden border-t border-stone-100 pt-5 md:block"><div className="truncate px-2 text-sm font-semibold">{profile.full_name}</div><div className="px-2 pt-1 text-xs capitalize text-stone-500">{profile.role}</div><form action={signOut}><button className="mt-4 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-stone-500 hover:bg-stone-50"><LogOut size={16}/> Sign out</button></form></div></aside><div className="min-w-0 flex-1"><header className="flex items-center justify-between border-b border-stone-200 bg-white px-5 py-3 md:hidden"><span className="text-sm font-semibold">{profile.full_name} · {profile.role}</span><form action={signOut}><button aria-label="Sign out" className="rounded-lg p-2 text-stone-600"><LogOut size={18}/></button></form></header><main className="mx-auto max-w-7xl p-5 sm:p-8">{children}</main></div></div>;
}
