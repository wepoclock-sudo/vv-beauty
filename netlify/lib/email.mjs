/*
 * Shared building blocks for VV BEAUTY transactional emails (Resend + Supabase).
 */

export const SITE = 'https://vvbeautycmr.com';
export const SUPA_URL = process.env.SUPABASE_URL || 'https://klumqswklsbuuwpbmqxc.supabase.co';
export const FROM = process.env.ORDER_EMAIL_FROM || 'VV BEAUTY <orders@vvbeautycmr.com>';
export const SELLER = (process.env.SELLER_EMAIL || 'info@vvbeautycmr.com').split(',').map((s) => s.trim()).filter(Boolean);
export const CONTACT = 'info@vvbeautycmr.com';
// The brand's burgundy wordmark, the same file the site header uses (700×146, transparent PNG).
export const LOGO = `${SITE}/assets/4e861e38b7.png`;

export const C = { bord: '#7C093E', plum: '#3B0620', pink: '#E6BFCB', gold: '#C9A46A', ivory: '#FBF5F1', line: '#EEDFE3', muted: '#8A6A76' };
export const SERIF = "'Cormorant Garamond',Georgia,'Times New Roman',serif";
export const SANS = "Jost,'Helvetica Neue',Helvetica,Arial,sans-serif";

export const PAYTO = {
  mtn_momo: { n: 'MTN MoMo', num: '653194300', code: (a) => `*126*4*943281*${a}#` },
  orange_money: { n: 'Orange Money', num: '692134143', code: (a) => `#150*46*3470352*${a}#` },
};
export const RECIPIENT = 'Victoire Ysildye Kengne Tadzong';
export const PICKUP = 'Chapelle Ngousso, Face Raphaëlo, Yaoundé';

/* ---------- helpers ---------- */
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const money = (n) => `${Number(n || 0).toLocaleString('fr-FR').replace(/ | /g, ' ')} FCFA`;
export const when = (d, locale) =>
  new Date(d).toLocaleString(locale, { timeZone: 'Africa/Douala', dateStyle: 'long', timeStyle: 'short' });
export const tel = (s) => 'tel:' + encodeURIComponent(s);
export const addressLines = (o) => [o.address_line, o.neighbourhood, o.city, o.country].filter(Boolean).map(esc).join('<br>');

export const row = (label, value, strong) =>
  `<tr><td style="padding:6px 0;font:${strong ? '500 16px' : '300 14px'} ${SANS};color:${C.plum}">${label}</td>` +
  `<td align="right" style="padding:6px 0;font:${strong ? '500 16px' : '300 14px'} ${SANS};color:${C.plum};white-space:nowrap">${value}</td></tr>`;

export const itemsTable = (items, t) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">` +
  items
    .map(
      (i) =>
        `<tr><td style="padding:14px 0;border-bottom:1px solid ${C.line};font:400 15px ${SANS};color:${C.plum}">${esc(i.product_name)}` +
        `<div style="font:300 13px ${SANS};color:${C.muted};margin-top:3px">${t.shade}: ${esc(i.shade_name)} · ${t.qty} ${i.quantity} × ${money(i.unit_price_xaf)}</div></td>` +
        `<td align="right" valign="top" style="padding:14px 0;border-bottom:1px solid ${C.line};font:400 15px ${SANS};color:${C.plum};white-space:nowrap">${money(i.line_total_xaf)}</td></tr>`
    )
    .join('') +
  `</table>`;

export const totals = (o, t) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:10px">` +
  row(t.subtotal, money(o.subtotal_xaf)) +
  (o.fulfilment === 'pickup' && !o.delivery_fee_xaf
    ? row(t.pickRow || t.pick || t.delivery, t.pickFree || t.free)
    : row(t.delivery, o.delivery_fee_xaf ? money(o.delivery_fee_xaf) : t.free)) +
  `<tr><td colspan="2" style="border-top:1px solid ${C.line};height:6px;line-height:6px">&nbsp;</td></tr>` +
  row(t.total, `<span style="color:${C.bord}">${money(o.total_xaf)}</span>`, true) +
  `</table>`;

export const h2 = (s) => `<h2 style="margin:0 0 12px;font:500 22px ${SERIF};color:${C.plum}">${s}</h2>`;

export function layout({ lang, preheader, body }) {
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>VV BEAUTY</title></head>
<body style="margin:0;padding:0;background:${C.ivory}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.ivory}"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
<tr><td align="center" style="padding:6px 0 22px"><a href="${SITE}" style="text-decoration:none;color:${C.bord}"><img src="${LOGO}" width="220" height="46" alt="VV BEAUTY" style="display:block;margin:0 auto;width:220px;max-width:70%;height:auto;border:0;outline:none;font:500 26px ${SERIF};letter-spacing:.2em;color:${C.bord}"></a>
<div style="width:44px;height:2px;background:${C.gold};margin:10px auto 0"></div></td></tr>
<tr><td style="background:#ffffff;border-radius:18px;padding:36px 32px;border:1px solid ${C.line}">${body}</td></tr>
<tr><td align="center" style="padding:24px 16px;font:300 12px/1.6 ${SANS};color:${C.muted}">
<a href="https://www.instagram.com/vvbeautycmr/" style="color:${C.bord};text-decoration:none">Instagram</a> &nbsp;·&nbsp;
<a href="https://www.facebook.com/people/VV-Beauty-CMR/100063743340712/" style="color:${C.bord};text-decoration:none">Facebook</a> &nbsp;·&nbsp;
<a href="https://www.tiktok.com/@vvbeauty26" style="color:${C.bord};text-decoration:none">TikTok</a><br>
VV BEAUTY · ${esc(PICKUP)}</td></tr>
</table></td></tr></table></body></html>`;
}

/* ---------- I/O ---------- */
// Works with either a Supabase secret key (sb_secret_..., sent on `apikey` only, as Supabase requires)
// or a legacy service_role JWT (eyJ..., which also needs the Authorization header).
export const supa = (path, init = {}) => {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return fetch(`${SUPA_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: key,
      ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}),
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
};

export async function sendEmail(msg, key) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify({ from: FROM, ...msg }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
}

export const json = (b, status = 200) => Response.json(b, { status });
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

