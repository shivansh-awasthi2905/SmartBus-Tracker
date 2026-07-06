const Subscriber = require('../models/Subscriber');

function getPredefinedEmailsFromEnv() {
  const emails = (process.env.PREDEFINED_NOTICE_EMAILS || '')
    .split(',')
    .map(email => email.trim().toLowerCase())
    .filter(Boolean);

  return [...new Set(emails)];
}

async function syncPredefinedRecipients() {
  const emails = getPredefinedEmailsFromEnv();
  if (!emails.length) return;

  await Subscriber.bulkWrite(
    emails.map(email => ({
      updateOne: {
        filter: { email },
        update: { $setOnInsert: { email } },
        upsert: true
      }
    }))
  );
}

async function getPredefinedRecipients() {
  await syncPredefinedRecipients();
  const recipients = await Subscriber.find().select('email');
  return recipients.map(recipient => recipient.email);
}

module.exports = {
  getPredefinedEmailsFromEnv,
  syncPredefinedRecipients,
  getPredefinedRecipients
};
