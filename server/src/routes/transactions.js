import express from 'express';
import crypto from 'node:crypto';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';

const router = express.Router();
router.use(requireAuth);

function buildFilterQuery(familyId, query) {
  const conditions = ['t.family_id = ?'];
  const params = [familyId];

  if (query.month && /^\d{4}-\d{2}$/.test(query.month)) {
    conditions.push("substr(t.occurred_on, 1, 7) = ?");
    params.push(query.month);
  }
  if (query.startDate && /^\d{4}-\d{2}-\d{2}$/.test(query.startDate)) {
    conditions.push('t.occurred_on >= ?');
    params.push(query.startDate);
  }
  if (query.endDate && /^\d{4}-\d{2}-\d{2}$/.test(query.endDate)) {
    conditions.push('t.occurred_on <= ?');
    params.push(query.endDate);
  }
  if (query.type && ['expense', 'income'].includes(query.type)) {
    conditions.push('t.type = ?');
    params.push(query.type);
  }
  if (query.categoryId) {
    conditions.push('t.category_id = ?');
    params.push(query.categoryId);
  }
  if (query.memberId) {
    conditions.push('t.member_id = ?');
    params.push(query.memberId);
  }
  if (query.q && String(query.q).trim()) {
    const kw = `%${String(query.q).trim()}%`;
    conditions.push('(t.note LIKE ? OR c.name LIKE ? OR m.name LIKE ?)');
    params.push(kw, kw, kw);
  }

  return { where: conditions.join(' AND '), params };
}

function mapRow(r) {
  return {
    id: r.id,
    type: r.type,
    amountCents: r.amount_cents,
    note: r.note,
    occurredOn: r.occurred_on,
    isFixed: Boolean(r.is_fixed),
    recurringBillId: r.recurring_bill_id || null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    member: {
      id: r.member_id,
      name: r.member_name,
      avatarColor: r.member_color,
    },
    category: {
      id: r.category_id,
      name: r.category_name,
      icon: r.category_icon,
      color: r.category_color,
    },
  };
}

const BASE_SELECT = `
  SELECT
    t.id, t.type, t.amount_cents, t.note, t.occurred_on, t.is_fixed, t.recurring_bill_id, t.created_at, t.updated_at,
    t.member_id, m.name AS member_name, m.avatar_color AS member_color,
    t.category_id, c.name AS category_name, c.icon AS category_icon, c.color AS category_color
  FROM transactions t
  JOIN members m ON m.id = t.member_id
  JOIN categories c ON c.id = t.category_id
`;

/**
 * GET /api/transactions
 */
