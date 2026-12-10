"use client";
import Image from "next/image";

import { FormEvent, useState } from "react";
import { supabase } from "@/lib/supabase";

type Mode = "login" | "register";

export default function AuthPage() {
  const [mode, setMode] =
    useState<Mode>("login");

  const [email, setEmail] =
    useState("");

  const [password, setPassword] =
    useState("");

  const [confirmPassword, setConfirmPassword] =
    useState("");

  const [loading, setLoading] =
    useState(false);

  const [message, setMessage] =
    useState("");

  const [error, setError] =
    useState("");

  const handleSubmit = async (
    event: FormEvent
  ) => {
    event.preventDefault();

    setError("");
    setMessage("");

    if (!email.trim()) {
      setError("请输入邮箱");
      return;
    }

    if (password.length < 6) {
      setError("密码至少需要 6 位");
      return;
    }

    if (
      mode === "register" &&
      password !== confirmPassword
    ) {
      setError("两次输入的密码不一致");
      return;
    }

    setLoading(true);

    try {
      if (mode === "register") {
        const { error } =
          await supabase.auth.signUp({
            email: email.trim(),
            password,
          });

        if (error) {
          setError(error.message);
          return;
        }

        setMessage(
          "注册成功。现在可以登录。"
        );

        setMode("login");
        setPassword("");
        setConfirmPassword("");
      } else {
        const { error } =
          await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          });

        if (error) {
          setError(error.message);
          return;
        }

        window.location.reload();
      }
    } catch {
      setError("出现错误，请稍后再试。");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f6f7fb] p-5 text-slate-900">
      <div className="w-full max-w-[400px]">
        <div className="mb-5 flex items-center gap-2.5">
          <Image src="/flexflow.svg" alt="" width={32} height={32} unoptimized />
          <h1 className="text-lg font-semibold tracking-tight">FlexFlow</h1>
        </div>
        <section className="flow-panel bg-white p-5 sm:p-7">
          <div className="mb-6 grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              aria-pressed={mode === "login"}
              onClick={() => {
                setMode("login");
                setError("");
                setMessage("");
              }}
              className={`rounded-md px-4 py-2.5 text-sm font-medium transition ${
                mode === "login"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500"
              }`}
            >
              登录
            </button>

            <button
              type="button"
              aria-pressed={mode === "register"}
              onClick={() => {
                setMode("register");
                setError("");
                setMessage("");
              }}
              className={`rounded-md px-4 py-2.5 text-sm font-medium transition ${
                mode === "register"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500"
              }`}
            >
              注册
            </button>
          </div>

          <form
            onSubmit={handleSubmit}
            className="space-y-5"
          >
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-600">
                邮箱
              </span>

              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) =>
                  setEmail(
                    event.target.value
                  )
                }
                placeholder="name@example.com"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-3.5 outline-none transition placeholder:text-slate-300 focus:border-slate-400 focus:bg-white"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-600">
                密码
              </span>

              <input
                type="password"
                autoComplete={
                  mode === "login"
                    ? "current-password"
                    : "new-password"
                }
                value={password}
                onChange={(event) =>
                  setPassword(
                    event.target.value
                  )
                }
                placeholder="至少 6 位"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-3.5 outline-none transition placeholder:text-slate-300 focus:border-slate-400 focus:bg-white"
              />
            </label>

            {mode === "register" && (
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-slate-600">
                  确认密码
                </span>

                <input
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) =>
                    setConfirmPassword(
                      event.target.value
                    )
                  }
                  placeholder="再次输入密码"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-3.5 outline-none transition placeholder:text-slate-300 focus:border-slate-400 focus:bg-white"
                />
              </label>
            )}

            {error && (
              <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600">
                {error}
              </div>
            )}

            {message && (
              <div className="rounded-lg bg-green-50 px-4 py-3 text-sm text-green-700">
                {message}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-slate-900 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading
                ? "请稍候..."
                : mode === "login"
                  ? "登录"
                  : "创建账户"}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
