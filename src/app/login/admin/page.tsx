"use client";

import Link from "next/link";
import React, { useState } from "react";
import { ShieldAlert } from "lucide-react";
import { useI18n } from "@/lib/i18n";

export default function AdminLoginPage() {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [requiresTotp, setRequiresTotp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const payload: Record<string, string> = { email, password };
      if (requiresTotp && totpCode.trim()) {
        payload.totpCode = totpCode.trim();
      }
      const res = await fetch("/api/auth/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Email atau kata sandi salah.");
        return;
      }
      if (data.requiresTotp) {
        setRequiresTotp(true);
        return;
      }
      window.location.href = "/admin";
    } catch {
      setError("Terjadi kesalahan jaringan.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container-main" style={{ paddingTop: "4rem", paddingBottom: "4rem", maxWidth: "460px" }}>
      <div className="surface-card" style={{ padding: "2rem", borderColor: "var(--accent-crimson)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: "#FB7185", fontSize: "0.75rem", marginBottom: "0.4rem" }} className="font-mono">
          <ShieldAlert size={14} />
          <span>PORTAL TERKUNCI • 3 ADMIN UTAMA</span>
        </div>
        <h1 className="font-display" style={{ margin: "0 0 1.5rem", fontSize: "1.6rem" }}>
          {t.loginAdminTitle}
        </h1>

        {error && (
          <div
            role="alert"
            style={{
              background: "rgba(225, 29, 72, 0.15)",
              border: "1px solid #E11D48",
              color: "#FECDD3",
              padding: "0.75rem",
              borderRadius: "0.5rem",
              fontSize: "0.88rem",
              marginBottom: "1rem",
            }}
          >
            {error}
          </div>
        )}

        <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div>
            <label htmlFor="admin-email" style={{ display: "block", fontSize: "0.85rem", marginBottom: "0.35rem", color: "#CBD5E1" }}>
              {t.emailLabel}
            </label>
            <input
              id="admin-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input-field"
              autoComplete="email"
            />
          </div>

          <div>
            <label htmlFor="admin-password" style={{ display: "block", fontSize: "0.85rem", marginBottom: "0.35rem", color: "#CBD5E1" }}>
              {t.passwordLabel}
            </label>
            <input
              id="admin-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input-field"
              autoComplete="current-password"
            />
          </div>

          {requiresTotp && (
            <div>
              <label htmlFor="admin-totp" style={{ display: "block", fontSize: "0.85rem", marginBottom: "0.35rem", color: "#CBD5E1" }}>
                {t.totpLabel}
              </label>
              <input
                id="admin-totp"
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                required
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                className="input-field font-mono"
                placeholder="123456"
              />
            </div>
          )}

          <button type="submit" disabled={loading} className="btn-primary" style={{ marginTop: "0.5rem" }}>
            {loading ? t.loading : t.loginSubmit}
          </button>
        </form>

        <div style={{ marginTop: "1.25rem", fontSize: "0.85rem" }}>
          <Link href="/login" style={{ color: "#94A3B8", textDecoration: "none" }}>
            ← Kembali ke Portal Anggota
          </Link>
        </div>
      </div>
    </div>
  );
}
