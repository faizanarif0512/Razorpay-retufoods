import { NextRequest, NextResponse } from 'next/server';
import { setMarketingConsent, verifyUnsubscribe } from '@/lib/db/marketing';

// One-click unsubscribe from marketing emails (signed link; GET from the email, POST from mail apps)
async function handle(req: NextRequest) {
  const q = new URL(req.url).searchParams;
  const id = q.get('c') || '';
  const ok = id && verifyUnsubscribe(id, q.get('t') || '');
  if (ok) await setMarketingConsent(id, false, 'unsubscribe_link').catch(() => {});
  return ok;
}

const page = (title: string, msg: string) =>
  new NextResponse(
    `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head><body style="font-family:Arial,sans-serif;background:#F7F5F0;color:#171717;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0"><div style="background:#fff;padding:32px;border-radius:16px;max-width:420px;text-align:center"><h2 style="margin-top:0">${title}</h2><p>${msg}</p><p><a href="/store" style="color:#EE1745">Back to the shop</a></p></div></body></html>`,
    { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
  );

export async function GET(req: NextRequest) {
  return (await handle(req))
    ? page('You’re unsubscribed', 'You won’t get marketing emails from Retü any more. Order and delivery emails still arrive as normal.')
    : page('Link not valid', 'This unsubscribe link is incomplete. You can turn off marketing emails from your account page.');
}

export async function POST(req: NextRequest) {
  return NextResponse.json({ success: await handle(req) });
}
