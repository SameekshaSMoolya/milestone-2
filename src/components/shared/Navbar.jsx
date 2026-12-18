"use client";

import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import {
  Menu,
  CalendarDays,
  LogOut,
  LoaderCircle,
} from "lucide-react";

import { createClient } from "@/lib/supabase/client";

const pageTitles = {
  dashboard: "Dashboard",
  projects: "Projects",
  labour: "Labour Management",
  materials: "Material Management",
  expenses: "Expense Management",
  "ai-insights": "AI Insights",
};

export default function Navbar({ onMenuClick }) {
  const pathname = usePathname();

  const currentRoute = pathname.split("/")[1];

  const pageTitle =
    pageTitles[currentRoute] || "BuildTrack AI";

  const [today, setToday] = useState("");
  const [user, setUser] = useState(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState("");

  // Display current date
  useEffect(() => {
    function updateDate() {
      const formattedDate =
        new Date().toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: "Asia/Kolkata",
        });

      setToday(formattedDate);
    }

    const timer = window.setTimeout(updateDate, 0);

    const interval = window.setInterval(
      updateDate,
      60000
    );

    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
    };
  }, []);

  // Retrieve the logged-in user
  useEffect(() => {
    const supabase = createClient();

    let mounted = true;

    if (!supabase) {
      const timer = window.setTimeout(() => setError("Supabase is not configured. Add the public URL and publishable key to .env.local."), 0);
      return () => { mounted = false; window.clearTimeout(timer); };
    }

    async function loadUser() {
      const { data, error } =
        await supabase.auth.getUser();

      if (mounted) {
        if (error) {
          setError("Unable to load user information.");
          return;
        }

        setUser(data.user);
      }
    }

    loadUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (mounted) {
          setUser(session?.user || null);
        }
      }
    );

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Get the registered user's name
  const fullName =
    user?.user_metadata?.full_name ||
    user?.email?.split("@")[0] ||
    "User";

  // Generate profile initials
  const initials = fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0] || "")
    .join("")
    .toUpperCase();

  // Logout function
  async function handleLogout() {
    setLoggingOut(true);
    setError("");

    try {
      const supabase = createClient();

      if (!supabase) throw new Error("Supabase is not configured.");

      const { error } = await supabase.auth.signOut({
        scope: "local",
      });

      if (error) {
        throw error;
      }

      window.location.replace("/login");
    } catch (err) {
      setError(err.message || "Logout failed.");
      setLoggingOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">

      <div className="flex min-h-18 items-center justify-between gap-3 px-4 py-4 sm:px-6">

        {/* Left section */}
        <div className="flex min-w-0 items-center gap-3">

          <button
            type="button"
            onClick={onMenuClick}
            aria-label="Open navigation menu"
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          >
            <Menu size={24} />
          </button>

          <h2 className="truncate text-lg font-semibold text-slate-800 sm:text-xl">
            {pageTitle}
          </h2>

        </div>

        {/* Right section */}
        <div className="flex items-center gap-3 sm:gap-4">

          {/* Current date */}
          <div className="hidden items-center gap-2 text-sm text-slate-500 xl:flex">

            <CalendarDays size={17} />

            <span>
              {today || "Loading date..."}
            </span>

          </div>

          {/* User profile */}
          <div className="flex items-center gap-3 border-l border-slate-200 pl-3">

            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-semibold text-emerald-700">
              {initials || "U"}
            </div>

            <div className="hidden max-w-40 sm:block">

              <p className="truncate text-sm font-semibold text-slate-800">
                {fullName}
              </p>

              <p className="text-xs text-slate-500">
                Contractor
              </p>

            </div>

          </div>

          {/* Logout button */}
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            title="Logout"
            aria-label="Logout"
            className="flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
          >

            {loggingOut ? (
              <LoaderCircle
                size={18}
                className="animate-spin"
              />
            ) : (
              <LogOut size={18} />
            )}

            <span className="hidden md:inline">
              Logout
            </span>

          </button>

        </div>

      </div>

      {error && (
        <p
          role="alert"
          className="bg-red-50 px-4 py-2 text-sm text-red-700"
        >
          {error}
        </p>
      )}

    </header>
  );
}
