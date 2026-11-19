// api/_ocr.js
const { createWorker } = require('tesseract.js');

let workerPromise = null;
async function getWorker() {
  if (!workerPromise) workerPromise = createWorker('eng', 1, { workerBlobURL: false, logger: () => {} });
  return workerPromise;
}

async function ocrCaptcha(base64Image) {
  const w = await getWorker();
  
  // Tesseract bisa langsung baca, tapi kita coba beberapa varian if gagal
  const { data } = await w.recognize(base64Image);
  const clean = (data.text || '').replace(/[^A-Za-z0-9]/g, '');
  return clean;
}

module.exports = { ocrCaptcha };
