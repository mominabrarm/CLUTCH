"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CalendarDays,
  CalendarPlus,
  CarFront,
  ClipboardCheck,
  FileText,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  MessageSquare,
  Settings,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  getAuthMe,
  getPublicSchoolProfile,
  logout,
  type AuthSession,
  type Role,
} from "@/lib/api-client";
import { LiveEventsProvider, useLiveEventStatus } from "@/lib/use-live-events";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

function LiveIndicator({ tone }: { tone: "dark" | "light" }) {
  const status = useLiveEventStatus();
  const isLive = status === "live";
  const label = isLive ? "Live" : "Reconnecting…";
  const containerClass =
    tone === "dark"
      ? "border-slate-700 bg-slate-900 text-slate-200"
      : "border-slate-200 bg-white text-slate-700";

  return (
    <span
      aria-live="polite"
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${containerClass}`}
      role="status"
    >
      <span
        aria-hidden="true"
        className={`size-2 rounded-full ${isLive ? "bg-emerald-500" : "animate-pulse bg-amber-500"}`}
      />
      <span>{label}</span>
    </span>
  );
}

const menuByRole: Record<
  Role,
  Array<{ href: string; label: string; icon: typeof LayoutDashboard }>
> = {
  OWNER: [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/learners", label: "Learners", icon: Users },
    { href: "/enquiries", label: "Enquiries", icon: ClipboardCheck },
    { href: "/booking", label: "Booking", icon: CalendarPlus },
    { href: "/lessons", label: "Lessons", icon: CalendarDays },
    { href: "/reminders", label: "Reminders", icon: MessageSquare },
    { href: "/vehicles", label: "Vehicles", icon: CarFront },
    { href: "/instructors", label: "Instructors", icon: GraduationCap },
    { href: "/instructor-pay", label: "Instructor pay", icon: Wallet },
    { href: "/courses", label: "Courses", icon: Library },
    { href: "/invoices", label: "Invoices", icon: FileText },
    { href: "/users", label: "Users", icon: UserPlus },
    { href: "/settings", label: "Settings", icon: Settings },
  ],
  STAFF: [
    { href: "/learners", label: "Learners", icon: Users },
    { href: "/enquiries", label: "Enquiries", icon: ClipboardCheck },
    { href: "/booking", label: "Booking", icon: CalendarPlus },
    { href: "/lessons", label: "Lessons", icon: CalendarDays },
    { href: "/reminders", label: "Reminders", icon: MessageSquare },
    { href: "/vehicles", label: "Vehicles", icon: CarFront },
    { href: "/instructors", label: "Instructors", icon: GraduationCap },
    { href: "/invoices", label: "Invoices", icon: FileText },
  ],
  INSTRUCTOR: [
    { href: "/today", label: "Today", icon: ClipboardCheck },
    { href: "/vehicles", label: "Vehicles", icon: CarFront },
  ],
  LEARNER: [
    { href: "/my-lessons", label: "My lessons", icon: CalendarDays },
    { href: "/booking", label: "Book lesson", icon: CalendarPlus },
    { href: "/practice-test", label: "Practice", icon: ClipboardCheck },
    { href: "/my-invoices", label: "Bills", icon: FileText },
  ],
};

function getLandingRoute(role: Role): string {
  if (role === "OWNER") return "/dashboard";
  if (role === "STAFF") return "/learners";
  if (role === "INSTRUCTOR") return "/today";
  return "/my-lessons";
}

function isRouteActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function AppLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [session, setSession] = useState<AuthSession | null>(null);
  const [schoolName, setSchoolName] = useState("FirstGear Driving School");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function loadSession() {
      const result = await getAuthMe();
      if (!isMounted) return;
      if ("error" in result) {
        setError(result.error.error.message);
        router.replace("/login");
      } else if (result.data.mustChangePassword) {
        router.replace("/change-password");
        return;
      } else {
        setSession(result.data);
      }
      setIsLoading(false);
    }

    loadSession();
    return () => {
      isMounted = false;
    };
  }, [router]);

  useEffect(() => {
    let isMounted = true;

    async function loadSchool() {
      const schoolResult = await getPublicSchoolProfile();
      if (isMounted && "data" in schoolResult) {
        setSchoolName(schoolResult.data.name);
      }
    }

    loadSchool();
    return () => {
      isMounted = false;
    };
  }, [pathname]);

  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [pathname]);

  async function handleSignOut() {
    const result = await logout();
    if ("error" in result) {
      setError(result.error.error.message);
      return;
    }
    router.replace("/login");
  }

  if (isLoading || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        {error ? (
          <p className="text-sm text-red-700">{error}</p>
        ) : (
          <Spinner label="Loading workspace" />
        )}
      </div>
    );
  }

  const menuItems = menuByRole[session.role];
  const hasBottomTabBar = session.role === "INSTRUCTOR" || session.role === "LEARNER";

  return (
    <LiveEventsProvider key={session.id}>
      <div className="min-h-screen bg-slate-50">
        <aside className="fixed inset-y-0 left-0 hidden w-60 bg-slate-950 text-white md:flex md:flex-col">
          <div className="border-b border-slate-800 px-5 py-4">
            <Link
              className="block truncate text-base font-semibold tracking-tight text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              href={getLandingRoute(session.role)}
            >
              {schoolName}
            </Link>
            <p className="mt-0.5 truncate text-xs text-slate-400">Powered by Clutch</p>
          </div>
          <nav aria-label="Primary navigation" className="flex-1 space-y-0.5 overflow-y-auto py-3">
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isActive = isRouteActive(pathname, item.href);
              return (
                <Link
                  aria-current={isActive ? "page" : undefined}
                  className={`flex h-11 items-center gap-3 border-l-[3px] px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 ${
                    isActive
                      ? "border-indigo-500 bg-slate-900 text-white"
                      : "border-transparent text-slate-300 hover:bg-slate-900/70 hover:text-white"
                  }`}
                  href={item.href}
                  key={item.href}
                >
                  <Icon aria-hidden="true" className="size-4 shrink-0" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="border-t border-slate-800 p-3">
            <div className="mb-2 px-2">
              <p className="truncate text-sm font-medium text-white">{session.name}</p>
              <p className="mt-0.5 text-xs text-slate-400">{session.role}</p>
            </div>
            <Link
              className="flex h-10 items-center gap-2.5 rounded-md px-2 text-xs font-medium text-slate-300 hover:bg-slate-900 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              href="/change-password"
            >
              <KeyRound aria-hidden="true" className="size-4" />
              Change password
            </Link>
            <button
              className="flex h-10 w-full items-center gap-2.5 rounded-md px-2 text-left text-xs font-medium text-slate-300 hover:bg-slate-900 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              onClick={handleSignOut}
              type="button"
            >
              <LogOut aria-hidden="true" className="size-4" />
              Sign out
            </button>
          </div>
        </aside>

        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-2 border-b border-slate-800 bg-slate-950 px-4 text-white md:hidden">
          <Link
            className="min-w-0 truncate text-sm font-semibold text-white"
            href={getLandingRoute(session.role)}
          >
            {schoolName}
          </Link>
          <div className="flex items-center gap-2">
            <LiveIndicator tone="dark" />
            <span className="max-w-24 truncate text-xs text-slate-300">{session.name}</span>
            {hasBottomTabBar ? (
              <button
                aria-label="Sign out"
                className="flex size-10 items-center justify-center rounded-md text-slate-300 hover:bg-slate-900 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                onClick={handleSignOut}
                type="button"
              >
                <LogOut aria-hidden="true" className="size-4" />
              </button>
            ) : (
              <button
                aria-expanded={isMobileMenuOpen}
                aria-label="Toggle navigation menu"
                className="flex size-10 items-center justify-center rounded-md text-slate-200 hover:bg-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                onClick={() => setIsMobileMenuOpen((open) => !open)}
                type="button"
              >
                {isMobileMenuOpen ? (
                  <X aria-hidden="true" className="size-5" />
                ) : (
                  <Menu aria-hidden="true" className="size-5" />
                )}
              </button>
            )}
          </div>
        </header>

        {!hasBottomTabBar && isMobileMenuOpen ? (
          <div className="border-b border-slate-800 bg-slate-950 px-3 py-3 text-white md:hidden">
            <nav aria-label="Mobile menu" className="space-y-1">
              {menuItems.map((item) => {
                const Icon = item.icon;
                const isActive = isRouteActive(pathname, item.href);
                return (
                  <Link
                    aria-current={isActive ? "page" : undefined}
                    className={`flex h-11 items-center gap-3 border-l-[3px] px-3 text-sm font-medium ${
                      isActive
                        ? "border-indigo-500 bg-slate-900 text-white"
                        : "border-transparent text-slate-300 hover:bg-slate-900 hover:text-white"
                    }`}
                    href={item.href}
                    key={item.href}
                  >
                    <Icon aria-hidden="true" className="size-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-800 pt-3">
              <Link
                className="flex h-10 items-center gap-2 rounded-md px-3 text-xs font-medium text-slate-300 hover:bg-slate-900"
                href="/change-password"
              >
                <KeyRound aria-hidden="true" className="size-4" />
                Change password
              </Link>
              <Button onClick={handleSignOut} size="small" variant="secondary">
                Sign out
              </Button>
            </div>
          </div>
        ) : null}

        <div className="sticky top-0 z-20 hidden h-12 items-center justify-between border-b border-slate-200 bg-white/95 px-6 backdrop-blur md:ml-60 md:flex lg:px-8">
          <span className="text-xs font-medium text-slate-500">{schoolName}</span>
          <LiveIndicator tone="light" />
        </div>

        <main className={`${hasBottomTabBar ? "pb-20 md:pb-0" : "pb-6"} md:ml-60`}>{children}</main>

        {hasBottomTabBar ? (
          <nav
            aria-label="Bottom navigation"
            className="fixed inset-x-0 bottom-0 z-30 grid h-16 border-t border-slate-800 bg-slate-950 text-white md:hidden"
            style={{ gridTemplateColumns: `repeat(${menuItems.length}, minmax(0, 1fr))` }}
          >
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isActive = isRouteActive(pathname, item.href);
              return (
                <Link
                  aria-current={isActive ? "page" : undefined}
                  className={`flex min-h-16 flex-col items-center justify-center gap-1 border-t-2 text-xs font-medium ${
                    isActive
                      ? "border-indigo-500 bg-slate-900 text-white"
                      : "border-transparent text-slate-300"
                  }`}
                  href={item.href}
                  key={item.href}
                >
                  <Icon aria-hidden="true" className="size-5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        ) : null}
      </div>
    </LiveEventsProvider>
  );
}
