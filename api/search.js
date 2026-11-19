// api/search.js
const { KKI_BASE, KKI_HEADERS, createSession, sendJson, extractIdFromHtml } = require('./_lib');
const { createWorker } = require('tesseract.js');

let workerPromise = null;
async function getWorker() {
  if (!workerPromise) workerPromise = createWorker('eng', 1, { workerBlobURL: false, logger: () => {} });
  return workerPromise;
}
async function ocr(buf) {
  const w = await getWorker();
  const { data } = await w.recognize(buf);
  return (data.text || '').replace(/[^A-Za-z0-9]/g, '');
}

module.exports = async (req, res) => {
  if (req.method === 'OPTIONS') return sendJson(res, 200, {});
  
  const nama = (req.query.nama || (req.body && req.body.nama) || '').trim();
  const profesi = (req.query.profesi || (req.body && req.body.profesi) || '1100').toString();
  if (!nama) return sendJson(res, 400, { creator: 'NightStrom404', error: 'Parameter "nama" wajib diisi.' });

  try {
    const session = createSession();
    let captcha = '';
    
    // OCR Captcha Pencarian (max 5x coba)
    for (let i = 0; i < 5; i++) {
      const r = await session.get(KKI_BASE + '/cek_dokter/refresh_captcha', { headers: KKI_HEADERS });
      if (r.status === 200 && r.data.captcha) {
        const buf = Buffer.from(r.data.captcha.split(',')[1], 'base64');
        captcha = await ocr(buf);
        if (captcha.length >= 3) break;
      }
    }
    if (!captcha) return sendJson(res, 502, { creator: 'NightStrom404', error: 'OCR captcha gagal.' });

    const body = new URLSearchParams({
      draw: '1', start: '0', length: '100',
      'columns[0][data]': '0', 'columns[1][data]': '1', 'columns[2][data]': '2',
      nama, jenis: '1', tipe: 'nama', profesi, captcha,
    }).toString();

    const r = await session.post(KKI_BASE + '/cek_dokter/search', body, {
      headers: { ...KKI_HEADERS, 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
    });

    if (r.status !== 200 || !r.data || !Array.isArray(r.data.data)) {
      return sendJson(res, 502, { creator: 'NightStrom404', error: 'Gagal mencari data. Captcha mungkin salah.' });
    }

    const results = [];
    for (const item of r.data.data) {
      if (Array.isArray(item) && item.length >= 3) {
        const id = extractIdFromHtml(item[2]);
        if (id) results.push({ nama: item[1], id });
      }
    }

    return sendJson(res, 200, { creator: 'NightStrom404', total: results.length, results });
  } catch (e) {
    return sendJson(res, 500, { creator: 'NightStrom404', error: e.message });
  }
};
