-- Cloudflare D1 (SQLite) Schema cho Sổ Tiền
-- Tối ưu sẵn toàn bộ Indexes để tránh full-table scan trên D1 Free Tier

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,             -- Format: pbkdf2_sha256$<iterations>$<saltHex>$<hashHex>
  role TEXT NOT NULL DEFAULT 'member',     -- 'admin' | 'member'
  status TEXT NOT NULL DEFAULT 'active',   -- 'active' | 'revoked'
  own_account_hints TEXT NOT NULL DEFAULT '[]', -- JSON string array
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ledgers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'personal',   -- 'personal' | 'shared'
  owner_id TEXT NOT NULL,
  monthly_budget INTEGER,
  created_at TEXT NOT NULL,
  FOREIGN KEY (owner_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS ledger_members (
  ledger_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member',     -- 'owner' | 'member'
  joined_at TEXT NOT NULL,
  PRIMARY KEY (ledger_id, user_id),
  FOREIGN KEY (ledger_id) REFERENCES ledgers(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS invites (
  code TEXT PRIMARY KEY,
  created_by TEXT NOT NULL,
  target_ledger_id TEXT,                   -- NULL = chỉ tạo tài khoản + sổ cá nhân; có ID = tự động thêm vào sổ chung
  max_uses INTEGER NOT NULL DEFAULT 1,
  used_count INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (created_by) REFERENCES users(id),
  FOREIGN KEY (target_ledger_id) REFERENCES ledgers(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  ledger_id TEXT NOT NULL,
  name TEXT NOT NULL,
  icon TEXT NOT NULL,
  color TEXT NOT NULL,
  type TEXT NOT NULL,                      -- 'expense' | 'income'
  monthly_budget INTEGER,
  sort_order INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (ledger_id) REFERENCES ledgers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  ledger_id TEXT NOT NULL,
  created_by TEXT NOT NULL,
  type TEXT NOT NULL,                      -- 'expense' | 'income' | 'transfer'
  amount INTEGER NOT NULL,                 -- Số nguyên VNĐ dương
  category_id TEXT,
  counterparty TEXT NOT NULL DEFAULT '',
  source_app TEXT,
  reference_code TEXT,
  note TEXT NOT NULL DEFAULT '',
  transaction_time TEXT NOT NULL,          -- ISO 8601 theo GMT+7 (+07:00)
  image_hash TEXT,                         -- SHA-256 hex để chống gửi trùng
  confidence REAL,
  raw_ai_json TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (ledger_id) REFERENCES ledgers(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES users(id),
  FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
);

-- Indexes bắt buộc để giữ số lượng rows scanned cực thấp trên Cloudflare D1 Free Tier
CREATE INDEX IF NOT EXISTS idx_ledger_members_user ON ledger_members(user_id);
CREATE INDEX IF NOT EXISTS idx_categories_ledger ON categories(ledger_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_tx_ledger_time ON transactions(ledger_id, transaction_time DESC);
CREATE INDEX IF NOT EXISTS idx_tx_ledger_ref ON transactions(ledger_id, reference_code);
CREATE INDEX IF NOT EXISTS idx_tx_ledger_hash ON transactions(ledger_id, image_hash);
CREATE INDEX IF NOT EXISTS idx_tx_ledger_amount_time ON transactions(ledger_id, amount, transaction_time);
