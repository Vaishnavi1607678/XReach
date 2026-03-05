const express = require('express');
const { getDb } = require('../db/database');
const { authMiddleware, requireRole } = require('../middleware/auth');

const router = express.Router();

// GET /api/creators — list creators with filters
router.get('/', (req, res) => {
  const db = getDb();
  const { niche, min_followers, max_followers, min_engagement, min_rate, max_rate, available, search, sort = 'followers', page = 1, limit = 12 } = req.query;

  let where = ['1=1'];
  let params = [];

  if (niche) { where.push('cp.niche = ?'); params.push(niche); }
  if (min_followers) { where.push('cp.followers >= ?'); params.push(parseInt(min_followers)); }
  if (max_followers) { where.push('cp.followers <= ?'); params.push(parseInt(max_followers)); }
  if (min_engagement) { where.push('cp.engagement >= ?'); params.push(parseFloat(min_engagement)); }
  if (min_rate) { where.push('cp.rate_tweet >= ?'); params.push(parseInt(min_rate)); }
  if (max_rate) { where.push('cp.rate_tweet <= ?'); params.push(parseInt(max_rate)); }
  if (available) { where.push('cp.available = 1'); }
  if (search) {
    where.push('(u.name LIKE ? OR cp.handle LIKE ? OR cp.niche LIKE ? OR cp.bio LIKE ?)');
    const s = `%${search}%`;
    params.push(s, s, s, s);
  }

  const sortMap = {
    followers: 'cp.followers DESC',
    engagement: 'cp.engagement DESC',
    rating: 'cp.rating DESC',
    rate_low: 'cp.rate_tweet ASC',
    rate_high: 'cp.rate_tweet DESC',
  };
  const orderBy = sortMap[sort] || 'cp.followers DESC';

  const offset = (parseInt(page) - 1) * parseInt(limit);
  const total = db.prepare(`SELECT COUNT(*) as count FROM creator_profiles cp JOIN users u ON u.id = cp.user_id WHERE ${where.join(' AND ')}`).get(...params);

  const creators = db.prepare(`
    SELECT cp.*, u.name, u.email, u.created_at as joined
    FROM creator_profiles cp
    JOIN users u ON u.id = cp.user_id
    WHERE ${where.join(' AND ')}
    ORDER BY ${orderBy}
    LIMIT ? OFFSET ?
  `).all(...params, parseInt(limit), offset);

  res.json({
    creators,
    pagination: {
      total: total.count,
      page: parseInt(page),
      limit: parseInt(limit),
      pages: Math.ceil(total.count / parseInt(limit))
    }
  });
});

// GET /api/creators/:id — single creator profile
router.get('/:id', (req, res) => {
  const db = getDb();
  const creator = db.prepare(`
    SELECT cp.*, u.name, u.email, u.created_at as joined
    FROM creator_profiles cp
    JOIN users u ON u.id = cp.user_id
    WHERE cp.user_id = ? OR cp.handle = ?
  `).get(req.params.id, req.params.id);

  if (!creator) return res.status(404).json({ error: 'Creator not found' });

  // Get reviews
  const reviews = db.prepare(`
    SELECT r.*, u.name as reviewer_name
    FROM reviews r
    JOIN users u ON u.id = r.reviewer_id
    WHERE r.reviewee_id = ?
    ORDER BY r.created_at DESC
    LIMIT 5
  `).all(creator.user_id);

  res.json({ creator, reviews });
});

// GET /api/creators/niches/list — all niches
router.get('/meta/niches', (req, res) => {
  const db = getDb();
  const niches = db.prepare('SELECT DISTINCT niche, COUNT(*) as count FROM creator_profiles GROUP BY niche ORDER BY count DESC').all();
  res.json({ niches });
});

// POST /api/creators/save/:creatorId — save creator to brand's list
router.post('/save/:creatorId', authMiddleware, requireRole('brand'), (req, res) => {
  const db = getDb();
  try {
    db.prepare('INSERT INTO saved_creators (brand_id, creator_id) VALUES (?, ?)').run(req.user.id, req.params.creatorId);
    res.json({ message: 'Creator saved to your shortlist' });
  } catch {
    res.status(409).json({ error: 'Already saved' });
  }
});

// DELETE /api/creators/save/:creatorId — unsave
router.delete('/save/:creatorId', authMiddleware, requireRole('brand'), (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM saved_creators WHERE brand_id = ? AND creator_id = ?').run(req.user.id, req.params.creatorId);
  res.json({ message: 'Removed from shortlist' });
});

// GET /api/creators/saved/list — brand's saved creators
router.get('/saved/list', authMiddleware, requireRole('brand'), (req, res) => {
  const db = getDb();
  const saved = db.prepare(`
    SELECT cp.*, u.name, sc.created_at as saved_at
    FROM saved_creators sc
    JOIN creator_profiles cp ON cp.user_id = sc.creator_id
    JOIN users u ON u.id = sc.creator_id
    WHERE sc.brand_id = ?
    ORDER BY sc.created_at DESC
  `).all(req.user.id);
  res.json({ saved });
});

module.exports = router;
