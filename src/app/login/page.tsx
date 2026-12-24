"use client";

import Link from "next/link";
import React, { useState } from "react";
import { useI18n } from "@/lib/i18n";

export default function MemberLoginPage() {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/member/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Email atau kata sandi salah.");
        return;
      }
      window.location.href = "/dashboard";
    } catch {
      setError("Terjadi kesalahan jaringan.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container-main" style={{ paddingTop: "4rem", paddingBottom: "4rem", maxWidth: "460px" }}>
      <div className="surface-card" style={{ padding: "2rem" }}>
        <div className="font-mono" style={{ fontSize: "0.75rem", color: "#FB7185", marginBottom: "0.4rem" }}>
          PORTAL ANGGOTA • ROLE: MEMBER
        </div>
        <h1 className="font-display" style={{ margin: "0 0 1.5rem", fontSize: "1.6rem" }}>
          {t.loginMemberTitle}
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
            <label htmlFor="member-email" style={{ display: "block", fontSize: "0.85rem", marginBottom: "0.35rem", color: "#CBD5E1" }}>
              {t.emailLabel}
            </label>
            <input
              id="member-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input-field"
              autoComplete="email"
            />
          </div>

          <div>
            <label htmlFor="member-password" style={{ display: "block", fontSize: "0.85rem", marginBottom: "0.35rem", color: "#CBD5E1" }}>
              {t.passwordLabel}
            </label>
            <input
              id="member-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input-field"
              autoComplete="current-password"
            />
          </div>

          <button type="submit" disabled={loading} className="btn-primary" style={{ marginTop: "0.5rem" }}>
            {loading ? t.loading : t.loginSubmit}
          </button>
        </form>

        <div style={{ marginTop: "1.25rem", display: "flex", justifyContent: "space-between", fontSize: "0.85rem" }}>
          <Link href="/reset-password" style={{ color: "#60A5FA", textDecoration: "none" }}>
            {t.forgotPassword}
          </Link>
          <Link href="/login/admin" style={{ color: "#94A3B8", textDecoration: "none" }}>
            Portal Admin Utama →
          </Link>
        </div>
      </div>
    </div>
  );
}
