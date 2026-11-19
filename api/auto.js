// api/auto.js
// Endpoint full otomatis: search + OCR captcha + detail + SDMK + foto.
// Creator: NightStrom404
const axios = require('axios');
const cheerio = require('cheerio');
const { createWorker } = require('tesseract.js');
const { KKI_BASE, KKI_HEADERS, createSession, sendJson, extractIdFromHtml } = require('./_lib');

const SATUSEHAT_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
};

const MAX_CAPTCHA_RETRY = 5;
const MAX_VERIFY_RETRY = 5;

let workerPromise = null;
async function getWorker() {
  if (!workerPromise) {
    workerPromise = createWorker('eng', 1, { workerBlobURL: false, logger: () => {} });
  }
  return workerPromise;
}
async function ocr(buf) {
  const w = await getWorker();
  const { data } = await w.recognize(buf);
  return (data.text || '').replace(/[^A-Za-z0-9]/g, '');
}

async function getCaptchaWithRetry(session, endpoint, key) {
  for (let i = 0; i < MAX_CAPTCHA_RETRY; i++) {
    const r = await session.get(KKI_BASE + endpoint, { headers: KKI_HEADERS });
    if (r.status !== 200 || !r.data || !r.data[key]) continue;
    const buf = Buffer.from(r.data[key].split(',')[1], 'base64');
    const code = await ocr(buf);
    if (code && code.length >= 3 && code.length <= 8) return code;
  }
  return '';
}

