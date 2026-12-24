"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";

interface AuthUser {
  role: "ADMIN_MAIN" | "MEMBER";
  fullName: string | null;
}

export function Navbar() {
  const { lang, setLang, t } = useI18n();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (d.authenticated && d.user) {
          setUser(d.user);
        }
      })
      .catch(() => undefined);
  }, []);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/";
  };

  return (
    <header
      style={{
        position: "sticky",
        top: 0,
        zIndex: 40,
        backgroundColor: "rgba(17, 24, 39, 0.92)",
        backdropFilter: "blur(10px)",
        borderBottom: "1px solid var(--border-subtle)",
      }}
    >
      <div
        className="container-main"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          height: "68px",
          gap: "1rem",
        }}
      >
        <Link
          href="/"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "0.75rem",
            textDecoration: "none",
            color: "var(--text-primary)",
          }}
        >
          {/* Original Spider-Man Emblem SVG */}
          <svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true">
            <circle cx="18" cy="18" r="16.5" fill="#0F2A5E" stroke="#C8102E" strokeWidth="2" />
            <ellipse cx="18" cy="19.5" rx="4" ry="5.5" fill="#E11D48" />
            <circle cx="18" cy="12" r="2.5" fill="#E11D48" />
            <path
              d="M14 14L7 8M22 14L29 8M14 18L5 18M22 18L31 18M14 22L7 28M22 22L29 28"
              stroke="#F8FAFC"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
          </svg>
          <span className="font-display" style={{ fontWeight: 700, fontSize: "1.15rem" }}>
            {t.brand}
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav
          style={{
            display: "flex",
            alignItems: "center",
            gap: "1.25rem",
          }}
          className="hidden-mobile"
        >
          <Link href="/" className="nav-link">{t.navHome}</Link>
          <Link href="/struktur" className="nav-link">{t.navStruktur}</Link>
          <Link href="/sekbid" className="nav-link">{t.navSekbid}</Link>
          <Link href="/galeri" className="nav-link">{t.navGaleri}</Link>
          <Link href="/laporan" className="nav-link">{t.navLaporan}</Link>
        </nav>

        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          {/* Language Switcher ID | EN */}
          <div
            role="group"
            aria-label="Language switcher"
            style={{
              display: "inline-flex",
              background: "#0B0F1A",
              border: "1px solid #334155",
              borderRadius: "0.5rem",
              padding: "2px",
            }}
          >
            <button
              type="button"
              onClick={() => setLang("id")}
              className="font-mono"
              style={{
                padding: "4px 10px",
                fontSize: "0.75rem",
                fontWeight: 700,
                borderRadius: "0.375rem",
                border: "none",
                cursor: "pointer",
                background: lang === "id" ? "var(--accent-crimson)" : "transparent",
                color: "#FFFFFF",
              }}
            >
              ID
            </button>
            <button
              type="button"
              onClick={() => setLang("en")}
              className="font-mono"
              style={{
                padding: "4px 10px",
                fontSize: "0.75rem",
                fontWeight: 700,
                borderRadius: "0.375rem",
                border: "none",
                cursor: "pointer",
                background: lang === "en" ? "var(--accent-cobalt)" : "transparent",
                color: "#FFFFFF",
              }}
            >
              EN
            </button>
          </div>

          {user ? (
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <Link
                href={user.role === "ADMIN_MAIN" ? "/admin" : "/dashboard"}
                className="btn-primary"
                style={{ padding: "0.45rem 0.9rem", fontSize: "0.85rem" }}
              >
                {user.role === "ADMIN_MAIN" ? t.navAdmin : t.navDashboard}
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="btn-secondary"
                style={{ padding: "0.45rem 0.8rem", fontSize: "0.85rem" }}
              >
                {t.navLogout}
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="btn-primary"
              style={{ padding: "0.45rem 0.95rem", fontSize: "0.85rem" }}
            >
              {t.navLogin}
            </Link>
          )}

          <button
            type="button"
            aria-label="Toggle menu"
            onClick={() => setOpen((v) => !v)}
            style={{
              background: "transparent",
              border: "1px solid #334155",
              color: "#F8FAFC",
              borderRadius: "0.5rem",
              padding: "6px",
              cursor: "pointer",
              display: "none",
            }}
            className="mobile-menu-btn"
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {open && (
        <div
          style={{
            borderTop: "1px solid var(--border-subtle)",
            padding: "0.75rem 1rem",
            display: "flex",
            flexDirection: "column",
            gap: "0.5rem",
            backgroundColor: "#111827",
          }}
        >
          <Link href="/" onClick={() => setOpen(false)} className="nav-link">{t.navHome}</Link>
          <Link href="/struktur" onClick={() => setOpen(false)} className="nav-link">{t.navStruktur}</Link>
          <Link href="/sekbid" onClick={() => setOpen(false)} className="nav-link">{t.navSekbid}</Link>
          <Link href="/galeri" onClick={() => setOpen(false)} className="nav-link">{t.navGaleri}</Link>
          <Link href="/laporan" onClick={() => setOpen(false)} className="nav-link">{t.navLaporan}</Link>
        </div>
      )}

      <style jsx>{`
        .nav-link {
          color: #cbd5e1;
          text-decoration: none;
          font-size: 0.9rem;
          font-weight: 500;
        }
        .nav-link:hover {
          color: #ffffff;
        }
        @media (max-width: 768px) {
          .hidden-mobile {
            display: none !important;
          }
          .mobile-menu-btn {
            display: inline-flex !important;
          }
        }
      `}</style>
    </header>
  );
}
