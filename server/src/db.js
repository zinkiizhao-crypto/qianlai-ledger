import { DatabaseSync } from 'node:sqlite';
import { createClient } from '@libsql/client';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashSecret } from './auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');

const TURSO_URL = process.env.TURSO_DATABASE_URL?.trim();
const TURSO_TOKEN = process.env.TURSO_AUTH_TOKEN?.trim();

let localSqlite = null;
let tursoClient = null;

if (TURSO_URL) {
  tursoClient = createClient({
    url: TURSO_URL,
    authToken: TURSO_TOKEN || undefined,
  });
  console.log('Database mode: Turso Cloud LibSQL');
} else {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const DB_PATH = process.env.LEDGER_DB_PATH || path.join(DATA_DIR, 'ledger.db');
  localSqlite = new DatabaseSync(DB_PATH);
  localSqlite.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  console.log('Database mode: Local SQLite');
}

export const db = {
  async get(sql, ...params) {
    if (tursoClient) {
      const res = await tursoClient.execute({ sql, args: params });
      return res.rows[0] ? { ...res.rows[0] } : undefined;
    }
    return localSqlite.prepare(sql).get(...params);
  },

  async all(sql, ...params) {
    if (tursoClient) {
      const res = await tursoClient.execute({ sql, args: params });
      return res.rows.map((r) => ({ ...r }));
    }
    return localSqlite.prepare(sql).all(...params);
  },

  async run(sql, ...params) {
    if (tursoClient) {
      const res = await tursoClient.execute({ sql, args: params });
      return { changes: Number(res.rowsAffected || 0) };
    }
    const info = localSqlite.prepare(sql).run(...params);
    return { changes: Number(info.changes || 0) };
  },

  async exec(sql) {
    if (tursoClient) {
      await tursoClient.executeMultiple(sql);
      return;
    }
    localSqlite.exec(sql);
  },

  async batch(statements) {
    if (tursoClient) {
      await tursoClient.batch(
        statements.map((s) => ({ sql: s.sql, args: s.args || [] })),
        'write'
      );
      return;
    }
    localSqlite.exec('BEGIN');
    try {
      for (const s of statements) {
        localSqlite.prepare(s.sql).run(...(s.args || []));
      }
      localSqlite.exec('COMMIT');
    } catch (err) {
      localSqlite.exec('ROLLBACK');
      throw err;
    }
  },
};

export const AVATAR_COLORS = [
  '#2563eb',
  '#db2777',
  '#059669',
  '#d97706',
  '#7c3aed',
  '#0891b2',
];

export const PARENTING_CATEGORIES = [
  { name: '产检生产月子', type: 'expense', icon: 'baby', color: '#ec4899', group: 'parenting' },
  { name: '奶粉辅食', type: 'expense', icon: 'milk', color: '#f59e0b', group: 'parenting' },
  { name: '纸尿裤洗护', type: 'expense', icon: 'sparkles', color: '#06b6d4', group: 'parenting' },
  { name: '婴儿用品车床', type: 'expense', icon: 'shopping-bag', color: '#8b5cf6', group: 'parenting' },
  { name: '宝宝服饰', type: 'expense', icon: 'shirt', color: '#f43f5e', group: 'parenting' },
  { name: '儿保疫苗医疗', type: 'expense', icon: 'stethoscope', color: '#ef4444', group: 'parenting' },
  { name: '早教玩具绘本', type: 'expense', icon: 'book-open', color: '#10b981', group: 'parenting' },
  { name: '托育保姆', type: 'expense', icon: 'heart-handshake', color: '#6366f1', group: 'parenting' },
];

