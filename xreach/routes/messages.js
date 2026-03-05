const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/database');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

// GET /api/messages/conversations — list all conversations
router.get('/conversations', authMiddleware, (req, res) => {
  const db = getDb();
  const conversations = db.prepare(`
    SELECT
      CASE WHEN m.sender_id = ? THEN m.receiver_id ELSE m.sender_id END as other_id,
      u.name as other_name, u.role as other_role,
      MAX(m.created_at) as last_message_at,
      SUM(CASE WHEN m.receiver_id = ? AND m.read = 0 THEN 1 ELSE 0 END) as unread_count,
      (SELECT content FROM messages WHERE
        (sender_id = ? AND receiver_id = other_id) OR
        (sender_id = other_id AND receiver_id = ?)
        ORDER BY created_at DESC LIMIT 1) as last_message
    FROM messages m
    JOIN users u ON u.id = CASE WHEN m.sender_id = ? THEN m.receiver_id ELSE m.sender_id END
    WHERE m.sender_id = ? OR m.receiver_id = ?
    GROUP BY other_id
    ORDER BY last_message_at DESC
  `).all(req.user.id, req.user.id, req.user.id, req.user.id, req.user.id, req.user.id, req.user.id);

  res.json({ conversations });
});

// GET /api/messages/:userId — get messages with a specific user
router.get('/:userId', authMiddleware, (req, res) => {
  const db = getDb();
  const { page = 1, limit = 50 } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);

  // Mark messages as read
  db.prepare('UPDATE messages SET read = 1 WHERE sender_id = ? AND receiver_id = ?').run(req.params.userId, req.user.id);

  const messages = db.prepare(`
    SELECT m.*, u.name as sender_name
    FROM messages m
    JOIN users u ON u.id = m.sender_id
    WHERE (m.sender_id = ? AND m.receiver_id = ?)
       OR (m.sender_id = ? AND m.receiver_id = ?)
    ORDER BY m.created_at ASC
    LIMIT ? OFFSET ?
  `).all(req.user.id, req.params.userId, req.params.userId, req.user.id, parseInt(limit), offset);

  const other = db.prepare('SELECT id, name, role FROM users WHERE id = ?').get(req.params.userId);
  res.json({ messages, other });
});

// POST /api/messages — send a message
router.post('/', authMiddleware, (req, res) => {
  const db = getDb();
  const { receiver_id, content, deal_id } = req.body;
  if (!receiver_id || !content) return res.status(400).json({ error: 'receiver_id and content are required' });

  const receiver = db.prepare('SELECT id FROM users WHERE id = ?').get(receiver_id);
  if (!receiver) return res.status(404).json({ error: 'Recipient not found' });

  const id = uuidv4();
  db.prepare(`INSERT INTO messages (id, sender_id, receiver_id, content, deal_id) VALUES (?, ?, ?, ?, ?)`)
    .run(id, req.user.id, receiver_id, content, deal_id || null);

  const msg = db.prepare('SELECT * FROM messages WHERE id = ?').get(id);
  res.status(201).json({ message: 'Message sent', data: msg });
});

// GET /api/messages/unread/count — unread message count
router.get('/unread/count', authMiddleware, (req, res) => {
  const db = getDb();
  const result = db.prepare('SELECT COUNT(*) as count FROM messages WHERE receiver_id = ? AND read = 0').get(req.user.id);
  res.json({ unread: result.count });
});

module.exports = router;
