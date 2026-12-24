"use client";

import React, { useState } from "react";
import { pickLang, useI18n } from "@/lib/i18n";

export interface MemberCardData {
  id: string;
  fullName: string;
  className: string | null;
  positionTitleId: string;
  positionTitleEn: string;
  photoPose1Url: string | null;
  photoPose2Url: string | null;
  sekbidNameId?: string | null;
  sekbidNameEn?: string | null;
}

export function MemberPoseCard({ member }: { member: MemberCardData }) {
  const { lang, t } = useI18n();
  const [pose, setPose] = useState<1 | 2>(1);
  const hasTwoPoses = Boolean(member.photoPose1Url && member.photoPose2Url);

  const togglePose = () => {
    if (!hasTwoPoses) return;
    setPose((p) => (p === 1 ? 2 : 1));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!hasTwoPoses) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      togglePose();
    }
  };

  const title = pickLang(lang, member.positionTitleId, member.positionTitleEn);
  const sekbid = member.sekbidNameId
    ? pickLang(lang, member.sekbidNameId, member.sekbidNameEn)
    : null;

  return (
    <article
      role={hasTwoPoses ? "button" : undefined}
      tabIndex={hasTwoPoses ? 0 : undefined}
      aria-label={
        hasTwoPoses
          ? `${member.fullName} — ${title} (${pose}/2)`
          : `${member.fullName} — ${title}`
      }
      onClick={togglePose}
      onKeyDown={handleKeyDown}
      className="surface-card"
      style={{
        padding: "0.875rem",
        cursor: hasTwoPoses ? "pointer" : "default",
        transition: "transform 0.2s ease, border-color 0.2s ease",
        borderColor: hasTwoPoses && pose === 2 ? "var(--accent-crimson)" : "var(--border-subtle)",
        outline: "none",
      }}
    >
      <div
        style={{
          position: "relative",
          width: "100%",
          aspectRatio: "4 / 5",
          borderRadius: "0.625rem",
          overflow: "hidden",
          background: "linear-gradient(145deg, #0F2A5E 0%, #0B0F1A 100%)",
          marginBottom: "0.875rem",
        }}
      >
        {member.photoPose1Url ? (
          <>
            <img
              src={member.photoPose1Url}
              alt={`${member.fullName} pose 1`}
              loading="lazy"
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "cover",
                objectPosition: "top center",
                opacity: pose === 1 ? 1 : 0,
                transform: pose === 1 ? "scale(1)" : "scale(1.04)",
                transition: "opacity 350ms ease, transform 350ms ease",
              }}
            />
            {member.photoPose2Url && (
              <img
                src={member.photoPose2Url}
                alt={`${member.fullName} pose 2`}
                loading="lazy"
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  objectPosition: "top center",
                  opacity: pose === 2 ? 1 : 0,
                  transform: pose === 2 ? "scale(1)" : "scale(1.04)",
                  transition: "opacity 350ms ease, transform 350ms ease",
                }}
              />
            )}
          </>
        ) : (
          <div
            style={{
              width: "100%",
              height: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexDirection: "column",
              gap: "0.5rem",
              color: "#94A3B8",
            }}
          >
            <svg width="48" height="48" viewBox="0 0 36 36" fill="none" aria-hidden="true">
              <circle cx="18" cy="18" r="16" fill="#172033" stroke="#1D4ED8" strokeWidth="1.5" />
              <ellipse cx="18" cy="19.5" rx="4" ry="5.5" fill="#C8102E" />
              <circle cx="18" cy="12" r="2.5" fill="#E11D48" />
            </svg>
            <span className="font-mono" style={{ fontSize: "0.75rem" }}>
              {member.fullName.slice(0, 2).toUpperCase()}
            </span>
          </div>
        )}

        {hasTwoPoses && (
          <div
            style={{
              position: "absolute",
              bottom: "0.6rem",
              left: "0.6rem",
              right: "0.6rem",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              background: "rgba(11, 15, 26, 0.78)",
              backdropFilter: "blur(6px)",
              padding: "0.3rem 0.6rem",
              borderRadius: "999px",
              fontSize: "0.72rem",
            }}
          >
            <span className="font-mono" style={{ color: "#F8FAFC", fontWeight: 700 }}>
              {pose}/2
            </span>
            <span style={{ color: "#CBD5E1" }}>{t.poseHint}</span>
            <span style={{ display: "inline-flex", gap: "4px" }}>
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  background: pose === 1 ? "#E11D48" : "#475569",
                }}
              />
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  background: pose === 2 ? "#E11D48" : "#475569",
                }}
              />
            </span>
          </div>
        )}
      </div>

      <h3 className="font-display" style={{ margin: 0, fontSize: "1.05rem", color: "#F8FAFC" }}>
        {member.fullName}
      </h3>
      <p style={{ margin: "0.25rem 0 0", fontSize: "0.85rem", color: "#FB7185", fontWeight: 600 }}>
        {title}
      </p>
      {(member.className || sekbid) && (
        <p style={{ margin: "0.2rem 0 0", fontSize: "0.8rem", color: "#94A3B8" }}>
          {[member.className, sekbid].filter(Boolean).join(" • ")}
        </p>
      )}
    </article>
  );
}
