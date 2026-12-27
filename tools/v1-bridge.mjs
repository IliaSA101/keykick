/**
 * Мост возврата из замороженной версии v1 (`/v1/`) обратно в v2 (docs/design.md 06.12 п. 17).
 * Чистая функция: вставляет фиксированную кнопку-ссылку «Новая версия (v2) →» перед `</body>`
 * без жёлтой рамки на синем (ТАБУ), идемпотентна при повторном вызове.
 */

const MARKER = 'id="kk-v1-to-v2-bridge"';

function escapeAttr(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

/**
 * Встраивает кнопку возврата в v2 в собранный HTML версии v1.
 * @param {string} html
 * @param {{ v2Url: string }} opts
 * @returns {string}
 */
export function injectV1Bridge(html, { v2Url }) {
  if (html.includes(MARKER)) return html;
  const href = escapeAttr(v2Url);
  const link = `<a ${MARKER} href="${href}" style="position:fixed;top:14px;right:16px;z-index:9999;display:inline-flex;align-items:center;gap:6px;padding:7px 14px;border-radius:999px;border:1.5px solid rgba(255,255,255,0.88);background:linear-gradient(180deg,#34c76b 0%,#22a855 60%,#167a3c 100%);color:#ffffff;font:800 13px/1.2 'Noto Sans',system-ui,sans-serif;text-decoration:none;box-shadow:0 4px 14px rgba(10,48,24,0.45);letter-spacing:0.01em">Новая версия (v2) →</a>`;
  const carryPlayer = `<script>(function(){try{var p=new URLSearchParams(location.search).get('player');if(!p)return;var a=document.getElementById('kk-v1-to-v2-bridge');if(!a)return;var u=new URL(a.getAttribute('href'),location.href);if(!u.searchParams.has('player')){u.searchParams.set('player',p);a.href=u.toString();}}catch(e){}})()</script>`;
  const snippet = `${link}${carryPlayer}`;
  let idx = -1;
  for (const m of html.matchAll(/<\/body>/gi)) idx = m.index;
  if (idx === -1) return `${html}\n${snippet}`;
  return `${html.slice(0, idx)}${snippet}\n${html.slice(idx)}`;
}
