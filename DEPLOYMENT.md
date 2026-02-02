# Deployment Guide for Cold Email App

This project is best deployed on **Railway** because it uses a custom Node.js server (`server.js`) for Socket.IO and requires persistent Redis and PostgreSQL connections.

## Prerequisites

1.  **GitHub Account**: Ensure your code is pushed to a GitHub repository.
2.  **Railway Account**: Sign up at [railway.app](https://railway.app).

## Step-by-Step Deployment

### 1. Create Project on Railway
1.  Click **"New Project"** -> **"Deploy from GitHub repo"**.
2.  Select your repository (`cold-email-app`).
3.  Click **"Deploy Now"**.

### 2. Add Database & Redis
1.  In your project view, click **"New"** -> **"Database"** -> **"PostgreSQL"**.
2.  Click **"New"** -> **"Database"** -> **"Redis"**.

### 3. Configure Environment Variables
Go to the **"Variables"** tab of your application service (the GitHub repo one) and add these:

| Variable | Value |
|---|---|
| `DATABASE_URL` | Reference `${PostgreSQL.DATABASE_URL}` |
| `REDIS_URL` | Reference `${Redis.REDIS_URL}` |
| `NEXTAUTH_URL` | `https://<your-railway-app-url>.railway.app` |
| `NEXTAUTH_SECRET` | Generate a random string (e.g., `openssl rand -base64 32`) |
| `GOOGLE_CLIENT_ID` | Your Google Console Client ID |
| `GOOGLE_CLIENT_SECRET` | Your Google Console Client Secret |
| `OUTLOOK_CLIENT_ID` | Your Microsoft Azure Client ID |
| `OUTLOOK_CLIENT_SECRET` | Your Microsoft Azure Client Secret |
| `FIREBASE_PROJECT_ID` | Your Firebase Project ID |
| `FIREBASE_CLIENT_EMAIL` | Service Account Email |
| `FIREBASE_PRIVATE_KEY` | Service Account Private Key |
| `ENCRYPTION_KEY` | A 32-character random string for encrypting tokens |

> **Note**: For `Reference` values, type `$` in the value field on Railway and select the variable from the dropdown.

### 4. Build Command
Railway usually detects Next.js automatically. Ensure the **Build Command** in Settings is:
`npm run build`

### 5. Start Command
Ensure the **Start Command** in Settings is:
`node server.js`
*(We updated `package.json` to make `npm start` do this, but explicit setting is safer).*

### 6. Background Tasks (Cron)
Your app relies on API endpoints to trigger background jobs (Email Sync, Campaign Processing). You must set up a cron job (scheduler) to hit these URLs periodically.

You can use **Cron-job.org** (free) or a similar service to trigger these URLs every 1-5 minutes:
- `https://<your-app>.railway.app/api/cron/email-sync`
- `https://<your-app>.railway.app/api/cron/campaign-process` (or similar, check `src/app/api/cron`)

## Verification
1.  Wait for the deployment to finish.
2.  Open the App URL.
3.  Log in and verify that the Dashboard loads.
4.  Check the "Variables" tab to ensure all secrets are set.

## Troubleshooting
-   **Socket.IO Error**: If Socket.IO doesn't connect, ensure you are using `node server.js` as the start command, NOT `next start`.
-   **Database Error**: Ensure `npx prisma migrate deploy` runs during build or start. You may need to add it to your build command: `npx prisma migrate deploy && next build`.
