# Warmup & Deliverability Audit

## 🚨 Critical Flaws Identified

### 1. The "Blind Accelerator" (Ramp-Up Logic)
**File:** `src/app/api/cron/ramp-up/route.ts`
**Severity:** Critical
**Issue:** The ramp-up cron blindly increases the `dailyLimit` by 5 every time it runs, provided the limit is under the max.
-   **The Flaw:** It checks **only** if `dailyLimit < maxLimit`. It does **not** check:
    -   Are we actually *sending* that many? (If we only sent 2 yesterday, why increase the limit?)
    -   Are we *bouncing*? (If we had 5 bounces yesterday, we should *pause* or *decrease*, not increase).
    -   Is the account healthy?
**Risk:** This logic will accelerate a failing account into a total ban. If an account starts hitting spam filters, this script steps on the gas instead of the brakes.

### 2. Dual-Engine Conflict
**Files:** `WarmupEngine.ts` vs `WarmupInteractionService.ts`
**Severity:** High
**Issue:** You have two completely separate brains trying to control the warmup process.
-   **Brain 1 (`WarmupEngine`)**: Sends emails based on its own calculated targets. Also tries to reply to incoming warmup emails (`handleIncomingWarmup`).
-   **Brain 2 (`WarmupInteractionService`)**: Scans inboxes to "Rescue from Spam" and reply (`sendReply`).
**Risk:**
-   **Race Conditions**: Both services might try to reply to the same email.
-   **Inconsistent Logic**: One uses `SmtpSendService`, the other `UnifiedSender`. One marks as read, the other moves folders.
-   **Resource Waste**: Double the API calls, double the database load.

### 3. Outlook "Second Class Citizen" Problem
**File:** `WarmupInteractionService.ts` (Line 12)
**Severity:** High
**Issue:** The "Spam Rescue" logic (which is the *most valuable* part of warmup) is hardcoded to `provider: 'gmail'`.
```typescript
where: { isWarming: true, isActive: true, provider: 'gmail' }
```
**Risk:** Outlook/Office365 accounts will **never** have their emails rescued from the Spam folder. This makes the warmup tool effectively useless for building reputation on Outlook accounts, which is a major use case.

### 4. Fake Reputation & Health Scores
**Files:** `ReputationMonitor.ts`, `WarmupEngine.ts`
**Severity:** High
**Issue:** 
-   **Mocked Data**: `ReputationMonitor.checkDomain` returns `Math.random()`. Users seeing "95% Health" might actually be blacklisted.
-   **Volume-Based Score**: `WarmupEngine` calculates health purely on *volume sent*.
    ```typescript
    if (newTotal > 500) healthScore = 90; // Just sending spam gets you an 'A' grade
    ```
**Risk:** Users will trust the dashboard ("My health is 100! I'll send 5k emails!") while their domain is burning, leading to catastrophic deliverability incidents.

### 5. Quota Collision
**Issue:** 
-   **Campaigns** blindly respect `dailyLimit`.
-   **Warmup** sends based on `calculateDailyTarget` (exponential curve).
-   **The Gap**: `WarmupEngine` does not check if `Campaigns` have already exhausted the `dailyLimit`, and vice versa.
**Risk:** On a day where `dailyLimit` is 50:
    -   Campaign sends 45 emails.
    -   Warmup tries to send 20 emails.
    -   Total = 65. Protocol violation. Most providers allow a buffer, but consistently exceeding limits triggers blocks.

---

## 🛠 Reconstruction Plan

### A. Unified Warmup Engine
Delete `WarmupInteractionService` and merge its "Spam Rescue" capabilities into `WarmupEngine.ts`.
-   **One Cron**: `api/cron/warmup`.
-   **One Logic Flow**:
    1.  **Interact Phase**: Check Inbox & Spam -> Rescue -> Reply.
    2.  **Send Phase**: Check remaining quota -> Send new warmup email.

### B. "Smart" Ramp-Up
Modify `ramp-up/route.ts` to check `DailyStats`:
-   **Rule**: ONLY increase limit IF:
    -   Utilization > 80% (We actually used the previous limit).
    -   Bounce Rate < 2%.
    -   Health Score > 80.
-   **Brake**: IF Bounce Rate > 5% -> **Decrease** limit by 50%.

### C. Provider Agnostic Interactions
Refactor the "Spam Rescue" logic to work with `ImapFetchService`.
-   IMAP supports moving folders (`MOVE` command).
-   Detect "Spam" folder name dynamically (Gmail uses `[Gmail]/Spam`, Outlook uses `Junk`).

### D. Real Reputation
Integrate a real DNS check library (e.g., `dns` from Node.js) to verify SPF/DKIM records are actually present and valid, rather than mocking them.

### E. Quota Manager
Create a `QuotaService` that both Campaign and Warmup must ask for permission before sending.
-   `QuotaService.canSend(accountId, type: 'campaign' | 'warmup')`
-   Reserves capacity to prevent collisions.
