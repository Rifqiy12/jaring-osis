"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export type Lang = "id" | "en";

const dict = {
  id: {
    brand: "JARING OSIS",
    navHome: "Beranda",
    navStruktur: "Struktur",
    navSekbid: "9 Sekbid",
    navGaleri: "Galeri",
    navLaporan: "Laporan",
    navLogin: "Masuk Anggota",
    navAdmin: "Admin Utama",
    navDashboard: "Dasbor",
    navLogout: "Keluar",
    heroBadge: "PORTAL RESMI OSIS • KEAMANAN BERLAPIS",
    heroTitle: "Menenun Aksi Nyata. Melayani dengan Tanggung Jawab.",
    heroSubtitle:
      "Platform kolaborasi OSIS dengan verifikasi kuorum 3/3 Pengurus Utama, 9 Seksi Bidang terstruktur, dan arsip laporan PDF resmi.",
    heroCtaSekbid: "Jelajahi 9 Sekbid",
    heroCtaLaporan: "Lihat Laporan Resmi",
    visionTitle: "Visi OSIS",
    missionTitle: "Misi OSIS",
    strukturTitle: "Struktur Pengurus OSIS",
    strukturSub: "Klik kartu pengurus dengan 2 foto (atau tekan Enter/Space) untuk mengganti pose.",
    sekbidTitle: "9 Seksi Bidang OSIS",
    galleryTitle: "Galeri Kegiatan Terverifikasi",
    reportsTitle: "Laporan Resmi Disetujui (3/3 ACC)",
    downloadPdf: "Unduh PDF Resmi",
    filterAll: "Semua Sekbid",
    noData: "Belum ada data tersedia.",
    poseHint: "Klik / Enter ubah pose",
    levelPembina: "Pembina OSIS",
    levelKetuaWakil: "Pengurus Inti (Ketua & Wakil)",
    levelKetuaSekbid: "Ketua Seksi Bidang",
    levelAnggota: "Anggota Seksi Bidang",
    loginMemberTitle: "Masuk Portal Anggota OSIS",
    loginAdminTitle: "Masuk Portal 3 Admin Utama",
    emailLabel: "Email Sekolah",
    passwordLabel: "Kata Sandi",
    totpLabel: "Kode Autentikator 2FA (6 digit)",
    loginSubmit: "Masuk",
    forgotPassword: "Lupa kata sandi?",
    loading: "Memuat...",
  },
  en: {
    brand: "JARING OSIS",
    navHome: "Home",
    navStruktur: "Structure",
    navSekbid: "9 Divisions",
    navGaleri: "Gallery",
    navLaporan: "Reports",
    navLogin: "Member Login",
    navAdmin: "Main Admin",
    navDashboard: "Dashboard",
    navLogout: "Sign Out",
    heroBadge: "OFFICIAL OSIS PORTAL • DEFENSE-IN-DEPTH",
    heroTitle: "Weaving Real Action. Serving with Integrity.",
    heroSubtitle:
      "Official Student Council collaboration platform with 3/3 Executive Quorum verification, 9 structured Divisions, and official PDF report archives.",
    heroCtaSekbid: "Explore 9 Divisions",
    heroCtaLaporan: "View Official Reports",
    visionTitle: "OSIS Vision",
    missionTitle: "OSIS Mission",
    strukturTitle: "OSIS Leadership Structure",
    strukturSub: "Click any card with 2 photos (or press Enter/Space) to toggle pose.",
    sekbidTitle: "9 OSIS Divisions",
    galleryTitle: "Verified Activity Gallery",
    reportsTitle: "Approved Official Reports (3/3 ACC)",
    downloadPdf: "Download Official PDF",
    filterAll: "All Divisions",
    noData: "No data available yet.",
    poseHint: "Click / Enter to switch pose",
    levelPembina: "Student Council Advisor",
    levelKetuaWakil: "Executive Board (President & Vice)",
    levelKetuaSekbid: "Division Heads",
    levelAnggota: "Division Members",
    loginMemberTitle: "OSIS Member Portal Login",
    loginAdminTitle: "Main Admin (3/3) Portal Login",
    emailLabel: "School Email",
    passwordLabel: "Password",
    totpLabel: "2FA Authenticator Code (6 digits)",
    loginSubmit: "Sign In",
    forgotPassword: "Forgot password?",
    loading: "Loading...",
  },
} as const;

type Dict = Record<keyof typeof dict.id, string>;

interface I18nContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: Dict;
}

const I18nContext = createContext<I18nContextValue>({
  lang: "id",
  setLang: () => undefined,
  t: dict.id,
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("id");

  useEffect(() => {
    const saved = window.localStorage.getItem("jaring_osis_lang");
    if (saved === "en" || saved === "id") {
      setLangState(saved);
    }
  }, []);

  const setLang = (next: Lang) => {
    setLangState(next);
    window.localStorage.setItem("jaring_osis_lang", next);
    document.cookie = `jaring_osis_lang=${next}; path=/; max-age=31536000; SameSite=Lax`;
  };

  return (
    <I18nContext.Provider value={{ lang, setLang, t: dict[lang] }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}

export function pickLang(
  lang: Lang,
  idVal: string | null | undefined,
  enVal: string | null | undefined
): string {
  if (lang === "en" && enVal && enVal.trim().length > 0) {
    return enVal;
  }
  return idVal ?? "";
}