async function searchDokter(session, nama, captcha, profesi) {
  const body = new URLSearchParams({
    draw: '1',
    'columns[0][data]': '0', 'columns[0][name]': '', 'columns[0][searchable]': 'true', 'columns[0][orderable]': 'true', 'columns[0][search][value]': '', 'columns[0][search][regex]': 'false',
    'columns[1][data]': '1', 'columns[1][name]': '', 'columns[1][searchable]': 'true', 'columns[1][orderable]': 'true', 'columns[1][search][value]': '', 'columns[1][search][regex]': 'false',
    'columns[2][data]': '2', 'columns[2][name]': '', 'columns[2][searchable]': 'true', 'columns[2][orderable]': 'true', 'columns[2][search][value]': '', 'columns[2][search][regex]': 'false',
    'order[0][column]': '0', 'order[0][dir]': 'asc',
    start: '0', length: '100',
    'search[value]': '', 'search[regex]': 'false',
    nama, jenis: '1', tipe: 'nama', profesi, captcha,
  }).toString();
  const r = await session.post(KKI_BASE + '/cek_dokter/search', body, {
    headers: { ...KKI_HEADERS, 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
  });
  return r.status === 200 && r.data && Array.isArray(r.data.data) ? r.data : null;
}

async function ambilDetail(session, id) {
  const body = new URLSearchParams({ id }).toString();
  const r = await session.post(KKI_BASE + '/cek_dokter/detail_dokter', body, {
    headers: { ...KKI_HEADERS, 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
  });
  if (r.status !== 200) return null;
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
  return data;
}

async function ambilSdmk(str) {
  try {
    const r = await axios.get(`https://satusehat.kemkes.go.id/sdmk/nakes/${encodeURIComponent(str)}`, {
      headers: SATUSEHAT_HEADERS, timeout: 25000, validateStatus: () => true,
    });
    if (r.status !== 200) return { data: null, foto_base64: null };

    const html = r.data;
    const text = String(html)
      .replace(/<[^>]+>/g, ' ')
      .replace(/\\"/g, '"').replace(/\\n/g, ' ').replace(/\\\\/g, ' ')
      .replace(/className[^,]+/g, ' ')
      .replace(/(md:|text-|flex|font-|bg-|border|rounded|px-|py-|mt-|ml-|w-|h-|hidden|inline|relative|break-all)[a-zA-Z0-9\[\]\-\.\/]+/g, ' ')
      .replace(/["\[\]\$]/g, ' ').replace(/[:,]/g, ' ')
      .replace(/\s+/g, ' ').trim();

    const data = {};
    const m = re => text.match(re); let x;
    x = m(/Nama\s+([A-Z\s]+?)\s+Jenis kelamin/); if (x) data.nama = x[1].trim();
    x = m(/No\. STR\s+(TA\d+)/); if (x) data.no_str = x[1].trim();
    x = m(/Jenis kelamin\s+([A-Za-z\-]+)/); if (x) data.jenis_kelamin = x[1].trim();
    x = m(/Kompetensi\s+([A-Za-z\s]+?)\s+Status/); if (x) data.kompetensi = x[1].trim();
    x = m(/Status kecukupan SKP\s+(Tidak Cukup|Cukup)/); if (x) data.status_skp = x[1].trim();
    x = m(/Periode pemenuhan SKP\s+(\d{1,2}\s[A-Za-z]+\s\d{4})\s*-\s*(\d{1,2}\s[A-Za-z]+\s\d{4})/);
    if (x) data.periode_skp = `${x[1]} s/d ${x[2]}`;
    x = m(/(\d{3}\.[0-9A-Z\/\-]+)/); if (x) data.no_sip = x[1].trim();
    x = m(/Tanggal terbit\s+(\d{1,2}\s[A-Za-z]+\s\d{4})/); data.tgl_terbit = x ? x[1] : '-';
    x = m(/Tanggal berakhir\s+(\d{1,2}\s[A-Za-z]+\s\d{4})/); data.tgl_berakhir = x ? x[1] : '-';
    x = m(/Tempat praktik\s+([A-Za-z\s]+(?:Klinik|Rumah Sakit|Puskesmas|Praktik)\s+[A-Za-z\s]+)/);
    if (x) data.tempat_praktik = x[1].trim();
    else { x = m(/(Klinik|Rumah Sakit|Puskesmas)[A-Za-z\s]+/); data.tempat_praktik = x ? x[0].trim() : '-'; }

    let foto = null;
    let fm = html.match(/<img[^>]*alt="Profile"[^>]*src="data:image\/[a-zA-Z]+;base64,([^"]+)"/);
    if (!fm) {
      const all = [...html.matchAll(/<img[^>]+src="(data:image\/[a-zA-Z]+;base64,[^"]+)"/g)];
      for (const a of all) {
        if (!a[1].toLowerCase().includes('logo')) { fm = [a[1], a[1].split('base64,')[1]]; break; }
      }
    }
    if (fm) foto = fm[1].replace(/\\\//g, '/');

    return { data, foto_base64: foto };
  } catch {
    return { data: null, foto_base64: null };
  }
}

module.exports = async (req, res) => {
  if (req.method === 'OPTIONS') return sendJson(res, 200, {});
  if (req.method !== 'GET' && req.method !== 'POST') {
    return sendJson(res, 405, { creator: 'NightStrom404', error: 'Method not allowed' });
  }

  const nama = (req.query.nama || (req.body && req.body.nama) || '').trim();
  const profesi = (req.query.profesi || (req.body && req.body.profesi) || '1100').toString();
  const pilih = parseInt(req.query.pilih || (req.body && req.body.pilih) || '0', 10); // index hasil (default 0)

  if (!nama) return sendJson(res, 400, { creator: 'NightStrom404', error: 'Parameter "nama" wajib diisi.' });

  try {
    const session = createSession();

    // === 1. SEARCH + OCR captcha pencarian (retry) ===
    let captcha = await getCaptchaWithRetry(session, '/cek_dokter/refresh_captcha', 'captcha');
    if (!captcha) return sendJson(res, 502, { creator: 'NightStrom404', error: 'OCR captcha pencarian gagal setelah retry.' });

    let hasil = await searchDokter(session, nama, captcha, profesi);
    if (!hasil || !hasil.data || hasil.data.length === 0) {
      for (let i = 0; i < 3; i++) {
        captcha = await getCaptchaWithRetry(session, '/cek_dokter/refresh_captcha', 'captcha');
        if (!captcha) continue;
        hasil = await searchDokter(session, nama, captcha, profesi);
        if (hasil && hasil.data && hasil.data.length > 0) break;
      }
    }
    if (!hasil || !hasil.data || hasil.data.length === 0) {
      return sendJson(res, 404, { creator: 'NightStrom404', error: 'Tidak ada hasil / captcha salah setelah retry.' });
    }

    const results = [];
    for (const item of hasil.data) {
      if (Array.isArray(item) && item.length >= 3) {
        const id = extractIdFromHtml(item[2]);
        if (id) results.push({ nama: item[1], id });
      }
    }
    if (!results.length) return sendJson(res, 502, { creator: 'NightStrom404', error: 'Data hasil tidak valid.' });

    const selected = results[pilih] || results[0];

    // === 2. DETAIL + OCR captcha detail (retry) ===
    let verified = false;
    for (let i = 0; i < MAX_VERIFY_RETRY; i++) {
      const c = await getCaptchaWithRetry(session, '/cek_dokter/refresh_captchav2', 'captchav2');
      if (!c) continue;
      const v = await session.post(KKI_BASE + '/cekdokter/verify_captcha',
        new URLSearchParams({ captcha: c }).toString(),
        { headers: { ...KKI_HEADERS, 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' } });
      if (v.status === 200) { verified = true; break; }
    }
    if (!verified) return sendJson(res, 502, { creator: 'NightStrom404', error: 'Gagal verifikasi captcha detail setelah retry.' });

    const detail = await ambilDetail(session, selected.id);
    if (!detail) return sendJson(res, 502, { creator: 'NightStrom404', error: 'Gagal mengambil detail.' });

    // === 3. SDMK + foto (jika STR ditemukan) ===
    const str = detail['Nomor STR'] || detail['No. STR'] || detail['no_str'] || null;
    let sdmk = null, foto_base64 = null;
    if (str) {
      const sd = await ambilSdmk(str);
      sdmk = sd.data;
      foto_base64 = sd.foto_base64;
    }

    return sendJson(res, 200, {
      creator: 'NightStrom404',
      selected: { nama: selected.nama, id: selected.id },
      total_hasil: results.length,
      semua_hasil: results,
      detail_kki: detail,
      sdmk,
      str,
      foto_base64,
    });
  } catch (e) {
    return sendJson(res, 500, { creator: 'NightStrom404', error: e.message });
  }
};
