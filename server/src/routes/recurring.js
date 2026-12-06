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

router.get('/', async (req, res, next) => {
  try {
    const now = new Date();
    const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const month = /^\d{4}-\d{2}$/.test(req.query.month) ? req.query.month : defaultMonth;

    const bills = await db.all(
      `SELECT r.*, c.name AS category_name, c.color AS category_color,
              m.name AS member_name, m.avatar_color AS member_color
       FROM recurring_bills r
       JOIN categories c ON c.id = r.category_id
       JOIN members m ON m.id = r.member_id
       WHERE r.family_id = ? AND r.is_active = 1
       ORDER BY r.day_of_month ASC, r.created_at ASC`,
      req.auth.familyId
    );

    const paidRows = await db.all(
      `SELECT id, recurring_bill_id, amount_cents, occurred_on
       FROM transactions
       WHERE family_id = ? AND recurring_bill_id IS NOT NULL AND substr(occurred_on, 1, 7) = ?`,
      req.auth.familyId,
      month
    );

    const paidMap = Object.fromEntries(paidRows.map((p) => [p.recurring_bill_id, p]));

    const items = bills.map((b) => {
      const paid = paidMap[b.id] || null;
      return {
        id: b.id,
        name: b.name,
        amountCents: Number(b.amount_cents),
        dayOfMonth: Number(b.day_of_month),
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
              amountCents: Number(paid.amount_cents),
              occurredOn: paid.occurred_on,
            }
          : null,
      };
    });

    res.json({ month, items });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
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

    const cat = await db.get(
      "SELECT id FROM categories WHERE id = ? AND family_id = ? AND type = 'expense'",
      categoryId,
      req.auth.familyId
    );
    if (!cat) return res.status(400).json({ error: '请选择有效的支出分类' });

    const member = await db.get(
      'SELECT id FROM members WHERE id = ? AND family_id = ?',
      memberId,
      req.auth.familyId
    );
    if (!member) return res.status(400).json({ error: '成员不存在' });

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await db.run(
      `INSERT INTO recurring_bills
        (id, family_id, member_id, category_id, name, amount_cents, day_of_month, is_variable, is_active, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      id,
      req.auth.familyId,
      memberId,
      categoryId,
      name,
      amountCents,
      dayOfMonth,
      isVariable,
      note,
      now
    );

    res.status(201).json({ id, name, amountCents, dayOfMonth, isVariable: Boolean(isVariable), note });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const existing = await db.get(
      'SELECT * FROM recurring_bills WHERE id = ? AND family_id = ?',
      req.params.id,
      req.auth.familyId
    );
    if (!existing) return res.status(404).json({ error: '固定账单不存在' });

    const name = req.body?.name !== undefined ? String(req.body.name).trim() : existing.name;
    const amountCents =
      req.body?.amountCents !== undefined
        ? Math.round(Number(req.body.amountCents))
        : Number(existing.amount_cents);
    const dayOfMonth =
      req.body?.dayOfMonth !== undefined ? Number(req.body.dayOfMonth) : Number(existing.day_of_month);
    const categoryId = req.body?.categoryId ?? existing.category_id;
    const memberId = req.body?.memberId ?? existing.member_id;
    const isVariable =
      req.body?.isVariable !== undefined ? (req.body.isVariable ? 1 : 0) : Number(existing.is_variable);
    const note = req.body?.note !== undefined ? String(req.body.note).trim().slice(0, 200) : existing.note;

    if (!name || !Number.isFinite(amountCents) || amountCents <= 0) {
      return res.status(400).json({ error: '名称或金额无效' });
    }
    if (!Number.isInteger(dayOfMonth) || dayOfMonth < 1 || dayOfMonth > 31) {
      return res.status(400).json({ error: '扣款日无效' });
    }

    await db.run(
      `UPDATE recurring_bills
       SET name = ?, amount_cents = ?, day_of_month = ?, category_id = ?, member_id = ?, is_variable = ?, note = ?
       WHERE id = ? AND family_id = ?`,
      name,
      amountCents,
      dayOfMonth,
      categoryId,
      memberId,
      isVariable,
      note,
      existing.id,
      req.auth.familyId
    );

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const result = await db.run(
      'DELETE FROM recurring_bills WHERE id = ? AND family_id = ?',
      req.params.id,
      req.auth.familyId
    );
    if (result.changes === 0) return res.status(404).json({ error: '固定账单不存在' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/pay-all', async (req, res, next) => {
  try {
    const month = String(req.body?.month || '').trim();
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({ error: '月份格式应为 YYYY-MM' });
    }

    const bills = await db.all(
      'SELECT * FROM recurring_bills WHERE family_id = ? AND is_active = 1',
      req.auth.familyId
    );

    const paidRows = await db.all(
      `SELECT recurring_bill_id FROM transactions
       WHERE family_id = ? AND recurring_bill_id IS NOT NULL AND substr(occurred_on, 1, 7) = ?`,
      req.auth.familyId,
      month
    );
    const paidSet = new Set(paidRows.map((p) => p.recurring_bill_id));

    const now = new Date().toISOString();
    const stmts = [];
    for (const bill of bills) {
      if (paidSet.has(bill.id)) continue;
      const occurredOn = clampDateToMonth(month, Number(bill.day_of_month));
      const noteText = bill.note ? `${bill.name} · ${bill.note}` : bill.name;
      stmts.push({
        sql: `INSERT INTO transactions
          (id, family_id, member_id, category_id, type, amount_cents, note, occurred_on, is_fixed, recurring_bill_id, created_at, updated_at)
          VALUES (?, ?, ?, ?, 'expense', ?, ?, ?, 1, ?, ?, ?)`,
        args: [
          crypto.randomUUID(),
          req.auth.familyId,
          bill.member_id,
          bill.category_id,
          Number(bill.amount_cents),
          noteText,
          occurredOn,
          bill.id,
          now,
          now,
        ],
      });
    }

    if (stmts.length > 0) {
      await db.batch(stmts);
    }

    res.json({ ok: true, createdCount: stmts.length });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/pay', async (req, res, next) => {
  try {
    const bill = await db.get(
      'SELECT * FROM recurring_bills WHERE id = ? AND family_id = ?',
      req.params.id,
      req.auth.familyId
    );
    if (!bill) return res.status(404).json({ error: '固定账单不存在' });

    const month = String(req.body?.month || '').trim();
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({ error: '月份格式应为 YYYY-MM' });
    }

    const already = await db.get(
      `SELECT id FROM transactions
       WHERE family_id = ? AND recurring_bill_id = ? AND substr(occurred_on, 1, 7) = ?`,
      req.auth.familyId,
      bill.id,
      month
    );
    if (already) {
      return res.status(409).json({ error: '本月该固定账单已入账' });
    }

    const amountCents =
      req.body?.amountCents !== undefined
        ? Math.round(Number(req.body.amountCents))
        : Number(bill.amount_cents);
    if (!Number.isFinite(amountCents) || amountCents <= 0) {
      return res.status(400).json({ error: '金额必须大于 0' });
    }

    const occurredOn = clampDateToMonth(month, Number(bill.day_of_month));
    const now = new Date().toISOString();
    const txId = crypto.randomUUID();
    const noteText = bill.note ? `${bill.name} · ${bill.note}` : bill.name;

    await db.run(
      `INSERT INTO transactions
        (id, family_id, member_id, category_id, type, amount_cents, note, occurred_on, is_fixed, recurring_bill_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'expense', ?, ?, ?, 1, ?, ?, ?)`,
      txId,
      req.auth.familyId,
      bill.member_id,
      bill.category_id,
      amountCents,
      noteText,
      occurredOn,
      bill.id,
      now,
      now
    );

    res.status(201).json({ ok: true, transactionId: txId });
  } catch (err) {
    next(err);
  }
});

export default router;
