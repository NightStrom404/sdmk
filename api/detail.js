// api/detail.js
// Endpoint detail dokter KKI. Creator: NightStrom404
const cheerio = require('cheerio');
const { KKI_BASE, KKI_HEADERS, createSession, sendJson } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method === 'OPTIONS') return sendJson(res, 200, {});
  if (req.method !== 'POST' && req.method !== 'GET') {
    return sendJson(res, 405, { creator: 'NightStrom404', error: 'Method not allowed' });
  }

  const id = (req.query.id || (req.body && req.body.id) || '').toString().trim();
  const captcha = (req.query.captcha || (req.body && req.body.captcha) || '').toString().trim();

  if (!id) return sendJson(res, 400, { creator: 'NightStrom404', error: 'Parameter "id" wajib diisi (dapat dari /api/search).' });
  if (!captcha) return sendJson(res, 400, { creator: 'NightStrom404', error: 'Parameter "captcha" wajib diisi. Ambil dulu via /api/bypass-captcha?type=detail.' });

  try {
    const s = createSession();

    // Verifikasi captcha detail dulu
    const verifyBody = new URLSearchParams({ captcha }).toString();
    const v = await s.post(KKI_BASE + '/cekdokter/verify_captcha', verifyBody, {
      headers: { ...KKI_HEADERS, 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
    });
    if (v.status !== 200) {
      return sendJson(res, 401, { creator: 'NightStrom404', error: 'Captcha detail salah atau kadaluarsa.' });
    }

    // Ambil detail
    const body = new URLSearchParams({ id }).toString();
    const r = await s.post(KKI_BASE + '/cek_dokter/detail_dokter', body, {
      headers: { ...KKI_HEADERS, 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
    });
    if (r.status !== 200) {
      return sendJson(res, 502, { creator: 'NightStrom404', error: 'Gagal mengambil detail.' });
    }

    // Parse HTML
    const $ = cheerio.load(r.data);
    const data = {};
    const nama = $('h5.sdmk-name').first().text().trim();
    if (nama) data.nama = nama;
    $('div.sdmk-info-row').each((_, el) => {
      const label = $(el).find('div.sdmk-label').text().trim();
      const value = $(el).find('div.sdmk-value').text().trim();
      if (label && value) {
        const k = label.replace(/[^\w\s]/g, '').trim();
        if (k) data[k] = value;
      }
    });

    return sendJson(res, 200, { creator: 'NightStrom404', detail: data });
  } catch (e) {
    return sendJson(res, 500, { creator: 'NightStrom404', error: e.message });
  }
};
