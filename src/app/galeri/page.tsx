"use client";

import { useEffect, useState } from "react";
import { pickLang, useI18n } from "@/lib/i18n";

interface ReportMediaItem {
  id: string;
  url: string | null;
  captionId: string;
  captionEn: string;
}

interface ApprovedReport {
  id: string;
  sekbidSlug: string;
  sekbidNameId: string;
  sekbidNameEn: string;
  media: ReportMediaItem[];
}

export default function GaleriPage() {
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

  const photos = reports.flatMap((r) =>
    r.media.map((m) => ({
      ...m,
      sekbidName: pickLang(lang, r.sekbidNameId, r.sekbidNameEn),
    }))
  );

  return (
    <div className="container-main" style={{ paddingTop: "2.5rem", paddingBottom: "4rem" }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "1rem", marginBottom: "1.75rem" }}>
        <h1 className="font-display" style={{ fontSize: "2.1rem", margin: 0 }}>
          {t.galleryTitle}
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

      {photos.length === 0 ? (
        <div className="surface-card" style={{ padding: "2rem", textAlign: "center", color: "#94A3B8" }}>
          {t.noData}
        </div>
      ) : (
        <div className="grid-cards grid-cards-4">
          {photos.map((p) => (
            <figure key={p.id} className="surface-card" style={{ margin: 0, overflow: "hidden" }}>
              {p.url && (
                <img
                  src={p.url}
                  alt={pickLang(lang, p.captionId, p.captionEn) || p.sekbidName}
                  loading="lazy"
                  style={{ width: "100%", aspectRatio: "4 / 3", objectFit: "cover", display: "block" }}
                />
              )}
              <figcaption style={{ padding: "0.75rem" }}>
                <div className="font-mono" style={{ fontSize: "0.7rem", color: "#FB7185" }}>
                  {p.sekbidName}
                </div>
                <div style={{ fontSize: "0.85rem", color: "#E2E8F0", marginTop: "0.2rem" }}>
                  {pickLang(lang, p.captionId, p.captionEn)}
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}
