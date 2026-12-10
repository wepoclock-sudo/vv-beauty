/*
 * Order confirmation emails (Resend).
 *
 * Called by the checkout right after `create_order` succeeds, with the new order's id.
 * The order is loaded from Supabase with the server-side secret key, "claimed" once
 * (confirmation_emailed_at), then two emails are sent:
 *   - the buyer's confirmation, in the language the buyer was browsing in (orders.language)
 *   - the seller's notification, in English, with everything needed to process the order
 *
 * Environment variables (Functions scope):
 *   RESEND_API_KEY            required
 *   SUPABASE_SERVICE_ROLE_KEY required (Supabase secret key sb_secret_..., or the legacy service_role key; never exposed to the browser)
 *   SUPABASE_URL              optional, defaults to the store's project
 *   ORDER_EMAIL_FROM          optional, defaults to "VV BEAUTY <orders@vvbeautycmr.com>" (domain must be verified in Resend)
 *   SELLER_EMAIL              optional, comma-separated, defaults to info@vvbeautycmr.com
 */

import {
  SITE, FROM, SELLER, CONTACT, C, SERIF, SANS, PAYTO, RECIPIENT, PICKUP,
  esc, money, when, tel, addressLines, itemsTable, totals, h2, layout, supa, sendEmail, json, UUID,
} from '../lib/email.mjs';

/* ---------- copy ---------- */
const T = {
  en: {
    subject: (n) => `Your VV BEAUTY order ${n} is confirmed`,
    preheader: (n, t) => `Thank you! Order ${n} · ${t}. Here is how to pay by mobile money.`,
    eyebrow: 'Order received',
    hello: (f) => `Thank you, ${f}.`,
    intro: 'We have received your order and our team is getting it ready. Here is a summary for your records.',
    orderNo: 'Order number', date: 'Date',
    items: 'Your order', qty: 'Qty', shade: 'Shade',
    subtotal: 'Subtotal', delivery: 'Delivery', free: 'Free', pickRow: 'Store pickup', pickFree: 'Free', total: 'Total',
    payTitle: 'Pay by mobile money',
    payDial: 'Dial this code on your phone to pay:',
    payTo: 'Recipient', payNote: 'Your order is prepared once our team confirms your payment.',
    payBtn: 'Dial now',
    shipTitle: 'Delivery', home: 'Home delivery', pick: 'Pick up in store',
    pickHours: 'Monday to Saturday, 9:00 to 18:00',
    next: 'What happens next?',
    nextText: (p) => `Our team will contact you on <b>${p}</b> to confirm your order and your payment. Please keep your phone close.`,
    help: 'Questions about your order? Reply to this email or write to',
    shop: 'Continue shopping',
    footer: 'You are receiving this email because you placed an order on vvbeautycmr.com.',
    locale: 'en-GB',
  },
  fr: {
    subject: (n) => `Votre commande VV BEAUTY ${n} est confirmée`,
    preheader: (n, t) => `Merci ! Commande ${n} · ${t}. Voici comment payer par mobile money.`,
    eyebrow: 'Commande reçue',
    hello: (f) => `Merci, ${f}.`,
    intro: 'Nous avons bien reçu votre commande et notre équipe la prépare. Voici un récapitulatif à conserver.',
    orderNo: 'Numéro de commande', date: 'Date',
    items: 'Votre commande', qty: 'Qté', shade: 'Teinte',
    subtotal: 'Sous-total', delivery: 'Livraison', free: 'Gratuite', pickRow: 'Retrait en boutique', pickFree: 'Gratuit', total: 'Total',
    payTitle: 'Payer par mobile money',
    payDial: 'Composez ce code sur votre téléphone pour payer :',
    payTo: 'Bénéficiaire', payNote: 'Votre commande est préparée dès que notre équipe a confirmé votre paiement.',
    payBtn: 'Composer',
    shipTitle: 'Livraison', home: 'Livraison à domicile', pick: 'Retrait en boutique',
    pickHours: 'Du lundi au samedi, de 9 h à 18 h',
    next: 'Et maintenant ?',
    nextText: (p) => `Notre équipe vous contactera au <b>${p}</b> pour confirmer votre commande et votre paiement. Gardez votre téléphone à portée de main.`,
    help: 'Une question sur votre commande ? Répondez à cet e-mail ou écrivez-nous à',
    shop: 'Continuer mes achats',
    footer: 'Vous recevez cet e-mail car vous avez passé une commande sur vvbeautycmr.com.',
    locale: 'fr-FR',
  },
};

