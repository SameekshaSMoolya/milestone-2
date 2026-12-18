"use client";

import { useState } from "react";
import Link from "next/link";

import {
  Eye,
  EyeOff,
  LogIn,
  LoaderCircle,
} from "lucide-react";

import AuthCard from "@/components/auth/AuthCard";
import { createClient } from "@/lib/supabase/client";

const inputClass =
  "w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";

export default function LoginPage() {

  const [email, setEmail] =
    useState("");

  const [password, setPassword] =
    useState("");

  const [showPassword, setShowPassword] =
    useState(false);

  const [loading, setLoading] =
    useState(false);

  const [error, setError] =
    useState("");

  async function handleLogin(event) {
    event.preventDefault();

    setLoading(true);
    setError("");

    try {

      const supabase = createClient();

      if (!supabase) throw new Error("Supabase is not configured. Add the public URL and publishable key to .env.local.");

      const { error: authError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (authError) {
        throw authError;
      }

      window.location.replace("/dashboard");

    } catch (err) {

      setError(
        err.message || "Unable to sign in."
      );

    } finally {

      setLoading(false);

    }
  }

  return (
    <AuthCard
      title="Welcome back"
      description="Sign in to your construction workspace."
    >

      <form
        onSubmit={handleLogin}
        className="space-y-5"
      >

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        <div>

          <label
            htmlFor="email"
            className="mb-1.5 block text-sm font-medium"
          >
            Email address
          </label>

          <input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) =>
              setEmail(event.target.value)
            }
            placeholder="you@example.com"
            className={inputClass}
            required
          />

        </div>

        <div>

          <label
            htmlFor="password"
            className="mb-1.5 block text-sm font-medium"
          >
            Password
          </label>

          <div className="relative">

            <input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(event) =>
                setPassword(event.target.value)
              }
              placeholder="Enter your password"
              className={`${inputClass} pr-12`}
              required
            />

            <button
              type="button"
              aria-label={
                showPassword
                  ? "Hide password"
                  : "Show password"
              }
              onClick={() =>
                setShowPassword(!showPassword)
              }
              className="absolute right-3 top-3 text-slate-500"
            >

              {showPassword
                ? <EyeOff size={20} />
                : <Eye size={20} />}

            </button>

          </div>

        </div>

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-3 font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
        >

          {loading ? (
            <LoaderCircle
              size={19}
              className="animate-spin"
            />
          ) : (
            <LogIn size={19} />
          )}

          {loading
            ? "Signing in..."
            : "Sign in"}

        </button>

        <p className="text-center text-sm text-slate-500">

          Don&apos;t have an account?{" "}

          <Link
            href="/register"
            className="font-medium text-emerald-600 hover:underline"
          >
            Create account
          </Link>

        </p>

      </form>

    </AuthCard>
  );
}
