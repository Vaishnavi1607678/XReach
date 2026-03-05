const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, '..', 'xreach.db');

let db;

function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initSchema();
    seedData();
  }
  return db;
}

function initSchema() {
  db.exec(`
    -- USERS (brands + creators)
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('brand','creator')),
      name TEXT NOT NULL,
      avatar TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- CREATOR PROFILES
    CREATE TABLE IF NOT EXISTS creator_profiles (
      id TEXT PRIMARY KEY,
      user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      handle TEXT UNIQUE NOT NULL,
      niche TEXT NOT NULL,
      bio TEXT,
      followers INTEGER DEFAULT 0,
      engagement REAL DEFAULT 0,
      avg_impressions TEXT DEFAULT '0',
      rate_tweet INTEGER DEFAULT 0,
      rate_thread INTEGER DEFAULT 0,
      rate_monthly INTEGER DEFAULT 0,
      available INTEGER DEFAULT 1,
      verified INTEGER DEFAULT 0,
      rating REAL DEFAULT 0,
      review_count INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- BRAND PROFILES
    CREATE TABLE IF NOT EXISTS brand_profiles (
      id TEXT PRIMARY KEY,
      user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      company TEXT NOT NULL,
      website TEXT,
      industry TEXT,
      description TEXT,
      total_spent INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- CAMPAIGNS
    CREATE TABLE IF NOT EXISTS campaigns (
      id TEXT PRIMARY KEY,
      brand_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      brief TEXT NOT NULL,
      niches TEXT NOT NULL,
      min_followers INTEGER DEFAULT 0,
      min_engagement REAL DEFAULT 0,
      num_creators INTEGER DEFAULT 1,
      budget_per_creator INTEGER NOT NULL,
      total_budget INTEGER NOT NULL,
      start_date TEXT,
      end_date TEXT,
      status TEXT DEFAULT 'active' CHECK(status IN ('draft','active','paused','completed')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- APPLICATIONS
    CREATE TABLE IF NOT EXISTS applications (
      id TEXT PRIMARY KEY,
      campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      creator_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      message TEXT,
      status TEXT DEFAULT 'pending' CHECK(status IN ('pending','accepted','rejected')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(campaign_id, creator_id)
    );

    -- DEALS
    CREATE TABLE IF NOT EXISTS deals (
      id TEXT PRIMARY KEY,
      campaign_id TEXT NOT NULL REFERENCES campaigns(id),
      brand_id TEXT NOT NULL REFERENCES users(id),
      creator_id TEXT NOT NULL REFERENCES users(id),
      amount INTEGER NOT NULL,
      status TEXT DEFAULT 'pending' CHECK(status IN ('pending','in_progress','delivered','completed','disputed')),
      content_url TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      completed_at DATETIME
    );

    -- MESSAGES
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      sender_id TEXT NOT NULL REFERENCES users(id),
      receiver_id TEXT NOT NULL REFERENCES users(id),
      deal_id TEXT REFERENCES deals(id),
      content TEXT NOT NULL,
      read INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- REVIEWS
    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      deal_id TEXT NOT NULL REFERENCES deals(id),
      reviewer_id TEXT NOT NULL REFERENCES users(id),
      reviewee_id TEXT NOT NULL REFERENCES users(id),
      rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
      comment TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(deal_id, reviewer_id)
    );

    -- SAVED CREATORS (brand wishlist)
    CREATE TABLE IF NOT EXISTS saved_creators (
      brand_id TEXT NOT NULL REFERENCES users(id),
      creator_id TEXT NOT NULL REFERENCES users(id),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY(brand_id, creator_id)
    );
  `);
}