/* ---------- buyer email ---------- */
function buyerEmail(o, items) {
  const lang = o.language === 'fr' ? 'fr' : 'en';
  const t = T[lang];
  const pay = PAYTO[o.payment_method] || PAYTO.mtn_momo;
  const code = pay.code(Math.round(o.total_xaf));
  const pickup = o.fulfilment === 'pickup';

  const body = `
<p style="margin:0 0 8px;font:500 12px ${SANS};letter-spacing:.18em;text-transform:uppercase;color:${C.gold}">${t.eyebrow}</p>
<h1 style="margin:0 0 12px;font:500 34px/1.15 ${SERIF};color:${C.plum}">${esc(t.hello(o.first_name))}</h1>
<p style="margin:0 0 22px;font:300 15px/1.6 ${SANS};color:${C.plum}">${t.intro}</p>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.ivory};border-radius:12px;margin-bottom:26px"><tr>
<td style="padding:14px 18px;font:300 13px ${SANS};color:${C.muted}">${t.orderNo}<div style="font:500 18px ${SANS};color:${C.bord};margin-top:2px">${esc(o.order_number)}</div></td>
<td align="right" style="padding:14px 18px;font:300 13px ${SANS};color:${C.muted}">${t.date}<div style="font:400 14px ${SANS};color:${C.plum};margin-top:2px">${esc(when(o.created_at, t.locale))}</div></td>
</tr></table>

${h2(t.items)}
${itemsTable(items, t)}
${totals(o, t)}

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0;background:${C.plum};border-radius:14px"><tr><td style="padding:24px">
<p style="margin:0 0 6px;font:500 20px ${SERIF};color:#ffffff">${t.payTitle} · ${esc(pay.n)}</p>
<p style="margin:0 0 12px;font:300 14px ${SANS};color:${C.pink}">${t.payDial}</p>
<p style="margin:0 0 14px;font:500 22px 'Courier New',monospace;letter-spacing:.04em;color:#ffffff;background:rgba(255,255,255,.08);border:1px dashed ${C.gold};border-radius:10px;padding:12px 14px;text-align:center">${esc(code)}</p>
<a href="${tel(code)}" style="display:inline-block;background:${C.gold};color:${C.plum};font:500 14px ${SANS};text-decoration:none;padding:11px 22px;border-radius:999px">${t.payBtn}</a>
<p style="margin:14px 0 0;font:300 12px/1.6 ${SANS};color:${C.pink}">${t.payTo}: ${esc(RECIPIENT)} (${esc(pay.n)} ${esc(pay.num)})<br>${t.payNote}</p>
</td></tr></table>

${h2(t.shipTitle)}
<p style="margin:0 0 24px;font:300 15px/1.6 ${SANS};color:${C.plum}"><b style="font-weight:500">${pickup ? t.pick : t.home}</b><br>
${pickup ? `${esc(PICKUP)}<br><span style="color:${C.muted}">${t.pickHours}</span>` : addressLines(o)}
${!pickup && o.location_notes ? `<br><i style="color:${C.muted}">${esc(o.location_notes)}</i>` : ''}</p>

${h2(t.next)}
<p style="margin:0 0 24px;font:300 15px/1.6 ${SANS};color:${C.plum}">${t.nextText(esc(o.phone))}</p>

<p style="margin:0 0 26px;font:300 14px/1.6 ${SANS};color:${C.muted}">${t.help} <a href="mailto:${CONTACT}" style="color:${C.bord}">${CONTACT}</a>.</p>
<a href="${SITE}/shop/" style="display:inline-block;background:${C.bord};color:#ffffff;font:500 14px ${SANS};letter-spacing:.06em;text-decoration:none;padding:13px 26px;border-radius:999px">${t.shop}</a>
<p style="margin:28px 0 0;font:300 11px/1.5 ${SANS};color:${C.muted}">${t.footer}</p>`;

  const text = [
    t.hello(o.first_name),
    t.intro,
    `${t.orderNo}: ${o.order_number}`,
    '',
    ...items.map((i) => `- ${i.product_name} (${i.shade_name}) × ${i.quantity}: ${money(i.line_total_xaf)}`),
    '',
    `${t.subtotal}: ${money(o.subtotal_xaf)}`,
    o.fulfilment === 'pickup' && !o.delivery_fee_xaf
      ? `${t.pickRow}: ${t.pickFree}`
      : `${t.delivery}: ${o.delivery_fee_xaf ? money(o.delivery_fee_xaf) : t.free}`,
    `${t.total}: ${money(o.total_xaf)}`,
    '',
    `${t.payTitle} (${pay.n}): ${code}`,
    `${t.payTo}: ${RECIPIENT} (${pay.n} ${pay.num})`,
    t.payNote,
    '',
    `${t.shipTitle}: ${pickup ? `${t.pick}, ${PICKUP}` : [t.home, o.address_line, o.neighbourhood, o.city, o.country].filter(Boolean).join(', ')}`,
    '',
    t.nextText(o.phone).replace(/<\/?b>/g, ''),
    `${t.help} ${CONTACT}`,
  ].join('\n');

  return {
    subject: t.subject(o.order_number),
    html: layout({ lang, preheader: t.preheader(o.order_number, money(o.total_xaf)), body }),
    text,
  };
}

