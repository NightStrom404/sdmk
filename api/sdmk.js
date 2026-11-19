// api/sdmk.js
// Endpoint profil SDMK dari SATUSEHAT. Creator: NightStrom404
const axios = require('axios');
const { sendJson } = require('./_lib');

const SATUSEHAT_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
};

module.exports = async (req, res) => {
  if (req.method === 'OPTIONS') return sendJson(res, 200, {});
  if (req.method !== 'GET' && req.method !== 'POST') {
    return sendJson(res, 405, { creator: 'NightStrom404', error: 'Method not allowed' });
  }

  const str = (req.query.str || (req.body && req.body.str) || '').toString().trim();
  if (!str) return sendJson(res, 400, { creator: 'NightStrom404', error: 'Parameter "str" wajib diisi.' });

  try {
    const r = await axios.get(`https://satusehat.kemkes.go.id/sdmk/nakes/${encodeURIComponent(str)}`, {
      headers: SATUSEHAT_HEADERS,
      timeout: 25000,
      validateStatus: () => true,
    });

    if (r.status !== 200) {
      return sendJson(res, r.status, { creator: 'NightStrom404', error: `Sumber mengembalikan status ${r.status}.` });
    }

    const html = r.data;
    const text = String(html)
      .replace(/<[^>]+>/g, ' ')
      .replace(/\\"/g, '"').replace(/\\n/g, ' ').replace(/\\\\/g, ' ')
      .replace(/className[^,]+/g, ' ')
      .replace(/(md:|text-|flex|font-|bg-|border|rounded|px-|py-|mt-|ml-|w-|h-|hidden|inline|relative|break-all)[a-zA-Z0-9\[\]\-\.\/]+/g, ' ')
      .replace(/["\[\]\$]/g, ' ').replace(/[:,]/g, ' ')
      .replace(/\s+/g, ' ').trim();

    const data = {};
    const m = re => text.match(re);
    let x;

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
    else {
      x = m(/(Klinik|Rumah Sakit|Puskesmas)[A-Za-z\s]+/);
      data.tempat_praktik = x ? x[0].trim() : '-';
    }

    let foto = null;
    let fm = html.match(/<img[^>]*alt="Profile"[^>]*src="data:image\/[a-zA-Z]+;base64,([^"]+)"/);
    if (!fm) {
      const all = [...html.matchAll(/<img[^>]+src="(data:image\/[a-zA-Z]+;base64,[^"]+)"/g)];
      for (const a of all) {
        if (!a[1].toLowerCase().includes('logo')) { fm = [a[1], a[1].split('base64,')[1]]; break; }
      }
    }
    if (fm) foto = fm[1].replace(/\\\//g, '/');

    return sendJson(res, 200, { creator: 'NightStrom404', str, data, foto_base64: foto });
  } catch (e) {
    return sendJson(res, 500, { creator: 'NightStrom404', error: e.message });
  }
};
