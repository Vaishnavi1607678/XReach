const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/database');
const { authMiddleware, requireRole } = require('../middleware/auth');

const router = express.Router();

// POST /api/applications — creator applies to campaign
router.post('/', authMiddleware, requireRole('creator'), (req, res) => {
  const db = getDb();
  const { campaign_id, message } = req.body;
  if (!campaign_id) return res.status(400).json({ error: 'campaign_id is required' });

  const campaign = db.prepare("SELECT * FROM campaigns WHERE id = ? AND status = 'active'").get(campaign_id);
  if (!campaign) return res.status(404).json({ error: 'Campaign not found or inactive' });

  try {
    const id = uuidv4();
    db.prepare(`INSERT INTO applications (id, campaign_id, creator_id, message) VALUES (?, ?, ?, ?)`)
      .run(id, campaign_id, req.user.id, message || '');
    res.status(201).json({ message: 'Application submitted!', id });
  } catch {
    res.status(409).json({ error: 'You already applied to this campaign' });
  }
});

// GET /api/applications — creator sees their applications
router.get('/', authMiddleware, requireRole('creator'), (req, res) => {
  const db = getDb();
  const applications = db.prepare(`
    SELECT a.*, c.name as campaign_name, c.type, c.budget_per_creator, u.name as brand_name
    FROM applications a
    JOIN campaigns c ON c.id = a.campaign_id
    JOIN users u ON u.id = c.brand_id
    WHERE a.creator_id = ?
    ORDER BY a.created_at DESC
  `).all(req.user.id);
  res.json({ applications });
});

// PUT /api/applications/:id — brand accepts/rejects
router.put('/:id', authMiddleware, requireRole('brand'), (req, res) => {
  const db = getDb();
  const { status } = req.body;
  if (!['accepted', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'status must be accepted or rejected' });
  }

  const application = db.prepare(`
    SELECT a.*, c.brand_id, c.budget_per_creator
    FROM applications a JOIN campaigns c ON c.id = a.campaign_id
    WHERE a.id = ?
  `).get(req.params.id);

  if (!application) return res.status(404).json({ error: 'Application not found' });
  if (application.brand_id !== req.user.id) return res.status(403).json({ error: 'Not authorized' });

  db.prepare('UPDATE applications SET status = ? WHERE id = ?').run(status, req.params.id);

  // If accepted, create a deal
  if (status === 'accepted') {
    const dealId = uuidv4();
    db.prepare(`
      INSERT INTO deals (id, campaign_id, brand_id, creator_id, amount, status)
      VALUES (?, ?, ?, ?, ?, 'in_progress')
    `).run(dealId, application.campaign_id, req.user.id, application.creator_id, application.budget_per_creator);

    return res.json({ message: 'Application accepted — deal created!', deal_id: dealId });
  }

  res.json({ message: `Application ${status}` });
});

// ===== DEALS =====

// GET /api/applications/deals — get deals for current user
router.get('/deals/list', authMiddleware, (req, res) => {
  const db = getDb();
  let deals;
  if (req.user.role === 'brand') {
    deals = db.prepare(`
      SELECT d.*, c.name as campaign_name, u.name as creator_name, cp.handle
      FROM deals d
      JOIN campaigns c ON c.id = d.campaign_id
      JOIN users u ON u.id = d.creator_id
      JOIN creator_profiles cp ON cp.user_id = d.creator_id
      WHERE d.brand_id = ?
      ORDER BY d.created_at DESC
    `).all(req.user.id);
  } else {
    deals = db.prepare(`
      SELECT d.*, c.name as campaign_name, u.name as brand_name
      FROM deals d
      JOIN campaigns c ON c.id = d.campaign_id
      JOIN users u ON u.id = d.brand_id
      WHERE d.creator_id = ?
      ORDER BY d.created_at DESC
    `).all(req.user.id);
  }
  res.json({ deals });
});

// PUT /api/applications/deals/:id/deliver — creator submits content
router.put('/deals/:id/deliver', authMiddleware, requireRole('creator'), (req, res) => {
  const db = getDb();
  const { content_url } = req.body;
  const deal = db.prepare('SELECT * FROM deals WHERE id = ? AND creator_id = ?').get(req.params.id, req.user.id);
  if (!deal) return res.status(404).json({ error: 'Deal not found' });
  db.prepare("UPDATE deals SET status = 'delivered', content_url = ? WHERE id = ?").run(content_url || '', req.params.id);
  res.json({ message: 'Content delivered — awaiting brand approval' });
});

// PUT /api/applications/deals/:id/approve — brand approves and releases payment
router.put('/deals/:id/approve', authMiddleware, requireRole('brand'), (req, res) => {
  const db = getDb();
  const deal = db.prepare('SELECT * FROM deals WHERE id = ? AND brand_id = ?').get(req.params.id, req.user.id);
  if (!deal) return res.status(404).json({ error: 'Deal not found' });
  db.prepare("UPDATE deals SET status = 'completed', completed_at = CURRENT_TIMESTAMP WHERE id = ?").run(req.params.id);
  // Update brand total spent
  db.prepare("UPDATE brand_profiles SET total_spent = total_spent + ? WHERE user_id = ?").run(deal.amount, req.user.id);
  res.json({ message: 'Deal approved — payment released to creator!' });
});

// POST /api/applications/deals/:id/review — leave a review
router.post('/deals/:id/review', authMiddleware, (req, res) => {
  const db = getDb();
  const { rating, comment } = req.body;
  if (!rating || rating < 1 || rating > 5) return res.status(400).json({ error: 'Rating must be 1–5' });

  const deal = db.prepare('SELECT * FROM deals WHERE id = ?').get(req.params.id);
  if (!deal) return res.status(404).json({ error: 'Deal not found' });
  if (deal.status !== 'completed') return res.status(400).json({ error: 'Can only review completed deals' });

  const isParty = deal.brand_id === req.user.id || deal.creator_id === req.user.id;
  if (!isParty) return res.status(403).json({ error: 'Not authorized' });

  const revieweeId = req.user.id === deal.brand_id ? deal.creator_id : deal.brand_id;

  try {
    db.prepare(`INSERT INTO reviews (id, deal_id, reviewer_id, reviewee_id, rating, comment) VALUES (?, ?, ?, ?, ?, ?)`)
      .run(uuidv4(), req.params.id, req.user.id, revieweeId, rating, comment || '');

    // Update creator's average rating
    if (revieweeId === deal.creator_id) {
      const avg = db.prepare('SELECT AVG(rating) as avg, COUNT(*) as cnt FROM reviews WHERE reviewee_id = ?').get(revieweeId);
      db.prepare('UPDATE creator_profiles SET rating = ?, review_count = ? WHERE user_id = ?').run(
        Math.round(avg.avg * 10) / 10, avg.cnt, revieweeId
      );
    }

    res.status(201).json({ message: 'Review submitted' });
  } catch {
    res.status(409).json({ error: 'You already reviewed this deal' });
  }
});

module.exports = router;
