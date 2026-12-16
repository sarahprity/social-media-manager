"use client";

import { useActionState } from "react";
import { Badge, Button, Card } from "@/src/shared/components";
import { getPlatformLabel } from "@/src/modules/social-accounts";
import { PLATFORM_OPTIONS } from "../lib/preferences";
import { changePasswordAction, saveSettingsAction } from "../server/actions";
import type { HealthStatus, SettingsActionState, SettingsView } from "../types";

const initialState: SettingsActionState = { ok: false, message: "" };

const inputClass = "mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none ring-indigo-500 transition focus:ring-2";
const checkboxClass = "h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500";

function ActionMessage({ state }: { state: SettingsActionState }) {
  if (!state.message) return null;
  return <p className={`rounded-lg border px-3 py-2 text-sm ${state.ok ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-rose-200 bg-rose-50 text-rose-700"}`} role="status">{state.message}</p>;
}

function Toggle({ name, label, description, defaultChecked }: { name: string; label: string; description: string; defaultChecked: boolean }) {
  return (
    <label className="flex items-start gap-3 rounded-lg border border-slate-200 px-3 py-3 text-sm">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className={`mt-0.5 ${checkboxClass}`} />
      <span><span className="block font-medium text-slate-800">{label}</span><span className="mt-0.5 block text-xs text-slate-500">{description}</span></span>
    </label>
  );
}

function HealthCard({ title, status }: { title: string; status: HealthStatus }) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        <Badge tone={status.ok ? "success" : "danger"}>{status.ok ? "Healthy" : "Attention"}</Badge>
      </div>
      <p className="mt-2 text-sm text-slate-600">{status.message}</p>
      {status.details && status.details.length > 0 ? <p className="mt-2 text-xs text-amber-700">Missing: {status.details.join(", ")}</p> : null}
      <p className="mt-3 text-[11px] text-slate-400">Checked {status.checkedAt}</p>
    </Card>
  );
}

export function SettingsForm({ settings }: { settings: SettingsView }) {
  const [saveState, saveAction, savePending] = useActionState(saveSettingsAction, initialState);
  const [passwordState, passwordAction, passwordPending] = useActionState(changePasswordAction, initialState);

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden">
        <div className="border-b border-slate-100 p-5">
          <h2 className="text-base font-semibold text-slate-900">Owner profile</h2>
          <p className="mt-1 text-sm text-slate-500">Stored in PostgreSQL. Login email is read-only because it is the configured owner identity.</p>
        </div>
        <form action={saveAction} className="space-y-5 p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium text-slate-700">Display name
              <input name="displayName" defaultValue={settings.profile.displayName} required maxLength={80} className={inputClass} />
            </label>
            <label className="block text-sm font-medium text-slate-700">Login email
              <input value={settings.profile.email} readOnly disabled className={`${inputClass} bg-slate-50 text-slate-500`} />
            </label>
          </div>

          <div>
            <p className="text-sm font-medium text-slate-700">Default platforms</p>
            <p className="mt-1 text-xs text-slate-500">Pre-selected when creating a new post. Publishing still requires connected accounts and explicit confirmation.</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {PLATFORM_OPTIONS.map((platform) => (
                <label key={platform} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${settings.preferences.defaultPlatforms.includes(platform) ? "border-indigo-200 bg-indigo-50 text-indigo-800" : "border-slate-200 text-slate-700"}`}>
                  <input type="checkbox" name="defaultPlatforms" value={platform} defaultChecked={settings.preferences.defaultPlatforms.includes(platform)} className={checkboxClass} />
                  {getPlatformLabel(platform)}
                </label>
              ))}
            </div>
          </div>

          <label className="block text-sm font-medium text-slate-700">Default schedule timezone
            <select name="timeZone" defaultValue={settings.preferences.timeZone} className={inputClass}>
              {settings.timeZones.map((zone) => <option key={zone} value={zone}>{zone}</option>)}
            </select>
          </label>

          <div className="space-y-2">
            <Toggle name="autoStartAgent" label="Automatically start local publishing agent" description="When off, publishing jobs are queued and must be run by the local worker manually." defaultChecked={settings.preferences.autoStartAgent} />
            <div className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 text-sm"><span className="mt-0.5 text-indigo-600">✓</span><span><span className="block font-medium text-slate-800">Require explicit publishing confirmation</span><span className="mt-0.5 block text-xs text-slate-500">Always enabled. No post is published or scheduled without owner confirmation.</span></span></div>
          </div>

          <div>
            <p className="text-sm font-medium text-slate-700">Notification preferences</p>
            <div className="mt-3 space-y-2">
              <Toggle name="notifyPublishSuccess" label="Publishing successes" description="Notify when a publishing job completes successfully." defaultChecked={settings.preferences.notifyPublishSuccess} />
              <Toggle name="notifyPublishFailure" label="Publishing failures and manual action" description="Notify when publishing fails or needs action on-platform." defaultChecked={settings.preferences.notifyPublishFailure} />
              <Toggle name="notifyScheduleChanges" label="Schedule changes" description="Notify on scheduling, cancellation, missed, and queued schedule events." defaultChecked={settings.preferences.notifyScheduleChanges} />
            </div>
          </div>

          <ActionMessage state={saveState} />
          <div className="flex justify-end"><Button type="submit" disabled={savePending}>{savePending ? "Saving..." : "Save settings"}</Button></div>
        </form>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-slate-100 p-5">
          <h2 className="text-base font-semibold text-slate-900">Password</h2>
          <p className="mt-1 text-sm text-slate-500">
            {settings.profile.hasStoredPassword
              ? `A password hash is stored in the database. Last updated ${settings.profile.passwordUpdatedAt ?? "previously"}.`
              : "Currently using the environment password. Saving a new password stores a hash and disables the environment password for sign-in."}
          </p>
        </div>
        <form action={passwordAction} className="space-y-4 p-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-sm font-medium text-slate-700">Current password
              <input name="currentPassword" type="password" required autoComplete="current-password" className={inputClass} />
            </label>
            <label className="block text-sm font-medium text-slate-700">New password
              <input name="newPassword" type="password" required minLength={12} autoComplete="new-password" className={inputClass} />
            </label>
            <label className="block text-sm font-medium text-slate-700">Confirm new password
              <input name="confirmPassword" type="password" required minLength={12} autoComplete="new-password" className={inputClass} />
            </label>
          </div>
          <p className="text-xs text-slate-500">Use at least 12 characters. Passwords are hashed with scrypt and never displayed.</p>
          <ActionMessage state={passwordState} />
          <div className="flex justify-end"><Button type="submit" variant="secondary" disabled={passwordPending}>{passwordPending ? "Updating..." : "Update password"}</Button></div>
        </form>
      </Card>

      <div>
        <h2 className="text-base font-semibold text-slate-900">System health</h2>
        <p className="mt-1 text-sm text-slate-500">Live checks. Values and credentials are never shown.</p>
        <div className="mt-3 grid gap-4 lg:grid-cols-3">
          <HealthCard title="Database" status={settings.health.database} />
          <HealthCard title="Object storage" status={settings.health.storage} />
          <HealthCard title="Local publishing agent" status={settings.health.agent} />
        </div>
      </div>
    </div>
  );
}
