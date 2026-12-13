// 魔術方塊照片辨識：前端送 { n, images:[{mime,data(base64)}] }，這裡組好固定的提示詞交給 Gemini，回傳 { result:{faces:[...]}, model }
// 金鑰放在 Vercel 環境變數 GEMINI_API_KEY（可再加 GEMINI_API_KEY_2 當備用），不要寫進程式碼
const MODELS = ['gemini-3.5-flash', 'gemini-flash-latest', 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest'];

function buildPrompt(n, count) {
  return 'These ' + count + ' photos each show one face of a ' + n + 'x' + n + " Rubik's cube (standard colors: white, yellow, red, orange, green, blue). "
    + 'Photos may be in any order and rotated or tilted. For each photo, in the order given, read the ' + n + 'x' + n + ' stickers of the one face that most directly faces the camera, '
    + 'row by row from the top of the photo to the bottom, each row left to right, exactly as they appear in the photo (do not rotate or correct anything). '
    + 'Use one letter per sticker: W white, Y yellow, R red, O orange, G green, B blue. Orange is more yellow-ish than red; tell them apart carefully. '
    + 'Reply with only JSON like {"faces":[["' + 'WRGBOY'.slice(0, n) + '", ...' + n + ' strings of ' + n + ' letters], ...one entry per photo, ' + count + ' entries]}.';
}

async function callGemini(key, model, body, ms) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body), signal: ctl.signal
    });
    const j = await r.json().catch(() => null);
    return { status: r.status, j };
  } catch (e) {
    return { status: 0, j: null };
  } finally { clearTimeout(t); }
}

function parseReply(j) {
  const parts = (((j || {}).candidates || [])[0] || {}).content?.parts || [];
  let txt = parts.filter(p => p.text && !p.thought).map(p => p.text).join('').trim();
  txt = txt.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const a = txt.indexOf('{'), b = txt.lastIndexOf('}');
  return JSON.parse(a >= 0 ? txt.slice(a, b + 1) : txt);
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const keys = [process.env.GEMINI_API_KEY, process.env.GEMINI_API_KEY_2].filter(Boolean);
  if (req.method === 'GET') return res.status(200).json({ ok: keys.length > 0 });
  if (req.method !== 'POST') return res.status(405).json({ code: 'method' });
  if (!keys.length) return res.status(503).json({ code: 'no_key' });

  const b = req.body || {}, n = +b.n, imgs = Array.isArray(b.images) ? b.images : [];
  if (![2, 3, 4, 5].includes(n) || imgs.length < 1 || imgs.length > 6) return res.status(400).json({ code: 'bad_request' });
  for (const im of imgs) {
    if (!im || typeof im.data !== 'string' || !/^image\/(jpeg|png|webp)$/.test(im.mime || '')) return res.status(400).json({ code: 'image_rejected' });
    if (im.data.length > 1500000) return res.status(413).json({ code: 'too_large' });
  }
  const parts = [{ text: buildPrompt(n, imgs.length) }].concat(imgs.map(im => ({ inline_data: { mime_type: im.mime, data: im.data } })));
  const start = Date.now();
  let sawQuota = false;
  for (const key of keys) {
    for (const model of MODELS) {
      const left = 55000 - (Date.now() - start);
      if (left < 5000) break;
      const body = { contents: [{ role: 'user', parts }], generationConfig: { responseMimeType: 'application/json', temperature: 0 } };
      let r = await callGemini(key, model, Object.assign({}, body, { generationConfig: Object.assign({ thinkingConfig: { thinkingLevel: 'low' } }, body.generationConfig) }), Math.min(left, 40000));
      if (r.status === 400) r = await callGemini(key, model, body, Math.min(55000 - (Date.now() - start), 40000)); // 這個模型不支援 thinkingLevel 時改不帶
      if (r.status === 429) { sawQuota = true; continue; }
      if (r.status !== 200) continue;
      try {
        const result = parseReply(r.j);
        if (result && Array.isArray(result.faces)) return res.status(200).json({ result, model });
      } catch (e) { /* 換下一個模型 */ }
    }
  }
  return res.status(sawQuota ? 429 : 502).json({ code: sawQuota ? 'quota' : 'busy' });
};
