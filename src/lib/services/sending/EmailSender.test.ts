import { describe, it, expect, vi } from 'vitest';
import { EmailSender } from './EmailSender';

// Mock dependencies
vi.mock('@/lib/db', () => ({
    prisma: {
        emailAccount: {
            findUnique: vi.fn()
        },
        sentEmail: {
            create: vi.fn()
        },
        emailAccount: {
            update: vi.fn()
        }
    }
}));

vi.mock('@/lib/security', () => ({
    decrypt: vi.fn((val) => val) // Mock decrypt to return input
}));

describe('EmailSender', () => {

    describe('processSpintax', () => {
        it('should choose one option from spintax', () => {
            const input = "Hello {{friend|buddy|pal}}";
            const output = EmailSender.processSpintax(input);
            expect(output).toMatch(/Hello (friend|buddy|pal)/);
        });

        it('should handle multiple spintax groups', () => {
            const input = "{{Hi|Hello}} {{friend|buddy}}";
            const output = EmailSender.processSpintax(input);
            expect(output).toMatch(/(Hi|Hello) (friend|buddy)/);
        });

        it('should return original text if no spintax', () => {
            const input = "Hello world";
            expect(EmailSender.processSpintax(input)).toBe("Hello world");
        });
    });

    describe('stripHtml', () => {
        it('should remove html tags', () => {
            const input = "<p>Hello <b>World</b></p>";
            expect(EmailSender.stripHtml(input)).toBe("Hello World");
        });

        it('should convert br to newline', () => {
            const input = "Line 1<br>Line 2";
            expect(EmailSender.stripHtml(input)).toBe("Line 1\nLine 2");
        });
    });

    describe('replaceVariables', () => {
        const contact = {
            id: '123',
            email: 'test@example.com',
            firstName: 'John',
            lastName: 'Doe',
            company: 'Acme Inc',
            jobTitle: 'CEO'
        };

        it('should replace standard variables', () => {
            const text = "Hi {{firstName}}, works at {{company}}";
            const result = EmailSender.replaceVariables(text, contact, 'Sender');
            expect(result).toBe("Hi John, works at Acme Inc");
        });

        it('should fallback to empty string if missing', () => {
            const text = "Call {{phone}}";
            const result = EmailSender.replaceVariables(text, contact, 'Sender');
            expect(result).toBe("Call ");
        });

        it('should replace sender name', () => {
            const text = "Cheers, {{yourEmailName}}";
            const result = EmailSender.replaceVariables(text, contact, 'My Name');
            expect(result).toBe("Cheers, My Name");
        });
    });
});
