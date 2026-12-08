import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/adminAccess';
import { listCampaigns, saveDraft, deleteDraft, sendTest, sendCampaign, audienceStats, renderCampaign } from '@/lib/db/marketing';

export const maxDuration = 300; // sending to the whole list can take a while

const fail = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status });

export async function GET(req: NextRequest) {
  const guard = await requireAdmin(req, 'marketing');
  if (guard instanceof NextResponse) return guard;
  const [campaigns, audience] = await Promise.all([listCampaigns(), audienceStats()]);
  const provider = process.env.EMAIL_PROVIDER === 'resend' ? 'Resend' : process.env.SMTP_HOST ? 'SMTP' : 'Not connected (emails are only logged)';
  return NextResponse.json({ success: true, campaigns, audience, provider });
}

// actions: save | delete | preview | test | send
export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req, 'marketing');
  if (admin instanceof NextResponse) return admin;
  const body = await req.json().catch(() => ({}));
  try {
    switch (body.action) {
      case 'save':
        return NextResponse.json({ success: true, campaign: await saveDraft(body.campaign || {}, admin.email) });
      case 'delete':
        await deleteDraft(String(body.id));
        return NextResponse.json({ success: true });
      case 'preview':
        return NextResponse.json({ success: true, ...renderCampaign(body.campaign || {}, { name: admin.name, unsubscribe: '#' }) });
      case 'test': {
        const to = String(body.to || admin.email).trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return fail('Enter a valid email for the test');
        const r = await sendTest(String(body.id), to);
        return r.success ? NextResponse.json({ success: true }) : fail(r.error || 'Test email failed', 502);
      }
      case 'send':
        if (body.confirm !== 'SEND') return fail('Type SEND to confirm');
        return NextResponse.json({ success: true, campaign: await sendCampaign(String(body.id)) });
      default:
        return fail('Unknown action');
    }
  } catch (err: any) {
    return fail(err.message || 'Something went wrong', 400);
  }
}
