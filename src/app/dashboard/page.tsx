"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Upload, Send, Camera } from "lucide-react";

interface MemberDashboardData {
  profile: {
    fullName: string;
    positionTitleId: string;
    photoPose1Url: string | null;
    photoPose2Url: string | null;
  } | null;
  sekbidList: Array<{ id: string; orderNo: number; nameId: string }>;
  reports: Array<{
    id: string;
    sekbidId: string;
    titleId: string;
    titleEn: string;
    bodyId: string;
    eventDate: string;
    approvalStatus: string;
    revisionNo: number;
    media: Array<{ id: string; url: string | null }>;
    approvals: Array<{ decision: string; note: string | null }>;
  }>;
}

export default function MemberDashboardPage() {
  const [data, setData] = useState<MemberDashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const [sekbidId, setSekbidId] = useState("");
  const [titleId, setTitleId] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [bodyId, setBodyId] = useState("");
  const [bodyEn, setBodyEn] = useState("");
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 10));

  const load = useCallback(async () => {
    const res = await fetch("/api/member/dashboard");
    if (res.status === 401 || res.status === 403) {
      window.location.href = "/login";
      return;
    }
    const json = await res.json();
    setData(json);
    if (!sekbidId && json.sekbidList?.[0]?.id) {
      setSekbidId(json.sekbidList[0].id);
    }
  }, [sekbidId]);

  useEffect(() => {
    load();
  }, [load]);

  const createDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMsg(null);
    const res = await fetch("/api/member/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sekbidId, titleId, titleEn, bodyId, bodyEn, eventDate }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Gagal membuat draf.");
      return;
    }
    setTitleId("");
    setTitleEn("");
    setBodyId("");
    setBodyEn("");
    setMsg("Draf laporan berhasil dibuat. Unggah minimal 1 foto lalu ajukan ACC.");
    await load();
  };

  const uploadReportPhoto = async (reportId: string, file: File | undefined) => {
    if (!file) return;
    setError(null);
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`/api/member/reports/${reportId}/media`, {
      method: "POST",
      body: fd,
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Gagal mengunggah foto.");
      return;
    }
    setMsg("Foto terenkripsi & terkompresi WebP (tanpa EXIF) berhasil diunggah ke bucket privat.");
    await load();
  };

  const submitReport = async (reportId: string) => {
    setError(null);
    const res = await fetch(`/api/member/reports/${reportId}/submit`, { method: "POST" });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Gagal mengajukan laporan.");
      return;
    }
    setMsg("Laporan berhasil diajukan untuk ACC 3/3 Pengurus Utama.");
    await load();
  };

  const uploadPosePhotos = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);
    const res = await fetch("/api/member/me/photos", { method: "PATCH", body: fd });
    const json = await res.json();
    if (!res.ok) {
      setError(json?.error?.message ?? "Gagal memperbarui foto pose.");
      return;
    }
    setMsg("Foto pose profil berhasil diperbarui.");
    await load();
  };

  if (!data) {
    return <div className="container-main" style={{ paddingTop: "3rem" }}>Memuat dasbor...</div>;
  }

  return (
    <div className="container-main" style={{ paddingTop: "2.5rem", paddingBottom: "4rem" }}>
      <h1 className="font-display" style={{ margin: "0 0 0.35rem", fontSize: "1.9rem" }}>
        Dasbor Anggota — {data.profile?.fullName ?? "Anggota OSIS"}
      </h1>
      <p style={{ color: "#94A3B8", margin: "0 0 2rem" }}>{data.profile?.positionTitleId}</p>

      {error && (
        <div style={{ background: "rgba(225,29,72,0.15)", border: "1px solid #E11D48", color: "#FECDD3", padding: "0.75rem", borderRadius: "0.5rem", marginBottom: "1rem" }}>
          {error}
        </div>
      )}
      {msg && (
        <div style={{ background: "rgba(16,185,129,0.15)", border: "1px solid #10B981", color: "#A7F3D0", padding: "0.75rem", borderRadius: "0.5rem", marginBottom: "1rem" }}>
          {msg}
        </div>
      )}

      <div className="grid-cards" style={{ marginBottom: "2.5rem" }}>
        {/* Create Report Form */}
        <form onSubmit={createDraft} className="surface-card" style={{ padding: "1.5rem", display: "flex", flexDirection: "column", gap: "0.85rem" }}>
          <h2 className="font-display" style={{ margin: 0, fontSize: "1.25rem" }}>Buat Draf Laporan Kegiatan</h2>
          <select value={sekbidId} onChange={(e) => setSekbidId(e.target.value)} className="input-field" required>
            {data.sekbidList.map((s) => (
              <option key={s.id} value={s.id}>{s.nameId}</option>
            ))}
          </select>
          <input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} className="input-field" required />
          <input placeholder="Judul Laporan (ID)" value={titleId} onChange={(e) => setTitleId(e.target.value)} className="input-field" required />
          <input placeholder="Report Title (EN - opsional)" value={titleEn} onChange={(e) => setTitleEn(e.target.value)} className="input-field" />
          <textarea rows={4} placeholder="Isi Laporan (ID, min 10 karakter)" value={bodyId} onChange={(e) => setBodyId(e.target.value)} className="input-field" required />
          <textarea rows={3} placeholder="Report Body (EN - opsional)" value={bodyEn} onChange={(e) => setBodyEn(e.target.value)} className="input-field" />
          <button type="submit" className="btn-primary">Simpan Draf</button>
        </form>

        {/* Self 2-Pose Photo Update */}
        <form onSubmit={uploadPosePhotos} className="surface-card" style={{ padding: "1.5rem", display: "flex", flexDirection: "column", gap: "0.85rem" }}>
          <h2 className="font-display" style={{ margin: 0, fontSize: "1.25rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <Camera size={18} /> Perbarui Foto Profil (2 Pose)
          </h2>
          <p style={{ margin: 0, fontSize: "0.85rem", color: "#94A3B8" }}>
            Hanya foto milik Anda sendiri yang dapat diubah. Format JPEG/PNG/WebP maks 5 MB (otomatis dikonversi WebP & hapus EXIF).
          </p>
          <label style={{ fontSize: "0.85rem" }}>
            Foto Pose 1:
            <input name="pose1" type="file" accept="image/jpeg,image/png,image/webp" className="input-field" style={{ marginTop: "0.25rem" }} />
          </label>
          <label style={{ fontSize: "0.85rem" }}>
            Foto Pose 2:
            <input name="pose2" type="file" accept="image/jpeg,image/png,image/webp" className="input-field" style={{ marginTop: "0.25rem" }} />
          </label>
          <button type="submit" className="btn-secondary">Simpan Foto Pose</button>
        </form>
      </div>

      {/* Reports List */}
      <h2 className="font-display" style={{ fontSize: "1.4rem", marginBottom: "1rem" }}>Laporan Saya</h2>
      <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        {data.reports.map((r) => {
          const canEdit = r.approvalStatus === "DRAFT" || r.approvalStatus === "REJECTED";
          const rejectNotes = r.approvals.filter((a) => a.decision === "REJECTED" && a.note);
          return (
            <div key={r.id} className="surface-card" style={{ padding: "1.25rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.75rem" }}>
                <div>
                  <span className="font-mono" style={{ fontSize: "0.75rem", color: r.approvalStatus === "APPROVED" ? "#34D399" : "#FBBF24" }}>
                    {r.approvalStatus} • Revisi #{r.revisionNo} • {r.eventDate}
                  </span>
                  <h3 className="font-display" style={{ margin: "0.25rem 0", fontSize: "1.15rem" }}>{r.titleId}</h3>
                </div>
                {canEdit && (
                  <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                    <label className="btn-secondary" style={{ fontSize: "0.82rem", cursor: "pointer" }}>
                      <Upload size={14} /> Unggah Foto ({r.media.length}/10)
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        hidden
                        onChange={(e) => uploadReportPhoto(r.id, e.target.files?.[0])}
                      />
                    </label>
                    <button type="button" onClick={() => submitReport(r.id)} className="btn-primary" style={{ fontSize: "0.82rem" }}>
                      <Send size={14} /> Ajukan ACC 3/3
                    </button>
                  </div>
                )}
              </div>

              {rejectNotes.length > 0 && (
                <div style={{ marginTop: "0.75rem", background: "rgba(225,29,72,0.12)", padding: "0.65rem", borderRadius: "0.4rem", fontSize: "0.85rem", color: "#FECDD3" }}>
                  Catatan Revisi: {rejectNotes.map((n) => n.note).join(" | ")}
                </div>
              )}

              {r.media.length > 0 && (
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginTop: "0.75rem" }}>
                  {r.media.map((m) => (
                    m.url && <img key={m.id} src={m.url} alt="Media" style={{ width: 72, height: 72, objectFit: "cover", borderRadius: "0.4rem" }} />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