router.get('/', (req, res) => {
  const { where, params } = buildFilterQuery(req.auth.familyId, req.query);
  const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
  const offset = Math.max(Number(req.query.offset) || 0, 0);

  const rows = db
    .prepare(`${BASE_SELECT} WHERE ${where} ORDER BY t.occurred_on DESC, t.created_at DESC LIMIT ? OFFSET ?`)
    .all(...params, limit, offset);

  const totalRow = db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM transactions t JOIN members m ON m.id = t.member_id JOIN categories c ON c.id = t.category_id WHERE ${where}`
    )
    .get(...params);

  res.json({
    items: rows.map(mapRow),
    total: totalRow.cnt,
  });
});

/**
 * GET /api/transactions/export
 * Downloads filtered transactions as UTF-8 BOM CSV for Excel/Numbers.
 */
router.get('/export', (req, res) => {
  const { where, params } = buildFilterQuery(req.auth.familyId, req.query);
  const rows = db
    .prepare(`${BASE_SELECT} WHERE ${where} ORDER BY t.occurred_on DESC, t.created_at DESC`)
    .all(...params);

  const escapeCsv = (val) => {
    const s = String(val ?? '');
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const lines = ['日期,类型,分类,金额(元),成员,备注'];
  for (const r of rows) {
    lines.push(
      [
        r.occurred_on,
        r.type === 'expense' ? '支出' : '收入',
        escapeCsv(r.category_name),
        (r.amount_cents / 100).toFixed(2),
        escapeCsv(r.member_name),
        escapeCsv(r.note),
      ].join(',')
    );
  }

  const filename = `family-ledger-${req.query.month || 'all'}.csv`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send('\uFEFF' + lines.join('\r\n'));
});

/**
 * POST /api/transactions
 */
router.post('/', (req, res) => {
  const type = req.body?.type;
  const amountCents = Math.round(Number(req.body?.amountCents));
  const categoryId = String(req.body?.categoryId || '').trim();
  const memberId = String(req.body?.memberId || req.auth.memberId).trim();
  const note = String(req.body?.note || '').trim().slice(0, 200);
  const occurredOn = String(req.body?.occurredOn || '').trim();
  const isFixed = type === 'expense' && req.body?.isFixed ? 1 : 0;

  if (!['expense', 'income'].includes(type)) {
    return res.status(400).json({ error: '无效的收支类型' });
  }
  if (!Number.isFinite(amountCents) || amountCents <= 0) {
    return res.status(400).json({ error: '金额必须大于 0' });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(occurredOn)) {
    return res.status(400).json({ error: '日期格式应为 YYYY-MM-DD' });
  }

  const cat = db
    .prepare('SELECT id FROM categories WHERE id = ? AND family_id = ? AND type = ?')
    .get(categoryId, req.auth.familyId, type);
  if (!cat) {
    return res.status(400).json({ error: '分类不存在或与收支类型不匹配' });
  }

  const member = db
    .prepare('SELECT id FROM members WHERE id = ? AND family_id = ?')
    .get(memberId, req.auth.familyId);
  if (!member) {
    return res.status(400).json({ error: '成员不存在' });
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO transactions
      (id, family_id, member_id, category_id, type, amount_cents, note, occurred_on, is_fixed, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, req.auth.familyId, memberId, categoryId, type, amountCents, note, occurredOn, isFixed, now, now);

  const created = db.prepare(`${BASE_SELECT} WHERE t.id = ?`).get(id);
  res.status(201).json(mapRow(created));
});

/**
 * PUT /api/transactions/:id
 */
router.put('/:id', (req, res) => {
  const existing = db
    .prepare('SELECT * FROM transactions WHERE id = ? AND family_id = ?')
    .get(req.params.id, req.auth.familyId);
  if (!existing) {
    return res.status(404).json({ error: '账单记录不存在' });
  }

  const type = req.body?.type ?? existing.type;
  const amountCents =
    req.body?.amountCents !== undefined ? Math.round(Number(req.body.amountCents)) : existing.amount_cents;
  const categoryId = req.body?.categoryId ?? existing.category_id;
  const memberId = req.body?.memberId ?? existing.member_id;
  const note = req.body?.note !== undefined ? String(req.body.note).trim().slice(0, 200) : existing.note;
  const occurredOn = req.body?.occurredOn ?? existing.occurred_on;
  const isFixed =
    type === 'expense'
      ? req.body?.isFixed !== undefined
        ? req.body.isFixed
          ? 1
          : 0
        : existing.is_fixed
      : 0;

  if (!['expense', 'income'].includes(type)) {
    return res.status(400).json({ error: '无效的收支类型' });
  }
  if (!Number.isFinite(amountCents) || amountCents <= 0) {
    return res.status(400).json({ error: '金额必须大于 0' });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(occurredOn)) {
    return res.status(400).json({ error: '日期格式应为 YYYY-MM-DD' });
  }

  const cat = db
    .prepare('SELECT id FROM categories WHERE id = ? AND family_id = ? AND type = ?')
    .get(categoryId, req.auth.familyId, type);
  if (!cat) {
    return res.status(400).json({ error: '分类不存在或与收支类型不匹配' });
  }

  const member = db
    .prepare('SELECT id FROM members WHERE id = ? AND family_id = ?')
    .get(memberId, req.auth.familyId);
  if (!member) {
    return res.status(400).json({ error: '成员不存在' });
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE transactions
     SET member_id = ?, category_id = ?, type = ?, amount_cents = ?, note = ?, occurred_on = ?, is_fixed = ?, updated_at = ?
     WHERE id = ? AND family_id = ?`
  ).run(memberId, categoryId, type, amountCents, note, occurredOn, isFixed, now, existing.id, req.auth.familyId);

  const updated = db.prepare(`${BASE_SELECT} WHERE t.id = ?`).get(existing.id);
  res.json(mapRow(updated));
});

/**
 * DELETE /api/transactions/:id
 */
router.delete('/:id', (req, res) => {
  const result = db
    .prepare('DELETE FROM transactions WHERE id = ? AND family_id = ?')
    .run(req.params.id, req.auth.familyId);
  if (result.changes === 0) {
    return res.status(404).json({ error: '账单记录不存在' });
  }
  res.json({ ok: true });
});

export default router;
