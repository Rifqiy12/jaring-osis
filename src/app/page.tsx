"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FileDown, ShieldCheck, Users, Layers } from "lucide-react";
import { pickLang, useI18n } from "@/lib/i18n";

interface HomePayload {
  siteSettings: {
    schoolName: string;
    logoUrl: string | null;
    visionId: string;
    visionEn: string;
    missionId: string;
    missionEn: string;
    socialLinks: Record<string, string>;
  } | null;
  sekbid: Array<{
    orderNo: number;
    slug: string;
    nameId: string;
    nameEn: string;
    descId: string;
    descEn: string;
  }>;
  latestReports: Array<{
    id: string;
    titleId: string;
    titleEn: string;
    summaryId: string;
    summaryEn: string;
    eventDate: string;
    sekbidSlug: string;
    sekbidNameId: string;
    sekbidNameEn: string;
    hasPdf: boolean;
  }>;
  gallery: Array<{
    id: string;
    url: string | null;
    captionId: string;
    captionEn: string;
    sekbidNameId: string;
    sekbidNameEn: string;
  }>;
}

export default function HomePage() {
  const { lang, t } = useI18n();
  const [data, setData] = useState<HomePayload | null>(null);

  useEffect(() => {
    fetch("/api/public/home")
      .then((r) => r.json())
      .then(setData)
      .catch(() => undefined);
  }, []);

  const schoolName = data?.siteSettings?.schoolName ?? "Jaring OSIS";
  const vision = pickLang(lang, data?.siteSettings?.visionId, data?.siteSettings?.visionEn);
  const mission = pickLang(lang, data?.siteSettings?.missionId, data?.siteSettings?.missionEn);

  return (
    <div style={{ paddingBottom: "4rem" }}>
      {/* Hero Section */}
      <section
        style={{
          background:
            "radial-gradient(circle at 18% 20%, rgba(200, 16, 46, 0.22), transparent 45%), radial-gradient(circle at 85% 30%, rgba(29, 78, 216, 0.24), transparent 50%)",
          borderBottom: "1px solid var(--border-subtle)",
          padding: "4rem 0 3.5rem",
        }}
      >
        <div className="container-main">
          <div style={{ maxWidth: "780px" }}>
            <div
              className="font-mono"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.5rem",
                background: "rgba(15, 42, 94, 0.65)",
                border: "1px solid rgba(29, 78, 216, 0.5)",
                color: "#E2E8F0",
                padding: "0.35rem 0.85rem",
                borderRadius: "999px",
                fontSize: "0.75rem",
                marginBottom: "1.25rem",
              }}
            >
              <ShieldCheck size={14} color="#E11D48" />
              <span>{schoolName} • {t.heroBadge}</span>
            </div>

            <h1
              className="font-display"
              style={{
                fontSize: "clamp(2rem, 4.5vw, 3.35rem)",
                lineHeight: 1.1,
                margin: "0 0 1.15rem",
                color: "#F8FAFC",
              }}
            >
              {t.heroTitle}
            </h1>

            <p
              style={{
                fontSize: "1.08rem",
                lineHeight: 1.65,
                color: "#CBD5E1",
                margin: "0 0 1.75rem",
              }}
            >
              {t.heroSubtitle}
            </p>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.85rem" }}>
              <Link href="/sekbid" className="btn-primary">
                <Layers size={18} />
                {t.heroCtaSekbid}
              </Link>
              <Link href="/laporan" className="btn-secondary">
                <FileDown size={18} />
                {t.heroCtaLaporan}
              </Link>
              <Link href="/struktur" className="btn-secondary">
                <Users size={18} />
                {t.navStruktur}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Vision & Mission */}
      <section className="container-main" style={{ marginTop: "3rem" }}>
        <div className="grid-cards">
          <div className="surface-card" style={{ padding: "1.5rem", borderLeft: "4px solid var(--accent-crimson)" }}>
            <h2 className="font-display" style={{ margin: "0 0 0.75rem", fontSize: "1.35rem" }}>
              {t.visionTitle}
            </h2>
            <p style={{ margin: 0, color: "#CBD5E1", lineHeight: 1.7 }}>
              {vision || t.loading}
            </p>
          </div>
          <div className="surface-card" style={{ padding: "1.5rem", borderLeft: "4px solid var(--accent-cobalt)" }}>
            <h2 className="font-display" style={{ margin: "0 0 0.75rem", fontSize: "1.35rem" }}>
              {t.missionTitle}
            </h2>
            <p style={{ margin: 0, color: "#CBD5E1", lineHeight: 1.7, whiteSpace: "pre-line" }}>
              {mission || t.loading}
            </p>
          </div>
        </div>
      </section>

      {/* 9 Sekbid */}
      <section className="container-main" style={{ marginTop: "3.5rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
          <h2 className="font-display" style={{ margin: 0, fontSize: "1.6rem" }}>
            {t.sekbidTitle}
          </h2>
          <Link href="/sekbid" style={{ color: "#FB7185", textDecoration: "none", fontWeight: 600, fontSize: "0.9rem" }}>
            {t.heroCtaSekbid} →
          </Link>
        </div>

        <div className="grid-cards grid-cards-3">
          {(data?.sekbid ?? []).map((s) => (
            <Link
              key={s.slug}
              href={`/sekbid/${s.slug}`}
              className="surface-card"
              style={{
                padding: "1.25rem",
                textDecoration: "none",
                color: "inherit",
                display: "block",
                transition: "border-color 0.2s ease",
              }}
            >
              <span
                className="font-mono"
                style={{
                  fontSize: "0.75rem",
                  color: "#FB7185",
                  fontWeight: 700,
                }}
              >
                SEKBID 0{s.orderNo}
              </span>
              <h3 className="font-display" style={{ margin: "0.35rem 0 0.5rem", fontSize: "1.1rem", color: "#F8FAFC" }}>
                {pickLang(lang, s.nameId, s.nameEn)}
              </h3>
              <p style={{ margin: 0, fontSize: "0.88rem", color: "#94A3B8", lineHeight: 1.55 }}>
                {pickLang(lang, s.descId, s.descEn)}
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* Latest Approved Reports */}
      <section className="container-main" style={{ marginTop: "3.5rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
          <h2 className="font-display" style={{ margin: 0, fontSize: "1.6rem" }}>
            {t.reportsTitle}
          </h2>
          <Link href="/laporan" style={{ color: "#60A5FA", textDecoration: "none", fontWeight: 600, fontSize: "0.9rem" }}>
            {t.heroCtaLaporan} →
          </Link>
        </div>

        {data?.latestReports?.length ? (
          <div className="grid-cards grid-cards-3">
            {data.latestReports.map((r) => (
              <article key={r.id} className="surface-card" style={{ padding: "1.25rem", display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "1rem" }}>
                <div>
                  <div className="font-mono" style={{ fontSize: "0.75rem", color: "#34D399", marginBottom: "0.4rem" }}>
                    APPROVED 3/3 • {r.eventDate}
                  </div>
                  <h3 className="font-display" style={{ margin: "0 0 0.45rem", fontSize: "1.1rem" }}>
                    {pickLang(lang, r.titleId, r.titleEn)}
                  </h3>
                  <p style={{ margin: 0, fontSize: "0.86rem", color: "#94A3B8", lineHeight: 1.55 }}>
                    {pickLang(lang, r.summaryId, r.summaryEn)}...
                  </p>
                </div>
                {r.hasPdf && (
                  <a href={`/api/public/laporan/${r.id}/pdf`} className="btn-secondary" style={{ fontSize: "0.85rem" }}>
                    <FileDown size={16} />
                    {t.downloadPdf}
                  </a>
                )}
              </article>
            ))}
          </div>
        ) : (
          <div className="surface-card" style={{ padding: "2rem", textAlign: "center", color: "#94A3B8" }}>
            {t.noData}
          </div>
        )}
      </section>
    </div>
  );
}
