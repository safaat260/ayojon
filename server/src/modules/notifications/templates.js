import { env } from '../../config/env.js';

const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export const formatWhen = (start, end) =>
  `${DAY.format(new Date(`${start.slice(0, 10)}T00:00:00Z`))}, ${start.slice(11, 16)} to ${end.slice(11, 16)}`;

/** lines: text, or [label, value] for a row. */
export function buildEmail({ subject, name, lines, event }) {
  const link = `${env.clientUrl}/my/tickets`;
  const footer = `Questions? Contact ${event.contact_email}.`;
  const text = [`Hi ${name},`, '', ...lines.map((l) => (Array.isArray(l) ? `${l[0]}: ${l[1]}` : l)), '', `Your tickets: ${link}`, footer].join('\n');
  const body = lines
    .map((l) =>
      Array.isArray(l)
        ? `<p style="margin:4px 0"><span style="color:#64748B">${escapeHtml(l[0])}:</span> <b>${escapeHtml(l[1])}</b></p>`
        : `<p style="margin:12px 0">${escapeHtml(l)}</p>`,
    )
    .join('');
  const html = `<div style="background:#F5F7FB;padding:24px;font-family:'Segoe UI','Nirmala UI',Arial,sans-serif;color:#0F172A">
<div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden">
<div style="background:#1E5EFF;color:#fff;padding:16px 24px;font-size:18px;font-weight:700">Ayojon</div>
<div style="padding:20px 24px"><p style="margin:0 0 12px">Hi ${escapeHtml(name)},</p>${body}
<p style="margin:20px 0"><a href="${escapeHtml(link)}" style="background:#1E5EFF;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">View my tickets</a></p>
<p style="margin:0;color:#64748B;font-size:13px">${escapeHtml(footer)}</p></div></div></div>`;
  return { subject: subject.replace(/[\r\n]+/g, ' '), text, html };
}
