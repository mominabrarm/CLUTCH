"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, KeyRound, LogOut, Menu, UserRoundCheck, X } from "lucide-react";
import {
  getAuthMe,
  getPublicSchoolProfile,
  logout,
  type AuthSession,
  type Role,
} from "@/lib/api-client";
import { getLandingRoute } from "@/lib/auth/redirect";
import { LiveEventsProvider, useLiveEventStatus } from "@/lib/use-live-events";
import { SkeletonCard, SkeletonTable } from "@/components/ui/skeleton";

type NavLinkItem = {
  href: string;
  label: string;
};

type NavGroup = {
  id: string;
  label: string;
  href?: string;
  children?: NavLinkItem[];
};

const navGroupsByRole: Record<Role, NavGroup[]> = {
  OWNER: [
    { id: "dashboard", label: "Dashboard", href: "/dashboard" },
    {
      id: "operations",
      label: "Operations",
      children: [
        { href: "/enquiries", label: "Enquiries" },
        { href: "/booking", label: "Booking" },
        { href: "/lessons", label: "Lessons" },
        { href: "/reminders", label: "Reminders" },
      ],
    },
    {
      id: "people",
      label: "People",
      children: [
        { href: "/learners", label: "Learners" },
        { href: "/instructors", label: "Instructors" },
        { href: "/instructor-pay", label: "Instructor pay" },
        { href: "/users", label: "Users" },
      ],
    },
    {
      id: "fleet",
      label: "Fleet & Courses",
      children: [
        { href: "/vehicles", label: "Vehicles" },
        { href: "/courses", label: "Courses" },
      ],
    },
    { id: "invoices", label: "Invoices", href: "/invoices" },
    { id: "settings", label: "Settings", href: "/settings" },
  ],
  STAFF: [
    { id: "learners", label: "Learners", href: "/learners" },
    {
      id: "operations",
      label: "Operations",
      children: [
        { href: "/enquiries", label: "Enquiries" },
        { href: "/booking", label: "Booking" },
        { href: "/lessons", label: "Lessons" },
        { href: "/reminders", label: "Reminders" },
      ],
    },
    { id: "instructors", label: "Instructors", href: "/instructors" },
    { id: "vehicles", label: "Vehicles", href: "/vehicles" },
    { id: "invoices", label: "Invoices", href: "/invoices" },
  ],
  INSTRUCTOR: [
    { id: "today", label: "Today", href: "/today" },
    { id: "vehicles", label: "Vehicles", href: "/vehicles" },
  ],
  LEARNER: [
    { id: "my-lessons", label: "My lessons", href: "/my-lessons" },
    { id: "booking", label: "Book lesson", href: "/booking" },
    { id: "practice-test", label: "Practice", href: "/practice-test" },
    { id: "my-invoices", label: "Bills", href: "/my-invoices" },
  ],
};

const roleDisplayLabels: Record<Role, string> = {
  OWNER: "Owner",
  STAFF: "Staff",
  INSTRUCTOR: "Instructor",
  LEARNER: "Learner",
};

function isRouteActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function isGroupActive(pathname: string, group: NavGroup): boolean {
  if (group.href) return isRouteActive(pathname, group.href);
  return Boolean(group.children?.some((child) => isRouteActive(pathname, child.href)));
}

function SplitWordmark() {
  return (
    <span className="inline-flex items-baseline font-sans text-2xl font-extrabold tracking-tight">
      <span className="text-[#111111]">CLU</span>
      <span className="text-[#E45732]">TCH</span>
    </span>
  );
}

