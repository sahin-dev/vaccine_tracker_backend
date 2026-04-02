import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT || '587'),
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

const FROM = process.env.EMAIL_FROM || 'VaccineTracker <noreply@vaccinetracker.com>';
const APP_URL = process.env.APP_URL || 'http://localhost:3000';
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

function baseTemplate(title, content) {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f5f5f5; color: #333; }
    .wrapper { max-width: 600px; margin: 40px auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.08); }
    .header { background: #2563eb; padding: 32px 40px; }
    .header h1 { color: white; font-size: 22px; font-weight: 600; }
    .header p { color: #bfdbfe; font-size: 14px; margin-top: 4px; }
    .body { padding: 40px; }
    .body h2 { font-size: 20px; color: #1e293b; margin-bottom: 16px; }
    .body p { font-size: 15px; color: #475569; line-height: 1.7; margin-bottom: 16px; }
    .vaccine-card { background: #f0f9ff; border: 1px solid #bae6fd; border-radius: 8px; padding: 16px 20px; margin: 16px 0; }
    .vaccine-card h3 { color: #0369a1; font-size: 16px; margin-bottom: 6px; }
    .vaccine-card p { color: #0c4a6e; font-size: 14px; margin: 0; }
    .overdue-card { background: #fff7ed; border: 1px solid #fed7aa; border-radius: 8px; padding: 16px 20px; margin: 16px 0; }
    .overdue-card h3 { color: #c2410c; font-size: 16px; margin-bottom: 6px; }
    .overdue-card p { color: #7c2d12; font-size: 14px; margin: 0; }
    .btn { display: inline-block; padding: 14px 32px; background: #2563eb; color: white; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 15px; margin: 8px 0; }
    .btn-outline { display: inline-block; padding: 12px 28px; border: 2px solid #2563eb; color: #2563eb; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 14px; }
    .divider { border: none; border-top: 1px solid #e2e8f0; margin: 24px 0; }
    .footer { background: #f8fafc; padding: 24px 40px; text-align: center; }
    .footer p { font-size: 12px; color: #94a3b8; line-height: 1.6; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 100px; font-size: 12px; font-weight: 600; }
    .badge-warning { background: #fef3c7; color: #92400e; }
    .badge-success { background: #d1fae5; color: #065f46; }
    .badge-danger { background: #fee2e2; color: #991b1b; }
  </style>
</head>
<body>
<div class="wrapper">
  <div class="header">
    <h1>💉 VaccineTracker</h1>
    <p>Keeping your child's health on track</p>
  </div>
  <div class="body">${content}</div>
  <div class="footer">
    <p>This email was sent by VaccineTracker. If you have questions, reply to this email.<br>
    You can manage your notification preferences in your <a href="${CLIENT_URL}/settings">account settings</a>.</p>
  </div>
</div>
</body>
</html>
  `.trim();
}

export async function sendEmailVerification(email, name, token) {
  const verifyUrl = `${APP_URL}/api/auth/verify-email/${token}`;
  const html = baseTemplate(
    'Verify your email — VaccineTracker',
    `
    <h2>Hello, ${name}! 👋</h2>
    <p>Thank you for joining VaccineTracker. To activate your account and start tracking your child's vaccinations, please verify your email address.</p>
    <p style="text-align:center; margin: 32px 0;">
      <a href="${verifyUrl}" class="btn">Verify Email Address</a>
    </p>
    <p>Or copy this link: <code style="background:#f1f5f9;padding:4px 8px;border-radius:4px;font-size:13px;">${verifyUrl}</code></p>
    <hr class="divider">
    <p style="font-size:13px; color:#94a3b8;">This link will expire in 24 hours. If you didn't create an account, please ignore this email.</p>
    `
  );

  await transporter.sendMail({ from: FROM, to: email, subject: 'Verify your email — VaccineTracker', html });
}

export async function sendWelcomeEmail(email, name) {
  const html = baseTemplate(
    'Welcome to VaccineTracker!',
    `
    <h2>Welcome aboard, ${name}! 🎉</h2>
    <p>Your email has been verified and your account is now active.</p>
    <p>Here's what you can do now:</p>
    <ul style="margin: 16px 0; padding-left: 24px; color: #475569; line-height: 2;">
      <li>Add your children's profiles</li>
      <li>View their complete vaccination schedule</li>
      <li>Get email reminders before each vaccination date</li>
      <li>Track which vaccines have been given</li>
    </ul>
    <p style="text-align:center; margin: 32px 0;">
      <a href="${CLIENT_URL}/dashboard" class="btn">Go to Dashboard</a>
    </p>
    `
  );

  await transporter.sendMail({ from: FROM, to: email, subject: 'Welcome to VaccineTracker! 🎉', html });
}

export async function sendVaccinationReminder(email, parentName, childName, vaccinations, daysUntil) {
  const urgencyLabel = daysUntil === 1 ? 'Tomorrow' : `In ${daysUntil} days`;
  const badgeClass = daysUntil === 1 ? 'badge-danger' : daysUntil <= 3 ? 'badge-warning' : '';

  const vaccineCards = vaccinations
    .map(
      (v) => `
    <div class="vaccine-card">
      <h3>${v.vaccineName} <span class="badge ${badgeClass}">${urgencyLabel}</span></h3>
      <p>Due: ${new Date(v.dueDate).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
      <p style="margin-top:6px;">Protects against: ${v.diseases?.join(', ') || 'N/A'}</p>
    </div>
    `
    )
    .join('');

  const html = baseTemplate(
    `Vaccination reminder for ${childName}`,
    `
    <h2>Vaccination reminder for ${childName} 📅</h2>
    <p>Hi ${parentName}, this is a reminder that <strong>${childName}</strong> has ${vaccinations.length > 1 ? 'vaccinations' : 'a vaccination'} coming up <strong>${urgencyLabel.toLowerCase()}</strong>.</p>
    ${vaccineCards}
    <p style="text-align:center; margin: 32px 0;">
      <a href="${CLIENT_URL}/children/${vaccinations[0]?.childId}" class="btn">View Schedule</a>
    </p>
    <hr class="divider">
    <p style="font-size:13px;">Please visit your nearest health centre or your child's paediatrician to get the vaccination administered on time.</p>
    `
  );

  await transporter.sendMail({
    from: FROM,
    to: email,
    subject: `⏰ ${childName}'s vaccination is due ${urgencyLabel.toLowerCase()} — VaccineTracker`,
    html,
  });
}

export async function sendOverdueAlert(email, parentName, childName, vaccinations) {
  const vaccineCards = vaccinations
    .map(
      (v) => `
    <div class="overdue-card">
      <h3>${v.vaccineName} <span class="badge badge-danger">Overdue</span></h3>
      <p>Was due: ${new Date(v.scheduledDate).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</p>
      <p style="margin-top:6px;">Protects against: ${v.diseases?.join(', ') || 'N/A'}</p>
    </div>
    `
    )
    .join('');

  const html = baseTemplate(
    `Overdue vaccinations for ${childName}`,
    `
    <h2>⚠️ Overdue vaccinations for ${childName}</h2>
    <p>Hi ${parentName}, the following vaccinations for <strong>${childName}</strong> are overdue. Please schedule them as soon as possible.</p>
    ${vaccineCards}
    <p style="text-align:center; margin: 32px 0;">
      <a href="${CLIENT_URL}/children/${vaccinations[0]?.childId}" class="btn" style="background:#dc2626;">Schedule Now</a>
    </p>
    <hr class="divider">
    <p style="font-size:13px;">Late vaccinations are still effective. Please contact your healthcare provider at the earliest opportunity.</p>
    `
  );

  await transporter.sendMail({
    from: FROM,
    to: email,
    subject: `⚠️ Overdue vaccinations for ${childName} — Action required`,
    html,
  });
}

export async function sendPasswordResetEmail(email, name, token) {
  const resetUrl = `${CLIENT_URL}/reset-password?token=${token}`;
  const html = baseTemplate(
    'Reset your password — VaccineTracker',
    `
    <h2>Password Reset Request</h2>
    <p>Hi ${name}, we received a request to reset the password for your VaccineTracker account.</p>
    <p style="text-align:center; margin: 32px 0;">
      <a href="${resetUrl}" class="btn">Reset Password</a>
    </p>
    <p style="font-size:13px; color:#94a3b8;">This link expires in 1 hour. If you didn't request a password reset, please ignore this email.</p>
    `
  );

  await transporter.sendMail({ from: FROM, to: email, subject: 'Reset your password — VaccineTracker', html });
}
