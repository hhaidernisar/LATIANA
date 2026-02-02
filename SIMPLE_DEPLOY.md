# Beginner's Guide to Deploying Your App to Railway (For Absolute Beginners)

This guide assumes you know nothing about deployment. We will use **Railway**, which is very easy and has a free trial that is enough for testing this app.

## Step 1: Put Your Code on GitHub
(If you have already done this, skip to Step 2).

1.  Go to [GitHub.com](https://github.com) and sign up/log in.
2.  Click the **+** icon in the top right -> **New repository**.
3.  Name it `cold-email-app` and click **Create repository**.
4.  Open your VS Code (where you are now).
5.  Open the Terminal (Ctrl+` or View -> Terminal).
6.  Run these commands one by one:
    ```bash
    git remote add origin https://github.com/<YOUR_USERNAME>/cold-email-app.git
    git add .
    git commit -m "Ready for deploy"
    git push -u origin main
    ```
    *(If it asks for a password, you might need to use a Personal Access Token from GitHub Settings -> Developer Settings).*

## Step 2: Create a Railway Account
1.  Go to [railway.app](https://railway.app).
2.  Click **Login** and strictly choose **"Login with GitHub"**.
3.  Authorize Railway to access your GitHub account.

## Step 3: Deploy Your Project
1.  On the Railway Dashboard, click **New Project** -> **Deploy from GitHub repo**.
2.  Select the `cold-email-app` repo you just created.
3.  Click **Deploy Now**.

## Step 4: Add the Database (Postgres & Redis)
Your app needs a database to store users and emails.
1.  In your Railway project view, right-click on empty space or click **"New"**.
2.  Select **Database** -> **PostgreSQL**.
3.  Click **"New"** again -> **Database** -> **Redis**.
4.  Wait a minute for them to start.

## Step 5: Connect Everything (Environment Variables)
This is the most important step. We need to tell your app where the database is.

1.  Click on your App box (the one with your GitHub repo name).
2.  Go to the **Variables** tab.
3.  Click **New Variable**.
4.  Add these exact variables:

| Variable Name | Value |
|---|---|
| `DATABASE_URL` | Type `$` and select `PostgreSQL.DATABASE_URL` from the list. |
| `REDIS_URL` | Type `$` and select `Redis.REDIS_URL` from the list. |
| `NEXTAUTH_URL` | Type `https://` then your generic Railway domain (find it in Settings -> Domains). Example: `https://cold-email-app-production.up.railway.app` |
| `NEXTAUTH_SECRET` | Type any random long word, e.g., `supersecretpassword123` |
| `ENCRYPTION_KEY` | Type a random 32-character string. |

*(For Google/Outlook login, you must add those keys too, but you can do that later).*

## Step 6: Finish
1.  Railway will automatically restart your app after you add variables.
2.  Go to the **Settings** tab of your app.
3.  Under **Networking**, click **Generate Domain** if you don't have one yet.
4.  Click that link. Your app should be live!

## "Is the Free Plan Enough?"
**Yes, for testing.**
-   The trial gives you $5 credit.
-   This app uses about $2-$4/month if you turn it off when not using it.
-   For a real business sending thousands of emails, you should upgrade to the $5/month plan.
