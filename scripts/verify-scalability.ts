
// Mock interfaces
interface EmailAccount {
    id: string;
    email: string;
    dailyLimit: number;
}

interface CampaignContact {
    id: string;
    assignedEmailAccountId?: string | null;
    variantAssignments?: Record<string, string>;
}

// Logic Class replicating ContactProcessor logic
class RotationLogicVerifier {
    private emailAccounts: EmailAccount[];
    private sentTodayCounts: Map<string, number>;

    constructor(emailAccounts: EmailAccount[], sentTodayCounts: Map<string, number>) {
        this.emailAccounts = emailAccounts;
        this.sentTodayCounts = sentTodayCounts;
    }

    private checkLimits(account: EmailAccount): boolean {
        const sentToday = this.sentTodayCounts.get(account.id) || 0;
        return sentToday < account.dailyLimit;
    }

    public getEmailAccount(contact: CampaignContact): EmailAccount | null {
        if (contact.assignedEmailAccountId) {
            const account = this.emailAccounts.find(a => a.id === contact.assignedEmailAccountId);
            if (account) return account;
        }

        // Filter for accounts under daily limit
        const validAccounts = this.emailAccounts.filter(account => this.checkLimits(account));

        if (validAccounts.length === 0) {
            return null;
        }

        // Pick a random account from the valid ones
        const randomIndex = Math.floor(Math.random() * validAccounts.length);
        return validAccounts[randomIndex];
    }
}

// Verification Script - Scalability Test
function verify() {
    console.log('--- Starting Scalability Verification (5 Accounts, 4 Variants) ---');

    // 5 Email Accounts
    const accounts = [
        { id: 'acc1', email: 'one@test.com', dailyLimit: 100 },
        { id: 'acc2', email: 'two@test.com', dailyLimit: 100 },
        { id: 'acc3', email: 'three@test.com', dailyLimit: 100 },
        { id: 'acc4', email: 'four@test.com', dailyLimit: 100 },
        { id: 'acc5', email: 'five@test.com', dailyLimit: 100 }
    ];

    const sentCounts = new Map<string, number>();
    accounts.forEach(a => sentCounts.set(a.id, 0));

    const verifier = new RotationLogicVerifier(accounts, sentCounts);

    // Simulation: 1000 contacts, 4 Variants (A, B, C, D)
    const variants = ['A', 'B', 'C', 'D'];

    // Track stats for each combination (e.g. VarA_acc1, VarA_acc2...)
    const stats: Record<string, number> = {};

    for (let i = 0; i < 1000; i++) {
        // Round robin variants
        const variant = variants[i % variants.length];

        const contact = { id: `c${i}`, variantAssignments: { '1': variant } };

        const selectedAcc = verifier.getEmailAccount(contact);

        if (selectedAcc) {
            const key = `Var${variant}_${selectedAcc.id}`;
            stats[key] = (stats[key] || 0) + 1;
            sentCounts.set(selectedAcc.id, (sentCounts.get(selectedAcc.id) || 0) + 1);
        }
    }

    console.log('Distribution Stats (Sample):');
    console.log(stats);

    // Validation
    // 1000 sends / 4 variants = 250 per variant
    // 250 per variant / 5 accounts = ~50 sends per (Variant+Account) combo
    // We expect each buckets to be roughly 50 (e.g. 30-70 range is acceptable randomness)

    let pass = true;
    for (const v of variants) {
        for (const a of accounts) {
            const key = `Var${v}_${a.id}`;
            const count = stats[key] || 0;
            // Check if within reasonable random range (e.g., 30-70)
            if (count < 30 || count > 70) {
                console.error(`❌ SKEW DETECTED: ${key} = ${count}`);
                pass = false;
            }
        }
    }

    if (pass) {
        console.log('✅ PASS: All 20 buckets (4 variants * 5 accounts) received balanced traffic (~50 each).');
    } else {
        console.error('❌ FAIL: Some buckets were skewed.');
    }

    console.log('\n--- Scalability Verification Complete ---');
}

verify();
