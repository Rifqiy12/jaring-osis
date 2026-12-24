"use client";

import { useEffect, useState } from "react";
import { MemberCardData, MemberPoseCard } from "@/components/MemberPoseCard";
import { useI18n } from "@/lib/i18n";

interface StrukturMember extends MemberCardData {
  positionLevel: "PEMBINA" | "KETUA_WAKIL" | "KETUA_SEKBID" | "ANGGOTA";
}

export default function StrukturPage() {
  const { t } = useI18n();
  const [members, setMembers] = useState<StrukturMember[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/public/struktur")
      .then((r) => r.json())
      .then((d) => setMembers(d.members ?? []))
      .finally(() => setLoading(false));
  }, []);

  const groups: Array<{
    level: StrukturMember["positionLevel"];
    title: string;
  }> = [
    { level: "PEMBINA", title: t.levelPembina },
    { level: "KETUA_WAKIL", title: t.levelKetuaWakil },
    { level: "KETUA_SEKBID", title: t.levelKetuaSekbid },
    { level: "ANGGOTA", title: t.levelAnggota },
  ];

  return (
    <div className="container-main" style={{ paddingTop: "2.5rem", paddingBottom: "4rem" }}>
      <h1 className="font-display" style={{ fontSize: "2.1rem", margin: "0 0 0.5rem" }}>
        {t.strukturTitle}
      </h1>
      <p style={{ color: "#94A3B8", margin: "0 0 2.5rem" }}>{t.strukturSub}</p>

      {loading ? (
        <p style={{ color: "#94A3B8" }}>{t.loading}</p>
      ) : members.length === 0 ? (
        <div className="surface-card" style={{ padding: "2rem", textAlign: "center", color: "#94A3B8" }}>
          {t.noData}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "3rem" }}>
          {groups.map((g) => {
            const list = members.filter((m) => m.positionLevel === g.level);
            if (list.length === 0) return null;
            return (
              <section key={g.level}>
                <h2
                  className="font-display"
                  style={{
                    fontSize: "1.35rem",
                    margin: "0 0 1.25rem",
                    paddingBottom: "0.5rem",
                    borderBottom: "1px solid var(--border-subtle)",
                    color: "#F8FAFC",
                  }}
                >
                  {g.title}
                </h2>
                <div className="grid-cards grid-cards-4">
                  {list.map((m) => (
                    <MemberPoseCard key={m.id} member={m} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
