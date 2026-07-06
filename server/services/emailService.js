const nodemailer = require('nodemailer');

function getBooleanEnv(name, fallback = false) {
  const value = process.env[name];
  if (value === undefined) return fallback;
  return ['true', '1', 'yes'].includes(value.toLowerCase());
}

function getSmtpConfig() {
  const port = Number(process.env.SMTP_PORT || 587);
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const secure = getBooleanEnv('SMTP_SECURE', port === 465);

  if (!host || !user || !pass) {
    return null;
  }

  return {
    host,
    port: Number.isFinite(port) ? port : 587,
    secure,
    auth: { user, pass }
  };
}

function redactConfig(config) {
  if (!config || !config.auth) return config;
  return {
    ...config,
    auth: {
      ...config.auth,
      pass: config.auth.pass ? '[REDACTED]' : ''
    }
  };
}

function createTransporter() {
  const config = getSmtpConfig();
  return config ? nodemailer.createTransport(config) : null;
}

function getSenderAddress() {
  return process.env.EMAIL_FROM || process.env.SMTP_FROM || process.env.SMTP_USER;
}

function isEtherealHost() {
  return (process.env.SMTP_HOST || '').toLowerCase().includes('ethereal.email');
}

async function sendNoticeEmail({ recipients, title, message }) {
  const transporter = createTransporter();
  const from = getSenderAddress();

  if (process.env.NODE_ENV !== 'production') {
    const config = getSmtpConfig();
    if (config) {
      console.debug('SMTP config loaded:', redactConfig(config));
    }
  }

  if (!transporter || !from) {
    return {
      attempted: false,
      sent: false,
      skipped: true,
      message: 'SMTP is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and EMAIL_FROM.'
    };
  }

  if (!recipients.length) {
    return {
      attempted: false,
      sent: false,
      skipped: true,
      message: 'No predefined email recipients to notify.'
    };
  }

  const info = await transporter.sendMail({
    from,
    to: from,
    bcc: recipients,
    subject: `New Notice: ${title}`,
    text: [
      'A new notice has been posted regarding the Bus System:',
      '',
      title,
      message,
      '',
      'Thank you,',
      'Bus Tracker Team'
    ].join('\n')
  });

  return {
    attempted: true,
    sent: true,
    skipped: false,
    accepted: info.accepted || [],
    rejected: info.rejected || [],
    previewUrl: nodemailer.getTestMessageUrl(info) || null,
    message: isEtherealHost()
      ? 'Email sent to Ethereal test inbox. Use the preview URL to view it.'
      : 'Email sent successfully.'
  };
}

module.exports = {
  sendNoticeEmail
};
