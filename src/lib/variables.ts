/**
 * Utility functions for replacing variables in email templates
 */
import { processSpintax } from './spintax';

export interface ContactData {
    firstName?: string;
    lastName?: string;
    email?: string;
    company?: string;
    jobTitle?: string;
    position?: string;
    phone?: string;
    website?: string;
    linkedIn?: string;
    location?: string;
    industry?: string;
    [key: string]: any; // Allow custom fields
}

/**
 * Replace template variables with actual contact data
 * Variables format: {{variableName}}
 * 
 * @param text - Text containing variables to replace
 * @param contactData - Object containing contact data (can include yourEmailName for sender name)
 * @param fallback - Fallback text for missing variables (default: empty string)
 * @returns Text with variables replaced
 */
export function replaceVariables(
    text: string,
    contactData: ContactData,
    fallback: string = ''
): string {
    if (!text) return '';

    // Regex Explanation:
    // {{                 Match opening brackets
    // \s*                Allow spaces
    // ([\w\.]+)          Match variable name (alphanumeric + dots for nested fields) -> Group 1
    // (?:\|([^}]+))?     Non-capturing group for fallback (starts with |, then anything until }) -> Group 2
    // \s*                Allow spaces
    // }}                 Match closing brackets
    const regex = /\{\{\s*([\w\.]+)(?:\|([^}]+))?\s*\}\}/g;

    const replacedText = text.replace(regex, (match, variableName, localFallback) => {
        // Handle nested fields (e.g., custom.fieldName)
        const keys = variableName.split('.');
        let value: any = contactData;

        for (const key of keys) {
            if (value && typeof value === 'object' && key in value) {
                value = value[key];
            } else {
                value = undefined;
                break;
            }
        }

        // Special handling for 'firstName' to support capitalisation? (User didn't ask, but good to have)
        // If value exists and is not empty
        if (value !== undefined && value !== null && value !== '') {
            return String(value);
        }

        // Return local fallback (if defined in {{var|fallback}}) or global fallback
        // Note: localFallback can be empty string if user wrote {{var|}}
        if (localFallback !== undefined) {
            return localFallback;
        }

        // If no value and no local fallback, use global fallback or keep original match?
        // Usually, keep match if strict, or use empty/global fallback.
        // The original code used global fallback or match.
        // User requested "Fallback values: {{firstName|there}}".
        return fallback || match;
    });

    return processSpintax(replacedText);
}

/**
 * Extract all variables from a text
 * @param text - Text to extract variables from
 * @returns Array of variable names (without braces)
 */
export function extractVariables(text: string): string[] {
    if (!text) return [];

    const matches = text.match(/\{\{(\w+)\}\}/g);
    if (!matches) return [];

    return matches.map(match => match.replace(/\{\{|\}\}/g, ''));
}

/**
 * Check if text contains any variables
 * @param text - Text to check
 * @returns True if text contains variables
 */
export function hasVariables(text: string): boolean {
    if (!text) return false;
    return /\{\{\w+\}\}/.test(text);
}

/**
 * Preview email with sample data
 * @param subject - Email subject
 * @param body - Email body
 * @param contactData - Contact data for replacement
 * @returns Object with replaced subject and body
 */
export function previewEmail(
    subject: string,
    body: string,
    contactData: ContactData
): { subject: string; body: string } {
    return {
        subject: replaceVariables(subject, contactData, '[Not Set]'),
        body: replaceVariables(body, contactData, '[Not Set]'),
    };
}
