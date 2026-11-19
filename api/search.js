// api/search.js
const { KKI_BASE, KKI_HEADERS, createSession, sendJson, extractIdFromHtml } = require('./_lib');
const { ocrCaptcha } = require('./_ocr');

module.exports = async (req, res) => {
  if (req.method === 'OPTIONS') return sendJson(res, 200, {});
  const nama = (req.query.nama || '').trim();
  const profesi = (req.query.profesi || '1100').toString();
  
  if (!nama) return sendJson(res, 400, { creator: 'NightStrom404', error: 'Parameter "nama" wajib diisi.' });

  try {
    const session = createSession();
    let captchaCode = '';
    
    // Coba OCR sampai 5 kali, tapi stop jika timeout mendekati 8 detik
    const startTime = Date.now();
    for (let i = 0; i < 5; i++) {
      if (Date.now() - startTime > 7000) break; // Cegah Vercel Timeout 10s
      
      const r = await session.get(KKI_BASE + '/cek_dokter/refresh_captcha', { headers: KKI_HEADERS });
      if (r.status === 200 && r.data.captcha) {
        const code = await ocrCaptcha(r.data.captcha);
        if (code.length >= 3) { captchaCode = code; break; }
      }
    }
    
    if (!captchaCode) return sendJson(res, 502, { creator: 'NightStrom404', error: 'Gagal OCR Captcha.' });

    const body = new URLSearchParams({
      draw: '1', start: '0', length: '100',
      'columns[0][data]': '0', 'columns[1][data]': '1', 'columns[2][data]': '2',
      nama, jenis: '1', tipe: 'nama', profesi, captcha: captchaCode,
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
