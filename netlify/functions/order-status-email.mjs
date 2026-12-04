/*
 * Order status update emails (Resend).
 *
 * Supabase calls this (trigger `orders_status_email`, see supabase/order-status-emails.sql) whenever
 * an order's `order_status` changes, with `{ id }`. The request carries no trust: the order is
 * re-read from Supabase and an email only goes out when `order_status` differs from
 * `status_emailed` (the last status emailed), which is "claimed" atomically first. Repeated or
 * forged calls therefore never send duplicates and can only ever describe the real order state.
 *
 *   - buyer: in the order's language (orders.language), with a progress tracker
 *   - sellers (SELLER_EMAIL): in English, a short log of the change with customer contact buttons
 *
 * Uses the same environment variables as order-email.mjs.
 */

import {
  SITE, SELLER, CONTACT, C, SERIF, SANS, PAYTO, PICKUP,
  esc, money, when, tel, addressLines, h2, layout, supa, sendEmail, json, UUID,
} from '../lib/email.mjs';

const STATUSES = ['new', 'confirmed', 'preparing', 'ready_for_pickup', 'out_for_delivery', 'completed', 'cancelled'];

/* ---------- copy ---------- */
const T = {
  en: {
    locale: 'en-GB',
    orderNo: 'Order number', total: 'Total', items: 'Your order', qty: 'Qty',
    steps: { confirmed: 'Confirmed', preparing: 'Preparing', ready_for_pickup: 'Ready for pickup', out_for_delivery: 'On its way', completed: 'Completed' },
    pickTitle: 'Pick up at', pickHours: 'Monday to Saturday, 9:00 to 18:00', pickBring: 'Please bring your order number.',
    shipTitle: 'Delivering to',
    payPending: (code, n) => `<b>Payment still pending.</b> If you have not paid yet, dial <b style="font-family:'Courier New',monospace">${code}</b> (${n}).`,
    payBtn: 'Dial now',
    help: 'Questions about your order? Reply to this email or write to',
    account: 'View my orders', shop: 'Shop again',
    footer: 'You are receiving this email about an order you placed on vvbeautycmr.com.',
    s: {
      confirmed: {
        subject: (n) => `Your VV BEAUTY order ${n} is confirmed`,
        eyebrow: 'Order confirmed', title: 'Your order is confirmed',
        text: (f) => `Good news, ${f}! Our team has confirmed your order and is getting it ready.`,
      },
      preparing: {
        subject: (n) => `We are preparing your order ${n}`,
        eyebrow: 'Being prepared', title: 'We are preparing your order',
        text: (f) => `${f}, your products are being carefully checked and packed by our team. We will let you know as soon as they are ready.`,
      },
      ready_for_pickup: {
        subject: (n) => `Your order ${n} is ready for pickup`,
        eyebrow: 'Ready for pickup', title: 'Your order is ready',
        text: (f) => `${f}, your order is waiting for you at our store. Come by whenever suits you during opening hours.`,
      },
      out_for_delivery: {
        subject: (n) => `Your order ${n} is on its way`,
        eyebrow: 'Out for delivery', title: 'Your order is on its way',
        text: (f, p) => `${f}, your order has left our store and is on its way to you. Our delivery agent will call you on <b>${p}</b> when they are close, so please keep your phone nearby.`,
      },
      completed: {
        subject: (n) => `Your order ${n} is complete. Thank you!`,
        eyebrow: 'Order complete', title: 'Thank you for choosing VV BEAUTY',
        text: (f) => `${f}, your order is complete. We hope you love your new favourites! Share your look and tag <b>@vvbeautycmr</b> on Instagram, we would love to see it.`,
      },
      cancelled: {
        subject: (n) => `Your order ${n} has been cancelled`,
        eyebrow: 'Order cancelled', title: 'Your order has been cancelled',
        text: (f) => `${f}, your order has been cancelled. If you already paid, our team will contact you about your refund. If you did not expect this, simply reply to this email and we will sort it out.`,
      },
    },
  },
  fr: {
    locale: 'fr-FR',
    orderNo: 'Numéro de commande', total: 'Total', items: 'Votre commande', qty: 'Qté',
    steps: { confirmed: 'Confirmée', preparing: 'En préparation', ready_for_pickup: 'Prête à retirer', out_for_delivery: 'En route', completed: 'Terminée' },
    pickTitle: 'Retrait à', pickHours: 'Du lundi au samedi, de 9 h à 18 h', pickBring: 'Merci de vous munir de votre numéro de commande.',
    shipTitle: 'Livraison à',
    payPending: (code, n) => `<b>Paiement en attente.</b> Si vous n’avez pas encore payé, composez <b style="font-family:'Courier New',monospace">${code}</b> (${n}).`,
    payBtn: 'Composer',
    help: 'Une question sur votre commande ? Répondez à cet e-mail ou écrivez-nous à',
    account: 'Voir mes commandes', shop: 'Commander à nouveau',
    footer: 'Vous recevez cet e-mail au sujet d’une commande passée sur vvbeautycmr.com.',
    s: {
      confirmed: {
        subject: (n) => `Votre commande VV BEAUTY ${n} est confirmée`,
        eyebrow: 'Commande confirmée', title: 'Votre commande est confirmée',
        text: (f) => `Bonne nouvelle, ${f} ! Notre équipe a confirmé votre commande et la prépare.`,
      },
      preparing: {
        subject: (n) => `Nous préparons votre commande ${n}`,
        eyebrow: 'En préparation', title: 'Nous préparons votre commande',
        text: (f) => `${f}, vos produits sont soigneusement vérifiés et emballés par notre équipe. Nous vous prévenons dès qu’ils sont prêts.`,
      },
      ready_for_pickup: {
        subject: (n) => `Votre commande ${n} est prête à être retirée`,
        eyebrow: 'Prête à retirer', title: 'Votre commande est prête',
        text: (f) => `${f}, votre commande vous attend en boutique. Passez quand vous le souhaitez pendant nos horaires d’ouverture.`,
      },
      out_for_delivery: {
        subject: (n) => `Votre commande ${n} est en route`,
        eyebrow: 'En cours de livraison', title: 'Votre commande est en route',
        text: (f, p) => `${f}, votre commande a quitté notre boutique et arrive bientôt. Notre livreur vous appellera au <b>${p}</b> à son approche : gardez votre téléphone à portée de main.`,
      },
      completed: {
        subject: (n) => `Votre commande ${n} est terminée. Merci !`,
        eyebrow: 'Commande terminée', title: 'Merci d’avoir choisi VV BEAUTY',
        text: (f) => `${f}, votre commande est terminée. Nous espérons que vous adorerez vos nouveaux indispensables ! Partagez votre look en identifiant <b>@vvbeautycmr</b> sur Instagram, nous avons hâte de le voir.`,
      },
      cancelled: {
        subject: (n) => `Votre commande ${n} a été annulée`,
        eyebrow: 'Commande annulée', title: 'Votre commande a été annulée',
        text: (f) => `${f}, votre commande a été annulée. Si vous avez déjà payé, notre équipe vous contactera pour votre remboursement. Si vous ne vous y attendiez pas, répondez simplement à cet e-mail et nous trouverons une solution.`,
      },
    },
  },
};

