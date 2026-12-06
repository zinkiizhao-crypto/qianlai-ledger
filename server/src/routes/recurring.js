import express from 'express';
import crypto from 'node:crypto';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';

const router = express.Router();
router.use(requireAuth);

function clampDateToMonth(month, dayOfMonth) {
  const [y, m] = month.split('-').map(Number);
  const maxDay = new Date(y, m, 0).getDate();
  const day = Math.min(Math.max(1, dayOfMonth), maxDay);
  return `${month}-${String(day).padStart(2, '0')}`;
}

/**
 * GET /api/recurring?month=YYYY-MM
 */
router.get('/', (req, res) => {
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const month = /^\d{4}-\d{2}$/.test(req.query.month) ? req.query.month : defaultMonth;

  const bills = db
    .prepare(
      `SELECT r.*, c.name AS category_name, c.color AS category_color,
              m.name AS member_name, m.avatar_color AS member_color
       FROM recurring_bills r
       JOIN categories c ON c.id = r.category_id
       JOIN members m ON m.id = r.member_id
       WHERE r.family_id = ? AND r.is_active = 1
       ORDER BY r.day_of_month ASC, r.created_at ASC`
    )
    .all(req.auth.familyId);

  const paidRows = db
    .prepare(
      `SELECT id, recurring_bill_id, amount_cents, occurred_on
       FROM transactions
       WHERE family_id = ? AND recurring_bill_id IS NOT NULL AND substr(occurred_on, 1, 7) = ?`
    )
    .all(req.auth.familyId, month);

  const paidMap = Object.fromEntries(paidRows.map((p) => [p.recurring_bill_id, p]));

  const items = bills.map((b) => {
    const paid = paidMap[b.id] || null;
    return {
      id: b.id,
      name: b.name,
      amountCents: b.amount_cents,
      dayOfMonth: b.day_of_month,
      isVariable: Boolean(b.is_variable),
      note: b.note,
      category: {
        id: b.category_id,
        name: b.category_name,
        color: b.category_color,
      },
      member: {
        id: b.member_id,
        name: b.member_name,
        avatarColor: b.member_color,
      },
      paidTx: paid
        ? {
            id: paid.id,
            amountCents: paid.amount_cents,
            occurredOn: paid.occurred_on,
          }
        : null,
    };
  });

  res.json({ month, items });
});

/**
 * POST /api/recurring
 */
router.post('/', (req, res) => {
  const name = String(req.body?.name || '').trim();
  const amountCents = Math.round(Number(req.body?.amountCents));
  const dayOfMonth = Number(req.body?.dayOfMonth);
  const categoryId = String(req.body?.categoryId || '').trim();
  const memberId = String(req.body?.memberId || req.auth.memberId).trim();
  const isVariable = req.body?.isVariable ? 1 : 0;
  const note = String(req.body?.note || '').trim().slice(0, 200);

  if (!name) return res.status(400).json({ error: '请填写固定账单名称' });
  if (!Number.isFinite(amountCents) || amountCents <= 0) {
    return res.status(400).json({ error: '金额必须大于 0' });
  }
  if (!Number.isInteger(dayOfMonth) || dayOfMonth < 1 || dayOfMonth > 31) {
    return res.status(400).json({ error: '每月扣款日需在 1-31 之间' });
  }

  const cat = db
    .prepare("SELECT id FROM categories WHERE id = ? AND family_id = ? AND type = 'expense'")
    .get(categoryId, req.auth.familyId);
  if (!cat) return res.status(400).json({ error: '请选择有效的支出分类' });

  const member = db
    .prepare('SELECT id FROM members WHERE id = ? AND family_id = ?')
    .get(memberId, req.auth.familyId);
  if (!member) return res.status(400).json({ error: '成员不存在' });

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO recurring_bills
      (id, family_id, member_id, category_id, name, amount_cents, day_of_month, is_variable, is_active, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
  ).run(id, req.auth.familyId, memberId, categoryId, name, amountCents, dayOfMonth, isVariable, note, now);

  res.status(201).json({ id, name, amountCents, dayOfMonth, isVariable: Boolean(isVariable), note });
});

/**
 * PUT /api/recurring/:id
 */
