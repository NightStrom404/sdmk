// api/_lib.js
// Helper bersama untuk semua endpoint. Creator: NightStrom404
const axios = require('axios');

const KKI_BASE = 'https://kki.go.id';
const KKI_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Mobile Safari/537.36',
  'Accept': 'application/json, text/javascript, */*; q=0.01',
  'X-Requested-With': 'XMLHttpRequest',
  'Origin': KKI_BASE,
  'Referer': KKI_BASE + '/',
};

// Session cookie jar sederhana
function createSession() {
  const cookies = {};
  const client = axios.create({ timeout: 25000, validateStatus: () => true });
  client.interceptors.request.use(cfg => {
    const c = Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ');
    if (c) cfg.headers['Cookie'] = c;
    return cfg;
  });
  client.interceptors.response.use(res => {
    const sc = res.headers['set-cookie'];
    if (sc) for (const line of sc) {
      const [pair] = line.split(';');
      const i = pair.indexOf('=');
      if (i > 0) cookies[pair.slice(0, i)] = pair.slice(i + 1);
    }
    return res;
  });
  return client;
}

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function sendJson(res, status, data) {
  setCors(res);
  res.status(status).json(data);
}

// Extract ID dokter dari HTML baris tabel
function extractIdFromHtml(html) {
  const m = String(html).match(/detail_dokter\('([^']+)'\)/);
  return m ? m[1] : null;
}

module.exports = { KKI_BASE, KKI_HEADERS, createSession, setCors, sendJson, extractIdFromHtml };
