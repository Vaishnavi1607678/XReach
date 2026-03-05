const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// ===== MIDDLEWARE =====
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve frontend static files
app.use(express.static(path.join(__dirname, 'public')));

// ===== API ROUTES =====
app.use('/api/auth', require('./routes/auth'));
app.use('/api/creators', require('./routes/creators'));
app.use('/api/campaigns', require('./routes/campaigns'));
app.use('/api/applications', require('./routes/applications'));
app.use('/api/messages', require('./routes/messages'));

// Brand dashboard stats
app.get('/api/dashboard/stats', require('./middleware/auth').authMiddleware, (req, res) => {
  const { getDb } = require('./db/database');
  const db = getDb();
  if (req.user.role !== 'brand') return res.status(403).json({ error: 'Brands only' });

  const campaigns = db.prepare("SELECT COUNT(*) as count FROM campaigns WHERE brand_id = ?").get(req.user.id);
  const active = db.prepare("SELECT COUNT(*) as count FROM campaigns WHERE brand_id = ? AND status = 'active'").get(req.user.id);
  const totalSpent = db.prepare('SELECT total_spent FROM brand_profiles WHERE user_id = ?').get(req.user.id);
  const deals = db.prepare("SELECT COUNT(*) as count FROM deals WHERE brand_id = ? AND status = 'completed'").get(req.user.id);
  const applicants = db.prepare(`
    SELECT COUNT(*) as count FROM applications a
    JOIN campaigns c ON c.id = a.campaign_id
    WHERE c.brand_id = ? AND a.status = 'pending'
  `).get(req.user.id);

  res.json({
    total_campaigns: campaigns.count,
    active_campaigns: active.count,
    total_spent: totalSpent?.total_spent || 0,
    completed_deals: deals.count,
    pending_applicants: applicants.count,
  });
});

// Creator dashboard stats
app.get('/api/dashboard/creator-stats', require('./middleware/auth').authMiddleware, (req, res) => {
  const { getDb } = require('./db/database');
  const db = getDb();
  if (req.user.role !== 'creator') return res.status(403).json({ error: 'Creators only' });

  const apps = db.prepare('SELECT COUNT(*) as count FROM applications WHERE creator_id = ?').get(req.user.id);
  const accepted = db.prepare("SELECT COUNT(*) as count FROM applications WHERE creator_id = ? AND status = 'accepted'").get(req.user.id);
  const earned = db.prepare("SELECT SUM(amount) as total FROM deals WHERE creator_id = ? AND status = 'completed'").get(req.user.id);
  const profile = db.prepare('SELECT rating, review_count FROM creator_profiles WHERE user_id = ?').get(req.user.id);

  res.json({
    total_applications: apps.count,
    accepted_deals: accepted.count,
    total_earned: earned?.total || 0,
    rating: profile?.rating || 0,
    reviews: profile?.review_count || 0,
  });
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), version: '1.0.0' });
});

// Catch-all: serve frontend
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ===== ERROR HANDLER =====
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Something went wrong', details: err.message });
});

// ===== START =====
app.listen(PORT, () => {
  console.log('\n🚀 XReach Server Running!');
  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  console.log(`🌐 Frontend:   http://localhost:${PORT}`);
  console.log(`📡 API Base:   http://localhost:${PORT}/api`);
  console.log(`❤️  Health:     http://localhost:${PORT}/api/health`);
  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  console.log(`\n📧 Test Logins:`);
  console.log(`   Brand:   brand@acme.com / password123`);
  console.log(`   Creator: alex@example.com / password123`);
  console.log(`\n✅ Ready!\n`);
});

module.exports = app;
