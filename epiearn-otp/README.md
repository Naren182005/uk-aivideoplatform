# EpiEarn Email Verification (OTP) Service

A lightweight, production-minded email verification service for **EpiEarn** built with Node.js, Express, Nodemailer (Gmail SMTP), and SQLite (`better-sqlite3`).

## Setup

1. **Enable 2-Step Verification on `epiearnn@gmail.com`**
   - Open your Google Account → **Security** → turn on **2-Step Verification**.

2. **Create a Gmail App Password**
   - In Google Account → **Security** → search for **App passwords**.
   - Create a new App Password (name it `EpiEarn OTP`) and copy the 16-character password.

3. **Configure `.env`**
   ```bash
   cp .env.example .env
   ```
   Fill in `GMAIL_APP_PASSWORD` in `.env` with the 16-character App Password (never commit `.env`).

4. **Install & Run**
   ```bash
   npm install
   npm start
   ```
   Open [http://localhost:3000](http://localhost:3000) to test the verification UI.

## Automated Tests (Mocked Mailer)

```bash
npm test
```

## Manual Real Email Test

After filling in `.env`, send a real test verification code to your email:

```bash
npm run test:send-real -- your-email@example.com
```
