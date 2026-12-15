"use client";

import { useActionState } from "react";
import { loginAction } from "@/src/modules/auth/server/actions";
import type { LoginState } from "@/src/modules/auth/types";
import { Button, Card } from "@/src/shared/components";

const initialState: LoginState = {};

export function LoginForm({ configured }: { configured: boolean }) {
  const [state, formAction, pending] = useActionState(loginAction, initialState);

  return (
    <Card className="w-full max-w-md p-6 sm:p-8">
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600">
          Social Studio
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
          Owner sign in
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Private workspace access for the owner only.
        </p>
      </div>

      {!configured ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Authentication is not configured. Set <span className="font-medium">OWNER_EMAIL</span>,{" "}
          <span className="font-medium">OWNER_PASSWORD</span>, and{" "}
          <span className="font-medium">SESSION_SECRET</span> in the environment.
        </div>
      ) : null}

      <form action={formAction} className="mt-5 space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">Email</span>
          <input
            name="email"
            type="email"
            required
            autoComplete="username"
            className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none ring-indigo-500 transition focus:ring-2"
            placeholder="owner@example.com"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">Password</span>
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
            className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none ring-indigo-500 transition focus:ring-2"
            placeholder="Enter your password"
          />
        </label>

        {state.error ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
            {state.error}
          </div>
        ) : null}

        <Button type="submit" className="w-full" disabled={pending || !configured}>
          {pending ? "Signing in..." : "Sign in"}
        </Button>
      </form>
    </Card>
  );
}
