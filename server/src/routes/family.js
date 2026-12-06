import express from 'express';
import crypto from 'node:crypto';
import { db, ensureParentingCategories } from '../db.js';
import { requireAuth } from '../auth.js';

const router = express.Router();
router.use(requireAuth);

/**
 * GET /api/family
 * Returns family metadata, all members, and all categories.
 */
router.get('/', (req, res) => {
  ensureParentingCategories(req.auth.familyId);
  const family = db
    .prepare('SELECT id, name, invite_code, created_at FROM families WHERE id = ?')
    .get(req.auth.familyId);
  const members = db
    .prepare('SELECT id, name, avatar_color, role, created_at FROM members WHERE family_id = ? ORDER BY created_at ASC')
    .all(req.auth.familyId)
    .map((m) => ({
      id: m.id,
      name: m.name,
      avatarColor: m.avatar_color,
      role: m.role,
      createdAt: m.created_at,
    }));
  const categories = db
    .prepare('SELECT id, name, type, icon, color, is_default, group_name FROM categories WHERE family_id = ? ORDER BY is_default DESC, name ASC')
    .all(req.auth.familyId)
    .map((c) => ({
      id: c.id,
      name: c.name,
      type: c.type,
      icon: c.icon,
      color: c.color,
      isDefault: Boolean(c.is_default),
      groupName: c.group_name || 'general',
    }));

  res.json({
    family: family
      ? { id: family.id, name: family.name, inviteCode: family.invite_code, createdAt: family.created_at }
      : null,
    members,
    categories,
  });
});

/**
 * POST /api/family/categories
 * Body: { name, type, icon?, color? }
 */
router.post('/categories', (req, res) => {
  const name = String(req.body?.name || '').trim();
  const type = req.body?.type;
  const icon = String(req.body?.icon || 'tag').trim();
  const color = String(req.body?.color || '#6366f1').trim();
  const groupName = ['parenting', 'renovation'].includes(req.body?.groupName)
    ? req.body.groupName
    : 'general';

  if (!name || !['expense', 'income'].includes(type)) {
    return res.status(400).json({ error: '请提供有效的分类名称和收支类型' });
  }

  const dup = db
    .prepare('SELECT id FROM categories WHERE family_id = ? AND name = ? AND type = ?')
    .get(req.auth.familyId, name, type);
  if (dup) {
    return res.status(409).json({ error: '该分类已存在' });
  }

  const id = crypto.randomUUID();
  db.prepare(
    'INSERT INTO categories (id, family_id, name, type, icon, color, is_default, group_name) VALUES (?, ?, ?, ?, ?, ?, 0, ?)'
  ).run(id, req.auth.familyId, name, type, icon, color, groupName);

  res.status(201).json({ id, name, type, icon, color, isDefault: false, groupName });
});

/**
 * DELETE /api/family/categories/:id
 */
router.delete('/categories/:id', (req, res) => {
  const cat = db
    .prepare('SELECT id, is_default FROM categories WHERE id = ? AND family_id = ?')
    .get(req.params.id, req.auth.familyId);
  if (!cat) {
    return res.status(404).json({ error: '分类不存在' });
  }
  const used = db
    .prepare('SELECT COUNT(*) AS cnt FROM transactions WHERE category_id = ?')
    .get(cat.id);
  if (used.cnt > 0) {
    return res.status(400).json({ error: '该分类下已有账单记录，无法删除' });
  }

  db.prepare('DELETE FROM categories WHERE id = ? AND family_id = ?').run(cat.id, req.auth.familyId);
  res.json({ ok: true });
});

export default router;
