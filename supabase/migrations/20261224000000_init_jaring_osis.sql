-- Jaring OSIS - Defense-in-Depth PostgreSQL Schema (Layer 1)
-- Compatible with Supabase PostgreSQL 17 & standard PostgreSQL 15+

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Enums
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('ADMIN_MAIN', 'MEMBER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE user_status AS ENUM ('INVITED', 'ACTIVE', 'DISABLED', 'DELETED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE auth_token_purpose AS ENUM ('INVITE_ACTIVATION', 'PASSWORD_RESET');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE member_position_level AS ENUM ('PEMBINA', 'KETUA_WAKIL', 'KETUA_SEKBID', 'ANGGOTA');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE proker_status AS ENUM ('PLANNED', 'ONGOING', 'COMPLETED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE report_approval_status AS ENUM ('DRAFT', 'PENDING', 'APPROVED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE approval_decision AS ENUM ('APPROVED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE media_bucket_scope AS ENUM ('PRIVATE', 'PUBLIC');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Users Table (created before site_settings due to FK)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NULL,
  role user_role NOT NULL,
  admin_slot SMALLINT UNIQUE NULL CHECK (admin_slot BETWEEN 1 AND 3),
  status user_status NOT NULL DEFAULT 'INVITED',
  is_locked_term BOOLEAN NOT NULL DEFAULT FALSE,
  term_locked_until TIMESTAMPTZ NULL,
  totp_secret_enc TEXT NULL,
  totp_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  failed_login_count INT NOT NULL DEFAULT 0 CHECK (failed_login_count >= 0),
  locked_until TIMESTAMPTZ NULL,
  last_login_at TIMESTAMPTZ NULL,
  password_changed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT users_email_normalized_chk CHECK (email = lower(btrim(email))),
  CONSTRAINT users_password_required_chk CHECK (password_hash IS NOT NULL OR status = 'INVITED'),
  CONSTRAINT users_admin_slot_lock_chk CHECK (
    (role = 'ADMIN_MAIN' AND admin_slot IS NOT NULL AND is_locked_term = TRUE)
    OR
    (role = 'MEMBER' AND admin_slot IS NULL)
  )
);

-- Normalize email & enforce 1-year ADMIN_MAIN term lock at DB level
CREATE OR REPLACE FUNCTION fn_users_before_write()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.email := lower(btrim(NEW.email));

  IF TG_OP = 'INSERT' THEN
    IF NEW.role = 'ADMIN_MAIN' THEN
      NEW.is_locked_term := TRUE;
      IF NEW.term_locked_until IS NULL THEN
        NEW.term_locked_until := NOW() + INTERVAL '365 days';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.role = 'ADMIN_MAIN' THEN
      IF NEW.role <> OLD.role OR NEW.admin_slot IS DISTINCT FROM OLD.admin_slot OR NEW.is_locked_term <> OLD.is_locked_term THEN
        RAISE EXCEPTION 'ADMIN_MAIN role, admin_slot, and term lock cannot be modified (TERM_LOCKED)'
          USING ERRCODE = '42501';
      END IF;
      IF OLD.term_locked_until IS NOT NULL AND NOW() < OLD.term_locked_until AND NEW.status <> OLD.status THEN
        RAISE EXCEPTION 'ADMIN_MAIN status cannot be changed during 1-year term lock (TERM_LOCKED)'
          USING ERRCODE = '42501';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_before_write ON users;
CREATE TRIGGER trg_users_before_write
BEFORE INSERT OR UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION fn_users_before_write();

CREATE OR REPLACE FUNCTION fn_users_prevent_admin_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.role = 'ADMIN_MAIN' THEN
    RAISE EXCEPTION 'ADMIN_MAIN accounts cannot be deleted (TERM_LOCKED)'
      USING ERRCODE = '42501';
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_prevent_admin_delete ON users;
CREATE TRIGGER trg_users_prevent_admin_delete
BEFORE DELETE ON users
FOR EACH ROW EXECUTE FUNCTION fn_users_prevent_admin_delete();

-- 3. Site Settings (Singleton id = 1)
CREATE OR REPLACE FUNCTION fn_validate_https_social_links(links JSONB)
RETURNS BOOLEAN
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  k TEXT;
  v TEXT;
BEGIN
  IF links IS NULL OR jsonb_typeof(links) <> 'object' THEN
    RETURN FALSE;
  END IF;
  FOR k, v IN SELECT * FROM jsonb_each_text(links) LOOP
    IF v IS NOT NULL AND btrim(v) <> '' AND v !~ '^https://[A-Za-z0-9.-]+' THEN
      RETURN FALSE;
    END IF;
  END LOOP;
  RETURN TRUE;
END;
$$;

CREATE TABLE IF NOT EXISTS site_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  school_name TEXT NOT NULL DEFAULT 'SMA Negeri Nusantara',
  logo_object_key TEXT NULL,
  vision_id TEXT NOT NULL DEFAULT '',
  vision_en TEXT NOT NULL DEFAULT '',
  mission_id TEXT NOT NULL DEFAULT '',
  mission_en TEXT NOT NULL DEFAULT '',
  social_links_json JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (fn_validate_https_social_links(social_links_json)),
  updated_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Sekbid (Strictly 9 rows)
CREATE TABLE IF NOT EXISTS sekbid (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_no SMALLINT UNIQUE NOT NULL CHECK (order_no BETWEEN 1 AND 9),
  slug TEXT UNIQUE NOT NULL,
  name_id TEXT NOT NULL,
  name_en TEXT NOT NULL DEFAULT '',
  desc_id TEXT NOT NULL DEFAULT '',
  desc_en TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION fn_sekbid_prevent_delete_below_9()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  cnt INT;
BEGIN
  SELECT COUNT(*) INTO cnt FROM sekbid;
  IF cnt <= 9 THEN
    RAISE EXCEPTION 'Cannot delete sekbid below minimum 9 sections'
      USING ERRCODE = '42501';
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_sekbid_prevent_delete ON sekbid;
CREATE TRIGGER trg_sekbid_prevent_delete
BEFORE DELETE ON sekbid
FOR EACH ROW EXECUTE FUNCTION fn_sekbid_prevent_delete_below_9();

-- 5. Sessions
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_snapshot user_role NOT NULL,
  ip_hash TEXT NULL,
  user_agent TEXT NULL CHECK (user_agent IS NULL OR char_length(user_agent) <= 256),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_revoked ON sessions (user_id, revoked_at);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions (expires_at);

-- 6. Auth Tokens (Activation & Password Reset)
CREATE TABLE IF NOT EXISTS auth_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose auth_token_purpose NOT NULL,
  token_hash TEXT UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auth_tokens_user_purpose ON auth_tokens (user_id, purpose, used_at);

-- 7. Members
CREATE TABLE IF NOT EXISTS members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE NULL REFERENCES users(id) ON DELETE SET NULL,
  sekbid_id UUID NULL REFERENCES sekbid(id) ON DELETE SET NULL,
  position_level member_position_level NOT NULL,
  position_title_id TEXT NOT NULL,
  position_title_en TEXT NOT NULL DEFAULT '',
  full_name TEXT NOT NULL,
  class_name TEXT NULL,
  photo_pose_1_key TEXT NULL,
  photo_pose_2_key TEXT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_members_level_sort ON members (position_level, sort_order);
CREATE INDEX IF NOT EXISTS idx_members_sekbid ON members (sekbid_id);

-- 8. Proker
CREATE TABLE IF NOT EXISTS proker (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sekbid_id UUID NOT NULL REFERENCES sekbid(id) ON DELETE CASCADE,
  title_id TEXT NOT NULL,
  title_en TEXT NOT NULL DEFAULT '',
  summary_id TEXT NOT NULL DEFAULT '',
  summary_en TEXT NOT NULL DEFAULT '',
  status proker_status NOT NULL DEFAULT 'PLANNED',
  target_date DATE NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_proker_sekbid ON proker (sekbid_id, status);

-- 9. Reports
CREATE TABLE IF NOT EXISTS reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID NOT NULL REFERENCES users(id),
  sekbid_id UUID NOT NULL REFERENCES sekbid(id),
  title_id TEXT NOT NULL,
  title_en TEXT NOT NULL DEFAULT '',
  body_id TEXT NOT NULL,
  body_en TEXT NOT NULL DEFAULT '',
  event_date DATE NOT NULL,
  approval_status report_approval_status NOT NULL DEFAULT 'DRAFT',
  revision_no INT NOT NULL DEFAULT 1 CHECK (revision_no >= 1),
  pdf_object_key TEXT NULL,
  pdf_sha256 TEXT NULL,
  submitted_at TIMESTAMPTZ NULL,
  published_at TIMESTAMPTZ NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_status_published ON reports (approval_status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_sekbid_status ON reports (sekbid_id, approval_status);
CREATE INDEX IF NOT EXISTS idx_reports_author ON reports (author_id, approval_status);

-- 10. Report Approvals (3/3 Quorum per revision)
CREATE TABLE IF NOT EXISTS report_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  revision_no INT NOT NULL,
  admin_user_id UUID NOT NULL REFERENCES users(id),
  decision approval_decision NOT NULL,
  note TEXT NULL,
  decided_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT report_approvals_unique_vote UNIQUE (report_id, revision_no, admin_user_id)
);

CREATE INDEX IF NOT EXISTS idx_report_approvals_lookup ON report_approvals (report_id, revision_no);

-- 11. Report Media
CREATE TABLE IF NOT EXISTS report_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  object_key TEXT NOT NULL,
  bucket_scope media_bucket_scope NOT NULL DEFAULT 'PRIVATE',
  mime_type TEXT NOT NULL,
  width INT NULL,
  height INT NULL,
  size_bytes INT NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
  caption_id TEXT NOT NULL DEFAULT '',
  caption_en TEXT NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_report_media_report ON report_media (report_id, sort_order);

-- 12. Audit Logs (APPEND-ONLY)
CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_id UUID NULL,
  actor_role TEXT NULL,
  action TEXT NOT NULL,
  target_table TEXT NULL,
  target_id TEXT NULL,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_hash TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs (action);

CREATE OR REPLACE FUNCTION fn_audit_logs_immutable()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only; UPDATE and DELETE are forbidden'
    USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_no_update ON audit_logs;
CREATE TRIGGER trg_audit_logs_no_update
BEFORE UPDATE ON audit_logs
FOR EACH ROW EXECUTE FUNCTION fn_audit_logs_immutable();

DROP TRIGGER IF EXISTS trg_audit_logs_no_delete ON audit_logs;
CREATE TRIGGER trg_audit_logs_no_delete
BEFORE DELETE ON audit_logs
FOR EACH ROW EXECUTE FUNCTION fn_audit_logs_immutable();

-- 13. Enable RLS on all tables (blocks direct Supabase PostgREST anon/authenticated access)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE sekbid ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE members ENABLE ROW LEVEL SECURITY;
ALTER TABLE proker ENABLE ROW LEVEL SECURITY;
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE report_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE report_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- 14. Seed initial singleton site_settings & 9 Sekbid (idempotent)
INSERT INTO site_settings (id, school_name, vision_id, vision_en, mission_id, mission_en, social_links_json)
VALUES (
  1,
  'SMA Negeri 1 Nusantara',
  'Mewujudkan OSIS yang berintegritas, kreatif, responsif, dan berdaya saing seperti jaring yang menghubungkan seluruh potensi siswa.',
  'Realizing a Student Council (OSIS) with integrity, creativity, responsiveness, and competitiveness—weaving every student potential together.',
  E'1. Menjalankan program kerja berbasis transparansi dan pelaporan terverifikasi.\n2. Mengembangkan bakat akademik, seni, olahraga, dan teknologi informasi.\n3. Memperkuat solidaritas dan kepedulian sosial warga sekolah.',
  E'1. Execute work programs with transparency and verified reporting.\n2. Cultivate academic, arts, sports, and IT talents.\n3. Strengthen solidarity and social care across the school community.',
  '{"instagram":"https://instagram.com/osis.nusantara","youtube":"https://youtube.com/@osisnusantara"}'::jsonb
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO sekbid (order_no, slug, name_id, name_en, desc_id, desc_en) VALUES
  (1, 'keimanan-ketaqwaan', 'Sekbid 1: Keimanan & Ketaqwaan', 'Division 1: Faith & Piety', 'Pembinaan keimanan, ketaqwaan terhadap Tuhan YME, dan toleransi antarumat beragama.', 'Fostering faith, devotion, and interfaith harmony across the school.'),
  (2, 'budi-pekerti-luhur', 'Sekbid 2: Budi Pekerti Luhur', 'Division 2: Noble Character', 'Penegakan tata krama, disiplin siswa, dan budaya anti-perundungan.', 'Promoting etiquette, student discipline, and anti-bullying culture.'),
  (3, 'kepribadian-unggul-wawasan-kebangsaan', 'Sekbid 3: Wawasan Kebangsaan', 'Division 3: National Insight', 'Upacara bendera, bela negara, dan penguatan karakter Pancasila.', 'Flag ceremonies, civic pride, and Pancasila character building.'),
  (4, 'prestasi-akademik-seni-olahraga', 'Sekbid 4: Akademik, Seni & Olahraga', 'Division 4: Academics, Arts & Sports', 'Kompetisi olimpiade, liga olahraga antar kelas, dan festival seni.', 'Academic olympiads, inter-class sports leagues, and arts festivals.'),
  (5, 'demokrasi-ham-lingkungan', 'Sekbid 5: Demokrasi & Lingkungan', 'Division 5: Democracy & Environment', 'Pemilos demokratis, bank sampah sekolah, dan gerakan Adiwiyata.', 'Democratic student elections, school waste bank, and green initiatives.'),
  (6, 'kreativitas-keterampilan-kewirausahaan', 'Sekbid 6: Kewirausahaan & Keterampilan', 'Division 6: Entrepreneurship & Skills', 'Koperasi siswa, bazar kreatif, dan pelatihan kemandirian ekonomi.', 'Student cooperative, creative bazaars, and entrepreneurship workshops.'),
  (7, 'kualitas-jasmani-kesehatan-gizi', 'Sekbid 7: Kesehatan & Gizi', 'Division 7: Health & Nutrition', 'UKS aktif, donor darah, edukasi gizi seimbang, dan kesehatan mental.', 'School health unit, blood drives, nutrition, and mental health awareness.'),
  (8, 'sastra-dan-budaya', 'Sekbid 8: Sastra & Budaya', 'Division 8: Literature & Culture', 'Bulan bahasa, mading sastra, teater, dan pelestarian budaya daerah.', 'Language month, literary wall magazine, theater, and cultural heritage.'),
  (9, 'teknologi-informasi-komunikasi', 'Sekbid 9: Teknologi Informasi & Komunikasi', 'Division 9: ICT & Digital Media', 'Pengelolaan portal Jaring OSIS, dokumentasi digital, dan literasi siber.', 'Managing Jaring OSIS portal, digital media, and cybersecurity literacy.')
ON CONFLICT (order_no) DO NOTHING;
