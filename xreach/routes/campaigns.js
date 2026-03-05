const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/database');
const { authMiddleware, requireRole } = require('../middleware/auth');

const router = express.Router();

// GET /api/campaigns — list campaigns (public or brand's own)
router.get('/', authMiddleware, (req, res) => {
  const db = getDb();
  const { status } = req.query;

  let query, params;
  if (req.user.role === 'brand') {
    // brands see their own campaigns
    query = `SELECT c.*, u.name as brand_name,
      (SELECT COUNT(*) FROM applications a WHERE a.campaign_id = c.id) as application_count
      FROM campaigns c JOIN users u ON u.id = c.brand_id
      WHERE c.brand_id = ?${status ? ' AND c.status = ?' : ''}
      ORDER BY c.created_at DESC`;
    params = status ? [req.user.id, status] : [req.user.id];
  } else {
    // creators see all active campaigns
    query = `SELECT c.*, u.name as brand_name,
      (SELECT COUNT(*) FROM applications a WHERE a.campaign_id = c.id) as application_count,
      (SELECT status FROM applications a WHERE a.campaign_id = c.id AND a.creator_id = ?) as my_status
      FROM campaigns c JOIN users u ON u.id = c.brand_id
      WHERE c.status = 'active'
      ORDER BY c.created_at DESC`;
    params = [req.user.id];
  }

  const campaigns = db.prepare(query).all(...params);
  res.json({ campaigns });
});

// POST /api/campaigns — create campaign
router.post('/', authMiddleware, requireRole('brand'), (req, res) => {
  const db = getDb();
  const { name, type, brief, niches, min_followers, min_engagement, num_creators, budget_per_creator, start_date, end_date } = req.body;

  if (!name || !type || !brief || !budget_per_creator) {
    return res.status(400).json({ error: 'name, type, brief, and budget_per_creator are required' });
  }

  const id = uuidv4();
  const total = (num_creators || 1) * budget_per_creator;
  const nichesStr = Array.isArray(niches) ? niches.join(',') : (niches || '');

  db.prepare(`
    INSERT INTO campaigns (id, brand_id, name, type, brief, niches, min_followers, min_engagement, num_creators, budget_per_creator, total_budget, start_date, end_date, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
  `).run(id, req.user.id, name, type, brief, nichesStr, min_followers || 0, min_engagement || 0, num_creators || 1, budget_per_creator, total, start_date || null, end_date || null);

  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(id);
  res.status(201).json({ message: 'Campaign created successfully', campaign });
});

// GET /api/campaigns/:id — single campaign
router.get('/:id', authMiddleware, (req, res) => {
  const db = getDb();
  const campaign = db.prepare(`
    SELECT c.*, u.name as brand_name,
    (SELECT COUNT(*) FROM applications a WHERE a.campaign_id = c.id) as application_count
    FROM campaigns c JOIN users u ON u.id = c.brand_id
    WHERE c.id = ?
  `).get(req.params.id);

  if (!campaign) return res.status(404).json({ error: 'Campaign not found' });

  let applications = [];
  if (req.user.role === 'brand' && campaign.brand_id === req.user.id) {
    applications = db.prepare(`
      SELECT a.*, u.name as creator_name, cp.handle, cp.followers, cp.engagement, cp.niche, cp.rate_tweet
      FROM applications a
      JOIN users u ON u.id = a.creator_id
      JOIN creator_profiles cp ON cp.user_id = a.creator_id
      WHERE a.campaign_id = ?
      ORDER BY a.created_at DESC
    `).all(req.params.id);
  }

  res.json({ campaign, applications });
});

// PUT /api/campaigns/:id — update campaign
router.put('/:id', authMiddleware, requireRole('brand'), (req, res) => {
  const db = getDb();
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ? AND brand_id = ?').get(req.params.id, req.user.id);
  if (!campaign) return res.status(404).json({ error: 'Campaign not found' });

  const { name, brief, status, end_date } = req.body;
  const updates = [];
  const vals = [];
  if (name) { updates.push('name = ?'); vals.push(name); }
  if (brief) { updates.push('brief = ?'); vals.push(brief); }
  if (status) { updates.push('status = ?'); vals.push(status); }
  if (end_date) { updates.push('end_date = ?'); vals.push(end_date); }

  if (updates.length) {
    vals.push(req.params.id);
    db.prepare(`UPDATE campaigns SET ${updates.join(', ')} WHERE id = ?`).run(...vals);
  }

  res.json({ message: 'Campaign updated', campaign: db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id) });
});

// DELETE /api/campaigns/:id
router.delete('/:id', authMiddleware, requireRole('brand'), (req, res) => {
  const db = getDb();
  const result = db.prepare('DELETE FROM campaigns WHERE id = ? AND brand_id = ?').run(req.params.id, req.user.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Campaign not found' });
  res.json({ message: 'Campaign deleted' });
});

// GET /api/campaigns/:id/stats — campaign performance stats
router.get('/:id/stats', authMiddleware, requireRole('brand'), (req, res) => {
  const db = getDb();
  const campaign = db.prepare('SELECT * FROM campaigns WHERE id = ? AND brand_id = ?').get(req.params.id, req.user.id);
  if (!campaign) return res.status(404).json({ error: 'Campaign not found' });

  const deals = db.prepare('SELECT * FROM deals WHERE campaign_id = ?').all(req.params.id);
  const applications = db.prepare('SELECT COUNT(*) as count FROM applications WHERE campaign_id = ?').get(req.params.id);
  const accepted = db.prepare("SELECT COUNT(*) as count FROM applications WHERE campaign_id = ? AND status = 'accepted'").get(req.params.id);

  res.json({
    campaign,
    stats: {
      total_applications: applications.count,
      accepted_creators: accepted.count,
      active_deals: deals.filter(d => d.status === 'in_progress').length,
      completed_deals: deals.filter(d => d.status === 'completed').length,
      total_spent: deals.filter(d => d.status === 'completed').reduce((s, d) => s + d.amount, 0),
    }
  });
});

module.exports = router;
