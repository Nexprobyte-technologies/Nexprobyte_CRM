-- Nexprobyte Technologies CRM — PostgreSQL Schema
-- Compatible with PostgreSQL 15+

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  role TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_label TEXT NOT NULL DEFAULT 'Today',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS custom_roles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  permissions JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  company TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  requirement TEXT NOT NULL DEFAULT 'Website',
  amount INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'WhatsApp',
  executive TEXT NOT NULL DEFAULT 'Unassigned',
  status TEXT NOT NULL DEFAULT 'New Lead',
  progress INTEGER NOT NULL DEFAULT 5,
  payment_type TEXT NOT NULL DEFAULT 'Advance',
  payment_status TEXT NOT NULL DEFAULT 'Not Started',
  dev_stage TEXT NOT NULL DEFAULT 'To Do',
  eta TEXT NOT NULL DEFAULT '—',
  dev_remark TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  designation TEXT NOT NULL DEFAULT '',
  alternate_phone TEXT NOT NULL DEFAULT '',
  pincode TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS lead_remarks (
  id BIGSERIAL PRIMARY KEY,
  lead_id TEXT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  call_status TEXT NOT NULL,
  next_date TEXT NOT NULL DEFAULT '—',
  at_label TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS db_leads (
  id BIGSERIAL PRIMARY KEY,
  company TEXT NOT NULL DEFAULT '',
  contact TEXT NOT NULL DEFAULT '',
  designation TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  alternate_phone TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT '',
  pincode TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  origin TEXT NOT NULL DEFAULT 'CSV',
  converted_lead_id TEXT REFERENCES leads(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_db_leads_state ON db_leads(state);
CREATE INDEX IF NOT EXISTS idx_db_leads_city ON db_leads(city);

CREATE TABLE IF NOT EXISTS attendance_records (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  employee_name TEXT NOT NULL,
  role TEXT NOT NULL,
  work_date TEXT NOT NULL,
  check_in TEXT,
  tea1_start TEXT,
  tea1_end TEXT,
  lunch_start TEXT,
  lunch_end TEXT,
  tea2_start TEXT,
  tea2_end TEXT,
  check_out TEXT,
  marked_absent BOOLEAN NOT NULL DEFAULT FALSE,
  edited_by_owner BOOLEAN NOT NULL DEFAULT FALSE,
  edit_reason TEXT,
  status_override TEXT,
  approval_flags JSONB NOT NULL DEFAULT '{}'::jsonb,
  edit_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  UNIQUE(user_id, work_date)
);

CREATE TABLE IF NOT EXISTS pending_approvals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  employee_name TEXT NOT NULL,
  role TEXT NOT NULL,
  work_date TEXT NOT NULL,
  field TEXT NOT NULL,
  requested_time TEXT NOT NULL,
  scheduled_time TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS salary_settings (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  monthly_salary INTEGER NOT NULL DEFAULT 0,
  late_deduction INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS salary_statuses (
  key_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  month_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending'
);

CREATE TABLE IF NOT EXISTS payslips (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  employee_name TEXT NOT NULL,
  month_key TEXT NOT NULL,
  gross INTEGER NOT NULL DEFAULT 0,
  late_deduction INTEGER NOT NULL DEFAULT 0,
  net INTEGER NOT NULL DEFAULT 0,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS company_settings (
  id INTEGER PRIMARY KEY DEFAULT 1,
  website TEXT NOT NULL DEFAULT 'Nexprobyte.com',
  email TEXT NOT NULL DEFAULT 'Info@nexprobyte.com',
  phone TEXT NOT NULL DEFAULT '9500042426'
);

CREATE TABLE IF NOT EXISTS company_account_entries (
  id TEXT PRIMARY KEY,
  entry_kind TEXT NOT NULL,
  entry_date TEXT NOT NULL,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_company_account_kind_date ON company_account_entries(entry_kind, entry_date);
