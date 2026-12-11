# Epiearn Admin Guide

This guide is for the person running Epiearn day to day. You don't need any technical knowledge to follow it.

## Signing in

Go to your Epiearn address and click **Sign in**. Enter your admin email and type the 6-digit code.

- **Demo mode:** sign in as `admin@epiearn.demo`; the code appears on screen instead of being emailed.
- **Live mode:** the code arrives by email.

Once signed in, open **Admin** in the top menu. The left sidebar has six sections.

## 1. Overview

This page shows how the business is doing:

- **Unlocks:** how many paid episodes viewers have bought.
- **Gross revenue:** the total viewers paid.
- **Platform share:** Epiearn's cut.
- **Owed to creators:** what you still need to pay out.

The chart shows unlock revenue for each of the last 30 days. Hover over a bar to see the exact amount.

A gold banner appears when something is waiting for you. Click **Review now** to handle it.

## 2. Review queue (approve or reject content)

Nothing appears on the public site until you approve it.

**New series** shows the poster, description and every episode. Click **Preview** on any episode to watch it. Then choose one of:

- **Approve series + N episodes.** The series goes live immediately.
- **Reject…** Type a reason (the creator sees it), then click **Reject**. The creator can fix the problem and submit again.

**New episodes on live series** lists episodes added to a series that is already public. You approve or reject each one the same way.

What to check before approving:
- The video plays.
- The content is appropriate.
- The title and description are honest.
- Prices are reasonable.

## 3. Creators

This page lists every creator with their bKash payout number, status, number of series, unlocks, earnings and **balance due**.

- **Approve:** for a new creator application (status *pending*). In demo mode creators are approved automatically.
- **Suspend:** stops a creator. **All their live series are hidden right away.** Their earnings stay on record.
- **Reactivate:** lets a suspended creator upload again. Their series need to be approved again before they go back on the site.

## 4. Payments

This is the full payment record: date, viewer, episode, creator, amount, how the amount was split, status and the bKash transaction ID.

- **Filter** by status and date range, then click **Apply**.
- **Export CSV** downloads the filtered list. It opens in Excel or Google Sheets.

Payment statuses:
| Status | Meaning |
|---|---|
| success | Paid. The episode is unlocked and the creator has been credited. |
| initiated | The viewer started paying but hasn't finished yet. |
| failed | The payment didn't go through. Nothing was unlocked. |
| cancelled | The viewer backed out. |

In demo mode every payment is tagged **demo**, and no real money moves.

## 5. Payouts (paying creators)

Epiearn calculates each creator's share automatically on every unlock. Sending the money is a manual step:

1. Open **Payouts**. **Balances due** lists everyone you owe, largest first, with their bKash number.
2. Send the money from the business bKash account.
3. Click **Record payout**, enter the amount and the **bKash transaction ID**, and click **Save**.

The creator's balance goes down, and the payout appears in their own dashboard. You can't record more than a creator is owed.

Tip: pay creators on a fixed schedule, for example every Monday, so everyone knows when to expect money.

## 6. Settings

- **Creator revenue share (%):** default 60. A change applies to **future** unlocks only. Past earnings keep the rate they were made at.
- **Default free episodes:** what new series start with (1–3). Creators can change it for their own series.

The **Environment** box shows whether the site is in demo or live mode.

## Common questions

**A viewer says they paid but the episode is still locked.** Search **Payments** for their payment.
- If it shows *success*, the episode is unlocked. Ask them to refresh the page or sign in again.
- If it shows *initiated* or *failed*, check the bKash merchant portal using the time and amount.

**How do I take a series down?** Suspend the creator. Or, in a pinch, the developer can set that series' status to *rejected* in the Supabase dashboard.

**How do I add another admin?** Ask your developer to set that person's role to `admin` in the Supabase dashboard (Table editor → `profiles`).