router.put('/:id', (req, res) => {
  const existing = db
    .prepare('SELECT * FROM recurring_bills WHERE id = ? AND family_id = ?')
    .get(req.params.id, req.auth.familyId);
  if (!existing) return res.status(404).json({ error: '固定账单不存在' });

  const name = req.body?.name !== undefined ? String(req.body.name).trim() : existing.name;
  const amountCents =
    req.body?.amountCents !== undefined ? Math.round(Number(req.body.amountCents)) : existing.amount_cents;
  const dayOfMonth =
    req.body?.dayOfMonth !== undefined ? Number(req.body.dayOfMonth) : existing.day_of_month;
  const categoryId = req.body?.categoryId ?? existing.category_id;
  const memberId = req.body?.memberId ?? existing.member_id;
  const isVariable =
    req.body?.isVariable !== undefined ? (req.body.isVariable ? 1 : 0) : existing.is_variable;
  const note = req.body?.note !== undefined ? String(req.body.note).trim().slice(0, 200) : existing.note;

  if (!name || !Number.isFinite(amountCents) || amountCents <= 0) {
    return res.status(400).json({ error: '名称或金额无效' });
  }
  if (!Number.isInteger(dayOfMonth) || dayOfMonth < 1 || dayOfMonth > 31) {
    return res.status(400).json({ error: '扣款日无效' });
  }

  db.prepare(
    `UPDATE recurring_bills
     SET name = ?, amount_cents = ?, day_of_month = ?, category_id = ?, member_id = ?, is_variable = ?, note = ?
     WHERE id = ? AND family_id = ?`
  ).run(name, amountCents, dayOfMonth, categoryId, memberId, isVariable, note, existing.id, req.auth.familyId);

  res.json({ ok: true });
});

/**
 * DELETE /api/recurring/:id
 */
router.delete('/:id', (req, res) => {
  const result = db
    .prepare('DELETE FROM recurring_bills WHERE id = ? AND family_id = ?')
    .run(req.params.id, req.auth.familyId);
  if (result.changes === 0) return res.status(404).json({ error: '固定账单不存在' });
  res.json({ ok: true });
});

/**
 * POST /api/recurring/:id/pay
 * Body: { month: 'YYYY-MM', amountCents?: number }
 */
router.post('/:id/pay', (req, res) => {
  const bill = db
    .prepare('SELECT * FROM recurring_bills WHERE id = ? AND family_id = ?')
    .get(req.params.id, req.auth.familyId);
  if (!bill) return res.status(404).json({ error: '固定账单不存在' });

  const month = String(req.body?.month || '').trim();
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return res.status(400).json({ error: '月份格式应为 YYYY-MM' });
  }

  const already = db
    .prepare(
      `SELECT id FROM transactions
       WHERE family_id = ? AND recurring_bill_id = ? AND substr(occurred_on, 1, 7) = ?`
    )
    .get(req.auth.familyId, bill.id, month);
  if (already) {
    return res.status(409).json({ error: '本月该固定账单已入账' });
  }

  const amountCents =
    req.body?.amountCents !== undefined ? Math.round(Number(req.body.amountCents)) : bill.amount_cents;
  if (!Number.isFinite(amountCents) || amountCents <= 0) {
    return res.status(400).json({ error: '金额必须大于 0' });
  }

  const occurredOn = clampDateToMonth(month, bill.day_of_month);
  const now = new Date().toISOString();
  const txId = crypto.randomUUID();
  const noteText = bill.note ? `${bill.name} · ${bill.note}` : bill.name;

  db.prepare(
    `INSERT INTO transactions
      (id, family_id, member_id, category_id, type, amount_cents, note, occurred_on, is_fixed, recurring_bill_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'expense', ?, ?, ?, 1, ?, ?, ?)`
  ).run(txId, req.auth.familyId, bill.member_id, bill.category_id, amountCents, noteText, occurredOn, bill.id, now, now);

  res.status(201).json({ ok: true, transactionId: txId });
});

/**
 * POST /api/recurring/pay-all
 * Body: { month: 'YYYY-MM' }
 */
router.post('/pay-all', (req, res) => {
  const month = String(req.body?.month || '').trim();
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return res.status(400).json({ error: '月份格式应为 YYYY-MM' });
  }

  const bills = db
    .prepare('SELECT * FROM recurring_bills WHERE family_id = ? AND is_active = 1')
    .all(req.auth.familyId);

  const paidRows = db
    .prepare(
      `SELECT recurring_bill_id FROM transactions
       WHERE family_id = ? AND recurring_bill_id IS NOT NULL AND substr(occurred_on, 1, 7) = ?`
    )
    .all(req.auth.familyId, month);
  const paidSet = new Set(paidRows.map((p) => p.recurring_bill_id));

  const now = new Date().toISOString();
  const insert = db.prepare(
    `INSERT INTO transactions
      (id, family_id, member_id, category_id, type, amount_cents, note, occurred_on, is_fixed, recurring_bill_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'expense', ?, ?, ?, 1, ?, ?, ?)`
  );

  let createdCount = 0;
  db.exec('BEGIN');
  try {
    for (const bill of bills) {
      if (paidSet.has(bill.id)) continue;
      const occurredOn = clampDateToMonth(month, bill.day_of_month);
      const noteText = bill.note ? `${bill.name} · ${bill.note}` : bill.name;
      insert.run(
        crypto.randomUUID(),
        req.auth.familyId,
        bill.member_id,
        bill.category_id,
        bill.amount_cents,
        noteText,
        occurredOn,
        bill.id,
        now,
        now
      );
      createdCount++;
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    return res.status(500).json({ error: '批量入账失败: ' + err.message });
  }

  res.json({ ok: true, createdCount });
});

export default router;
