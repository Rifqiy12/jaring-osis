"use client";

import { useEffect, useState } from "react";
import { FileDown } from "lucide-react";
import { pickLang, useI18n } from "@/lib/i18n";

interface ApprovedReport {
  id: string;
  titleId: string;
  titleEn: string;
  bodyId: string;
  bodyEn: string;
  eventDate: string;
  sekbidSlug: string;
  sekbidNameId: string;
  sekbidNameEn: string;
  hasPdf: boolean;
  pdfSha256: string | null;
}

export default function LaporanPage() {
  const { lang, t } = useI18n();
  const [reports, setReports] = useState<ApprovedReport[]>([]);
  const [sekbidList, setSekbidList] = useState<Array<{ slug: string; nameId: string; nameEn: string }>>([]);
  const [filter, setFilter] = useState<string>("");

  useEffect(() => {
    fetch("/api/public/sekbid")
      .then((r) => r.json())
      .then((d) => setSekbidList(d.sekbid ?? []))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const q = filter ? `?sekbid=${encodeURIComponent(filter)}` : "";
    fetch(`/api/public/laporan${q}`)
      .then((r) => r.json())
      .then((d) => setReports(d.reports ?? []))
      .catch(() => undefined);
  }, [filter]);

  return (
    <div className="container-main" style={{ paddingTop: "2.5rem", paddingBottom: "4rem" }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "1rem", marginBottom: "1.75rem" }}>
        <h1 className="font-display" style={{ fontSize: "2.1rem", margin: 0 }}>
          {t.reportsTitle}
        </h1>
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="input-field"
          style={{ width: "auto", minWidth: "240px" }}
          aria-label={t.filterAll}
        >
          <option value="">{t.filterAll}</option>
          {sekbidList.map((s) => (
            <option key={s.slug} value={s.slug}>
              {pickLang(lang, s.nameId, s.nameEn)}
            </option>
          ))}
        </select>
      </div>

      {reports.length === 0 ? (
        <div className="surface-card" style={{ padding: "2rem", textAlign: "center", color: "#94A3B8" }}>
          {t.noData}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          {reports.map((r) => (
            <article key={r.id} className="surface-card" style={{ padding: "1.5rem" }}>
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "0.75rem", alignItems: "flex-start" }}>
                <div>
                  <div className="font-mono" style={{ fontSize: "0.75rem", color: "#34D399" }}>
                    APPROVED 3/3 • {pickLang(lang, r.sekbidNameId, r.sekbidNameEn)} • {r.eventDate}
                  </div>
                  <h2 className="font-display" style={{ margin: "0.35rem 0 0.65rem", fontSize: "1.35rem" }}>
                    {pickLang(lang, r.titleId, r.titleEn)}
                  </h2>
                </div>
                {r.hasPdf && (
                  <a href={`/api/public/laporan/${r.id}/pdf`} className="btn-primary" style={{ fontSize: "0.85rem" }}>
                    <FileDown size={16} />
                    {t.downloadPdf}
                  </a>
                )}
              </div>
              <p style={{ margin: 0, color: "#CBD5E1", lineHeight: 1.65, whiteSpace: "pre-line" }}>
                {pickLang(lang, r.bodyId, r.bodyEn)}
              </p>
              {r.pdfSha256 && (
                <div className="font-mono" style={{ marginTop: "0.75rem", fontSize: "0.72rem", color: "#64748B" }}>
                  SHA-256: {r.pdfSha256}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
