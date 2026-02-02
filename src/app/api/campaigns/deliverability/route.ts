import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

// Calculate deliverability score based on email content
function calculateDeliverabilityScore(subject: string, body: string) {
    let score = 100;
    const issues: string[] = [];

    // Check subject line
    const subjectLength = subject.length;
    if (subjectLength < 20) {
        score -= 10;
        issues.push('Subject line is too short (recommended: 20-50 characters)');
    } else if (subjectLength > 70) {
        score -= 10;
        issues.push('Subject line is too long (recommended: 20-50 characters)');
    }

    // Check for spam trigger words in subject
    const spamWords = ['free', 'act now', 'limited time', 'click here', 'buy now', 'guarantee', '100%', 'winner', 'cash', 'urgent'];
    const subjectLower = subject.toLowerCase();
    const spamWordsFound = spamWords.filter(word => subjectLower.includes(word));
    if (spamWordsFound.length > 0) {
        score -= spamWordsFound.length * 5;
        issues.push(`Spam trigger words detected in subject: ${spamWordsFound.join(', ')}`);
    }

    // Check for excessive capitalization
    const capsRatio = (subject.match(/[A-Z]/g) || []).length / subject.length;
    if (capsRatio > 0.5) {
        score -= 15;
        issues.push('Too many capital letters in subject (looks spammy)');
    }

    // Check body length
    const bodyLength = body.length;
    if (bodyLength < 50) {
        score -= 10;
        issues.push('Email body is too short (recommended: at least 50 characters)');
    } else if (bodyLength > 2000) {
        score -= 5;
        issues.push('Email body is very long (consider making it more concise)');
    }

    // Check for spam trigger words in body
    const bodyLower = body.toLowerCase();
    const bodySpamWords = spamWords.filter(word => bodyLower.includes(word));
    if (bodySpamWords.length > 0) {
        score -= bodySpamWords.length * 3;
        issues.push(`Spam trigger words detected in body: ${bodySpamWords.join(', ')}`);
    }

    // Check for excessive links
    const linkCount = (body.match(/https?:\/\//g) || []).length;
    if (linkCount > 3) {
        score -= (linkCount - 3) * 5;
        issues.push(`Too many links (${linkCount} found, recommended: 1-3)`);
    }

    // Check for personalization variables
    const hasPersonalization = /\{\{.*?\}\}/.test(body) || /\{.*?\}/.test(body);
    if (!hasPersonalization) {
        score -= 5;
        issues.push('No personalization variables detected (recommended: use {{firstName}}, etc.)');
    }

    // Ensure score doesn't go below 0
    score = Math.max(0, score);

    // Determine rating
    let rating: string;
    if (score >= 90) rating = 'Excellent';
    else if (score >= 80) rating = 'Good';
    else if (score >= 70) rating = 'Fair';
    else rating = 'Poor';

    return {
        score,
        rating,
        issues,
        recommendations: generateRecommendations(score, issues)
    };
}

function generateRecommendations(score: number, issues: string[]): string[] {
    const recommendations: string[] = [];

    if (score < 90) {
        if (issues.some(i => i.includes('subject'))) {
            recommendations.push('Keep subject line between 20-50 characters');
            recommendations.push('Avoid spam trigger words like "free", "urgent", "limited time"');
        }
        if (issues.some(i => i.includes('capital'))) {
            recommendations.push('Use proper capitalization (avoid ALL CAPS)');
        }
        if (issues.some(i => i.includes('body'))) {
            recommendations.push('Make email body clear and concise (50-500 words)');
        }
        if (issues.some(i => i.includes('links'))) {
            recommendations.push('Limit links to 1-3 per email');
        }
        if (issues.some(i => i.includes('personalization'))) {
            recommendations.push('Add personalization variables like {{firstName}} or {{company}}');
        }
    }

    // General best practices
    if (score < 80) {
        recommendations.push('Include a clear call-to-action');
        recommendations.push('Make sure email provides value to the recipient');
        recommendations.push('Test your email with different email providers');
    }

    return recommendations;
}

// POST - Check email deliverability
export async function POST(request: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const user = { ...session.user, uid: session.user.id };

    try {
        const { subject, body } = await request.json();

        if (!subject || !body) {
            return NextResponse.json(
                { error: 'Subject and body are required' },
                { status: 400 }
            );
        }

        const result = calculateDeliverabilityScore(subject, body);

        return NextResponse.json({
            success: true,
            ...result
        });
    } catch (error) {
        console.error('Deliverability check error:', error);
        return NextResponse.json(
            { error: 'Failed to check deliverability' },
            { status: 500 }
        );
    }
}
