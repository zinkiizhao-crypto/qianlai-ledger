import express from 'express';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';

const router = express.Router();
router.use(requireAuth);

function getRecentMonths(anchorMonth, count = 6) {
  const [y, m] = anchorMonth.split('-').map(Number);
  const months = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(y, m - 1 - i, 1);
    months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return months;
}

router.get('/summary', async (req, res, next) => {
  try {
    const now = new Date();
    const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const month = /^\d{4}-\d{2}$/.test(req.query.month) ? req.query.month : defaultMonth;

    const totals = await db.get(
      `SELECT
         COALESCE(SUM(CASE WHEN type = 'income' THEN amount_cents ELSE 0 END), 0) AS income_cents,
         COALESCE(SUM(CASE WHEN type = 'expense' THEN amount_cents ELSE 0 END), 0) AS expense_cents,
         COALESCE(SUM(CASE WHEN type = 'expense' AND is_fixed = 1 THEN amount_cents ELSE 0 END), 0) AS fixed_expense_cents,
         COUNT(*) AS tx_count
       FROM transactions
       WHERE family_id = ? AND substr(occurred_on, 1, 7) = ?`,
      req.auth.familyId,
      month
    );

    const byCategory = (
      await db.all(
        `SELECT c.id, c.name, c.color, c.icon, c.group_name, t.type,
                COALESCE(SUM(t.amount_cents), 0) AS total_cents,
                COUNT(*) AS count
         FROM transactions t
         JOIN categories c ON c.id = t.category_id
         WHERE t.family_id = ? AND substr(t.occurred_on, 1, 7) = ?
         GROUP BY c.id, t.type
         ORDER BY total_cents DESC`,
        req.auth.familyId,
        month
      )
    ).map((r) => ({
      categoryId: r.id,
      name: r.name,
      color: r.color,
      icon: r.icon,
      groupName: r.group_name || 'general',
      type: r.type,
      totalCents: Number(r.total_cents),
      count: Number(r.count),
    }));

    const parentingExpenseCents = byCategory
      .filter((c) => c.type === 'expense' && c.groupName === 'parenting')
      .reduce((sum, c) => sum + c.totalCents, 0);

    const renovationExpenseCents = byCategory
      .filter((c) => c.type === 'expense' && c.groupName === 'renovation')
      .reduce((sum, c) => sum + c.totalCents, 0);

    const renovationAllTimeRow = await db.get(
      `SELECT COALESCE(SUM(t.amount_cents), 0) AS total
       FROM transactions t
       JOIN categories c ON c.id = t.category_id
       WHERE t.family_id = ? AND t.type = 'expense' AND c.group_name = 'renovation'`,
      req.auth.familyId
    );

    const byMember = (
      await db.all(
        `SELECT m.id, m.name, m.avatar_color,
                COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount_cents ELSE 0 END), 0) AS expense_cents,
                COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount_cents ELSE 0 END), 0) AS income_cents,
                COUNT(t.id) AS count
         FROM members m
         LEFT JOIN transactions t
           ON t.member_id = m.id AND substr(t.occurred_on, 1, 7) = ?
         WHERE m.family_id = ?
         GROUP BY m.id
         ORDER BY expense_cents DESC`,
        month,
        req.auth.familyId
      )
    ).map((r) => ({
      memberId: r.id,
      name: r.name,
      avatarColor: r.avatar_color,
      expenseCents: Number(r.expense_cents),
      incomeCents: Number(r.income_cents),
      count: Number(r.count),
    }));

    const months = getRecentMonths(month, 6);
    const placeholders = months.map(() => '?').join(',');
    const trendRows = await db.all(
      `SELECT substr(occurred_on, 1, 7) AS ym,
              COALESCE(SUM(CASE WHEN type = 'income' THEN amount_cents ELSE 0 END), 0) AS income_cents,
              COALESCE(SUM(CASE WHEN type = 'expense' THEN amount_cents ELSE 0 END), 0) AS expense_cents
       FROM transactions
       WHERE family_id = ? AND substr(occurred_on, 1, 7) IN (${placeholders})
       GROUP BY ym`,
      req.auth.familyId,
      ...months
    );

    const trendMap = Object.fromEntries(trendRows.map((r) => [r.ym, r]));
    const trend = months.map((ym) => ({
      month: ym,
      incomeCents: Number(trendMap[ym]?.income_cents || 0),
      expenseCents: Number(trendMap[ym]?.expense_cents || 0),
    }));

    const budgets = await db.all(
      `SELECT b.category_id, b.limit_cents, c.name AS category_name
       FROM budgets b
       LEFT JOIN categories c ON c.id = b.category_id
       WHERE b.family_id = ? AND b.month = ?`,
      req.auth.familyId,
      month
    );

    const catSpentMap = Object.fromEntries(
      byCategory.filter((c) => c.type === 'expense').map((c) => [c.categoryId, c.totalCents])
    );

    const incomeCents = Number(totals.income_cents);
    const expenseCents = Number(totals.expense_cents);
    const fixedExpenseCents = Number(totals.fixed_expense_cents);

    const alerts = [];
    let totalBudgetCents = null;
    for (const b of budgets) {
      const limit = Number(b.limit_cents);
      if (b.category_id === null) {
        totalBudgetCents = limit;
        const ratio = limit > 0 ? expenseCents / limit : 0;
        if (ratio >= 1) {
          alerts.push({
            scope: 'total',
            label: '家庭月度总预算',
            limitCents: limit,
            spentCents: expenseCents,
            level: 'exceeded',
          });
        } else if (ratio >= 0.8) {
          alerts.push({
            scope: 'total',
            label: '家庭月度总预算',
            limitCents: limit,
            spentCents: expenseCents,
            level: 'warning',
          });
        }
      } else {
        const spent = catSpentMap[b.category_id] || 0;
        const ratio = limit > 0 ? spent / limit : 0;
        if (ratio >= 1) {
          alerts.push({
            scope: 'category',
            categoryId: b.category_id,
            label: b.category_name,
            limitCents: limit,
            spentCents: spent,
            level: 'exceeded',
          });
        } else if (ratio >= 0.8) {
          alerts.push({
            scope: 'category',
            categoryId: b.category_id,
            label: b.category_name,
            limitCents: limit,
            spentCents: spent,
            level: 'warning',
          });
        }
      }
    }

    res.json({
      month,
      incomeCents,
      expenseCents,
      fixedExpenseCents,
      variableExpenseCents: expenseCents - fixedExpenseCents,
      parentingExpenseCents,
      renovationExpenseCents,
      renovationAllTimeCents: Number(renovationAllTimeRow.total),
      balanceCents: incomeCents - expenseCents,
      txCount: Number(totals.tx_count),
      totalBudgetCents,
      byCategory,
      byMember,
      trend,
      alerts,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
