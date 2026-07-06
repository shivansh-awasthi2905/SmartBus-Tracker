const express = require('express');
const router = express.Router();
const Notice = require('../models/Notice');
const Subscriber = require('../models/Subscriber');
const authMiddleware = require('../middleware/auth');
const { sendNoticeEmail } = require('../services/emailService');
const { getPredefinedRecipients, syncPredefinedRecipients } = require('../services/recipientService');

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// GET /api/notices
router.get('/', async (req, res) => {
  try {
    const notices = await Notice.find().sort({ createdAt: -1 });
    res.json(notices);
  } catch (err) {
    console.error('Error fetching notices:', err);
    res.status(500).json({ error: 'Failed to fetch notices.' });
  }
});

// POST /api/notices (Admin only)
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { title, message } = req.body;
    if (!title || !message) {
      return res.status(400).json({ error: 'Title and message are required.' });
    }

    const notice = await Notice.create({ title, message });

    const emails = await getPredefinedRecipients();
    let emailStatus;

    try {
      emailStatus = await sendNoticeEmail({ recipients: emails, title, message });
      if (emailStatus.previewUrl) {
        console.log('Email preview URL:', emailStatus.previewUrl);
      }
    } catch (emailError) {
      console.error('Error sending email notification:', emailError);
      emailStatus = {
        attempted: true,
        sent: false,
        skipped: false,
        message: emailError.message || 'Email could not be sent.'
      };
    }

    res.status(201).json({ notice, email: emailStatus });
  } catch (err) {
    console.error('Error creating notice:', err);
    res.status(500).json({ error: 'Failed to create notice.' });
  }
});

// GET /api/notices/recipients (Admin only)
router.get('/recipients', authMiddleware, async (req, res) => {
  try {
    await syncPredefinedRecipients();
    const recipients = await Subscriber.find().sort({ email: 1 });
    res.json(recipients);
  } catch (err) {
    console.error('Error fetching email recipients:', err);
    res.status(500).json({ error: 'Failed to fetch email recipients.' });
  }
});

// POST /api/notices/recipients (Admin only)
router.post('/recipients', authMiddleware, async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'A valid email is required.' });
    }

    const recipient = await Subscriber.create({ email });
    res.status(201).json(recipient);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ error: 'Email is already in the mailing list.' });
    }
    console.error('Error adding email recipient:', err);
    res.status(500).json({ error: 'Failed to add email recipient.' });
  }
});

// DELETE /api/notices/recipients/:id (Admin only)
router.delete('/recipients/:id', authMiddleware, async (req, res) => {
  try {
    const recipient = await Subscriber.findByIdAndDelete(req.params.id);
    if (!recipient) {
      return res.status(404).json({ error: 'Email recipient not found.' });
    }
    res.json({ message: 'Email recipient deleted successfully.' });
  } catch (err) {
    console.error('Error deleting email recipient:', err);
    res.status(500).json({ error: 'Failed to delete email recipient.' });
  }
});

// DELETE /api/notices/:id (Admin only)
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const notice = await Notice.findByIdAndDelete(req.params.id);
    if (!notice) {
      return res.status(404).json({ error: 'Notice not found.' });
    }
    res.json({ message: 'Notice deleted successfully.' });
  } catch (err) {
    console.error('Error deleting notice:', err);
    res.status(500).json({ error: 'Failed to delete notice.' });
  }
});

module.exports = router;
