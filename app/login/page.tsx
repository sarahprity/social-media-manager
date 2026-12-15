import { redirect } from "next/navigation";
import { LoginForm } from "@/src/modules/auth/components/login-form";
import { getSession, isAuthConfigured } from "@/src/modules/auth/server/session";

export default async function LoginPage() {
  const session = await getSession();
  if (session) {
    redirect("/");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm">
            <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3 13.9 8.1 19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
              <path d="M19 15.5 19.8 17.7 22 18.5l-2.2.8L19 21.5l-.8-2.2L16 18.5l2.2-.8z" />
            </svg>
          </div>
        </div>
        <LoginForm configured={isAuthConfigured()} />
        <p className="mt-6 text-center text-xs text-slate-400">
          Single-owner access. No public registration.
        </p>
      </div>
    </main>
  );
}
