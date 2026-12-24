"use client";

import { use, useEffect, useState } from "react";
import { FileDown } from "lucide-react";
import { MemberCardData, MemberPoseCard } from "@/components/MemberPoseCard";
import { pickLang, useI18n } from "@/lib/i18n";

interface SekbidDetailPayload {
  sekbid: {
    orderNo: number;
    slug: string;
    nameId: string;
    nameEn: string;
    descId: string;
    descEn: string;
  };
  members: MemberCardData[];
  proker: Array<{
    id: string;
    titleId: string;
    titleEn: string;
    summaryId: string;
    summaryEn: string;
    status: string;
    targetDate: string | null;
  }>;
  reports: Array<{
    id: string;
    titleId: string;
    titleEn: string;
    eventDate: string;
    hasPdf: boolean;
  }>;
}

export default function SekbidDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const { lang, t } = useI18n();
  const [data, setData] = useState<SekbidDetailPayload | null>(null);

  useEffect(() => {
    fetch(`/api/public/sekbid/${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setData)
      .catch(() => undefined);
  }, [slug]);

  if (!data) {
    return (
      <div className="container-main" style={{ paddingTop: "3rem", color: "#94A3B8" }}>
        {t.loading}
      </div>
    );
  }

  return (
    <div className="container-main" style={{ paddingTop: "2.5rem", paddingBottom: "4rem" }}>
      <div className="font-mono" style={{ color: "#FB7185", fontSize: "0.8rem", fontWeight: 700 }}>
        SEKBID 0{data.sekbid.orderNo}
      </div>
      <h1 className="font-display" style={{ fontSize: "2.1rem", margin: "0.35rem 0 0.65rem" }}>
        {pickLang(lang, data.sekbid.nameId, data.sekbid.nameEn)}
      </h1>
      <p style={{ color: "#CBD5E1", maxWidth: "760px", margin: "0 0 2.5rem", lineHeight: 1.65 }}>
        {pickLang(lang, data.sekbid.descId, data.sekbid.descEn)}
      </p>

      <h2 className="font-display" style={{ fontSize: "1.4rem", marginBottom: "1rem" }}>
        Program Kerja
      </h2>
      {data.proker.length === 0 ? (
        <p style={{ color: "#94A3B8", marginBottom: "2.5rem" }}>{t.noData}</p>
      ) : (
        <div className="grid-cards grid-cards-3" style={{ marginBottom: "3rem" }}>
          {data.proker.map((p) => (
            <div key={p.id} className="surface-card" style={{ padding: "1.15rem" }}>
              <span className="font-mono" style={{ fontSize: "0.72rem", color: "#60A5FA" }}>
                {p.status} {p.targetDate ? `• ${p.targetDate}` : ""}
              </span>
              <h3 className="font-display" style={{ margin: "0.35rem 0", fontSize: "1.05rem" }}>
                {pickLang(lang, p.titleId, p.titleEn)}
              </h3>
              <p style={{ margin: 0, fontSize: "0.86rem", color: "#94A3B8" }}>
                {pickLang(lang, p.summaryId, p.summaryEn)}
              </p>
            </div>
          ))}
        </div>
      )}

      <h2 className="font-display" style={{ fontSize: "1.4rem", marginBottom: "1rem" }}>
        {t.strukturTitle}
      </h2>
      {data.members.length === 0 ? (
        <p style={{ color: "#94A3B8", marginBottom: "2.5rem" }}>{t.noData}</p>
      ) : (
        <div className="grid-cards grid-cards-4" style={{ marginBottom: "3rem" }}>
          {data.members.map((m) => (
            <MemberPoseCard key={m.id} member={m} />
          ))}
        </div>
      )}

      <h2 className="font-display" style={{ fontSize: "1.4rem", marginBottom: "1rem" }}>
        {t.reportsTitle}
      </h2>
      {data.reports.length === 0 ? (
        <p style={{ color: "#94A3B8" }}>{t.noData}</p>
      ) : (
        <div className="grid-cards grid-cards-3">
          {data.reports.map((r) => (
            <div key={r.id} className="surface-card" style={{ padding: "1.15rem" }}>
              <div className="font-mono" style={{ fontSize: "0.72rem", color: "#34D399" }}>
                {r.eventDate}
              </div>
              <h3 className="font-display" style={{ margin: "0.35rem 0 0.75rem", fontSize: "1.05rem" }}>
                {pickLang(lang, r.titleId, r.titleEn)}
              </h3>
              {r.hasPdf && (
                <a href={`/api/public/laporan/${r.id}/pdf`} className="btn-secondary" style={{ fontSize: "0.82rem" }}>
                  <FileDown size={15} />
                  {t.downloadPdf}
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
