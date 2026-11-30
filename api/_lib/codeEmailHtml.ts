/**
 * The sign-in code email (design 2a, "Tint box"): same indigo header, logo and
 * footer as the welcome email (api/_lib/welcomeEmailHtml.ts). Tables and inline styles only, so Gmail,
 * Outlook and Apple Mail show it the same. The code is one unbroken word, so a
 * double tap or click selects all six digits.
 */
export function codeEmailHtml(code: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light only"><title>Your WriteReady sign-in code</title></head>
<body style="margin:0;padding:0;background:#e9e9f4;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#e9e9f4;font-size:1px;line-height:1px;">Your code is ${code}. It works for 10 minutes.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#e9e9f4;"><tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;font-family:Inter,'Helvetica Neue',Arial,sans-serif;">
  <tr><td bgcolor="#1b1255" style="background:#1b1255;padding:34px 36px 0 36px;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
      <td style="padding-right:12px;"><img src="https://writeready.uz/logo.png" width="44" height="44" alt="" style="display:block;border:0;border-radius:11px;"></td>
      <td style="font-size:23px;font-weight:800;color:#ffffff;letter-spacing:-0.3px;">WriteReady <span style="color:#a89bff;">IELTS</span></td>
    </tr></table>
    <h1 style="margin:28px 0 10px 0;font-size:38px;line-height:44px;font-weight:800;color:#ffffff;letter-spacing:-1px;">Your sign-in code</h1>
    <p style="margin:0;padding-bottom:34px;font-size:17px;line-height:26px;color:#d9d4ff;">Enter this code on writeready.uz to sign in.</p>
  </td></tr>
  <tr><td bgcolor="#1b1255" style="background:#1b1255;height:24px;line-height:24px;font-size:0;"><div style="height:24px;background:#ffffff;border-radius:24px 24px 0 0;">&nbsp;</div></td></tr>
  <tr><td bgcolor="#ffffff" style="background:#ffffff;padding:4px 36px 30px 36px;text-align:center;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="#eeedfb" style="background:#eeedfb;border-radius:22px;padding:30px 12px;">
      <span style="font-family:'Courier New',monospace;font-size:46px;line-height:52px;font-weight:700;letter-spacing:10px;padding-left:10px;color:#17104a;">${code}</span>
    </td></tr></table>
    <p style="margin:22px 0 0 0;"><span style="display:inline-block;background:#d2f251;color:#17104a;font-size:15px;font-weight:800;padding:9px 20px;border-radius:999px;">Works for 10 minutes</span></p>
    <p style="margin:24px 0 0 0;font-size:16px;line-height:25px;color:#4a4670;">If you did not ask for this code, you can ignore this email. Nobody can sign in without it.</p>
    <p style="margin:18px 0 0 0;font-size:14px;line-height:22px;color:#7b7898;">WriteReady kirish kodingiz: <b>${code}</b>. Kod 10 daqiqa amal qiladi.</p>
  </td></tr>
  <tr><td align="center" bgcolor="#1b1255" style="background:#1b1255;padding:26px 36px;font-size:13px;line-height:21px;color:#b9b3e6;">
    <a href="https://writeready.uz" style="color:#ffffff;font-weight:700;text-decoration:none;">writeready.uz</a>
    <span style="color:#7d74c2;">&nbsp;&middot;&nbsp;</span>
    <a href="https://t.me/writeready_ielts" style="color:#c8f31d;text-decoration:none;">Telegram</a>
  </td></tr>
</table>
</td></tr></table>
</body></html>`;
}
