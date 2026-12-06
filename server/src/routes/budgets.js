import express from 'express';
import crypto from 'node:crypto';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';

const router = express.Router();
router.use(requireAuth);

/**
 * GET /api/budgets?month=YYYY-MM
 * Returns total budget and category budgets with actual spent amounts for the month.
 */
router.get('/', (req, res) => {
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const month = /^\d{4}-\d{2}$/.test(req.query.month) ? req.query.month : defaultMonth;

  const budgetRows = db
    .prepare(
      `SELECT b.id, b.month, b.category_id, b.limit_cents, b.updated_at,
              c.name AS category_name, c.color AS category_color, c.icon AS category_icon
       FROM budgets b
       LEFT JOIN categories c ON c.id = b.category_id
       WHERE b.family_id = ? AND b.month = ?`
    )
    .all(req.auth.familyId, month);

  const spentTotalRow = db
    .prepare(
      `SELECT COALESCE(SUM(amount_cents), 0) AS total
       FROM transactions
       WHERE family_id = ? AND type = 'expense' AND substr(occurred_on, 1, 7) = ?`
    )
    .get(req.auth.familyId, month);

  const spentByCatRows = db
    .prepare(
      `SELECT category_id, COALESCE(SUM(amount_cents), 0) AS total
       FROM transactions
       WHERE family_id = ? AND type = 'expense' AND substr(occurred_on, 1, 7) = ?
       GROUP BY category_id`
    )
    .all(req.auth.familyId, month);

  const spentMap = Object.fromEntries(spentByCatRows.map((r) => [r.category_id, r.total]));

  let totalBudget = null;
  const categoryBudgets = [];

  for (const row of budgetRows) {
    if (row.category_id === null) {
      totalBudget = {
        id: row.id,
        month: row.month,
        limitCents: row.limit_cents,
        spentCents: spentTotalRow.total,
      };
    } else {
      categoryBudgets.push({
        id: row.id,
        month: row.month,
        categoryId: row.category_id,
        categoryName: row.category_name,
        categoryColor: row.category_color,
        categoryIcon: row.category_icon,
        limitCents: row.limit_cents,
        spentCents: spentMap[row.category_id] || 0,
      });
    }
  }

  res.json({
    month,
    totalSpentCents: spentTotalRow.total,
    totalBudget,
    categoryBudgets,
  });
});

/**
 * PUT /api/budgets
 * Body: { month, categoryId: string | null, limitCents: number }
 */
router.put('/', (req, res) => {
  const month = String(req.body?.month || '').trim();
  const categoryId = req.body?.categoryId ? String(req.body.categoryId).trim() : null;
  const limitCents = Math.round(Number(req.body?.limitCents));

  if (!/^\d{4}-\d{2}$/.test(month)) {
    return res.status(400).json({ error: '月份格式应为 YYYY-MM' });
  }
  if (!Number.isFinite(limitCents) || limitCents < 0) {
    return res.status(400).json({ error: '预算金额不能为负数' });
  }

  if (categoryId) {
    const cat = db
      .prepare("SELECT id FROM categories WHERE id = ? AND family_id = ? AND type = 'expense'")
      .get(categoryId, req.auth.familyId);
    if (!cat) {
      return res.status(400).json({ error: '仅支持为支出分类设置预算' });
    }
  }

  const existing = categoryId
    ? db
        .prepare('SELECT id FROM budgets WHERE family_id = ? AND month = ? AND category_id = ?')
        .get(req.auth.familyId, month, categoryId)
    : db
        .prepare('SELECT id FROM budgets WHERE family_id = ? AND month = ? AND category_id IS NULL')
        .get(req.auth.familyId, month);

  const now = new Date().toISOString();

  if (limitCents === 0 && existing) {
    db.prepare('DELETE FROM budgets WHERE id = ?').run(existing.id);
    return res.json({ ok: true, deleted: true });
  }

  if (existing) {
    db.prepare('UPDATE budgets SET limit_cents = ?, updated_at = ? WHERE id = ?').run(
      limitCents,
      now,
      existing.id
    );
    return res.json({ id: existing.id, month, categoryId, limitCents });
  }

  if (limitCents > 0) {
    const id = crypto.randomUUID();
    db.prepare(
      'INSERT INTO budgets (id, family_id, month, category_id, limit_cents, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(id, req.auth.familyId, month, categoryId, limitCents, now);
    return res.status(201).json({ id, month, categoryId, limitCents });
  }

  res.json({ ok: true });
});

export default router;
