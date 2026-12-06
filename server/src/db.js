import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashSecret } from './auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = process.env.LEDGER_DB_PATH || path.join(DATA_DIR, 'ledger.db');
export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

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
    is_default INTEGER NOT NULL DEFAULT 0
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

// Safe migrations for existing SQLite databases
const txColumns = db.prepare('PRAGMA table_info(transactions)').all().map((c) => c.name);
if (!txColumns.includes('is_fixed')) {
  db.exec('ALTER TABLE transactions ADD COLUMN is_fixed INTEGER NOT NULL DEFAULT 0;');
}
if (!txColumns.includes('recurring_bill_id')) {
  db.exec('ALTER TABLE transactions ADD COLUMN recurring_bill_id TEXT;');
}
const catColumns = db.prepare('PRAGMA table_info(categories)').all().map((c) => c.name);
if (!catColumns.includes('group_name')) {
  db.exec("ALTER TABLE categories ADD COLUMN group_name TEXT NOT NULL DEFAULT 'general';");
}
const memberColumns = db.prepare('PRAGMA table_info(members)').all().map((c) => c.name);
if (!memberColumns.includes('account')) {
  db.exec('ALTER TABLE members ADD COLUMN account TEXT;');
}
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_members_account ON members(account) WHERE account IS NOT NULL;');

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

export function generateInviteCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return code;
}

export function seedDefaultCategories(familyId) {
  const insert = db.prepare(
    'INSERT INTO categories (id, family_id, name, type, icon, color, is_default, group_name) VALUES (?, ?, ?, ?, ?, ?, 1, ?)'
  );
  const created = [];
  for (const cat of DEFAULT_CATEGORIES) {
    const id = crypto.randomUUID();
    insert.run(id, familyId, cat.name, cat.type, cat.icon, cat.color, cat.group || 'general');
    created.push({ id, ...cat });
  }
  return created;
}

/**
 * Ensure any existing family has the pre-filled parenting categories.
 */
export function ensureParentingCategories(familyId) {
  const existing = db
    .prepare('SELECT id, name, group_name FROM categories WHERE family_id = ?')
    .all(familyId);
  const byName = Object.fromEntries(existing.map((c) => [c.name, c]));
  const insert = db.prepare(
    'INSERT INTO categories (id, family_id, name, type, icon, color, is_default, group_name) VALUES (?, ?, ?, ?, ?, ?, 1, ?)'
  );
  const updateGroup = db.prepare('UPDATE categories SET group_name = ? WHERE id = ?');

  for (const cat of [...PARENTING_CATEGORIES, ...RENOVATION_CATEGORIES]) {
    if (!byName[cat.name]) {
      insert.run(crypto.randomUUID(), familyId, cat.name, cat.type, cat.icon, cat.color, cat.group);
    } else if (byName[cat.name].group_name !== cat.group) {
      updateGroup.run(cat.group, byName[cat.name].id);
    }
  }
}

