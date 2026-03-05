# XReach — Influencer Marketplace for X (Twitter)

A full-stack web app connecting brands with X (Twitter) creators.

## 🚀 Quick Start

### 1. Install Node.js
Download from: https://nodejs.org (v18 or higher)

### 2. Install dependencies
```bash
cd xreach-backend
npm install
```

### 3. Start the server
```bash
npm start
```

### 4. Open in browser
```
http://localhost:3000
```

---

## 🔑 Test Login Credentials

| Role | Email | Password |
|------|-------|----------|
| Brand | brand@acme.com | password123 |
| Creator | alex@example.com | password123 |
| Creator | sarah@example.com | password123 |

---

## 📡 API Endpoints

### Auth
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/auth/register | Register brand or creator |
| POST | /api/auth/login | Login |
| GET | /api/auth/me | Get current user |
| PUT | /api/auth/profile | Update profile |

### Creators
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/creators | List creators (with filters) |
| GET | /api/creators/:id | Get creator profile |
| POST | /api/creators/save/:id | Save creator to shortlist |
| GET | /api/creators/saved/list | Get saved creators |

### Campaigns
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/campaigns | List campaigns |
| POST | /api/campaigns | Create campaign (brand) |
| GET | /api/campaigns/:id | Get campaign details |
| PUT | /api/campaigns/:id | Update campaign |
| DELETE | /api/campaigns/:id | Delete campaign |

### Applications & Deals
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/applications | Apply to campaign (creator) |
| GET | /api/applications | Get my applications |
| PUT | /api/applications/:id | Accept/reject application |
| GET | /api/applications/deals/list | Get deals |
| PUT | /api/applications/deals/:id/deliver | Submit content |
| PUT | /api/applications/deals/:id/approve | Approve & release payment |
| POST | /api/applications/deals/:id/review | Leave a review |

### Messages
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/messages/conversations | List conversations |
| GET | /api/messages/:userId | Get messages with user |
| POST | /api/messages | Send a message |
| GET | /api/messages/unread/count | Unread count |

---

## 🛠️ Tech Stack

- **Backend:** Node.js + Express
- **Database:** SQLite (via better-sqlite3)
- **Auth:** JWT tokens
- **Passwords:** bcryptjs
- **Frontend:** Vanilla HTML/CSS/JS

## 📁 Project Structure

```
xreach-backend/
├── server.js          # Main server
├── package.json
├── db/
│   └── database.js    # SQLite schema + seed data
├── middleware/
│   └── auth.js        # JWT middleware
├── routes/
│   ├── auth.js        # Auth endpoints
│   ├── creators.js    # Creator endpoints
│   ├── campaigns.js   # Campaign endpoints
│   ├── applications.js # Applications & deals
│   └── messages.js    # Messaging
└── public/
    └── index.html     # Full frontend SPA
```

## 🌐 Deploy to Render.com (Free)

1. Push to GitHub
2. Go to render.com → New Web Service
3. Connect your repo
4. Build command: `npm install`
5. Start command: `npm start`
6. Done! Live URL in minutes.

## 🔧 Deploy to Railway.app

1. Push to GitHub
2. Go to railway.app → New Project
3. Deploy from GitHub
4. Add PORT env variable
5. Done!