export const RENOVATION_CATEGORIES = [
  { name: '硬装施工', type: 'expense', icon: 'hammer', color: '#d97706', group: 'renovation' },
  { name: '主材建材', type: 'expense', icon: 'layers', color: '#ea580c', group: 'renovation' },
  { name: '全屋定制', type: 'expense', icon: 'layout-grid', color: '#b45309', group: 'renovation' },
  { name: '卫浴五金', type: 'expense', icon: 'droplet', color: '#0284c7', group: 'renovation' },
  { name: '家具软装', type: 'expense', icon: 'sofa', color: '#7c3aed', group: 'renovation' },
  { name: '家用电器', type: 'expense', icon: 'tv', color: '#2563eb', group: 'renovation' },
  { name: '设计验房', type: 'expense', icon: 'ruler', color: '#059669', group: 'renovation' },
  { name: '新家装修', type: 'expense', icon: 'home', color: '#f59e0b', group: 'renovation' },
];

export const DEFAULT_CATEGORIES = [
  { name: '房贷', type: 'expense', icon: 'landmark', color: '#4f46e5', group: 'general' },
  { name: '车贷', type: 'expense', icon: 'car', color: '#2563eb', group: 'general' },
  { name: '车位费', type: 'expense', icon: 'parking', color: '#0284c7', group: 'general' },
  { name: '水电燃气', type: 'expense', icon: 'zap', color: '#eab308', group: 'general' },
  { name: '餐饮美食', type: 'expense', icon: 'utensils', color: '#f97316', group: 'general' },
  { name: '买菜日用', type: 'expense', icon: 'shopping-basket', color: '#10b981', group: 'general' },
  { name: '交通出行', type: 'expense', icon: 'car', color: '#3b82f6', group: 'general' },
  { name: '居住物业', type: 'expense', icon: 'home', color: '#6366f1', group: 'general' },
  { name: '孩子教育', type: 'expense', icon: 'graduation-cap', color: '#ec4899', group: 'general' },
  { name: '医疗健康', type: 'expense', icon: 'heart-pulse', color: '#ef4444', group: 'general' },
  { name: '休闲娱乐', type: 'expense', icon: 'gamepad-2', color: '#8b5cf6', group: 'general' },
  { name: '服饰购物', type: 'expense', icon: 'shirt', color: '#14b8a6', group: 'general' },
  { name: '其他支出', type: 'expense', icon: 'circle-ellipsis', color: '#64748b', group: 'general' },
  ...PARENTING_CATEGORIES,
  ...RENOVATION_CATEGORIES,
  { name: '工资薪金', type: 'income', icon: 'briefcase', color: '#16a34a', group: 'general' },
  { name: '理财收益', type: 'income', icon: 'trending-up', color: '#0ea5e9', group: 'general' },
  { name: '奖金补贴', type: 'income', icon: 'gift', color: '#f59e0b', group: 'general' },
  { name: '其他收入', type: 'income', icon: 'wallet', color: '#84cc16', group: 'general' },
];

