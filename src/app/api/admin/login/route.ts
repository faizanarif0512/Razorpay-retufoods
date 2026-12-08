import { NextRequest, NextResponse } from 'next/server';
import { isLoginBlocked, recordLoginFailure, clearLoginFailures, TOO_MANY_ATTEMPTS } from '@/lib/auth/rateLimit';
import { checkAdminPassword, updateAdminTotp, createAdminToken, SESSION_COOKIE_NAME } from '@/lib/auth/admin';
import { newTotpSecret, verifyTotp, otpauthUrl } from '@/lib/auth/totp';
import { createAdminSession, auditEvent } from '@/lib/auth/adminAccess';
import { generateRecoveryCodes, useRecoveryCode, isRecoveryCodeFormat, remainingRecoveryCodes } from '@/lib/auth/recovery';

// Admin sign-in: password, then a 6-digit code from an authenticator app (two-step verification).
// First sign-in after this was turned on: the response carries a new secret to add to the app,
// and the first valid code switches two-step verification on for that admin.
export async function POST(req: NextRequest) {
  try {
    const { email, password, code } = await req.json();
    if (!email || !password) {
      return NextResponse.json({ success: false, error: 'Email and password required' }, { status: 400 });
    }
    if (isLoginBlocked(req, 'admin', email)) {
      return NextResponse.json({ success: false, error: TOO_MANY_ATTEMPTS }, { status: 429 });
    }

    const admin = await checkAdminPassword(email, password);
    if (!admin) {
      recordLoginFailure(req, 'admin', email);
      return NextResponse.json({ success: false, error: 'Invalid admin credentials' }, { status: 401 });
    }

    let recoveryCodes: string[] | null = null;
    let usedRecoveryCode = false;

    // Set-up: no app linked yet
    if (!admin.totp_enabled) {
      let secret = admin.totp_secret as string | null;
      if (!secret) {
        secret = newTotpSecret();
        await updateAdminTotp(admin.id, { totp_secret: secret });
      }
      if (!code) {
        return NextResponse.json({ success: false, mfaSetup: true, secret, otpauthUrl: otpauthUrl(secret, admin.email) });
      }
      const step = verifyTotp(secret, code);
      if (step === null) {
        recordLoginFailure(req, 'admin', email);
        return NextResponse.json({ success: false, mfaSetup: true, secret, otpauthUrl: otpauthUrl(secret, admin.email), error: 'That code didn’t match. Check the app and try the newest code.' }, { status: 401 });
      }
      await updateAdminTotp(admin.id, { totp_enabled: true, totp_last_step: step });
      // Two-step is now on: create the backup codes and show them once, right after this sign-in
      recoveryCodes = await generateRecoveryCodes(admin.id);
    } else {
      if (!code) return NextResponse.json({ success: false, mfaRequired: true });
      if (isRecoveryCodeFormat(code)) {
        // Lost phone: a one-time recovery code signs in instead (each works once)
        if (!(await useRecoveryCode(admin.id, code))) {
          recordLoginFailure(req, 'admin', email);
          return NextResponse.json({ success: false, mfaRequired: true, error: 'That recovery code isn’t valid or was already used.' }, { status: 401 });
        }
        usedRecoveryCode = true;
      } else {
        const step = verifyTotp(admin.totp_secret, code);
        // Each code works once (blocks replay within its 30-second window)
        if (step === null || (admin.totp_last_step && step <= Number(admin.totp_last_step))) {
          recordLoginFailure(req, 'admin', email);
          return NextResponse.json({ success: false, mfaRequired: true, error: 'That code didn’t match. Try the newest code from your authenticator app.' }, { status: 401 });
        }
        await updateAdminTotp(admin.id, { totp_last_step: step });
      }
    }

    clearLoginFailures(req, 'admin', email);
    await updateAdminTotp(admin.id, { last_login_at: new Date().toISOString() });
    const sid = await createAdminSession(admin.id, req);
    auditEvent(admin.id, admin.role, usedRecoveryCode ? 'login (recovery code)' : 'login', req).catch(() => {});
    const token = createAdminToken({ adminId: admin.id, email: admin.email, role: admin.role, name: admin.name, sid });
    const remaining = usedRecoveryCode ? (await remainingRecoveryCodes([admin.id]))[admin.id] || 0 : undefined;
    const response = NextResponse.json({
      success: true,
      admin: { name: admin.name, email: admin.email, role: admin.role },
      ...(recoveryCodes ? { recoveryCodes } : {}),
      ...(usedRecoveryCode ? { recoveryCodesLeft: remaining } : {}),
    });
    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/',
      maxAge: 12 * 60 * 60,
    });
    return response;
  } catch {
    return NextResponse.json({ success: false, error: 'Login failed' }, { status: 500 });
  }
}
