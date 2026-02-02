
export interface SpamScoreResult {
    score: number; // 0-10, 10 is worst
    likelihood: 'LOW' | 'MEDIUM' | 'HIGH';
    issues: string[];
}

const SPAM_WORDS = [
    // Urgency
    'urgent', 'act now', 'buy now', 'click here', 'last chance', 'limited time', 'call now', 'apply now',
    'instant', 'immediately', 'expires', 'once in a lifetime', 'exclusive deal',
    // Money / Financial
    'cash', 'money', 'free', 'guarantee', 'winner', 'credit', 'loan', 'mortgage', 'refinance', 'debt',
    'financial freedom', 'risk-free', '100% free', 'bonus', 'earnings', 'investment', 'lowest price',
    'save big', 'million', 'billion', 'refund', 'casino', 'bitcoin', 'cryptocurrency',
    // Marketing / Spammy
    'marketing solution', 'leads', 'cheap', 'click below', 'subscribe', 'dear friend', 'hello friend',
    'opt in', 'opt-in', 'unsolicited', 'bulk email', 'direct marketing', 'increase sales',
    'eliminate bad credit', 'get paid', 'internet marketing', 'online marketing',
    // Medical / Health
    'weight loss', 'lose weight', 'cure', 'viagra', 'remedy', 'hair loss', 'medicine',
    // Employment / Biz Opp
    'be your own boss', 'home based', 'work from home', 'make money', 'online biz', 'opportunity',
    // Legal
    'beneficiary', 'inheritance', 'legal notice'
];

const BLACKLISTED_DOMAINS = [
    'bit.ly', 'tinyurl.com', 'goo.gl', 'ow.ly', 't.co', 'is.gd', 'buff.ly',
    'adf.ly', 'bit.do', 'tiny.cc', 'rebrand.ly', 'cutt.ly', 'clck.ru',
    'short.gy', 'link.tree'
];

export class SpamScoreService {
    calculateSpamScore(subject: string, body: string): SpamScoreResult {
        let score = 0;
        const issues: string[] = [];

        const lowerSubject = subject.toLowerCase() || '';
        const lowerBody = body.toLowerCase() || '';

        // ==========================================================
        // 1. Subject checks
        // ==========================================================
        if (subject.length === 0) {
            score += 2;
            issues.push('Missing subject line');
        }

        if (subject === subject.toUpperCase() && subject.length > 5 && /[A-Z]/.test(subject)) {
            score += 3;
            issues.push('Subject is all caps');
        }

        if (subject.includes('$$$') || subject.includes('!!!') || subject.includes('***')) {
            score += 2;
            issues.push('Subject contains excessive punctuation/symbols');
        }

        const foundSubjectSpamWords = SPAM_WORDS.filter(w => lowerSubject.includes(w));
        if (foundSubjectSpamWords.length > 0) {
            const points = foundSubjectSpamWords.length * 1.5;
            score += points;
            issues.push(`Subject contains spammy words: ${foundSubjectSpamWords.slice(0, 3).join(', ')}`);
        }

        // ==========================================================
        // 2. Body Heuristics
        // ==========================================================

        // A. Caps Ratio check (SHOUTING)
        // Count letters only to avoid skew from HTML chars if raw html passed, usually body is text/html mixte
        // We attempt to strip tags roughly for text analysis
        const textOnly = body.replace(/<[^>]*>/g, ' ');
        const letters = textOnly.replace(/[^a-zA-Z]/g, '');
        if (letters.length > 20) {
            const upperCount = letters.split('').filter(c => c === c.toUpperCase()).length;
            const ratio = upperCount / letters.length;
            if (ratio > 0.45) { // Strict but fair
                score += 3;
                issues.push('Email body contains excessive capital letters (>45%)');
            }
        }

        if (textOnly.length < 50 && textOnly.length > 0) {
            score += 1;
            issues.push('Email body is too short (low content)');
        }

        // B. Spam Words in Body
        const foundBodySpamWords = SPAM_WORDS.filter(w => lowerBody.includes(w));
        if (foundBodySpamWords.length > 2) {
            score += 2; // Flat penalty for multiple words
            if (foundBodySpamWords.length > 5) score += 2; // Extra penalty for spam stuffing
            issues.push(`Body contains spam triggers: ${foundBodySpamWords.slice(0, 3).join(', ')}...`);
        }

        // ==========================================================
        // 3. Link Analysis (Technical)
        // ==========================================================

        // Extract URLs
        const urlRegex = /(https?:\/\/[^\s<"']+)/g;
        const matches = body.match(urlRegex) || [];

        // Shortener / Blacklist Check
        let hasBlacklisted = false;
        let hasIpLink = false;
        let httpCount = 0;

        for (const url of matches) {
            const lowerUrl = url.toLowerCase();

            // Check http vs https
            if (lowerUrl.startsWith('http:')) {
                httpCount++;
            }

            // Check hostname (basic parsing)
            try {
                const hostname = new URL(url).hostname;

                // IP Address check (simple regex for ipv4)
                if (/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname)) {
                    hasIpLink = true;
                }

                // Blacklist check
                if (BLACKLISTED_DOMAINS.some(d => hostname.endsWith(d))) {
                    hasBlacklisted = true;
                }
            } catch (e) {
                // Invalid URL - potential spam or malformed
            }
        }

        if (hasBlacklisted) {
            score += 4;
            issues.push('Contains URL shorteners or blacklisted domains (high spam risk)');
        }

        if (hasIpLink) {
            score += 5;
            issues.push('Contains direct IP address links (extremely suspicious)');
        }

        if (httpCount > 0) {
            score += 1;
            issues.push('Contains insecure HTTP links (use HTTPS)');
        }

        if (matches.length > 5 && textOnly.length < 500) {
            score += 2;
            issues.push('High link-to-text density');
        }


        // ==========================================================
        // 4. HTML/Scripting
        // ==========================================================
        if (lowerBody.includes('<script') || lowerBody.includes('javascript:')) {
            score += 5;
            issues.push('Contains potentially dangerous scripts');
        }

        // Cap score at 10
        score = Math.min(score, 10);

        let likelihood: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';
        if (score >= 4) likelihood = 'MEDIUM';
        if (score >= 7) likelihood = 'HIGH';

        return {
            score,
            likelihood,
            issues
        };
    }
}
