import crypto from 'crypto';

const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'default-key-change-in-production-32'; // Must be 32 chars
const ALGORITHM = 'aes-256-cbc';

export function encrypt(text: string): string {
    const key = Buffer.from(ENCRYPTION_KEY.padEnd(32, '0').slice(0, 32));
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    let encrypted = cipher.update(text);
    encrypted = Buffer.concat([encrypted, cipher.final()]);
    return iv.toString('hex') + ':' + encrypted.toString('hex');
}

export function decrypt(text: string): string {
    const textParts = text.split(':');
    const iv = Buffer.from(textParts.shift()!, 'hex');
    const encryptedText = Buffer.from(textParts.join(':'), 'hex');
    const key = Buffer.from(ENCRYPTION_KEY.padEnd(32, '0').slice(0, 32));
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    let decrypted = decipher.update(encryptedText);
    decrypted = Buffer.concat([decrypted, decipher.final()]);
    return decrypted.toString();
}

export function isEncrypted(text: string): boolean {
    if (!text || typeof text !== 'string') return false;
    const parts = text.split(':');
    if (parts.length !== 2) return false;
    // IV (16 bytes) is 32 hex chars.
    const iv = parts[0];
    const content = parts[1];
    const hexRegex = /^[0-9a-fA-F]+$/;
    return iv.length === 32 && hexRegex.test(iv) && hexRegex.test(content);
}