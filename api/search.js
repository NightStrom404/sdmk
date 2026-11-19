// api/search.js
// Endpoint pencarian dokter KKI. Creator: NightStrom404
const { KKI_BASE, KKI_HEADERS, createSession, sendJson, extractIdFromHtml } = require('./_lib');

const PROFESI_LIST = [
  { nama: 'Dokter', kode: '1100' },
  { nama: 'Dokter Spesialis Urologi', kode: '3106' },
];

module.exports = async (req, res) => {
  if (req.method === 'OPTIONS') return sendJson(res, 200, {});
  if (req.method !== 'POST' && req.method !== 'GET') {
    return sendJson(res, 405, { creator: 'NightStrom404', error: 'Method not allowed' });
  }

  const nama = (req.query.nama || (req.body && req.body.nama) || '').trim();
  const profesi = (req.query.profesi || (req.body && req.body.profesi) || '1100').toString();
  const captcha = (req.query.captcha || (req.body && req.body.captcha) || '').toString();

  if (!nama) return sendJson(res, 400, { creator: 'NightStrom404', error: 'Parameter "nama" wajib diisi.' });
  if (!captcha) return sendJson(res, 400, { creator: 'NightStrom404', error: 'Parameter "captcha" wajib diisi. Ambil dulu via /api/bypass-captcha?type=search.' });

  try {
    const s = createSession();
    const body = new URLSearchParams({
      draw: '1',
      'columns[0][data]': '0', 'columns[0][name]': '', 'columns[0][searchable]': 'true', 'columns[0][orderable]': 'true', 'columns[0][search][value]': '', 'columns[0][search][regex]': 'false',
      'columns[1][data]': '1', 'columns[1][name]': '', 'columns[1][searchable]': 'true', 'columns[1][orderable]': 'true', 'columns[1][search][value]': '', 'columns[1][search][regex]': 'false',
      'columns[2][data]': '2', 'columns[2][name]': '', 'columns[2][searchable]': 'true', 'columns[2][orderable]': 'true', 'columns[2][search][value]': '', 'columns[2][search][regex]': 'false',
      'order[0][column]': '0', 'order[0][dir]': 'asc',
      start: '0',
      length: '100', // <-- diperbesar, bukan mentok 10
      'search[value]': '', 'search[regex]': 'false',
      nama, jenis: '1', tipe: 'nama', profesi, captcha,
    }).toString();

    const r = await s.post(KKI_BASE + '/cek_dokter/search', body, {
      headers: { ...KKI_HEADERS, 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
    });

    if (r.status !== 200 || !r.data || !Array.isArray(r.data.data)) {
      return sendJson(res, 502, { creator: 'NightStrom404', error: 'Gagal mengambil data dari sumber.', raw: r.data || null });
    }

    const hasil = [];
    for (const item of r.data.data) {
      if (Array.isArray(item) && item.length >= 3) {
        const id = extractIdFromHtml(item[2]);
        if (id) hasil.push({ nama: item[1], id });
      }
    }

    return sendJson(res, 200, {
      creator: 'NightStrom404',
      total: hasil.length,
      profesi,
      results: hasil,
    });
  } catch (e) {
    return sendJson(res, 500, { creator: 'NightStrom404', error: e.message });
  }
};
