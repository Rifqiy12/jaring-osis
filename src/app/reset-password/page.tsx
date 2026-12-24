"use client";

import React, { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";

function ResetPasswordForm() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const requestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) setErr(data?.error?.message ?? "Gagal mengirim permintaan.");
      else setMsg(data.message);
    } finally {
      setLoading(false);
    }
  };

  const confirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json();
      if (!res.ok) setErr(data?.error?.message ?? "Gagal mereset kata sandi.");
      else setMsg("Kata sandi berhasil diubah. Silakan login kembali.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container-main" style={{ paddingTop: "4rem", maxWidth: "460px" }}>
      <div className="surface-card" style={{ padding: "2rem" }}>
        <h1 className="font-display" style={{ margin: "0 0 1rem", fontSize: "1.55rem" }}>
          Reset Kata Sandi
        </h1>
        {err && <div style={{ color: "#FECDD3", marginBottom: "1rem", fontSize: "0.88rem" }}>{err}</div>}
        {msg && <div style={{ color: "#A7F3D0", marginBottom: "1rem", fontSize: "0.88rem" }}>{msg}</div>}

        {token ? (
          <form onSubmit={confirmReset} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            <input
              type="password"
              required
              minLength={12}
              placeholder="Kata sandi baru (min. 12 karakter)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input-field"
            />
            <button type="submit" disabled={loading} className="btn-primary">
              Simpan Kata Sandi Baru
            </button>
          </form>
        ) : (
          <form onSubmit={requestReset} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            <input
              type="email"
              required
              placeholder="Masukkan email sekolah Anda"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input-field"
            />
            <button type="submit" disabled={loading} className="btn-primary">
              Kirim Tautan Reset
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="container-main" style={{ paddingTop: "3rem" }}>Memuat...</div>}>
      <ResetPasswordForm />
    </Suspense>
  );
}
