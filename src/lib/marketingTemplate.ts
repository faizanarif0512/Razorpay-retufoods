// Marketing email template (pure: safe to use in the browser for previews)

export interface CampaignContent {
  subject: string;
  preheader: string;
  heading: string;
  body: string;
  cta_label: string;
  cta_url: string;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Body is plain text: blank lines make paragraphs, **bold** works. {{name}} becomes the first name. */
export function renderCampaign(c: Partial<CampaignContent>, opts: { name?: string; unsubscribe: string }) {
  const first = (opts.name || '').trim().split(/\s+/)[0] || 'there';
  const fill = (s: string) => s.replace(/\{\{\s*name\s*\}\}/gi, first);
  const paras = fill(c.body || '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p style="margin:0 0 14px;">${esc(p).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br/>')}</p>`)
    .join('');
  const cta =
    c.cta_label && c.cta_url
      ? `<div style="text-align:center;margin:28px 0;"><a href="${esc(c.cta_url)}" style="background:#EE1745;color:#fff;padding:12px 26px;text-decoration:none;border-radius:8px;font-weight:bold;display:inline-block;">${esc(fill(c.cta_label))}</a></div>`
      : '';
  const html = `<!DOCTYPE html><html><body style="margin:0;background:#F7F5F0;">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(fill(c.preheader || ''))}</span>
<div style="font-family:Arial,sans-serif;line-height:1.6;color:#171717;max-width:600px;margin:0 auto;padding:24px;background:#ffffff;">
  <div style="border-bottom:2px solid #171717;padding-bottom:12px;margin-bottom:22px;"><h2 style="margin:0;">Retü Foods: mi-biotics™</h2></div>
  ${c.heading ? `<h1 style="font-size:22px;margin:0 0 16px;">${esc(fill(c.heading))}</h1>` : ''}
  ${paras}
  ${cta}
  <p style="font-size:12px;color:#777;margin-top:32px;border-top:1px solid #EAEAEA;padding-top:14px;">
    You're receiving this because you agreed to hear from Retü about offers and news.
    <a href="${esc(opts.unsubscribe)}" style="color:#777;">Unsubscribe</a>.<br/>DancingEarth Food Private Limited, Bengaluru.
  </p>
</div></body></html>`;
  const text = [fill(c.heading || ''), fill(c.body || ''), c.cta_label && c.cta_url ? `${fill(c.cta_label)}: ${c.cta_url}` : '', `Unsubscribe: ${opts.unsubscribe}`]
    .filter(Boolean)
    .join('\n\n');
  return { subject: fill(c.subject || ''), html, text };
}

