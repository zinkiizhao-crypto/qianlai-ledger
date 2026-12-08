import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { db, ensureParentingCategories } from '../db.js';
import { requireAuth } from '../auth.js';
import { parseReceiptObservations } from '../receiptParser.js';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OCR_BIN = path.resolve(__dirname, '../../bin/ocr');

const router = express.Router();
router.use(requireAuth);

async function runOcr(imagePath) {
  if (process.platform === 'darwin' && fs.existsSync(OCR_BIN)) {
    const { stdout } = await execFileAsync(OCR_BIN, [imagePath], { timeout: 15000 });
    return JSON.parse(stdout || '[]');
  }

  // Linux / Cloud tesseract-ocr with OMP_THREAD_LIMIT=1 to stay well within 512MB RAM
  const { stdout } = await execFileAsync(
    'tesseract',
    [imagePath, 'stdout', '-l', 'chi_sim+eng', '--psm', '6'],
    {
      timeout: 45000,
      maxBuffer: 4 * 1024 * 1024,
      env: { ...process.env, OMP_THREAD_LIMIT: '1' },
    }
  );
  const lines = String(stdout || '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  return lines.map((text, idx) => ({
    text,
    x: 0,
    y: 1 - idx * 0.03,
    w: 1,
    h: 0.025,
  }));
}

/**
 * POST /api/ocr/parse
 * Body: { imageBase64: string }
 */
router.post('/parse', async (req, res) => {
  const imageBase64 = String(req.body?.imageBase64 || '').trim();
  if (!imageBase64) {
    return res.status(400).json({ error: '请上传或粘贴截图图片' });
  }

  const match = imageBase64.match(/^data:image\/(png|jpeg|jpg|webp|heic);base64,(.+)$/i);
  const ext = match ? (match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase()) : 'png';
  const base64Data = match ? match[2] : imageBase64;

  let buffer;
  try {
    buffer = Buffer.from(base64Data, 'base64');
  } catch {
    return res.status(400).json({ error: '图片格式无效' });
  }

  if (buffer.length < 100 || buffer.length > 10 * 1024 * 1024) {
    return res.status(400).json({ error: '图片大小需在 10MB 以内' });
  }

  const tmpPath = path.join(os.tmpdir(), `qianlai-ocr-${crypto.randomUUID()}.${ext}`);
  try {
    fs.writeFileSync(tmpPath, buffer);
    const observations = await runOcr(tmpPath);

    await ensureParentingCategories(req.auth.familyId);
    const categories = await db.all(
      'SELECT id, name, type, color, group_name FROM categories WHERE family_id = ?',
      req.auth.familyId
    );

    const parsed = parseReceiptObservations(observations, categories);
    res.json(parsed);
  } catch (err) {
    console.error('OCR error:', err);
    res.status(500).json({
      error: `截图识别失败（${err.code || err.message || '请确认图片清晰后重试'}）`,
    });
  } finally {
    fs.rmSync(tmpPath, { force: true });
  }
});

export default router;
