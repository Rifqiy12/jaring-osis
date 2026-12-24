"use client";

import React, { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";

function ActivateForm() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError("Konfirmasi kata sandi tidak cocok.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Gagal mengaktifkan akun.");
        return;
      }
      setDone(true);
      setTimeout(() => {
        window.location.href = "/login";
      }, 1500);
    } catch {
      setError("Terjadi kesalahan jaringan.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container-main" style={{ paddingTop: "4rem", maxWidth: "460px" }}>
      <div className="surface-card" style={{ padding: "2rem" }}>
        <h1 className="font-display" style={{ margin: "0 0 0.75rem", fontSize: "1.6rem" }}>
          Aktivasi Akun Anggota OSIS
        </h1>
        <p style={{ color: "#94A3B8", fontSize: "0.9rem", margin: "0 0 1.25rem" }}>
          Tetapkan kata sandi minimal 12 karakter (kombinasi huruf besar, kecil, dan angka).
        </p>

        {error && (
          <div style={{ background: "rgba(225,29,72,0.15)", border: "1px solid #E11D48", color: "#FECDD3", padding: "0.75rem", borderRadius: "0.5rem", marginBottom: "1rem", fontSize: "0.88rem" }}>
            {error}
          </div>
        )}
        {done && (
          <div style={{ background: "rgba(16,185,129,0.15)", border: "1px solid #10B981", color: "#A7F3D0", padding: "0.75rem", borderRadius: "0.5rem", marginBottom: "1rem", fontSize: "0.88rem" }}>
            Akun aktif! Mengarahkan ke halaman login...
          </div>
        )}

        <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <input
            type="password"
            required
            minLength={12}
            placeholder="Kata sandi baru (min. 12 karakter)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="input-field"
          />
          <input
            type="password"
            required
            minLength={12}
            placeholder="Ulangi kata sandi"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className="input-field"
          />
          <button type="submit" disabled={loading || !token} className="btn-primary">
            {loading ? "Memproses..." : "Aktifkan Akun"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function ActivatePage() {
  return (
    <Suspense fallback={<div className="container-main" style={{ paddingTop: "3rem" }}>Memuat...</div>}>
      <ActivateForm />
    </Suspense>
  );
}
