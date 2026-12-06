import express from 'express';
import crypto from 'node:crypto';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';

const router = express.Router();
router.use(requireAuth);

/**
 * GET /api/budgets?month=YYYY-MM
 */
router.get('/', async (req, res, next) => {
  try {
    const now = new Date();
    const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const month = /^\d{4}-\d{2}$/.test(req.query.month) ? req.query.month : defaultMonth;

    const budgetRows = await db.all(
      `SELECT b.id, b.month, b.category_id, b.limit_cents, b.updated_at,
              c.name AS category_name, c.color AS category_color, c.icon AS category_icon
       FROM budgets b
       LEFT JOIN categories c ON c.id = b.category_id
       WHERE b.family_id = ? AND b.month = ?`,
      req.auth.familyId,
      month
    );

    const spentTotalRow = await db.get(
      `SELECT COALESCE(SUM(amount_cents), 0) AS total
       FROM transactions
       WHERE family_id = ? AND type = 'expense' AND substr(occurred_on, 1, 7) = ?`,
      req.auth.familyId,
      month
    );

    const spentByCatRows = await db.all(
      `SELECT category_id, COALESCE(SUM(amount_cents), 0) AS total
       FROM transactions
       WHERE family_id = ? AND type = 'expense' AND substr(occurred_on, 1, 7) = ?
       GROUP BY category_id`,
      req.auth.familyId,
      month
    );

    const spentMap = Object.fromEntries(spentByCatRows.map((r) => [r.category_id, Number(r.total)]));

    let totalBudget = null;
    const categoryBudgets = [];

    for (const row of budgetRows) {
      if (row.category_id === null) {
        totalBudget = {
          id: row.id,
          month: row.month,
          limitCents: Number(row.limit_cents),
          spentCents: Number(spentTotalRow.total),
        };
      } else {
        categoryBudgets.push({
          id: row.id,
          month: row.month,
          categoryId: row.category_id,
          categoryName: row.category_name,
          categoryColor: row.category_color,
          categoryIcon: row.category_icon,
          limitCents: Number(row.limit_cents),
          spentCents: spentMap[row.category_id] || 0,
        });
      }
    }

    res.json({
      month,
      totalSpentCents: Number(spentTotalRow.total),
      totalBudget,
      categoryBudgets,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/budgets
 */
router.put('/', async (req, res, next) => {
  try {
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
      const cat = await db.get(
        "SELECT id FROM categories WHERE id = ? AND family_id = ? AND type = 'expense'",
        categoryId,
        req.auth.familyId
      );
      if (!cat) {
        return res.status(400).json({ error: '仅支持为支出分类设置预算' });
      }
    }

    const existing = categoryId
      ? await db.get(
          'SELECT id FROM budgets WHERE family_id = ? AND month = ? AND category_id = ?',
          req.auth.familyId,
          month,
          categoryId
        )
      : await db.get(
          'SELECT id FROM budgets WHERE family_id = ? AND month = ? AND category_id IS NULL',
          req.auth.familyId,
          month
        );

    const now = new Date().toISOString();

    if (limitCents === 0 && existing) {
      await db.run('DELETE FROM budgets WHERE id = ?', existing.id);
      return res.json({ ok: true, deleted: true });
    }

    if (existing) {
      await db.run('UPDATE budgets SET limit_cents = ?, updated_at = ? WHERE id = ?', limitCents, now, existing.id);
      return res.json({ id: existing.id, month, categoryId, limitCents });
    }

    if (limitCents > 0) {
      const id = crypto.randomUUID();
      await db.run(
        'INSERT INTO budgets (id, family_id, month, category_id, limit_cents, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        id,
        req.auth.familyId,
        month,
        categoryId,
        limitCents,
        now
      );
      return res.status(201).json({ id, month, categoryId, limitCents });
    }

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
