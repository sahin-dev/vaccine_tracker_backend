# 💉 VaccineTracker — Backend API

A production-ready Node.js REST API for tracking children's vaccinations, sending email reminders, and managing the full WHO immunisation schedule.

---

## 🏗️ Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js 20+ (ESM) |
| Framework | Express.js |
| Database | PostgreSQL |
| ORM | Prisma |
| Auth | JWT + Google OAuth 2.0 |
| Email | Nodemailer + SendGrid / Gmail |
| Scheduler | node-cron |
| Validation | express-validator |
| Security | Helmet, CORS, rate-limiting |

---

## 🚀 Quick Start

### 1. Prerequisites

- Node.js 20+
- PostgreSQL 14+ running locally or on a cloud provider (Supabase, Neon, Railway etc.)
- A Google Cloud OAuth 2.0 credential (for Google login)
- SMTP credentials (SendGrid recommended, Gmail works for dev)

### 2. Clone & Install

```bash
git clone <your-repo>
cd vaccine-tracker
npm install
```

### 3. Configure Environment

```bash
cp .env.example .env
# Edit .env with your values
```

### 4. Database Setup

```bash
# Generate Prisma client
npm run db:generate

# Run migrations
npm run db:migrate

# Seed WHO vaccine schedule (required)
npm run db:seed
```

### 5. Start the Server

```bash
# Development (with hot-reload)
npm run dev

# Production
npm start
```

The API will be available at `http://localhost:3000`.

---

## 📁 Project Structure

```
vaccine-tracker/
├── prisma/
│   ├── schema.prisma          # Database models
│   └── seed.js                # WHO vaccine schedule seed data
├── src/
│   ├── index.js               # App entry point
│   ├── config/
│   │   └── passport.js        # Google OAuth strategy
│   ├── controllers/
│   │   ├── auth.controller.js
│   │   ├── child.controller.js
│   │   ├── vaccination.controller.js
│   │   ├── notification.controller.js
│   │   └── user.controller.js
│   ├── jobs/
│   │   └── scheduler.js       # node-cron daily reminder jobs
│   ├── middleware/
│   │   ├── auth.js            # JWT authentication
│   │   ├── validate.js        # express-validator helper
│   │   └── errorHandler.js    # Global error handling
│   ├── routes/
│   │   ├── auth.routes.js
│   │   ├── child.routes.js
│   │   ├── user.routes.js
│   │   ├── vaccination.routes.js
│   │   └── notification.routes.js
│   ├── services/
│   │   ├── email.service.js       # All transactional emails
│   │   ├── vaccination.service.js # Schedule generation & tracking
│   │   └── questionnaire.service.js # Catch-up questionnaire logic
│   └── utils/
│       └── jwt.js             # Token generation & verification
```

---

## 🔌 API Reference

### Auth

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| POST | `/api/auth/register` | Register with name, email, password | ❌ |
| POST | `/api/auth/login` | Login, get JWT tokens | ❌ |
| GET | `/api/auth/verify-email/:token` | Verify email address | ❌ |
| POST | `/api/auth/resend-verification` | Resend verification email | ❌ |
| POST | `/api/auth/forgot-password` | Request password reset email | ❌ |
| POST | `/api/auth/reset-password` | Reset password with token | ❌ |
| GET | `/api/auth/google` | Initiate Google OAuth | ❌ |
| GET | `/api/auth/google/callback` | Google OAuth callback | ❌ |

### User

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| GET | `/api/users/me` | Get current user profile | ✅ |
| PUT | `/api/users/me` | Update name, phone, address | ✅ |
| PUT | `/api/users/me/password` | Change password | ✅ |
| DELETE | `/api/users/me` | Delete account | ✅ |

### Children

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| GET | `/api/children` | List all children with stats | ✅ |
| POST | `/api/children` | Add a child (auto-generates schedule + questionnaire) | ✅ |
| GET | `/api/children/:childId` | Get child details + vaccination logs | ✅ |
| PUT | `/api/children/:childId` | Update child details | ✅ |
| DELETE | `/api/children/:childId` | Delete child record | ✅ |

### Vaccinations

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| GET | `/api/vaccinations/vaccines` | Full WHO vaccine list | ✅ |
| GET | `/api/vaccinations/upcoming` | Upcoming doses across all children | ✅ |
| GET | `/api/vaccinations/schedule/:childId` | Full schedule grouped by status | ✅ |
| POST | `/api/vaccinations/mark-done/:logId` | Mark a dose as administered | ✅ |
| POST | `/api/vaccinations/skip/:logId` | Skip a dose with reason | ✅ |
| POST | `/api/vaccinations/questionnaire/:childId` | Submit catch-up questionnaire | ✅ |

### Notifications

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| GET | `/api/notifications` | Notification history (paginated) | ✅ |
| POST | `/api/notifications/retry-failed` | Retry failed emails | ✅ |

---

## 📧 Email Notifications

The scheduler runs daily at **8:00 AM** and sends:

| Trigger | Frequency |
|---|---|
| 7-day reminder | Once per vaccine |
| 3-day reminder | Once per vaccine |
| 1-day reminder | Once per vaccine |
| Overdue alert | Weekly (Mondays) while still overdue |
| Welcome email | On email verification |
| Password reset | On request |

Notifications are tracked in the `NotificationQueue` table to prevent duplicate sends.

---

## 🧠 Key Business Logic

### Schedule Generation
When a child is added, the system:
1. Fetches all vaccines from the `VaccineSchedule` table (seeded from WHO data)
2. Calculates each vaccine's due date: `child.dob + vaccine.ageWeeks * 7 days`
3. Creates `VaccinationLog` entries for each vaccine
4. Sets status to `OVERDUE` if the date has already passed, else `PENDING`

### Catch-up Questionnaire
For children registered late (i.e. some vaccine dates have already passed):
1. After adding the child, the API returns a `questionnaire` array
2. Each item asks: "Was [vaccine name] already given to your child?"
3. Parent submits answers via `POST /api/vaccinations/questionnaire/:childId`
4. System marks answered doses as `DONE` (with date if provided) or keeps them `OVERDUE`

### Overdue Sync
The daily cron job runs `syncOverdueStatuses()` which bulk-updates all `PENDING` logs whose `scheduledDate < now` to `OVERDUE`.

---

## 🔒 Security

- Passwords hashed with bcrypt (cost factor 12)
- JWT access tokens expire in 7 days
- Rate limiting: 100 req/15 min globally, 10 req/15 min on auth endpoints
- Email enumeration protection on forgot-password
- All user-owned resources verified by `userId` before access

---

## 🌐 Google OAuth Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a project → Enable Google+ API
3. Create OAuth 2.0 credentials → Web application
4. Add `http://localhost:3000/api/auth/google/callback` to authorised redirect URIs
5. Copy Client ID and Secret to `.env`

---

## 📦 Deployment Checklist

- [ ] Set `NODE_ENV=production`
- [ ] Use a strong `JWT_SECRET` (32+ random chars)
- [ ] Configure production `DATABASE_URL`
- [ ] Set up SendGrid or production SMTP
- [ ] Update `GOOGLE_CALLBACK_URL` to your production domain
- [ ] Update `CLIENT_URL` and `APP_URL` to production URLs
- [ ] Run `npm run db:migrate && npm run db:seed` on first deploy
- [ ] Set up process manager (PM2 recommended)

```bash
# PM2 example
npm install -g pm2
pm2 start src/index.js --name vaccine-tracker
pm2 startup
pm2 save
```
