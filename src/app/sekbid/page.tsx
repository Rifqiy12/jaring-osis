"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { pickLang, useI18n } from "@/lib/i18n";

interface SekbidItem {
  orderNo: number;
  slug: string;
  nameId: string;
  nameEn: string;
  descId: string;
  descEn: string;
  prokerCount: number;
  approvedReportCount: number;
}

export default function SekbidListPage() {
  const { lang, t } = useI18n();
  const [items, setItems] = useState<SekbidItem[]>([]);

  useEffect(() => {
    fetch("/api/public/sekbid")
      .then((r) => r.json())
      .then((d) => setItems(d.sekbid ?? []))
      .catch(() => undefined);
  }, []);

  return (
    <div className="container-main" style={{ paddingTop: "2.5rem", paddingBottom: "4rem" }}>
      <h1 className="font-display" style={{ fontSize: "2.1rem", margin: "0 0 1.75rem" }}>
        {t.sekbidTitle}
      </h1>
      <div className="grid-cards grid-cards-3">
        {items.map((s) => (
          <Link
            key={s.slug}
            href={`/sekbid/${s.slug}`}
            className="surface-card"
            style={{
              padding: "1.35rem",
              textDecoration: "none",
              color: "inherit",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: "1rem",
            }}
          >
            <div>
              <div className="font-mono" style={{ fontSize: "0.75rem", color: "#FB7185", fontWeight: 700 }}>
                SEKBID 0{s.orderNo}
              </div>
              <h2 className="font-display" style={{ margin: "0.35rem 0 0.5rem", fontSize: "1.2rem" }}>
                {pickLang(lang, s.nameId, s.nameEn)}
              </h2>
              <p style={{ margin: 0, fontSize: "0.9rem", color: "#94A3B8", lineHeight: 1.55 }}>
                {pickLang(lang, s.descId, s.descEn)}
              </p>
            </div>
            <div className="font-mono" style={{ fontSize: "0.78rem", color: "#60A5FA" }}>
              {s.prokerCount} Proker • {s.approvedReportCount} Laporan ACC
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