const LABEL = { new: 'Received', confirmed: 'Confirmed', preparing: 'Being prepared', ready_for_pickup: 'Ready for pickup', out_for_delivery: 'Out for delivery', completed: 'Completed', cancelled: 'Cancelled' };
const ICON = { new: '🆕', confirmed: '✅', preparing: '🎀', ready_for_pickup: '🛍️', out_for_delivery: '🚚', completed: '💖', cancelled: '❌' };

/* ---------- pieces ---------- */
function tracker(o, t) {
  const third = ['ready_for_pickup', 'out_for_delivery'].includes(o.order_status)
    ? o.order_status
    : o.fulfilment === 'pickup' ? 'ready_for_pickup' : 'out_for_delivery';
  const steps = ['confirmed', 'preparing', third, 'completed'];
  const at = steps.indexOf(o.order_status);
  const cell = (s, i) => {
    const done = i <= at;
    const now = i === at;
    return `<td width="25%" align="center" valign="top" style="padding:0 2px">
<div style="height:4px;border-radius:4px;background:${done ? C.bord : C.line}"></div>
<div style="margin:10px auto 6px;width:22px;height:22px;line-height:22px;border-radius:50%;text-align:center;font:500 12px ${SANS};${done ? `background:${C.bord};color:#fff` : `background:#fff;color:${C.muted};border:1px solid ${C.line};line-height:20px;width:20px;height:20px`}">${done ? '✓' : i + 1}</div>
<div style="font:${now ? '500' : '300'} 12px/1.3 ${SANS};color:${now ? C.bord : done ? C.plum : C.muted}">${t.steps[s]}</div></td>`;
  };
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 26px"><tr>${steps.map(cell).join('')}</tr></table>`;
}

const btn = (href, label, solid = true) =>
  `<a href="${href}" style="display:inline-block;${solid ? `background:${C.bord};color:#fff` : `border:1px solid ${C.bord};color:${C.bord}`};font:500 14px ${SANS};letter-spacing:.04em;text-decoration:none;padding:${solid ? '13px 24px' : '12px 23px'};border-radius:999px">${label}</a>`;

const miniItems = (items, t, total) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">` +
  items.map((i) =>
    `<tr><td style="padding:10px 0;border-bottom:1px solid ${C.line};font:400 14px ${SANS};color:${C.plum}">${esc(i.product_name)}` +
    `<span style="font:300 13px ${SANS};color:${C.muted}"> · ${esc(i.shade_name)} · ${t.qty} ${i.quantity}</span></td>` +
    `<td align="right" style="padding:10px 0;border-bottom:1px solid ${C.line};font:400 14px ${SANS};color:${C.plum};white-space:nowrap">${money(i.line_total_xaf)}</td></tr>`
  ).join('') +
  `<tr><td style="padding:12px 0 0;font:500 15px ${SANS};color:${C.plum}">${t.total}</td><td align="right" style="padding:12px 0 0;font:500 15px ${SANS};color:${C.bord};white-space:nowrap">${money(total)}</td></tr></table>`;

/* ---------- buyer email ---------- */
function buyerEmail(o, items) {
  const lang = o.language === 'fr' ? 'fr' : 'en';
  const t = T[lang];
  const s = t.s[o.order_status];
  const pickup = o.fulfilment === 'pickup';
  const cancelled = o.order_status === 'cancelled';
  const pay = PAYTO[o.payment_method] || PAYTO.mtn_momo;
  const code = pay.code(Math.round(o.total_xaf));
  const showPay = o.payment_status === 'pending' && ['confirmed', 'preparing', 'ready_for_pickup', 'out_for_delivery'].includes(o.order_status);

  let where = '';
  if (o.order_status === 'ready_for_pickup' || (pickup && ['confirmed', 'preparing'].includes(o.order_status))) {
    where = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;background:${C.ivory};border-radius:12px"><tr><td style="padding:16px 18px;font:300 14px/1.6 ${SANS};color:${C.plum}">
<span style="font:500 12px ${SANS};letter-spacing:.14em;text-transform:uppercase;color:${C.gold}">${t.pickTitle}</span><br>
<b style="font-weight:500">${esc(PICKUP)}</b><br><span style="color:${C.muted}">${t.pickHours}</span>${o.order_status === 'ready_for_pickup' ? `<br>${t.pickBring}` : ''}</td></tr></table>`;
  } else if (o.order_status === 'out_for_delivery' && !pickup) {
    where = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;background:${C.ivory};border-radius:12px"><tr><td style="padding:16px 18px;font:300 14px/1.6 ${SANS};color:${C.plum}">
<span style="font:500 12px ${SANS};letter-spacing:.14em;text-transform:uppercase;color:${C.gold}">${t.shipTitle}</span><br>
${addressLines(o)}${o.location_notes ? `<br><i style="color:${C.muted}">${esc(o.location_notes)}</i>` : ''}</td></tr></table>`;
  }

  const body = `
<p style="margin:0 0 8px;font:500 12px ${SANS};letter-spacing:.18em;text-transform:uppercase;color:${cancelled ? C.muted : C.gold}">${s.eyebrow}</p>
<h1 style="margin:0 0 12px;font:500 32px/1.15 ${SERIF};color:${C.plum}">${s.title}</h1>
<p style="margin:0 0 22px;font:300 15px/1.6 ${SANS};color:${C.plum}">${s.text(esc(o.first_name), esc(o.phone))}</p>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.ivory};border-radius:12px;margin-bottom:24px"><tr>
<td style="padding:14px 18px;font:300 13px ${SANS};color:${C.muted}">${t.orderNo}<div style="font:500 18px ${SANS};color:${C.bord};margin-top:2px">${esc(o.order_number)}</div></td>
<td align="right" style="padding:14px 18px;font:300 13px ${SANS};color:${C.muted}">${t.total}<div style="font:500 16px ${SANS};color:${C.plum};margin-top:2px">${money(o.total_xaf)}</div></td>
</tr></table>

${cancelled ? '' : tracker(o, t)}
${where}
${showPay ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;background:${C.plum};border-radius:12px"><tr><td style="padding:16px 18px;font:300 14px/1.6 ${SANS};color:${C.pink}">${t.payPending(esc(code), esc(pay.n))}<br>
<a href="${tel(code)}" style="display:inline-block;margin-top:10px;background:${C.gold};color:${C.plum};font:500 13px ${SANS};text-decoration:none;padding:9px 18px;border-radius:999px">${t.payBtn}</a></td></tr></table>` : ''}

${h2(t.items)}
${miniItems(items, t, o.total_xaf)}

<p style="margin:26px 0 22px;font:300 14px/1.6 ${SANS};color:${C.muted}">${t.help} <a href="mailto:${CONTACT}" style="color:${C.bord}">${CONTACT}</a>.</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
${o.customer_id ? `<td style="padding-right:8px">${btn(`${SITE}/account/`, t.account)}</td><td>${btn(`${SITE}/shop/`, t.shop, false)}</td>` : `<td>${btn(`${SITE}/shop/`, t.shop)}</td>`}
</tr></table>
<p style="margin:28px 0 0;font:300 11px/1.5 ${SANS};color:${C.muted}">${t.footer}</p>`;

  const text = [
    s.title,
    s.text(o.first_name, o.phone).replace(/<\/?b>/g, ''),
    '',
    `${t.orderNo}: ${o.order_number} · ${t.total}: ${money(o.total_xaf)}`,
    o.order_status === 'ready_for_pickup' ? `${t.pickTitle}: ${PICKUP} (${t.pickHours})` : '',
    o.order_status === 'out_for_delivery' && !pickup ? `${t.shipTitle}: ${[o.address_line, o.neighbourhood, o.city, o.country].filter(Boolean).join(', ')}` : '',
    showPay ? t.payPending(code, pay.n).replace(/<[^>]+>/g, '') : '',
    '',
    ...items.map((i) => `- ${i.product_name} (${i.shade_name}) × ${i.quantity}: ${money(i.line_total_xaf)}`),
    '',
    `${t.help} ${CONTACT}`,
  ].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');

  return {
    subject: s.subject(o.order_number),
    html: layout({ lang, preheader: `${s.title} · ${o.order_number}`, body }),
    text,
  };
}

/* ---------- seller email ---------- */
function sellerEmail(o, items, prev, buyerResult) {
  const name = `${o.first_name} ${o.last_name}`.trim();
  const pickup = o.fulfilment === 'pickup';
  const pay = PAYTO[o.payment_method] || PAYTO.mtn_momo;
  const wa = 'https://wa.me/' + String(o.phone || '').replace(/[^\d]/g, '').replace(/^(?=6\d{8}$)/, '237');
  const lang = o.language === 'fr' ? 'French' : 'English';
  const notified = {
    sent: `Yes, emailed in ${lang} to ${esc(o.email)}`,
    failed: '<span style="color:#b00">Email to the customer failed, please let them know by phone</span>',
    none: '<span style="color:#b00">No email on file, please let them know by phone or WhatsApp</span>',
    skipped: 'No (no customer email for this status)',
  }[buyerResult];
  const info = (k, v) =>
    `<tr><td valign="top" style="padding:7px 12px 7px 0;font:300 13px ${SANS};color:${C.muted};white-space:nowrap">${k}</td><td style="padding:7px 0;font:400 14px/1.5 ${SANS};color:${C.plum}">${v}</td></tr>`;
  const pill = (s, on) =>
    `<span style="display:inline-block;padding:5px 12px;border-radius:999px;font:500 12px ${SANS};${on ? `background:${C.bord};color:#fff` : `background:${C.ivory};color:${C.muted};border:1px solid ${C.line}`}">${esc(LABEL[s] || s)}</span>`;

  const body = `
<p style="margin:0 0 8px;font:500 12px ${SANS};letter-spacing:.18em;text-transform:uppercase;color:${C.gold}">Status update</p>
<h1 style="margin:0 0 12px;font:500 30px/1.2 ${SERIF};color:${C.plum}">${esc(o.order_number)} is now <span style="color:${C.bord}">${esc(LABEL[o.order_status])}</span></h1>
<p style="margin:0 0 18px">${prev && prev !== o.order_status ? `${pill(prev, false)} <span style="font:400 14px ${SANS};color:${C.muted}">&nbsp;→&nbsp;</span> ` : ''}${pill(o.order_status, true)}</p>
<p style="margin:0 0 22px;font:300 14px ${SANS};color:${C.muted}">Updated ${esc(when(o.updated_at || new Date(), 'en-GB'))} · ${money(o.total_xaf)} · payment <b style="color:${C.bord};font-weight:500">${esc(o.payment_status)}</b></p>

<table role="presentation" cellpadding="0" cellspacing="0" style="margin-bottom:24px"><tr>
<td style="padding-right:8px"><a href="${tel(o.phone)}" style="display:inline-block;background:${C.bord};color:#fff;font:500 13px ${SANS};text-decoration:none;padding:10px 18px;border-radius:999px">Call customer</a></td>
<td><a href="${wa}" style="display:inline-block;border:1px solid ${C.bord};color:${C.bord};font:500 13px ${SANS};text-decoration:none;padding:9px 18px;border-radius:999px">WhatsApp</a></td>
</tr></table>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;background:${C.ivory};border-radius:12px"><tr><td style="padding:14px 18px">
<table role="presentation" cellpadding="0" cellspacing="0">
${info('Customer', esc(name))}
${info('Phone', `<a href="${tel(o.phone)}" style="color:${C.bord}">${esc(o.phone)}</a>`)}
${info('Customer notified', notified)}
${info('Fulfilment', pickup ? `Pickup at ${esc(PICKUP)}` : `Home delivery<br>${addressLines(o)}`)}
${!pickup && o.location_notes ? info('Directions', `<i>${esc(o.location_notes)}</i>`) : ''}
${info('Payment', `${esc(pay.n)} from ${esc(o.payment_phone || '—')} · <b style="font-weight:500">${esc(o.payment_status)}</b>`)}
</table></td></tr></table>

${h2('Items')}
${miniItems(items, T.en, o.total_xaf)}
${o.order_status === 'cancelled' && o.payment_status === 'paid' ? `<p style="margin:22px 0 0;font:400 14px/1.6 ${SANS};color:#b00">This order was marked paid. Remember to refund the customer and set payment status to “refunded”.</p>` : ''}`;

  const text = [
    `${o.order_number} is now ${LABEL[o.order_status]}${prev && prev !== o.order_status ? ` (was ${LABEL[prev] || prev})` : ''}`,
    `Customer: ${name}, ${o.phone}${o.email ? ', ' + o.email : ''}`,
    `Customer notified: ${notified.replace(/<[^>]+>/g, '')}`,
    `Total ${money(o.total_xaf)} · payment ${o.payment_status}`,
    `Fulfilment: ${pickup ? 'Pickup' : ['Home delivery', o.address_line, o.neighbourhood, o.city, o.country].filter(Boolean).join(', ')}`,
    '',
    ...items.map((i) => `- ${i.product_name} (${i.shade_name}) × ${i.quantity}: ${money(i.line_total_xaf)}`),
  ].join('\n');

  return {
    subject: `${ICON[o.order_status] || ''} ${o.order_number} → ${LABEL[o.order_status]} · ${name}`.trim(),
    html: layout({ lang: 'en', preheader: `${name} · ${prev ? `${LABEL[prev] || prev} → ` : ''}${LABEL[o.order_status]}`, body }),
    text,
  };
}

/* ---------- handler ---------- */
export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (!process.env.RESEND_API_KEY || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error('order-status-email: RESEND_API_KEY or SUPABASE_SERVICE_ROLE_KEY is not set');
    return json({ error: 'Email is not configured' }, 503);
  }
  let id;
  try { ({ id } = await req.json()); } catch { /* ignore */ }
  if (!UUID.test(String(id || ''))) return json({ error: 'Invalid order' }, 400);

  const cur = await supa(`orders?id=eq.${id}&select=order_status,status_emailed`);
  if (!cur.ok) { console.error('order-status-email: lookup failed', cur.status, await cur.text()); return json({ error: 'Lookup failed' }, 502); }
  const [before] = await cur.json();
  if (!before) return json({ error: 'Not found' }, 404);
  const status = before.order_status;
  const prev = before.status_emailed;
  if (!STATUSES.includes(status) || status === prev) return json({ ok: true, skipped: true });

  // Claim this status once: only succeeds if the order is still in `status` and it has not been emailed yet.
  const s = encodeURIComponent(status);
  const claim = await supa(
    `orders?id=eq.${id}&order_status=eq.${s}&or=(status_emailed.is.null,status_emailed.neq.${s})&select=*`,
    { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ status_emailed: status }) }
  );
  if (!claim.ok) { console.error('order-status-email: claim failed', claim.status, await claim.text()); return json({ error: 'Lookup failed' }, 502); }
  const [order] = await claim.json();
  if (!order) return json({ ok: true, skipped: true });

  const ir = await supa(`order_items?order_id=eq.${id}&select=*&order=product_name.asc`);
  const items = ir.ok ? await ir.json() : [];
  const stamp = new Date(order.updated_at || Date.now()).getTime();

  // Buyer first, so the seller email can say whether the customer was reached.
  let buyerResult = 'skipped';
  if (T.en.s[status]) {
    if (!order.email) buyerResult = 'none';
    else {
      try {
        const m = buyerEmail(order, items);
        await sendEmail({ to: [order.email], reply_to: CONTACT, ...m }, `order-${id}-status-${status}-${stamp}-buyer`);
        buyerResult = 'sent';
      } catch (e) { console.error('order-status-email buyer:', e.message); buyerResult = 'failed'; }
    }
  }

  let sellerOk = false;
  if (SELLER.length) {
    try {
      const m = sellerEmail(order, items, prev, buyerResult);
      await sendEmail({ to: SELLER, reply_to: order.email || undefined, ...m }, `order-${id}-status-${status}-${stamp}-seller`);
      sellerOk = true;
    } catch (e) { console.error('order-status-email seller:', e.message); }
  }

  if (!sellerOk && buyerResult !== 'sent') {
    // Nothing went out: release the claim so a retry can send it.
    await supa(`orders?id=eq.${id}&status_emailed=eq.${s}`, { method: 'PATCH', body: JSON.stringify({ status_emailed: prev ?? null }) });
    return json({ error: 'Email failed' }, 502);
  }
  return json({ ok: true, status, buyer: buyerResult, seller: sellerOk });
};
