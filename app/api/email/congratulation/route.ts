import { NextRequest, NextResponse } from 'next/server';
import { Resend } from 'resend';
import { escapeHtml } from '@/lib/escapeHtml';
import { getAuthUser } from '@/lib/serverAuth';
import { createClient } from '@supabase/supabase-js';

// Lazy init — avoid crash during build when env var is not available
let _resend: Resend | null = null;
function getResend() {
  if (!_resend) _resend = new Resend(process.env.RESEND_API_KEY);
  return _resend;
}

export async function POST(req: NextRequest) {
  try {
    // Auth check: must be logged in
    const user = await getAuthUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const email = body.email;
    const tournamentName = body.tournamentName ? escapeHtml(body.tournamentName) : '';
    const champion = body.champion ? escapeHtml(body.champion) : '';
    const tournamentId = body.tournamentId;

    if (!email || !tournamentName || !tournamentId) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Ownership check: must be tournament owner
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );
    const { data: tournament } = await supabase
      .from('tournaments')
      .select('user_id')
      .eq('id', tournamentId)
      .single();

    if (!tournament || tournament.user_id !== user.id) {
      return NextResponse.json({ error: 'Forbidden: not tournament owner' }, { status: 403 });
    }

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://giaidau.io.vn';
    const tournamentUrl = `${siteUrl}/tournament/${tournamentId}`;
    const qrUrl = `${siteUrl}/donate-qr.jpg`;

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
          
          <!-- Header -->
          <tr>
            <td style="background: linear-gradient(135deg, #7c3aed 0%, #6d28d9 50%, #4c1d95 100%); border-radius: 16px 16px 0 0; padding: 40px 32px; text-align: center;">
              <div style="font-size: 48px; margin-bottom: 16px;">🏆</div>
              <h1 style="color: #ffffff; font-size: 24px; margin: 0 0 8px 0; font-weight: 700;">Chúc mừng!</h1>
              <p style="color: #c4b5fd; font-size: 16px; margin: 0;">Giải đấu của bạn đã hoàn thành</p>
            </td>
          </tr>
          
          <!-- Body -->
          <tr>
            <td style="background-color: #1e293b; padding: 32px;">
              
              <!-- Tournament name -->
              <div style="background-color: #334155; border-radius: 12px; padding: 20px; margin-bottom: 24px; text-align: center;">
                <p style="color: #94a3b8; font-size: 12px; text-transform: uppercase; letter-spacing: 1px; margin: 0 0 8px 0;">Giải đấu</p>
                <h2 style="color: #ffffff; font-size: 20px; margin: 0; font-weight: 700;">${tournamentName}</h2>
              </div>
              
              ${champion && champion !== '✅ Hoàn thành' ? `
              <!-- Champion -->
              <div style="background: linear-gradient(135deg, #78350f 0%, #451a03 100%); border: 1px solid #d97706; border-radius: 12px; padding: 20px; margin-bottom: 24px; text-align: center;">
                <p style="color: #fbbf24; font-size: 12px; text-transform: uppercase; letter-spacing: 1px; margin: 0 0 8px 0;">🏅 Nhà vô địch</p>
                <h3 style="color: #fbbf24; font-size: 18px; margin: 0; font-weight: 700;">${champion}</h3>
              </div>
              ` : ''}
              
              <!-- CTA Button -->
              <div style="text-align: center; margin-bottom: 32px;">
                <a href="${tournamentUrl}" style="display: inline-block; background: linear-gradient(135deg, #7c3aed, #6d28d9); color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 12px; font-size: 14px; font-weight: 600;">📊 Xem kết quả chi tiết</a>
              </div>
              
              <!-- Thank You Section -->
              <div style="text-align: center; margin-bottom: 24px;">
                <p style="color: #e2e8f0; font-size: 15px; margin: 0 0 12px 0; font-weight: 600;">
                  🎉 Chúc mừng giải đấu đã diễn ra thành công!
                </p>
                <p style="color: #94a3b8; font-size: 14px; margin: 0 0 12px 0; line-height: 1.6;">
                  Cảm ơn bạn đã tin tưởng và sử dụng dịch vụ của chúng tôi.
                </p>
              </div>

              <!-- Divider -->
              <hr style="border: none; border-top: 1px solid #334155; margin: 24px 0;" />
              
              <!-- Donate Section -->
              <div style="text-align: center;">
                <p style="color: #94a3b8; font-size: 14px; margin: 0 0 16px 0; line-height: 1.6;">
                  Nếu dịch vụ của chúng tôi góp một phần nhỏ vào thành công của giải đấu thì bạn có thể ủng hộ để chúng tôi tiếp tục phát triển nhé! ☕
                </p>
                
                <!-- QR Code -->
                <div style="margin-bottom: 20px; max-width: 340px; margin-left: auto; margin-right: auto;">
                  <img src="${qrUrl}" alt="QR Code TPBank" style="width: 100%; border-radius: 12px; border: 2px solid #334155;" />
                </div>
                
                <!-- Bank info -->
                <div style="background-color: #334155; border-radius: 12px; padding: 20px; margin-bottom: 16px; max-width: 340px; margin-left: auto; margin-right: auto;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                    <tr>
                      <td style="padding: 6px 0; text-align: left; color: #94a3b8; font-size: 13px; white-space: nowrap;">🏦 Ngân hàng:</td>
                      <td style="padding: 6px 0; text-align: right; color: #ffffff; font-size: 14px; font-weight: 600;">TPBank</td>
                    </tr>
                    <tr>
                      <td style="padding: 6px 0; text-align: left; color: #94a3b8; font-size: 13px; white-space: nowrap;">💳 Số tài khoản:</td>
                      <td style="padding: 6px 0; text-align: right; color: #ffffff; font-size: 14px; font-weight: 600;">00002939457</td>
                    </tr>
                    <tr>
                      <td style="padding: 6px 0; text-align: left; color: #94a3b8; font-size: 13px; white-space: nowrap;">👤 Tên tài khoản:</td>
                      <td style="padding: 6px 0; text-align: right; color: #ffffff; font-size: 14px; font-weight: 600;">DO VAN DAT</td>
                    </tr>
                  </table>
                </div>
              </div>
            </td>
          </tr>
          
          <!-- Footer -->
          <tr>
            <td style="background-color: #0f172a; border-top: 1px solid #1e293b; padding: 24px 32px; text-align: center; border-radius: 0 0 16px 16px;">
              <p style="color: #475569; font-size: 12px; margin: 0;">
                Cảm ơn bạn đã sử dụng <strong style="color: #7c3aed;">Giải Đấu</strong> 🎉
              </p>
              <p style="color: #334155; font-size: 11px; margin: 8px 0 0 0;">
                <a href="${siteUrl}" style="color: #6d28d9; text-decoration: none;">giaidau.io.vn</a>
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
      to: email,
      subject: `🏆 Chúc mừng! Giải "${body.tournamentName || ''}" đã hoàn thành!`,
      html,
    });

    if (error) {
      console.error('Resend error:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Email send error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