function LiveIndicator() {
  const status = useLiveEventStatus();
  const isLive = status === "live";

  return (
    <span
      aria-live="polite"
      className={`hidden items-center gap-2 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm font-semibold sm:inline-flex ${
        isLive
          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
          : "border-amber-200 bg-amber-50 text-amber-900"
      }`}
      role="status"
      title={isLive ? "Live updates connected" : "Reconnecting to live updates"}
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 rounded-full ${
          isLive ? "bg-emerald-500" : "animate-pulse bg-amber-500"
        }`}
      />
      <span>{isLive ? "Live" : "Reconnecting…"}</span>
    </span>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [session, setSession] = useState<AuthSession | null>(null);
  const [schoolName, setSchoolName] = useState("FirstGear Driving School");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [openGroupId, setOpenGroupId] = useState<string | null>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const pillNavRef = useRef<HTMLElement>(null);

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
  }, []);

  useEffect(() => {
    setIsMobileMenuOpen(false);
    setIsUserMenuOpen(false);
    setOpenGroupId(null);
  }, [pathname]);

  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setIsUserMenuOpen(false);
      }
      if (pillNavRef.current && !pillNavRef.current.contains(target)) {
        setOpenGroupId(null);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsUserMenuOpen(false);
        setOpenGroupId(null);
        setIsMobileMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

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
      <div className="min-h-screen text-[#111111]">
        <header className="sticky top-0 z-30 border-b border-[#E5E7EB] bg-white/92 backdrop-blur-md">
          <div className="mx-auto flex h-20 max-w-[1440px] items-center justify-between gap-4 px-6 lg:px-8">
            <div className="flex items-center gap-3.5">
              <SplitWordmark />
              <span aria-hidden="true" className="hidden h-6 w-px bg-[#E5E7EB] sm:block" />
              <span className="hidden text-base font-medium text-[#4B5563] sm:inline">
                {schoolName}
              </span>
            </div>
            <div className="editorial-shimmer h-9 w-40 rounded-full" />
          </div>
        </header>
        <main className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6">
          {error ? (
            <p className="rounded-2xl border border-[#F6CFC3] bg-[#FDF2EE] p-4 text-sm text-[#CC4927]">
              {error}
            </p>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <SkeletonCard />
                <SkeletonCard />
                <SkeletonCard />
                <SkeletonCard />
              </div>
              <SkeletonTable columns={5} hasHeaderBar rows={5} />
            </>
          )}
        </main>
      </div>
    );
  }

  const navGroups = navGroupsByRole[session.role];

  return (
    <LiveEventsProvider key={session.id}>
      <div className="min-h-screen text-[#111111]">
        <header className="sticky top-0 z-30 border-b border-[#E5E7EB] bg-white/92 backdrop-blur-md">
          <div className="mx-auto flex h-20 max-w-[1440px] items-center justify-between gap-4 px-6 lg:px-8">
            <Link
              className="flex shrink-0 items-center gap-3.5 rounded-lg py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732]"
              href={getLandingRoute(session.role)}
            >
              <SplitWordmark />
              <span
                aria-hidden="true"
                className="hidden h-6 w-px bg-[#E5E7EB] min-[1400px]:block"
              />
              <span className="hidden max-w-52 truncate text-base font-medium text-[#4B5563] min-[1400px]:inline">
                {schoolName}
              </span>
            </Link>

            <nav
              aria-label="Primary navigation"
              className="hidden items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[#F8F9FB] p-1.5 lg:flex"
              ref={pillNavRef}
            >
              {navGroups.map((group) => {
                const active = isGroupActive(pathname, group);
                if (group.href) {
                  return (
                    <Link
                      aria-current={active ? "page" : undefined}
                      className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full px-5 py-2.5 text-[15px] font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732] ${
                        active
                          ? "bg-[#111111] text-white shadow-sm"
                          : "text-[#374151] hover:bg-white hover:text-[#111111]"
                      }`}
                      href={group.href}
                      key={group.id}
                    >
                      {active ? (
                        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#E45732]" />
                      ) : null}
                      <span>{group.label}</span>
                    </Link>
                  );
                }

                const isOpen = openGroupId === group.id;
                return (
                  <div className="relative" key={group.id}>
                    <button
                      aria-expanded={isOpen}
                      aria-haspopup="menu"
                      className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full px-5 py-2.5 text-[15px] font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732] ${
                        active
                          ? "bg-[#111111] text-white shadow-sm"
                          : "text-[#374151] hover:bg-white hover:text-[#111111]"
                      }`}
                      onClick={() =>
                        setOpenGroupId((current) => (current === group.id ? null : group.id))
                      }
                      type="button"
                    >
                      {active ? (
                        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#E45732]" />
                      ) : null}
                      <span>{group.label}</span>
                      <ChevronDown
                        aria-hidden="true"
                        className={`h-4 w-4 transition-transform duration-150 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {isOpen ? (
                      <div
                        className="absolute left-0 top-full z-50 mt-2 w-56 rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-1.5 shadow-lg"
                        role="menu"
                      >
                        {group.children?.map((child) => {
                          const childActive = isRouteActive(pathname, child.href);
                          return (
                            <Link
                              aria-current={childActive ? "page" : undefined}
                              className={`flex h-10 items-center justify-between rounded-xl px-3.5 text-[15px] font-semibold transition-colors duration-150 ${
                                childActive
                                  ? "bg-[#111111] text-white"
                                  : "text-[#111827] hover:bg-[#F8F9FB]"
                              }`}
                              href={child.href}
                              key={child.href}
                              role="menuitem"
                            >
                              <span>{child.label}</span>
                              {childActive ? (
                                <span
                                  aria-hidden="true"
                                  className="h-2 w-2 rounded-full bg-[#E45732]"
                                />
                              ) : null}
                            </Link>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </nav>

            <div className="flex shrink-0 items-center gap-2.5">
              <LiveIndicator />
              <span className="hidden whitespace-nowrap rounded-full border border-[#E5E7EB] bg-[#F8F9FB] px-4 py-1.5 text-[13px] font-semibold text-[#374151] sm:inline-flex">
                {roleDisplayLabels[session.role]}
              </span>

              <div className="relative" ref={userMenuRef}>
                <button
                  aria-expanded={isUserMenuOpen}
                  aria-haspopup="menu"
                  className="flex items-center gap-2 whitespace-nowrap rounded-full border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2 text-[15px] font-semibold text-[#111827] transition-colors duration-150 hover:border-[#D1D5DB] hover:bg-[#F8F9FB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732]"
                  onClick={() => setIsUserMenuOpen((open) => !open)}
                  type="button"
                >
                  <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#E45732]" />
                  <span className="max-w-36 truncate">{session.name}</span>
                  <ChevronDown aria-hidden="true" className="h-4 w-4 text-[#4B5563]" />
                </button>

                {isUserMenuOpen ? (
                  <div
                    className="absolute right-0 mt-2 w-52 rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-1.5 text-[#111827] shadow-lg"
                    role="menu"
                  >
                    <div className="border-b border-[#E5E7EB] px-3 py-2 sm:hidden">
                      <p className="text-xs font-semibold text-[#374151]">
                        {roleDisplayLabels[session.role]}
                      </p>
                    </div>
                    <Link
                      className="flex h-9 items-center gap-2 rounded-xl px-3 text-[13px] font-semibold text-[#111111] transition-colors duration-150 hover:bg-[#F8F9FB] focus-visible:bg-[#F8F9FB] focus-visible:outline-none"
                      href="/change-password"
                      role="menuitem"
                    >
                      <KeyRound aria-hidden="true" className="size-4 text-[#4B5563]" />
                      Change password
                    </Link>
                    <button
                      className="flex h-9 w-full items-center gap-2 rounded-xl px-3 text-left text-[13px] font-semibold text-[#111111] transition-colors duration-150 hover:bg-[#F8F9FB] focus-visible:bg-[#F8F9FB] focus-visible:outline-none"
                      onClick={handleSignOut}
                      role="menuitem"
                      type="button"
                    >
                      <UserRoundCheck aria-hidden="true" className="size-4 text-[#4B5563]" />
                      Switch account
                    </button>
                    <button
                      className="flex h-9 w-full items-center gap-2 rounded-xl px-3 text-left text-[13px] font-semibold text-[#CC4927] transition-colors duration-150 hover:bg-[#FDF2EE] focus-visible:bg-[#FDF2EE] focus-visible:outline-none"
                      onClick={handleSignOut}
                      role="menuitem"
                      type="button"
                    >
                      <LogOut aria-hidden="true" className="size-4 text-[#E45732]" />
                      Sign out
                    </button>
                  </div>
                ) : null}
              </div>

              <button
                aria-expanded={isMobileMenuOpen}
                aria-label="Toggle navigation menu"
                className="flex size-10 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] text-[#111111] transition-colors duration-150 hover:bg-[#F8F9FB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E45732] lg:hidden"
                onClick={() => setIsMobileMenuOpen((open) => !open)}
                type="button"
              >
                {isMobileMenuOpen ? (
                  <X aria-hidden="true" className="size-5" />
                ) : (
                  <Menu aria-hidden="true" className="size-5" />
                )}
              </button>
            </div>
          </div>

          {isMobileMenuOpen ? (
            <nav
              aria-label="Mobile navigation"
              className="border-t border-[#E5E7EB] bg-[#FFFFFF] px-4 py-3 lg:hidden"
            >
              <div className="mx-auto max-w-[1440px] space-y-3">
                {navGroups.map((group) =>
                  group.href ? (
                    <Link
                      aria-current={isRouteActive(pathname, group.href) ? "page" : undefined}
                      className={`flex h-10 items-center justify-between rounded-xl border px-3.5 text-sm font-semibold ${
                        isRouteActive(pathname, group.href)
                          ? "border-[#111111] bg-[#111111] text-white"
                          : "border-[#E5E7EB] bg-[#F8F9FB] text-[#111111]"
                      }`}
                      href={group.href}
                      key={group.id}
                    >
                      <span>{group.label}</span>
                      {isRouteActive(pathname, group.href) ? (
                        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#E45732]" />
                      ) : null}
                    </Link>
                  ) : (
                    <div className="space-y-1.5" key={group.id}>
                      <p className="px-1 text-xs font-semibold uppercase tracking-wider text-[#4B5563]">
                        {group.label}
                      </p>
                      <div className="grid grid-cols-2 gap-1.5">
                        {group.children?.map((child) => {
                          const active = isRouteActive(pathname, child.href);
                          return (
                            <Link
                              aria-current={active ? "page" : undefined}
                              className={`flex h-10 items-center justify-between rounded-xl border px-3 text-sm font-medium ${
                                active
                                  ? "border-[#111111] bg-[#111111] text-white"
                                  : "border-[#E5E7EB] bg-[#F8F9FB] text-[#111111]"
                              }`}
                              href={child.href}
                              key={child.href}
                            >
                              <span>{child.label}</span>
                              {active ? (
                                <span
                                  aria-hidden="true"
                                  className="h-2 w-2 rounded-full bg-[#E45732]"
                                />
                              ) : null}
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  )
                )}
              </div>
            </nav>
          ) : null}
        </header>

        <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
          <div className="clutch-fade-up" key={pathname}>
            {children}
          </div>
        </main>
      </div>
    </LiveEventsProvider>
  );
}