function ensureDemoRecurringBills(familyId) {
  const existingCount = db
    .prepare('SELECT COUNT(*) AS cnt FROM recurring_bills WHERE family_id = ?')
    .get(familyId).cnt;
  if (existingCount > 0) return;

  const now = new Date().toISOString();
  const existingCats = db
    .prepare('SELECT id, name FROM categories WHERE family_id = ?')
    .all(familyId);
  const catMap = Object.fromEntries(existingCats.map((c) => [c.name, c.id]));

  const insertCat = db.prepare(
    'INSERT INTO categories (id, family_id, name, type, icon, color, is_default) VALUES (?, ?, ?, ?, ?, ?, 1)'
  );
  for (const def of DEFAULT_CATEGORIES) {
    if (!catMap[def.name]) {
      const id = crypto.randomUUID();
      insertCat.run(id, familyId, def.name, def.type, def.icon, def.color);
      catMap[def.name] = id;
    }
  }

  const firstMember = db
    .prepare('SELECT id FROM members WHERE family_id = ? ORDER BY created_at ASC LIMIT 1')
    .get(familyId);
  if (!firstMember) return;

  const insertBill = db.prepare(
    `INSERT INTO recurring_bills
      (id, family_id, member_id, category_id, name, amount_cents, day_of_month, is_variable, is_active, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
  );

  const bills = [
    ['每月房贷', '房贷', 450000, 1, 0, '住房按揭自动扣款'],
    ['汽车月供', '车贷', 220000, 10, 0, '车贷自动扣款'],
    ['小区车位费', '车位费', 35000, 15, 0, '地下车库月租'],
    ['水电燃气费', '水电燃气', 38000, 20, 1, '每月出账后可微调金额'],
  ];

  for (const [name, catName, amountCents, dayOfMonth, isVariable, note] of bills) {
    const categoryId = catMap[catName];
    if (!categoryId) continue;
    insertBill.run(
      crypto.randomUUID(),
      familyId,
      firstMember.id,
      categoryId,
      name,
      amountCents,
      dayOfMonth,
      isVariable,
      note,
      now
    );
  }
}

/**
 * Ensure a rich demo family exists (invite_code: DEMO88) for instant preview.
 */
export function ensureDemoFamily() {
  const existing = db.prepare('SELECT id FROM families WHERE invite_code = ?').get('DEMO88');
  if (existing) {
    ensureDemoRecurringBills(existing.id);
    // Ensure demo members use default PIN 0000
    const pinHash = hashSecret('0000');
    db.prepare('UPDATE members SET pin_hash = ? WHERE family_id = ?').run(pinHash, existing.id);
    return existing.id;
  }

  const now = new Date().toISOString();
  const familyId = crypto.randomUUID();
  db.prepare('INSERT INTO families (id, name, invite_code, created_at) VALUES (?, ?, ?, ?)').run(
    familyId,
    '幸福小家（演示）',
    'DEMO88',
    now
  );

  const cats = seedDefaultCategories(familyId);
  const catByName = Object.fromEntries(cats.map((c) => [c.name, c]));

  const members = [
    { id: crypto.randomUUID(), name: '爸爸', color: '#2563eb', role: 'admin' },
    { id: crypto.randomUUID(), name: '妈妈', color: '#db2777', role: 'member' },
    { id: crypto.randomUUID(), name: '奶奶', color: '#059669', role: 'member' },
  ];
  const insertMember = db.prepare(
    'INSERT INTO members (id, family_id, name, avatar_color, pin_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  const pinHash = hashSecret('0000');
  for (const m of members) {
    insertMember.run(m.id, familyId, m.name, m.color, pinHash, m.role, now);
  }

  const today = new Date();
  const fmtMonth = (offset) => {
    const d = new Date(today.getFullYear(), today.getMonth() + offset, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  };
  const fmtDay = (monthOffset, day) => {
    const d = new Date(today.getFullYear(), today.getMonth() + monthOffset, day);
    const clamped = d > today ? today : d;
    return `${clamped.getFullYear()}-${String(clamped.getMonth() + 1).padStart(2, '0')}-${String(
      clamped.getDate()
    ).padStart(2, '0')}`;
  };

  const insertTx = db.prepare(
    `INSERT INTO transactions
      (id, family_id, member_id, category_id, type, amount_cents, note, occurred_on, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const samples = [
    // Current month
    [0, 0, '工资薪金', 'income', 1850000, '爸爸月度工资', fmtDay(0, 5)],
    [0, 1, '工资薪金', 'income', 1420000, '妈妈月度工资', fmtDay(0, 10)],
    [0, 0, '理财收益', 'income', 68500, '基金分红', fmtDay(0, 12)],
    [0, 1, '居住物业', 'expense', 420000, '房贷与物业费', fmtDay(0, 1)],
    [0, 2, '买菜日用', 'expense', 26800, '周末菜市场采购', fmtDay(0, 3)],
    [0, 1, '孩子教育', 'expense', 180000, '钢琴与英语兴趣班', fmtDay(0, 6)],
    [0, 0, '餐饮美食', 'expense', 35600, '全家周末聚餐', fmtDay(0, 8)],
    [0, 0, '交通出行', 'expense', 42000, '汽车加油与高速费', fmtDay(0, 11)],
    [0, 2, '买菜日用', 'expense', 19450, '水果牛奶与日用品', fmtDay(0, 14)],
    [0, 1, '服饰购物', 'expense', 69900, '孩子换季外套', fmtDay(0, 16)],
    [0, 0, '医疗健康', 'expense', 23800, '常备药与体检', fmtDay(0, 18)],
    [0, 1, '餐饮美食', 'expense', 12800, '早餐与咖啡', fmtDay(0, 20)],
    // Previous months for trend chart
    [-1, 0, '工资薪金', 'income', 1850000, '爸爸月度工资', fmtDay(-1, 5)],
    [-1, 1, '工资薪金', 'income', 1400000, '妈妈月度工资', fmtDay(-1, 10)],
    [-1, 1, '居住物业', 'expense', 420000, '房贷与物业费', fmtDay(-1, 1)],
    [-1, 2, '买菜日用', 'expense', 165000, '本月买菜汇总', fmtDay(-1, 15)],
    [-1, 0, '餐饮美食', 'expense', 128000, '外出聚餐', fmtDay(-1, 18)],
    [-1, 1, '孩子教育', 'expense', 150000, '辅导班学费', fmtDay(-1, 20)],
    [-2, 0, '工资薪金', 'income', 1850000, '爸爸月度工资', fmtDay(-2, 5)],
    [-2, 1, '工资薪金', 'income', 1380000, '妈妈月度工资', fmtDay(-2, 10)],
    [-2, 1, '居住物业', 'expense', 420000, '房贷与物业费', fmtDay(-2, 1)],
    [-2, 2, '买菜日用', 'expense', 148000, '生鲜日用', fmtDay(-2, 12)],
    [-2, 0, '休闲娱乐', 'expense', 210000, '周边短途游', fmtDay(-2, 22)],
    [-3, 0, '工资薪金', 'income', 1800000, '爸爸月度工资', fmtDay(-3, 5)],
    [-3, 1, '工资薪金', 'income', 1380000, '妈妈月度工资', fmtDay(-3, 10)],
    [-3, 1, '居住物业', 'expense', 420000, '房贷与物业费', fmtDay(-3, 1)],
    [-3, 0, '交通出行', 'expense', 95000, '车险与保养', fmtDay(-3, 14)],
    [-3, 2, '买菜日用', 'expense', 152000, '日常采购', fmtDay(-3, 19)],
  ];

  for (const [, memberIdx, catName, type, cents, note, occurredOn] of samples) {
    const cat = catByName[catName];
    if (!cat) continue;
    insertTx.run(
      crypto.randomUUID(),
      familyId,
      members[memberIdx].id,
      cat.id,
      type,
      cents,
      note,
      occurredOn,
      now,
      now
    );
  }

  // Set current month total budget (¥10,000) and dining budget (¥800)
  const currentMonth = fmtMonth(0);
  const insertBudget = db.prepare(
    'INSERT INTO budgets (id, family_id, month, category_id, limit_cents, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
  );
  insertBudget.run(crypto.randomUUID(), familyId, currentMonth, null, 1000000, now);
  insertBudget.run(crypto.randomUUID(), familyId, currentMonth, catByName['餐饮美食'].id, 80000, now);
  insertBudget.run(crypto.randomUUID(), familyId, currentMonth, catByName['买菜日用'].id, 150000, now);

  ensureDemoRecurringBills(familyId);
  return familyId;
}
