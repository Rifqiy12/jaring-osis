"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, XCircle, UserPlus, Shield, Lock } from "lucide-react";

interface AdminOverview {
  adminSlot: number;
  memberQuota: { activeOrInvited: number; max: number };
  pendingReports: Array<{
    id: string;
    titleId: string;
    bodyId: string;
    eventDate: string;
    revisionNo: number;
    sekbidNameId: string;
    authorName: string | null;
    media: Array<{ id: string; url: string }>;
    approvals: Array<{ adminSlot: number; decision: string; note: string | null }>;
  }>;
  members: Array<{
    id: string;
    email: string | null;
    user_role: string | null;
    user_status: string | null;
    admin_slot: number | null;
    term_locked_until: string | null;
    full_name: string;
    class_name: string | null;
    position_level: string;
    position_title_id: string;
  }>;
  sekbid: Array<{ id: string; order_no: number; name_id: string; name_en: string; desc_id: string; desc_en: string }>;
  siteSettings: {
    schoolName: string;
    visionId: string;
    visionEn: string;
    missionId: string;
    missionEn: string;
    socialLinks: Record<string, string>;
  } | null;
  auditLogs: Array<{
    id: string;
    actor_role: string | null;
    action: string;
    target_table: string | null;
    created_at: string;
  }>;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [tab, setTab] = useState<"acc" | "members" | "settings" | "audit">("acc");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [rejectNotes, setRejectNotes] = useState<Record<string, string>>({});

  // Invite member state
  const [invEmail, setInvEmail] = useState("");
  const [invName, setInvName] = useState("");
  const [invClass, setInvClass] = useState("");
  const [invLevel, setInvLevel] = useState<"ANGGOTA" | "KETUA_SEKBID" | "PEMBINA">("ANGGOTA");
  const [invTitle, setInvTitle] = useState("Anggota Sekbid");
  const [invSekbid, setInvSekbid] = useState("");

