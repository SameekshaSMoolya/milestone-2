"use client";

import { useState } from "react";
import Link from "next/link";

import {
  Eye,
  EyeOff,
  LoaderCircle,
  UserPlus,
  CheckCircle2,
} from "lucide-react";

import AuthCard from "@/components/auth/AuthCard";
import { createClient } from "@/lib/supabase/client";

const inputClass =
  "w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";

export default function RegisterPage() {

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const [showPassword, setShowPassword] =
    useState(false);

  const [loading, setLoading] =
    useState(false);

  const [error, setError] =
    useState("");

  const [success, setSuccess] =
    useState(false);

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  async function handleRegister(event) {
    event.preventDefault();

    setError("");

    if (!form.fullName.trim()) {
      setError("Please enter your full name.");
      return;
    }

    if (form.password.length < 8) {
      setError(
        "Password must contain at least 8 characters."
      );
      return;
    }

    if (
      form.password !== form.confirmPassword
    ) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {

      const supabase = createClient();

      if (!supabase) throw new Error("Supabase is not configured. Add the public URL and publishable key to .env.local.");

      const { data, error: authError } =
        await supabase.auth.signUp({
          email: form.email.trim(),
          password: form.password,
          options: {
            data: {
              full_name: form.fullName.trim(),
            },
            emailRedirectTo: `${window.location.origin}/auth/confirm`,
          },
        });

      if (authError) {
        throw authError;
      }

      if (data.session) {
        window.location.replace("/dashboard");
        return;
      }

      setSuccess(true);

    } catch (err) {

      setError(
        err.message || "Registration failed."
      );

    } finally {

      setLoading(false);

    }
  }

  if (success) {
    return (
      <AuthCard
        title="Check your email"
        description="Complete your account verification."
      >

        <div className="rounded-xl bg-emerald-50 p-5 text-center">

          <CheckCircle2
            size={42}
            className="mx-auto text-emerald-600"
          />

          <p className="mt-3 text-sm text-emerald-800">
            If registration is available for this
            email address, you will receive a
            confirmation link.
          </p>

          <p className="mt-2 break-all text-sm font-semibold text-emerald-900">
            {form.email}
          </p>

        </div>

        <Link
          href="/login"
          className="mt-5 block text-center text-sm font-medium text-emerald-600 hover:underline"
        >
          Go to login
        </Link>

      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Create account"
      description="Register to manage your construction projects."
    >

      <form
        onSubmit={handleRegister}
        className="space-y-4"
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
            htmlFor="fullName"
            className="mb-1.5 block text-sm font-medium"
          >
            Full name
          </label>

          <input
            id="fullName"
            name="fullName"
            type="text"
            autoComplete="name"
            value={form.fullName}
            onChange={handleChange}
            placeholder="Enter your full name"
            className={inputClass}
            required
          />

        </div>

        <div>

          <label
            htmlFor="email"
            className="mb-1.5 block text-sm font-medium"
          >
            Email address
          </label>

          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={handleChange}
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
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={form.password}
              onChange={handleChange}
              placeholder="Minimum 8 characters"
              className={`${inputClass} pr-12`}
              minLength={8}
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

        <div>

          <label
            htmlFor="confirmPassword"
            className="mb-1.5 block text-sm font-medium"
          >
            Confirm password
          </label>

          <input
            id="confirmPassword"
            name="confirmPassword"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            value={form.confirmPassword}
            onChange={handleChange}
            placeholder="Re-enter your password"
            className={inputClass}
            required
          />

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
            <UserPlus size={19} />
          )}

          {loading
            ? "Creating account..."
            : "Create account"}

        </button>

        <p className="text-center text-sm text-slate-500">

          Already have an account?{" "}

          <Link
            href="/login"
            className="font-medium text-emerald-600 hover:underline"
          >
            Sign in
          </Link>

        </p>

      </form>

    </AuthCard>
  );
}
