import Link from "next/link";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import {
  LayoutDashboard,
  Mic,
  ClipboardList,
  Workflow,
  MessageCircle,
  UsersRound,
  BookOpen,
  Receipt,
  BarChart3,
  Settings,
  LogOut,
  Scissors,
} from "lucide-react";
import { getProfile } from "@/lib/auth";
import { signOut } from "@/app/actions";

const links = [
  { href: "/dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { href: "/voice-booking", label: "Voice Booking", Icon: Mic, highlight: true },
  { href: "/orders", label: "Orders", Icon: ClipboardList },
  { href: "/production", label: "Production Board", Icon: Workflow },
  { href: "/communications", label: "WhatsApp Log", Icon: MessageCircle, admin: true },
  { href: "/customers", label: "Customers", Icon: UsersRound },
  { href: "/ledger", label: "Payment Ledger", Icon: BookOpen, admin: true },
  { href: "/billing", label: "Invoices", Icon: Receipt, admin: true },
  { href: "/reports", label: "Reports", Icon: BarChart3, admin: true },
  { href: "/settings", label: "Settings", Icon: Settings, admin: true },
];

export default async function StaffLayout({ children }: Readonly<{ children: ReactNode }>) {
  const profile = await getProfile();
  if (!profile) redirect("/login");

  const visibleLinks = links.filter((link) => !link.admin || profile.role === "admin");

  return (
    <div className="min-h-screen bg-ivory-100 pb-20 md:flex md:pb-0">
      <aside className="hidden shrink-0 flex-col border-r border-[#e8dfd2] bg-wine-900 px-5 py-6 text-white md:sticky md:top-0 md:flex md:h-screen md:w-64">
        <Link href="/dashboard" className="flex items-center gap-3 px-1">
          <span className="grid h-11 w-11 place-items-center rounded-2xl border border-champagne-500/40 bg-wine-800 text-champagne-200 shadow-gold">
            <Scissors size={20} />
          </span>
          <span>
            <b className="block font-serif text-base tracking-[.14em] text-white">DESIGNER SHAAD</b>
            <small className="text-[11px] text-champagne-200/80">Smart Tailoring Studio</small>
          </span>
        </Link>

        <nav className="mt-8 flex flex-col gap-1.5 overflow-y-auto">
          {visibleLinks.map(({ href, label, Icon, highlight }) => (
            <Link
              key={href}
              href={href}
              className={`flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition ${
                highlight
                  ? "bg-gradient-to-r from-champagne-500 to-champagne-600 text-white shadow-gold hover:brightness-105"
                  : "text-rose-100/85 hover:bg-wine-800 hover:text-white"
              }`}
            >
              <Icon size={18} />
              {label}
            </Link>
          ))}
        </nav>

        <div className="mt-auto border-t border-wine-800 pt-5">
          <div className="truncate px-2 text-sm font-semibold text-white">{profile.full_name}</div>
          <div className="px-2 pt-0.5 text-xs uppercase tracking-wider text-champagne-200/75">
            {profile.role}
          </div>
          <form action={signOut}>
            <button className="mt-4 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-rose-100/80 hover:bg-wine-800 hover:text-white">
              <LogOut size={16} /> Sign out
            </button>
          </form>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="flex items-center justify-between border-b border-[#e8dfd2] bg-white px-4 py-3 md:hidden">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-wine-800 text-champagne-200">
              <Scissors size={17} />
            </span>
            <span className="font-serif text-sm font-bold tracking-[.12em] text-wine-900">
              DESIGNER SHAAD
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-wine-50 px-2.5 py-1 text-[11px] font-semibold capitalize text-wine-800">
              {profile.role}
            </span>
            <form action={signOut}>
              <button aria-label="Sign out" className="rounded-lg p-2 text-stone-600">
                <LogOut size={18} />
              </button>
            </form>
          </div>
        </header>

        <main className="mx-auto max-w-7xl p-4 sm:p-8">{children}</main>
      </div>

      {/* Mobile-first bottom dock */}
      <nav className="mobile-dock fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around border-t border-[#e8dfd2] bg-white/95 px-2 py-2 backdrop-blur md:hidden">
        <Link href="/dashboard" className="flex flex-col items-center gap-0.5 text-[11px] font-medium text-stone-600">
          <LayoutDashboard size={19} />
          Home
        </Link>
        <Link href="/orders" className="flex flex-col items-center gap-0.5 text-[11px] font-medium text-stone-600">
          <ClipboardList size={19} />
          Orders
        </Link>
        <Link
          href="/voice-booking"
          className="-mt-5 flex h-14 w-14 flex-col items-center justify-center rounded-full bg-wine-700 text-white shadow-lg ring-4 ring-ivory-100"
          aria-label="New Order Speak"
        >
          <Mic size={24} />
        </Link>
        <Link href="/production" className="flex flex-col items-center gap-0.5 text-[11px] font-medium text-stone-600">
          <Workflow size={19} />
          Stages
        </Link>
        <Link href="/communications" className="flex flex-col items-center gap-0.5 text-[11px] font-medium text-stone-600">
          <MessageCircle size={19} />
          WhatsApp
        </Link>
      </nav>
    </div>
  );
}