/* ---------- seller email ---------- */
function sellerEmail(o, items) {
  const t = T.en;
  const pickup = o.fulfilment === 'pickup';
  const pay = PAYTO[o.payment_method] || PAYTO.mtn_momo;
  const name = `${o.first_name} ${o.last_name}`.trim();
  const wa = 'https://wa.me/' + String(o.phone || '').replace(/[^\d]/g, '').replace(/^(?=6\d{8}$)/, '237');
  const langLabel = o.language === 'fr' ? 'French 🇫🇷 (reply in French)' : 'English';
  const info = (k, v) =>
    `<tr><td valign="top" style="padding:7px 12px 7px 0;font:300 13px ${SANS};color:${C.muted};white-space:nowrap">${k}</td><td style="padding:7px 0;font:400 14px/1.5 ${SANS};color:${C.plum}">${v}</td></tr>`;

  const body = `
<p style="margin:0 0 8px;font:500 12px ${SANS};letter-spacing:.18em;text-transform:uppercase;color:${C.gold}">New order</p>
<h1 style="margin:0 0 6px;font:500 32px/1.15 ${SERIF};color:${C.plum}">${esc(o.order_number)} · <span style="color:${C.bord}">${money(o.total_xaf)}</span></h1>
<p style="margin:0 0 22px;font:300 14px ${SANS};color:${C.muted}">${esc(when(o.created_at, 'en-GB'))} · ${items.reduce((a, i) => a + i.quantity, 0)} item(s) · payment <b style="color:${C.bord};font-weight:500">${esc(o.payment_status)}</b></p>

<table role="presentation" cellpadding="0" cellspacing="0" style="margin-bottom:24px"><tr>
<td style="padding-right:8px"><a href="${tel(o.phone)}" style="display:inline-block;background:${C.bord};color:#fff;font:500 13px ${SANS};text-decoration:none;padding:10px 18px;border-radius:999px">Call customer</a></td>
<td><a href="${wa}" style="display:inline-block;border:1px solid ${C.bord};color:${C.bord};font:500 13px ${SANS};text-decoration:none;padding:9px 18px;border-radius:999px">WhatsApp</a></td>
</tr></table>

${h2('Customer')}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin-bottom:22px">
${info('Name', esc(name))}
${info('Phone', `<a href="${tel(o.phone)}" style="color:${C.bord}">${esc(o.phone)}</a>`)}
${info('Email', o.email ? `<a href="mailto:${esc(o.email)}" style="color:${C.bord}">${esc(o.email)}</a>` : '<span style="color:#b00">not given (no confirmation email sent)</span>')}
${info('Language', langLabel)}
${info('Account', o.customer_id ? 'Signed-in customer' : 'Guest checkout')}
</table>

${h2('Items')}
${itemsTable(items, t)}
${totals(o, t)}

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:26px 0;background:${C.ivory};border-radius:12px"><tr><td style="padding:16px 18px">
<table role="presentation" cellpadding="0" cellspacing="0">
${info('Payment', `${esc(pay.n)} · expected ${money(o.total_xaf)} on ${esc(pay.num)}`)}
${info('Paying from', o.payment_phone ? esc(o.payment_phone) : '—')}
${info('Fulfilment', pickup ? `Pickup at ${esc(PICKUP)}` : `Home delivery<br>${addressLines(o)}`)}
${!pickup && o.location_notes ? info('Directions', `<i>${esc(o.location_notes)}</i>`) : ''}
</table></td></tr></table>

<p style="margin:0;font:300 13px/1.6 ${SANS};color:${C.muted}">Next: call the customer to confirm, check the ${esc(pay.n)} payment, then update the order status in Supabase. Replying to this email writes to the customer${o.email ? '' : ' (no email on file)'}.</p>`;

  const text = [
    `New order ${o.order_number}: ${money(o.total_xaf)}`,
    `Customer: ${name}, ${o.phone}${o.email ? ', ' + o.email : ''}`,
    `Language: ${langLabel}`,
    '',
    ...items.map((i) => `- ${i.product_name} (${i.shade_name}) × ${i.quantity}: ${money(i.line_total_xaf)}`),
    '',
    `Subtotal ${money(o.subtotal_xaf)} · Delivery ${money(o.delivery_fee_xaf)} · Total ${money(o.total_xaf)}`,
    `Payment: ${pay.n}, from ${o.payment_phone || '—'}`,
    `Fulfilment: ${pickup ? 'Pickup' : ['Home delivery', o.address_line, o.neighbourhood, o.city, o.country].filter(Boolean).join(', ')}`,
    o.location_notes ? `Directions: ${o.location_notes}` : '',
  ].join('\n');

  return {
    subject: `🛍️ New order ${o.order_number} · ${money(o.total_xaf)} · ${name}`,
    html: layout({ lang: 'en', preheader: `${name} · ${pickup ? 'Pickup' : o.city || 'Home delivery'} · ${pay.n}`, body }),
    text,
  };
}

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (!process.env.RESEND_API_KEY || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error('order-email: RESEND_API_KEY or SUPABASE_SERVICE_ROLE_KEY is not set');
    return json({ error: 'Email is not configured' }, 503);
  }
  let id;
  try { ({ id } = await req.json()); } catch { /* ignore */ }
  if (!UUID.test(String(id || ''))) return json({ error: 'Invalid order' }, 400);

  // Claim the order once, so repeated calls never send duplicate emails.
  const claim = await supa(`orders?id=eq.${id}&confirmation_emailed_at=is.null&select=*`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ confirmation_emailed_at: new Date().toISOString() }),
  });
  if (!claim.ok) { console.error('order-email: claim failed', claim.status, await claim.text()); return json({ error: 'Lookup failed' }, 502); }
  const [order] = await claim.json();
  if (!order) return json({ ok: true, skipped: true });

  const ir = await supa(`order_items?order_id=eq.${id}&select=*&order=product_name.asc`);
  const items = ir.ok ? await ir.json() : [];

  const jobs = [];
  if (SELLER.length) {
    const m = sellerEmail(order, items);
    jobs.push(sendEmail({ to: SELLER, reply_to: order.email || undefined, ...m }, `order-${id}-seller`));
  }
  if (order.email) {
    const m = buyerEmail(order, items);
    jobs.push(sendEmail({ to: [order.email], reply_to: CONTACT, ...m }, `order-${id}-buyer`));
  }
  const results = await Promise.allSettled(jobs);
  const failed = results.filter((r) => r.status === 'rejected');
  failed.forEach((f) => console.error('order-email:', f.reason?.message || f.reason));

  if (failed.length === results.length && results.length) {
    // Nothing went out: release the claim so the send can be retried.
    await supa(`orders?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ confirmation_emailed_at: null }) });
    return json({ error: 'Email failed' }, 502);
  }
  return json({ ok: true, sent: results.length - failed.length, language: order.language });
};
