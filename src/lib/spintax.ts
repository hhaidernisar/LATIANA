/**
 * Utility for handling Spintax (Spin Syntax)
 * Format: {Variant 1|Variant 2|Variant 3}
 * Supports nested spintax: {Hi|{Hello|Greetings}}
 */

/**
 * processSpintax
 * Parses a string containing spintax and returns a random variation.
 * 
 * @param text - The text containing spintax patterns (e.g. "{Hi|Hello} there")
 * @returns The text with a random variation selected
 */
export function processSpintax(text: string): string {
    if (!text) return '';

    if (!text) return '';
    if (!text.includes('{') || !text.includes('}')) return text;

    // Simple recursive parser
    // We scan the string. 
    // If we see '{{', we skip to '}}' (treat as literal).
    // If we see '{' (not followed by '{'), we find its matching '}' and spin it.

    let result = '';
    let i = 0;

    while (i < text.length) {
        if (text[i] === '{') {
            // Check for double brace (variable)
            if (i + 1 < text.length && text[i + 1] === '{') {
                // Found '{{', preserve it until '}}'
                result += '{{';
                i += 2;
                // Read until '}}'
                while (i < text.length) {
                    if (text[i] === '}' && i + 1 < text.length && text[i + 1] === '}') {
                        result += '}}';
                        i += 2;
                        break;
                    }
                    result += text[i];
                    i++;
                }
                continue;
            }

            // Found single '{', this is Spintax
            // Find finding matching '}' respecting nesting
            let depth = 1;
            let start = i + 1;
            let end = -1;
            let j = i + 1;

            while (j < text.length) {
                if (text[j] === '{') {
                    // Check if double brace (variable)
                    if (j + 1 < text.length && text[j + 1] === '{') {
                        // Found {{ inside spintax block. Skip entirely until }}
                        j += 2;
                        while (j < text.length) {
                            if (text[j] === '}' && j + 1 < text.length && text[j + 1] === '}') {
                                j += 1;
                                break;
                            }
                            j++;
                        }
                    } else {
                        depth++;
                    }
                } else if (text[j] === '}') {
                    depth--;
                }

                if (depth === 0) {
                    end = j;
                    break;
                }
                j++;
            }

            if (end !== -1) {
                // We found a complete spintax block: text.substring(start, end)
                // Inside content might have nested spintax or variables
                const content = text.substring(start, end);

                // Split by '|' but strictly at the top level
                // We need a helper to split respecting braces
                const variants = splitVariants(content);
                const randomVariant = variants[Math.floor(Math.random() * variants.length)];

                // Recursively process the chosen variant
                result += processSpintax(randomVariant);

                i = end + 1;
            } else {
                // Unclosed brace, treat as literal
                result += '{';
                i++;
            }

        } else {
            result += text[i];
            i++;
        }
    }

    return result;
}

function splitVariants(content: string): string[] {
    const variants: string[] = [];
    let current = '';
    let depth = 0;
    let i = 0;

    while (i < content.length) {
        if (content[i] === '{') {
            if (i + 1 < content.length && content[i + 1] === '{') {
                current += '{{';
                i += 2;
                continue;
            }
            depth++;
            current += '{';
        } else if (content[i] === '}') {
            if (i + 1 < content.length && content[i + 1] === '}') {
                current += '}}';
                i += 2;
                continue;
            }
            depth--;
            current += '}';
        } else if (content[i] === '|' && depth === 0) {
            variants.push(current);
            current = '';
        } else {
            current += content[i];
        }
        i++;
    }
    variants.push(current);
    return variants;
}

/**
 * countVariants
 * Estimates the number of possible variations (approximate for simple cases)
 */
export function countVariants(text: string): number {
    // This is a complex problem for nested spintax, 
    // simply returning 1 if no spintax, or >1 if present for now.
    if (!text) return 0;
    return text.includes('{') && text.includes('|') && text.includes('}') ? 2 : 1;
}
