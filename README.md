# Jaring OSIS

Portal web full-stack OSIS bertema Spider-Man dengan arsitektur **Defense-in-Depth (Lapisan 0–7)**, database PostgreSQL (Supabase), desain UI Figma, dukungan dua bahasa (`ID | EN`), dan alur persetujuan kuorum **3/3 Admin Utama** dengan generator PDF resmi terisolasi.

## Arsitektur & Fitur Utama
- **Lapisan 0 (Secrets & Transport)**: Konfigurasi environment terisolasi, bootstrap idempotent 3 akun `ADMIN_MAIN` (fail-closed jika secret kosong atau password < 12 karakter), HTTPS redirect & HSTS di production.
- **Lapisan 1 (PostgreSQL / Supabase)**: 11 tabel dengan constraint, trigger kunci 1 tahun `ADMIN_MAIN`, trigger `audit_logs` append-only, RLS aktif, dan isolasi bucket `pending-uploads` (privat) vs `public-media` (publik).
- **Lapisan 2 (Auth & Session)**: Argon2id (64 MiB), sesi acak 256-bit (SHA-256 hash di DB), cookie `HttpOnly`/`SameSite=Lax`, rate limit & lockout, anti-enumerasi constant-time, aktivasi email token HMAC-SHA256 sekali pakai, dan 2FA TOTP (AES-256-GCM).
- **Lapisan 3–5 (RBAC, Upload & PDF)**: Kuota maksimal 100 anggota dengan `pg_advisory_xact_lock(740100)`, anti-IDOR, validasi magic-bytes + re-encode WebP + hapus EXIF/GPS (`sharp`), serta generator PDF Playwright terisolasi anti-SSRF & anti-XSS.
- **Lapisan 6 (Spider-Man UI & i18n)**: Tema gelap `#0B0F1A`, aksen merah `#C8102E`, biru malam `#0F2A5E`, Canvas 2D jaring interaktif, laba-laba SVG GPU-animated, kartu pengurus 2-pose interaktif, dan switcher bahasa `ID | EN`.

## Menjalankan Secara Lokal
1. Salin `.env.example` menjadi `.env.local` dan isi seluruh Environment Secrets.
2. Jalankan migrasi SQL di `supabase/migrations/20261224000000_init_jaring_osis.sql`.
3. Jalankan bootstrap 3 admin utama:
   ```bash
   npm run bootstrap
   ```
4. Jalankan server pengembangan:
   ```bash
   npm run dev
   ```

## Verifikasi & Pengujian
```bash
npx tsc --noEmit
npm test
npm run build
```