  // 2FA TOTP state
  const [totpSecret, setTotpSecret] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/overview");
    if (res.status === 401 || res.status === 403) {
      window.location.href = "/login/admin";
      return;
    }
    const json = await res.json();
    setData(json);
    if (!invSekbid && json.sekbid?.[0]?.id) setInvSekbid(json.sekbid[0].id);
  }, [invSekbid]);

  useEffect(() => {
    load();
  }, [load]);

  const decideReport = async (reportId: string, decision: "APPROVED" | "REJECTED") => {
    setErr(null);
    setMsg(null);
    const res = await fetch(`/api/admin/reports/${reportId}/decision`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decision,
        note: decision === "REJECTED" ? rejectNotes[reportId] ?? "" : undefined,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErr(json?.error?.message ?? "Gagal memproses keputusan.");
      return;
    }
    setMsg(
      json.status === "APPROVED"
        ? "Kuorum 3/3 tercapai! Media dipublikasikan & PDF resmi berhasil dibuat."
        : `Keputusan tercatat (${json.approvedCount ?? 0}/3).`
    );
    await load();
  };

  const inviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    const res = await fetch("/api/admin/members", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: invEmail,
        fullName: invName,
        className: invClass,
        positionLevel: invLevel,
        positionTitleId: invTitle,
        sekbidId: invSekbid || null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErr(json?.error?.message ?? "Gagal mengundang anggota.");
      return;
    }
    setInvEmail("");
    setInvName("");
    setMsg("Undangan aktivasi email (24 jam) telah dikirim.");
    await load();
  };

  const disableMember = async (memberId: string) => {
    setErr(null);
    const res = await fetch(`/api/admin/members/${memberId}`, { method: "DELETE" });
    const json = await res.json();
    if (!res.ok) {
      setErr(json?.error?.message ?? "Aksi ditolak.");
      return;
    }
    setMsg("Anggota dihapus & seluruh sesi dicabut seketika.");
    await load();
  };

  const setupTotp = async () => {
    const res = await fetch("/api/admin/totp", { method: "POST" });
    const json = await res.json();
    if (res.ok) setTotpSecret(json.manualSecret);
  };

  const enableTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/totp", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: totpCode }),
    });
    if (res.ok) {
      setMsg("2FA TOTP berhasil diaktifkan untuk akun Admin Utama Anda.");
      setTotpSecret(null);
      setTotpCode("");
    } else {
      setErr("Kode 2FA tidak valid.");
    }
  };

  if (!data) {
    return <div className="container-main" style={{ paddingTop: "3rem" }}>Memuat panel admin...</div>;
  }

  return (
    <div className="container-main" style={{ paddingTop: "2.5rem", paddingBottom: "4rem" }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "1rem", marginBottom: "1.75rem" }}>
        <div>
          <div className="font-mono" style={{ fontSize: "0.75rem", color: "#FB7185" }}>
            ADMIN_MAIN SLOT #{data.adminSlot} • TERKUNCI 1 TAHUN
          </div>
          <h1 className="font-display" style={{ margin: "0.25rem 0 0", fontSize: "1.9rem" }}>
            Panel Kontrol 3 Admin Utama
          </h1>
        </div>
        <div className="surface-card" style={{ padding: "0.75rem 1.25rem" }}>
          <div className="font-mono" style={{ fontSize: "0.72rem", color: "#94A3B8" }}>KUOTA ANGGOTA</div>
          <div className="font-display" style={{ fontSize: "1.3rem", fontWeight: 700, color: "#60A5FA" }}>
            {data.memberQuota.activeOrInvited} / {data.memberQuota.max}
          </div>
        </div>
      </div>

      {err && <div style={{ background: "rgba(225,29,72,0.15)", border: "1px solid #E11D48", color: "#FECDD3", padding: "0.75rem", borderRadius: "0.5rem", marginBottom: "1rem" }}>{err}</div>}
      {msg && <div style={{ background: "rgba(16,185,129,0.15)", border: "1px solid #10B981", color: "#A7F3D0", padding: "0.75rem", borderRadius: "0.5rem", marginBottom: "1rem" }}>{msg}</div>}

      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "1.5rem" }}>
        <button type="button" onClick={() => setTab("acc")} className={tab === "acc" ? "btn-primary" : "btn-secondary"}>
          Antrian ACC 3/3 ({data.pendingReports.length})
        </button>
        <button type="button" onClick={() => setTab("members")} className={tab === "members" ? "btn-primary" : "btn-secondary"}>
          Anggota ({data.memberQuota.activeOrInvited}/100)
        </button>
        <button type="button" onClick={() => setTab("settings")} className={tab === "settings" ? "btn-primary" : "btn-secondary"}>
          Keamanan 2FA & Situs
        </button>
        <button type="button" onClick={() => setTab("audit")} className={tab === "audit" ? "btn-primary" : "btn-secondary"}>
          Audit Logs
        </button>
      </div>

      {tab === "acc" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          {data.pendingReports.length === 0 ? (
            <div className="surface-card" style={{ padding: "2rem", textAlign: "center", color: "#94A3B8" }}>
              Tidak ada laporan menunggu ACC.
            </div>
          ) : (
            data.pendingReports.map((r) => (
              <div key={r.id} className="surface-card" style={{ padding: "1.5rem" }}>
                <div className="font-mono" style={{ fontSize: "0.75rem", color: "#FBBF24" }}>
                  {r.sekbidNameId} • Revisi #{r.revisionNo} • {r.approvals.filter((a) => a.decision === "APPROVED").length}/3 ACC
                </div>
                <h2 className="font-display" style={{ margin: "0.35rem 0", fontSize: "1.25rem" }}>{r.titleId}</h2>
                <p style={{ color: "#CBD5E1", whiteSpace: "pre-line", fontSize: "0.92rem" }}>{r.bodyId}</p>
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", margin: "0.75rem 0" }}>
                  {r.media.map((m) => (
                    <img key={m.id} src={m.url} alt="Lampiran" style={{ width: 88, height: 88, objectFit: "cover", borderRadius: "0.4rem" }} />
                  ))}
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "center", marginTop: "1rem" }}>
                  <button type="button" onClick={() => decideReport(r.id, "APPROVED")} className="btn-primary">
                    <CheckCircle2 size={16} /> Setujui (ACC)
                  </button>
                  <input
                    placeholder="Alasan revisi (wajib jika tolak)"
                    value={rejectNotes[r.id] ?? ""}
                    onChange={(e) => setRejectNotes((prev) => ({ ...prev, [r.id]: e.target.value }))}
                    className="input-field"
                    style={{ maxWidth: "320px" }}
                  />
                  <button type="button" onClick={() => decideReport(r.id, "REJECTED")} className="btn-secondary">
                    <XCircle size={16} /> Tolak & Revisi
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "members" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
          <form onSubmit={inviteMember} className="surface-card" style={{ padding: "1.5rem", display: "grid", gap: "0.85rem", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
            <input type="email" required placeholder="Email Anggota" value={invEmail} onChange={(e) => setInvEmail(e.target.value)} className="input-field" />
            <input required placeholder="Nama Lengkap" value={invName} onChange={(e) => setInvName(e.target.value)} className="input-field" />
            <input placeholder="Kelas (mis. XI IPA 2)" value={invClass} onChange={(e) => setInvClass(e.target.value)} className="input-field" />
            <select value={invLevel} onChange={(e) => setInvLevel(e.target.value as "ANGGOTA" | "KETUA_SEKBID" | "PEMBINA")} className="input-field">
              <option value="ANGGOTA">Anggota</option>
              <option value="KETUA_SEKBID">Ketua Sekbid</option>
              <option value="PEMBINA">Pembina</option>
            </select>
            <input required placeholder="Jabatan (ID)" value={invTitle} onChange={(e) => setInvTitle(e.target.value)} className="input-field" />
            <select value={invSekbid} onChange={(e) => setInvSekbid(e.target.value)} className="input-field">
              <option value="">Tanpa Sekbid</option>
              {data.sekbid.map((s) => (
                <option key={s.id} value={s.id}>{s.name_id}</option>
              ))}
            </select>
            <button type="submit" className="btn-primary">
              <UserPlus size={16} /> Undang Anggota
            </button>
          </form>

          <div className="surface-card" style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.88rem" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border-subtle)", textAlign: "left", color: "#94A3B8" }}>
                  <th style={{ padding: "0.75rem" }}>Nama</th>
                  <th style={{ padding: "0.75rem" }}>Role / Jabatan</th>
                  <th style={{ padding: "0.75rem" }}>Status</th>
                  <th style={{ padding: "0.75rem" }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {data.members.map((m) => (
                  <tr key={m.id} style={{ borderBottom: "1px solid #1E293B" }}>
                    <td style={{ padding: "0.75rem" }}>
                      <strong>{m.full_name}</strong>
                      <div style={{ fontSize: "0.78rem", color: "#94A3B8" }}>{m.email}</div>
                    </td>
                    <td style={{ padding: "0.75rem" }}>
                      {m.position_title_id}
                      {m.user_role === "ADMIN_MAIN" && (
                        <span className="font-mono" style={{ marginLeft: "0.5rem", fontSize: "0.72rem", color: "#FB7185" }}>
                          <Lock size={12} style={{ display: "inline" }} /> TERM LOCKED
                        </span>
                      )}
                    </td>
                    <td style={{ padding: "0.75rem" }} className="font-mono">{m.user_status ?? "NO_LOGIN"}</td>
                    <td style={{ padding: "0.75rem" }}>
                      {m.user_role !== "ADMIN_MAIN" && m.user_status !== "DELETED" && (
                        <button type="button" onClick={() => disableMember(m.id)} className="btn-secondary" style={{ padding: "0.35rem 0.7rem", fontSize: "0.78rem" }}>
                          Hapus
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "settings" && (
        <div className="surface-card" style={{ padding: "1.5rem", maxWidth: "520px" }}>
          <h2 className="font-display" style={{ margin: "0 0 0.75rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <Shield size={18} color="#E11D48" /> Aktivasi 2FA TOTP (Akun Utama)
          </h2>
          {!totpSecret ? (
            <button type="button" onClick={setupTotp} className="btn-primary">
              Buat Rahasia 2FA TOTP Baru
            </button>
          ) : (
            <form onSubmit={enableTotp} style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              <div className="font-mono" style={{ background: "#0B0F1A", padding: "0.75rem", borderRadius: "0.5rem", fontSize: "0.85rem" }}>
                Secret Base32: {totpSecret}
              </div>
              <input
                placeholder="Masukkan kode 6 digit dari Authenticator"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                pattern="\d{6}"
                required
                className="input-field font-mono"
              />
              <button type="submit" className="btn-primary">Verifikasi & Aktifkan 2FA</button>
            </form>
          )}
        </div>
      )}

      {tab === "audit" && (
        <div className="surface-card" style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.82rem" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border-subtle)", textAlign: "left", color: "#94A3B8" }}>
                <th style={{ padding: "0.65rem" }}>Waktu</th>
                <th style={{ padding: "0.65rem" }}>Aksi</th>
                <th style={{ padding: "0.65rem" }}>Role</th>
                <th style={{ padding: "0.65rem" }}>Target</th>
              </tr>
            </thead>
            <tbody>
              {data.auditLogs.map((a) => (
                <tr key={a.id} style={{ borderBottom: "1px solid #1E293B" }}>
                  <td style={{ padding: "0.65rem" }} className="font-mono">{a.created_at}</td>
                  <td style={{ padding: "0.65rem", color: "#FB7185" }} className="font-mono">{a.action}</td>
                  <td style={{ padding: "0.65rem" }}>{a.actor_role ?? "-"}</td>
                  <td style={{ padding: "0.65rem" }}>{a.target_table ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
