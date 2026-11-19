// api/bypass-captcha.js
// Endpoint OCR captcha KKI. Creator: NightStrom404
const { createWorker } = require('tesseract.js');
const { KKI_BASE, KKI_HEADERS, createSession, sendJson } = require('./_lib');

let workerPromise = null;
async function getWorker() {
  if (!workerPromise) {
    // workerBlobURL: false + corePath lokal agar tidak fetch CDN (Vercel friendly)
    workerPromise = createWorker('eng', 1, {
      workerBlobURL: false,
      logger: () => {},
    });
  }
  return workerPromise;
}

async function ocr(buf) {
  const w = await getWorker();
  const { data } = await w.recognize(buf);
  const clean = (data.text || '').replace(/[^A-Za-z0-9]/g, '');
  return clean;
}

module.exports = async (req, res) => {
  if (req.method === 'OPTIONS') return sendJson(res, 200, {});
  if (req.method !== 'GET' && req.method !== 'POST') {
    return sendJson(res, 405, { creator: 'NightStrom404', error: 'Method not allowed' });
  }

  const type = (req.query.type || (req.body && req.body.type) || 'search').toString();
  const endpoint = type === 'detail' ? '/cek_dokter/refresh_captchav2' : '/cek_dokter/refresh_captcha';
  const key = type === 'detail' ? 'captchav2' : 'captcha';

  try {
    const s = createSession();
    const r = await s.get(KKI_BASE + endpoint, { headers: KKI_HEADERS });

    if (r.status !== 200 || !r.data || !r.data[key]) {
      return sendJson(res, 502, { creator: 'NightStrom404', error: 'Gagal mengambil captcha dari sumber.' });
    }

    const dataUrl = r.data[key];
    const base64 = dataUrl.split(',')[1];
    const buf = Buffer.from(base64, 'base64');

    let code = '';
    for (let i = 0; i < 5; i++) {
      code = await ocr(buf);
      if (code.length >= 3 && code.length <= 8) break;
    }

    if (!code) return sendJson(res, 502, { creator: 'NightStrom404', error: 'OCR gagal membaca captcha.' });

    return sendJson(res, 200, { creator: 'NightStrom404', type, captcha: code });
  } catch (e) {
    return sendJson(res, 500, { creator: 'NightStrom404', error: e.message });
  }
};