function seedData() {
  const bcrypt = require('bcryptjs');
  const { v4: uuidv4 } = require('uuid');

  const existingUsers = db.prepare('SELECT COUNT(*) as count FROM users').get();
  if (existingUsers.count > 0) return;

  console.log('🌱 Seeding database with sample data...');

  const hash = bcrypt.hashSync('password123', 10);

  // Brand user
  const brandId = uuidv4();
  db.prepare(`INSERT INTO users (id,email,password,role,name) VALUES (?,?,?,?,?)`).run(brandId, 'brand@acme.com', hash, 'brand', 'Acme Corp');
  db.prepare(`INSERT INTO brand_profiles (id,user_id,company,website,industry,description,total_spent) VALUES (?,?,?,?,?,?,?)`).run(uuidv4(), brandId, 'Acme Corp', 'https://acme.com', 'Technology', 'Leading tech brand', 8420);

  // Seed creators
  const creators = [
    { email:'alex@example.com', name:'Alex Chen', handle:'@alexbuilds', niche:'Tech', bio:'Building in public. Covering AI, SaaS, and developer tools. 248K followers who ship.', followers:248000, engagement:5.2, impressions:'820K', tweet:450, thread:900, monthly:3200, verified:1 },
    { email:'sarah@example.com', name:'Sarah Kim', handle:'@sarahonfinance', niche:'Finance', bio:'Personal finance educator. Demystifying investing for 500K+ people on X. Featured in Forbes & Bloomberg.', followers:512000, engagement:4.1, impressions:'2.1M', tweet:820, thread:1600, monthly:5500, verified:1 },
    { email:'marcus@example.com', name:'Marcus Reid', handle:'@marcusreid_fit', niche:'Fitness', bio:'NASM-certified trainer. Daily fitness & nutrition content. 89K active, high-engagement followers.', followers:89000, engagement:7.8, impressions:'340K', tweet:280, thread:520, monthly:1800, verified:0 },
    { email:'jay@example.com', name:'Jay Patel', handle:'@jaypatelgames', niche:'Gaming', bio:'Gaming & esports. 7 years building one of the most engaged gaming communities on X.', followers:1200000, engagement:3.4, impressions:'5.8M', tweet:1800, thread:3500, monthly:12000, verified:1 },
    { email:'priya@example.com', name:'Priya Nair', handle:'@priyastartups', niche:'Startups', bio:'YC alum. Angel investor. Writing about startups, fundraising & founder lessons.', followers:156000, engagement:6.1, impressions:'620K', tweet:380, thread:750, monthly:2600, verified:1 },
    { email:'zoe@example.com', name:'Zoe Williams', handle:'@zoecrypto', niche:'Crypto', bio:'DeFi researcher & crypto educator. Cutting through the noise since 2017. 320K followers.', followers:320000, engagement:5.5, impressions:'1.3M', tweet:600, thread:1100, monthly:4000, verified:1 },
    { email:'tom@example.com', name:'Tom Okafor', handle:'@tomcomedyX', niche:'Comedy', bio:'Viral comedy writer. Tweets seen by 4M+ monthly. Highest engagement in comedy niche on X.', followers:780000, engagement:8.2, impressions:'4.2M', tweet:1200, thread:2200, monthly:8000, verified:1 },
    { email:'lisa@example.com', name:'Lisa Park', handle:'@lisafashionX', niche:'Fashion', bio:'Fashion & style creator. Trend forecasting, brand reviews, OOTD. Audience skews 18-35F.', followers:445000, engagement:4.8, impressions:'1.8M', tweet:720, thread:1350, monthly:4800, verified:1 },
    { email:'dev@example.com', name:'Dev Sharma', handle:'@devsharmaVC', niche:'Finance', bio:'VC analyst & finance nerd. High signal content for investors & founders.', followers:67000, engagement:9.1, impressions:'280K', tweet:220, thread:400, monthly:1400, verified:0 },
  ];

  const insertUser = db.prepare(`INSERT INTO users (id,email,password,role,name) VALUES (?,?,?,?,?)`);
  const insertProfile = db.prepare(`INSERT INTO creator_profiles (id,user_id,handle,niche,bio,followers,engagement,avg_impressions,rate_tweet,rate_thread,rate_monthly,available,verified,rating,review_count) VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?,4.9,24)`);

  for (const c of creators) {
    const uid = uuidv4();
    insertUser.run(uid, c.email, hash, 'creator', c.name);
    insertProfile.run(uuidv4(), uid, c.handle, c.niche, c.bio, c.followers, c.engagement, c.impressions, c.tweet, c.thread, c.monthly, c.verified);
  }

  // Seed campaigns
  const insertCampaign = db.prepare(`INSERT INTO campaigns (id,brand_id,name,type,brief,niches,min_followers,budget_per_creator,total_budget,status,start_date,end_date) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
  insertCampaign.run(uuidv4(), brandId, 'Product Launch — TechPro X1', 'Product Promotion', 'Promote our new TechPro X1 device targeting developers and tech enthusiasts.', 'Tech,Startups', 50000, 450, 2250, 'active', '2025-03-01', '2025-03-20');
  insertCampaign.run(uuidv4(), brandId, 'Brand Awareness — Spring Sale', 'Brand Awareness', 'Spring campaign to drive awareness of our seasonal sale.', 'Fashion,Fitness', 10000, 300, 900, 'active', '2025-03-10', '2025-04-05');
  insertCampaign.run(uuidv4(), brandId, 'App Install Drive — Q1', 'App Install Drive', 'Drive app installs for our new productivity app.', 'Tech,Finance,Startups', 20000, 400, 3200, 'completed', '2025-01-01', '2025-02-28');

  console.log('✅ Database seeded successfully!');
  console.log('📧 Brand login: brand@acme.com / password123');
  console.log('📧 Creator login: alex@example.com / password123');
}

module.exports = { getDb };
