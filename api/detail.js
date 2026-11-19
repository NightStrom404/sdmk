// api/detail.js
const cheerio = require('cheerio');
const { KKI_BASE, KKI_HEADERS, createSession, sendJson } = require('./_lib');
const { ocrCaptcha } = require('./_ocr');

module.exports = async (req, res) => {
  if (req.method === 'OPTIONS') return sendJson(res, 200, {});
  const id = (req.query.id || '').trim();
  if (!id) return sendJson(res, 400, { creator: 'NightStrom404', error: 'Parameter "id" wajib diisi.' });

  try {
    const session = createSession();
    let verified = false;
    const startTime = Date.now();

    for (let i = 0; i < 5; i++) {
      if (Date.now() - startTime > 7000) break; // Cegah timeout

      const r = await session.get(KKI_BASE + '/cek_dokter/refresh_captchav2', { headers: KKI_HEADERS });
      if (r.status === 200 && r.data.captchav2) {
        const code = await ocrCaptcha(r.data.captchav2);
        if (code.length >= 3) {
          const v = await session.post(KKI_BASE + '/cekdokter/verify_captcha', new URLSearchParams({ captcha: code }).toString(), {
            headers: { ...KKI_HEADERS, 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
          });
          if (v.status === 200) { verified = true; break; }
        }
      }
    }
    if (!verified) return sendJson(res, 502, { creator: 'NightStrom404', error: 'Gagal verifikasi captcha detail.' });

    const body = new URLSearchParams({ id }).toString();
    const r = await session.post(KKI_BASE + '/cek_dokter/detail_dokter', body, {
      headers: { ...KKI_HEADERS, 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
    });

    if (r.status !== 200) return sendJson(res, 502, { creator: 'NightStrom404', error: 'Gagal ambil detail.' });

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

    const str = data['Nomor STR'] || data['No. STR'] || data['no_str'] || null;
    return sendJson(res, 200, { creator: 'NightStrom404', str, detail: data });
  } catch (e) {
    return sendJson(res, 500, { creator: 'NightStrom404', error: e.message });
  }
};
