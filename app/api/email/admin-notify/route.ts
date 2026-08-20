import { NextRequest, NextResponse } from 'next/server';
import { Resend } from 'resend';
import { escapeHtml } from '@/lib/escapeHtml';
import { getAuthUser } from '@/lib/serverAuth';

let _resend: Resend | null = null;
function getResend() {
  if (!_resend) _resend = new Resend(process.env.RESEND_API_KEY);
  return _resend;
}

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'dodat7227@gmail.com';
const INTERNAL_API_SECRET = process.env.INTERNAL_API_SECRET || '';

export async function POST(req: NextRequest) {
  try {
    // Auth: accept either internal API secret (server-to-server) or Supabase session
    const apiSecret = req.headers.get('x-api-secret');
    const hasValidSecret = INTERNAL_API_SECRET && apiSecret === INTERNAL_API_SECRET;
    const user = !hasValidSecret ? await getAuthUser(req) : null;

    if (!hasValidSecret && !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const type = body.type;
    const email = body.email ? escapeHtml(body.email) : '';
    const tournamentName = body.tournamentName ? escapeHtml(body.tournamentName) : '';
    const tournamentId = body.tournamentId;
    const categories: string[] = body.categories || [];

    if (!type || !body.email) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://giaidau.io.vn';
    const now = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

    let subject: string;
    let bodyContent: string;

    if (type === 'new_user') {
      subject = `👤 Tài khoản mới: ${body.email}`;
      bodyContent = `
        <div style="background-color: #334155; border-radius: 12px; padding: 20px; margin-bottom: 24px;">
          <p style="color: #94a3b8; font-size: 12px; text-transform: uppercase; letter-spacing: 1px; margin: 0 0 8px 0;">📧 Email</p>
          <p style="color: #ffffff; font-size: 16px; margin: 0; font-weight: 600;">${email}</p>
        </div>
        <div style="background-color: #334155; border-radius: 12px; padding: 20px;">
          <p style="color: #94a3b8; font-size: 12px; text-transform: uppercase; letter-spacing: 1px; margin: 0 0 8px 0;">🕐 Thời gian đăng ký</p>
          <p style="color: #ffffff; font-size: 14px; margin: 0;">${now}</p>
        </div>
      `;
    } else if (type === 'new_tournament') {
      const tournamentUrl = `${siteUrl}/tournament/${tournamentId}`;
      const categoryList = categories?.length
        ? categories.map((c: string) => `<li style="color: #e2e8f0; font-size: 14px; padding: 4px 0;">${escapeHtml(c)}</li>`).join('')
        : '';

      subject = `🏆 Giải đấu mới: ${body.tournamentName || ''}`;
      bodyContent = `
        <div style="background-color: #334155; border-radius: 12px; padding: 20px; margin-bottom: 16px;">
          <p style="color: #94a3b8; font-size: 12px; text-transform: uppercase; letter-spacing: 1px; margin: 0 0 8px 0;">🏆 Tên giải đấu</p>
          <p style="color: #ffffff; font-size: 18px; margin: 0; font-weight: 700;">${tournamentName}</p>
        </div>
        <div style="background-color: #334155; border-radius: 12px; padding: 20px; margin-bottom: 16px;">
          <p style="color: #94a3b8; font-size: 12px; text-transform: uppercase; letter-spacing: 1px; margin: 0 0 8px 0;">👤 Người tạo</p>
          <p style="color: #ffffff; font-size: 14px; margin: 0;">${email}</p>
        </div>
        ${categoryList ? `
        <div style="background-color: #334155; border-radius: 12px; padding: 20px; margin-bottom: 16px;">
          <p style="color: #94a3b8; font-size: 12px; text-transform: uppercase; letter-spacing: 1px; margin: 0 0 8px 0;">📋 Hạng mục</p>
          <ul style="margin: 0; padding-left: 20px;">${categoryList}</ul>
        </div>
        ` : ''}
        <div style="background-color: #334155; border-radius: 12px; padding: 20px; margin-bottom: 16px;">
          <p style="color: #94a3b8; font-size: 12px; text-transform: uppercase; letter-spacing: 1px; margin: 0 0 8px 0;">🕐 Thời gian tạo</p>
          <p style="color: #ffffff; font-size: 14px; margin: 0;">${now}</p>
        </div>
        <div style="text-align: center; margin-top: 24px;">
          <a href="${tournamentUrl}" style="display: inline-block; background: linear-gradient(135deg, #7c3aed, #6d28d9); color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 12px; font-size: 14px; font-weight: 600;">📊 Xem giải đấu</a>
        </div>
      `;
    } else {
      return NextResponse.json({ error: 'Invalid type' }, { status: 400 });
    }

    const icon = type === 'new_user' ? '👤' : '🏆';
    const title = type === 'new_user' ? 'Tài khoản mới đăng ký' : 'Giải đấu mới được tạo';

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; background-color: #0f172a; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: #0f172a; padding: 32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width: 600px; width: 100%;">
          <tr>
            <td style="background: linear-gradient(135deg, #059669 0%, #047857 50%, #064e3b 100%); border-radius: 16px 16px 0 0; padding: 40px 32px; text-align: center;">
              <div style="font-size: 48px; margin-bottom: 16px;">${icon}</div>
              <h1 style="color: #ffffff; font-size: 22px; margin: 0 0 8px 0; font-weight: 700;">${title}</h1>
              <p style="color: #a7f3d0; font-size: 14px; margin: 0;">Thông báo từ giaidau.io.vn</p>
            </td>
          </tr>
          <tr>
            <td style="background-color: #1e293b; padding: 32px;">
              ${bodyContent}
            </td>
          </tr>
          <tr>
            <td style="background-color: #0f172a; border-top: 1px solid #1e293b; padding: 24px 32px; text-align: center; border-radius: 0 0 16px 16px;">
              <p style="color: #475569; font-size: 12px; margin: 0;">
                Admin Notification — <a href="${siteUrl}" style="color: #059669; text-decoration: none;">giaidau.io.vn</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

    const { error } = await getResend().emails.send({
      from: 'Giải Đấu <team@giaidau.io.vn>',
      to: ADMIN_EMAIL,
      subject,
      html,
    });

    if (error) {
      console.error('Admin notify error:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Admin notify error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
