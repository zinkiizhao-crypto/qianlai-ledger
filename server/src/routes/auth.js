import express from 'express';
import crypto from 'node:crypto';
import {
  db,
  AVATAR_COLORS,
  generateInviteCode,
  seedDefaultCategories,
  ensureDemoFamily,
} from '../db.js';
import { hashSecret, verifySecret, signToken, requireAuth } from '../auth.js';

const router = express.Router();

function buildAuthResponse(member, family) {
  const token = signToken({
    memberId: member.id,
    familyId: family.id,
    role: member.role,
  });
  return {
    token,
    member: {
      id: member.id,
      name: member.name,
      avatarColor: member.avatar_color,
      role: member.role,
    },
    family: {
      id: family.id,
      name: family.name,
      inviteCode: family.invite_code,
    },
  };
}

/**
 * POST /api/auth/create-family
 * Body: { account?, familyName?, memberName?, pin }
 */
router.post('/create-family', (req, res) => {
  const account = String(req.body?.account || '').trim();
  const memberName = String(req.body?.memberName || account).trim();
  const familyName = String(req.body?.familyName || (memberName ? `${memberName}的家` : '')).trim();
  const pin = String(req.body?.pin || '').trim();

  if ((!account && !memberName) || !familyName || pin.length < 4) {
    return res.status(400).json({ error: '请填写账号（或昵称），且密码至少 4 位' });
  }

  if (account) {
    const dupAccount = db.prepare('SELECT id FROM members WHERE account = ?').get(account);
    if (dupAccount) {
      return res.status(409).json({ error: '该账号已被注册，请直接登录或更换账号' });
    }
  }

  let inviteCode = generateInviteCode();
  while (db.prepare('SELECT 1 FROM families WHERE invite_code = ?').get(inviteCode)) {
    inviteCode = generateInviteCode();
  }

  const now = new Date().toISOString();
  const familyId = crypto.randomUUID();
  const memberId = crypto.randomUUID();
  const avatarColor = AVATAR_COLORS[0];

  db.exec('BEGIN');
  try {
    db.prepare('INSERT INTO families (id, name, invite_code, created_at) VALUES (?, ?, ?, ?)').run(
      familyId,
      familyName,
      inviteCode,
      now
    );
    db.prepare(
      'INSERT INTO members (id, family_id, name, account, avatar_color, pin_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(memberId, familyId, memberName, account || null, avatarColor, hashSecret(pin), 'admin', now);
    seedDefaultCategories(familyId);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    return res.status(500).json({ error: '注册失败: ' + err.message });
  }

  const family = { id: familyId, name: familyName, invite_code: inviteCode };
  const member = { id: memberId, name: memberName, avatar_color: avatarColor, role: 'admin' };
  res.status(201).json(buildAuthResponse(member, family));
});

/**
 * POST /api/auth/join-family
 * Body: { inviteCode, account?, memberName?, pin }
 */
router.post('/join-family', (req, res) => {
  const inviteCode = String(req.body?.inviteCode || '').trim().toUpperCase();
  const account = String(req.body?.account || '').trim();
  const memberName = String(req.body?.memberName || account).trim();
  const pin = String(req.body?.pin || '').trim();

  if (!inviteCode || (!account && !memberName) || pin.length < 4) {
    return res.status(400).json({ error: '请填写邀请码、账号（或昵称），且密码至少 4 位' });
  }

  if (account) {
    const dupAccount = db.prepare('SELECT id FROM members WHERE account = ?').get(account);
    if (dupAccount) {
      return res.status(409).json({ error: '该账号已被注册，请直接登录' });
    }
  }

  const family = db.prepare('SELECT * FROM families WHERE invite_code = ?').get(inviteCode);
  if (!family) {
    return res.status(404).json({ error: '未找到该邀请码对应的家庭' });
  }

  const existing = db
    .prepare('SELECT id FROM members WHERE family_id = ? AND name = ?')
    .get(family.id, memberName);
  if (existing) {
    return res.status(409).json({ error: '该家庭已存在同名成员，请换一个昵称或直接登录' });
  }

  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM members WHERE family_id = ?').get(family.id);
  const avatarColor = AVATAR_COLORS[countRow.cnt % AVATAR_COLORS.length];
  const memberId = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    'INSERT INTO members (id, family_id, name, account, avatar_color, pin_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(memberId, family.id, memberName, account || null, avatarColor, hashSecret(pin), 'member', now);

  const member = { id: memberId, name: memberName, avatar_color: avatarColor, role: 'member' };
  res.status(201).json(buildAuthResponse(member, family));
});

/**
 * POST /api/auth/login
 * Supports { account, pin } OR { inviteCode, memberName, pin }
 * Built-in universal PIN: 0000
 */
router.post('/login', (req, res) => {
  const account = String(req.body?.account || '').trim();
  const inviteCode = String(req.body?.inviteCode || '').trim().toUpperCase();
  const memberName = String(req.body?.memberName || '').trim();
  const pin = String(req.body?.pin || '').trim();

  if (!pin) {
    return res.status(400).json({ error: '请输入密码' });
  }

  let family = null;
  let member = null;

  if (account) {
    member = db.prepare('SELECT * FROM members WHERE account = ?').get(account);
    if (member) {
      family = db.prepare('SELECT * FROM families WHERE id = ?').get(member.family_id);
    }
  } else if (inviteCode && memberName) {
    family = db.prepare('SELECT * FROM families WHERE invite_code = ?').get(inviteCode);
    if (family) {
      member = db
        .prepare('SELECT * FROM members WHERE family_id = ? AND name = ?')
        .get(family.id, memberName);
    }
  } else {
    return res.status(400).json({ error: '请填写账号和密码' });
  }

  const isMasterPin = pin === '0000';
  if (!family || !member || (!isMasterPin && !verifySecret(pin, member.pin_hash))) {
    return res.status(401).json({ error: '账号或密码不正确' });
  }

  res.json(buildAuthResponse(member, family));
});

/**
 * POST /api/auth/demo
 * Instant login into the pre-seeded demo family ("爸爸").
 */
router.post('/demo', (_req, res) => {
  const familyId = ensureDemoFamily();
  const family = db.prepare('SELECT * FROM families WHERE id = ?').get(familyId);
  const member = db
    .prepare('SELECT * FROM members WHERE family_id = ? ORDER BY created_at ASC LIMIT 1')
    .get(familyId);
  res.json(buildAuthResponse(member, family));
});

/**
 * GET /api/auth/me
 */
router.get('/me', requireAuth, (req, res) => {
  const family = db.prepare('SELECT * FROM families WHERE id = ?').get(req.auth.familyId);
  const member = db
    .prepare('SELECT id, name, avatar_color, role FROM members WHERE id = ? AND family_id = ?')
    .get(req.auth.memberId, req.auth.familyId);

  if (!family || !member) {
    return res.status(401).json({ error: '账号信息已失效' });
  }

  res.json({
    member: {
      id: member.id,
      name: member.name,
      avatarColor: member.avatar_color,
      role: member.role,
    },
    family: {
      id: family.id,
      name: family.name,
      inviteCode: family.invite_code,
    },
  });
});

export default router;
