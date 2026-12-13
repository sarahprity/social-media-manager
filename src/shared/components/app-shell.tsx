"use client";

import Link from "next/link";
import {
  useState,
  type ComponentType,
  type ReactNode,
  type SVGProps,
} from "react";
import { cn } from "@/src/shared/utils";
import {
  AccountsIcon,
  AnalyticsIcon,
  BellIcon,
  CloseIcon,
  DashboardIcon,
  MediaIcon,
  MenuIcon,
  PostsIcon,
  PublishingIcon,
  SchedulerIcon,
  SearchIcon,
  SparklesIcon,
} from "./icons";

type NavItem = {
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  active?: boolean;
};

const navItems: NavItem[] = [
  { label: "Dashboard", icon: DashboardIcon, active: true },
  { label: "Posts", icon: PostsIcon },
  { label: "Media", icon: MediaIcon },
  { label: "Social accounts", icon: AccountsIcon },
  { label: "Publishing", icon: PublishingIcon },
  { label: "Scheduler", icon: SchedulerIcon },
  { label: "Analytics", icon: AnalyticsIcon },
];

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-3">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm">
        <SparklesIcon className="h-5 w-5" />
      </span>
      <span className="flex flex-col leading-tight">
        <span className="text-sm font-semibold text-slate-900">Social Studio</span>
        <span className="text-xs text-slate-500">Demo workspace</span>
      </span>
    </Link>
  );
}

function Nav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex flex-1 flex-col gap-1 px-3" aria-label="Primary">
      {navItems.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.label}
            type="button"
            onClick={onNavigate}
            aria-current={item.active ? "page" : undefined}
            className={cn(
              "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors",
              item.active
                ? "bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-100"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
            )}
          >
            <Icon
              className={cn(
                "h-5 w-5",
                item.active
                  ? "text-indigo-600"
                  : "text-slate-400 group-hover:text-slate-600",
              )}
            />
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}

function WorkspaceFooter() {
  return (
    <div className="mx-3 mb-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-xs font-semibold text-white">
          DM
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-slate-900">Demo Manager</p>
          <p className="truncate text-xs text-slate-500">Pro workspace</p>
        </div>
      </div>
    </div>
  );
}

function SidebarBody() {
  return (
    <>
      <div className="flex h-16 items-center px-5">
        <Brand />
      </div>
      <Nav />
      <WorkspaceFooter />
    </>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const closeMobile = () => setMobileOpen(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex">
        <SidebarBody />
      </aside>

      <div
        className={cn(
          "fixed inset-0 z-50 lg:hidden",
          mobileOpen ? "pointer-events-auto" : "pointer-events-none",
        )}
      >
        <button
          type="button"
          aria-label="Close navigation"
          onClick={closeMobile}
          className={cn(
            "absolute inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity",
            mobileOpen ? "opacity-100" : "opacity-0",
          )}
        />
        <aside
          aria-label="Navigation"
          className={cn(
            "absolute inset-y-0 left-0 flex w-72 max-w-[80%] flex-col border-r border-slate-200 bg-white shadow-xl transition-transform duration-200",
            mobileOpen ? "translate-x-0" : "-translate-x-full",
          )}
        >
          <div className="flex h-16 items-center justify-between px-4">
            <Brand />
            <button
              type="button"
              onClick={closeMobile}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              aria-label="Close navigation"
            >
              <CloseIcon className="h-5 w-5" />
            </button>
          </div>
          <Nav onNavigate={closeMobile} />
          <WorkspaceFooter />
        </aside>
      </div>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/80 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            aria-label="Open navigation"
          >
            <MenuIcon className="h-5 w-5" />
          </button>

          <div className="hidden items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-400 sm:flex">
            <SearchIcon className="h-4 w-4" />
            <span>Search posts, accounts...</span>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              aria-label="Notifications"
            >
              <BellIcon className="h-5 w-5" />
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-indigo-500 ring-2 ring-white" />
            </button>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-xs font-semibold text-white">
              DM
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
