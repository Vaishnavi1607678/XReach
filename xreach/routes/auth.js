const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/database');
const { authMiddleware, JWT_SECRET } = require('../middleware/auth');

const router = express.Router();

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { email, password, role, name, handle, company, niche, bio } = req.body;

    if (!email || !password || !role || !name) {
      return res.status(400).json({ error: 'email, password, role, and name are required' });
    }
    if (!['brand', 'creator'].includes(role)) {
      return res.status(400).json({ error: 'role must be brand or creator' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const db = getDb();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    if (role === 'creator' && handle) {
      const existingHandle = db.prepare('SELECT id FROM creator_profiles WHERE handle = ?').get(handle);
      if (existingHandle) {
        return res.status(409).json({ error: 'Handle already taken' });
      }
    }

    const hashedPassword = bcrypt.hashSync(password, 10);
    const userId = uuidv4();

    db.prepare(`INSERT INTO users (id, email, password, role, name) VALUES (?, ?, ?, ?, ?)`)
      .run(userId, email, hashedPassword, role, name);

    if (role === 'creator') {
      db.prepare(`INSERT INTO creator_profiles (id, user_id, handle, niche, bio) VALUES (?, ?, ?, ?, ?)`)
        .run(uuidv4(), userId, handle || `@${name.toLowerCase().replace(/\s/g,'_')}`, niche || 'General', bio || '');
    } else {
      db.prepare(`INSERT INTO brand_profiles (id, user_id, company, description) VALUES (?, ?, ?, ?)`)
        .run(uuidv4(), userId, company || name, bio || '');
    }

    const token = jwt.sign({ id: userId, email, role, name }, JWT_SECRET, { expiresIn: '7d' });

    res.status(201).json({
      message: 'Account created successfully',
      token,
      user: { id: userId, email, role, name }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const valid = bcrypt.compareSync(password, user.password);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, name: user.name },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    let profile = null;
    if (user.role === 'creator') {
      profile = db.prepare('SELECT * FROM creator_profiles WHERE user_id = ?').get(user.id);
    } else {
      profile = db.prepare('SELECT * FROM brand_profiles WHERE user_id = ?').get(user.id);
    }

    res.json({
      message: 'Login successful',
      token,
      user: { id: user.id, email: user.email, role: user.role, name: user.name },
      profile
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Login failed' });
  }
});

// GET /api/auth/me — get current user
router.get('/me', authMiddleware, (req, res) => {
  const db = getDb();
  const user = db.prepare('SELECT id, email, role, name, created_at FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  let profile = null;
  if (user.role === 'creator') {
    profile = db.prepare('SELECT * FROM creator_profiles WHERE user_id = ?').get(user.id);
  } else {
    profile = db.prepare('SELECT * FROM brand_profiles WHERE user_id = ?').get(user.id);
  }
  res.json({ user, profile });
});

// PUT /api/auth/profile — update profile
router.put('/profile', authMiddleware, (req, res) => {
  const db = getDb();
  const { name, bio, handle, niche, rate_tweet, rate_thread, rate_monthly, available, company, website, industry } = req.body;

  if (name) {
    db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, req.user.id);
  }

  if (req.user.role === 'creator') {
    const updates = [];
    const vals = [];
    if (bio !== undefined) { updates.push('bio = ?'); vals.push(bio); }
    if (niche) { updates.push('niche = ?'); vals.push(niche); }
    if (rate_tweet !== undefined) { updates.push('rate_tweet = ?'); vals.push(rate_tweet); }
    if (rate_thread !== undefined) { updates.push('rate_thread = ?'); vals.push(rate_thread); }
    if (rate_monthly !== undefined) { updates.push('rate_monthly = ?'); vals.push(rate_monthly); }
    if (available !== undefined) { updates.push('available = ?'); vals.push(available ? 1 : 0); }
    if (updates.length) {
      vals.push(req.user.id);
      db.prepare(`UPDATE creator_profiles SET ${updates.join(', ')} WHERE user_id = ?`).run(...vals);
    }
  } else {
    const updates = [];
    const vals = [];
    if (company) { updates.push('company = ?'); vals.push(company); }
    if (website) { updates.push('website = ?'); vals.push(website); }
    if (industry) { updates.push('industry = ?'); vals.push(industry); }
    if (bio !== undefined) { updates.push('description = ?'); vals.push(bio); }
    if (updates.length) {
      vals.push(req.user.id);
      db.prepare(`UPDATE brand_profiles SET ${updates.join(', ')} WHERE user_id = ?`).run(...vals);
    }
  }

  res.json({ message: 'Profile updated successfully' });
});

module.exports = router;