export async function initDb() {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS families (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      invite_code TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS members (
      id TEXT PRIMARY KEY,
      family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      account TEXT,
      avatar_color TEXT NOT NULL,
      pin_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      created_at TEXT NOT NULL,
      UNIQUE(family_id, name)
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('expense', 'income')),
      icon TEXT NOT NULL,
      color TEXT NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 0,
      group_name TEXT NOT NULL DEFAULT 'general'
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
      type TEXT NOT NULL CHECK(type IN ('expense', 'income')),
      amount_cents INTEGER NOT NULL CHECK(amount_cents > 0),
      note TEXT NOT NULL DEFAULT '',
      occurred_on TEXT NOT NULL,
      is_fixed INTEGER NOT NULL DEFAULT 0,
      recurring_bill_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS budgets (
      id TEXT PRIMARY KEY,
      family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
      month TEXT NOT NULL,
      category_id TEXT REFERENCES categories(id) ON DELETE CASCADE,
      limit_cents INTEGER NOT NULL CHECK(limit_cents >= 0),
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS recurring_bills (
      id TEXT PRIMARY KEY,
      family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
      name TEXT NOT NULL,
      amount_cents INTEGER NOT NULL CHECK(amount_cents > 0),
      day_of_month INTEGER NOT NULL CHECK(day_of_month BETWEEN 1 AND 31),
      is_variable INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tx_family_date ON transactions(family_id, occurred_on DESC);
    CREATE INDEX IF NOT EXISTS idx_tx_family_member ON transactions(family_id, member_id);
    CREATE INDEX IF NOT EXISTS idx_tx_family_category ON transactions(family_id, category_id);
    CREATE INDEX IF NOT EXISTS idx_budgets_family_month ON budgets(family_id, month);
    CREATE INDEX IF NOT EXISTS idx_recurring_family ON recurring_bills(family_id);
  `);

  // Safe migrations for existing databases
  const txCols = (await db.all('PRAGMA table_info(transactions)')).map((c) => c.name);
  if (!txCols.includes('is_fixed')) {
    await db.exec('ALTER TABLE transactions ADD COLUMN is_fixed INTEGER NOT NULL DEFAULT 0;');
  }
  if (!txCols.includes('recurring_bill_id')) {
    await db.exec('ALTER TABLE transactions ADD COLUMN recurring_bill_id TEXT;');
  }
  const catCols = (await db.all('PRAGMA table_info(categories)')).map((c) => c.name);
  if (!catCols.includes('group_name')) {
    await db.exec("ALTER TABLE categories ADD COLUMN group_name TEXT NOT NULL DEFAULT 'general';");
  }
  const memCols = (await db.all('PRAGMA table_info(members)')).map((c) => c.name);
  if (!memCols.includes('account')) {
    await db.exec('ALTER TABLE members ADD COLUMN account TEXT;');
  }
  await db.exec(
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_members_account ON members(account) WHERE account IS NOT NULL;'
  );
}

export function generateInviteCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return code;
}

export function buildSeedCategoryStatements(familyId) {
  const stmts = [];
  const created = [];
  for (const cat of DEFAULT_CATEGORIES) {
    const id = crypto.randomUUID();
    stmts.push({
      sql: 'INSERT INTO categories (id, family_id, name, type, icon, color, is_default, group_name) VALUES (?, ?, ?, ?, ?, ?, 1, ?)',
      args: [id, familyId, cat.name, cat.type, cat.icon, cat.color, cat.group || 'general'],
    });
    created.push({ id, ...cat });
  }
  return { stmts, created };
}

export async function ensureParentingCategories(familyId) {
  const existing = await db.all(
    'SELECT id, name, group_name FROM categories WHERE family_id = ?',
    familyId
  );
  const byName = Object.fromEntries(existing.map((c) => [c.name, c]));
  const stmts = [];

  for (const cat of [...PARENTING_CATEGORIES, ...RENOVATION_CATEGORIES]) {
    if (!byName[cat.name]) {
      stmts.push({
        sql: 'INSERT INTO categories (id, family_id, name, type, icon, color, is_default, group_name) VALUES (?, ?, ?, ?, ?, ?, 1, ?)',
        args: [crypto.randomUUID(), familyId, cat.name, cat.type, cat.icon, cat.color, cat.group],
      });
    } else if (byName[cat.name].group_name !== cat.group) {
      stmts.push({
        sql: 'UPDATE categories SET group_name = ? WHERE id = ?',
        args: [cat.group, byName[cat.name].id],
      });
    }
  }

  if (stmts.length > 0) {
    await db.batch(stmts);
  }
}

export async function ensureDemoFamily() {
  const existing = await db.get('SELECT id FROM families WHERE invite_code = ?', 'DEMO88');
  if (existing) {
    return existing.id;
  }

  const now = new Date().toISOString();
  const familyId = crypto.randomUUID();
  const { stmts: catStmts } = buildSeedCategoryStatements(familyId);

  await db.batch([
    {
      sql: 'INSERT INTO families (id, name, invite_code, created_at) VALUES (?, ?, ?, ?)',
      args: [familyId, '幸福小家（演示）', 'DEMO88', now],
    },
    {
      sql: 'INSERT INTO members (id, family_id, name, avatar_color, pin_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      args: [crypto.randomUUID(), familyId, '爸爸', '#2563eb', hashSecret('0000'), 'admin', now],
    },
    ...catStmts,
  ]);

  return familyId;
}
