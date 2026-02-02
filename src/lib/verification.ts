import dns from 'dns';
import { promisify } from 'util';

const resolveMx = promisify(dns.resolveMx);

export type ValidationStatus = 'valid' | 'invalid' | 'unknown';

import net from 'net';

export async function verifyEmail(email: string): Promise<ValidationStatus> {
    // 1. Check format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        return 'invalid';
    }

    // 2. Check MX records
    try {
        const domain = email.split('@')[1];
        const records = await resolveMx(domain);

        if (!records || records.length === 0) {
            return 'invalid';
        }

        // 3. Deep Verification: SMTP Handshake
        // Sort by priority (lowest first)
        const sortedRecords = records.sort((a, b) => a.priority - b.priority);
        const bestMx = sortedRecords[0].exchange;

        const smtpStatus = await verifySmtp(email, bestMx);
        return smtpStatus;

    } catch (error) {
        console.error(`MX check failed for ${email}:`, error);
        return 'invalid';
    }
}

async function verifySmtp(email: string, mxHost: string): Promise<ValidationStatus> {
    return new Promise((resolve) => {
        let status: ValidationStatus = 'unknown';
        let step = 0; // 0: Connect, 1: HELO, 2: MAIL FROM, 3: RCPT TO

        const socket = net.createConnection(25, mxHost);
        socket.setTimeout(5000); // 5s timeout

        const send = (cmd: string) => {
            if (process.env.DEBUG === 'true') console.log(`[SMTP] > ${cmd}`);
            socket.write(cmd + '\r\n');
        };

        socket.on('connect', () => {
            // Wait for greeting
            if (process.env.DEBUG === 'true') console.log(`[SMTP] Connected to ${mxHost}`);
        });

        socket.on('data', (data) => {
            const response = data.toString();
            if (process.env.DEBUG === 'true') console.log(`[SMTP] < ${response.trim()}`);

            const code = parseInt(response.substring(0, 3));

            if (step === 0 && code === 220) {
                // Greeting received, send HELO
                step++;
                send(`HELO ${process.env.NEXT_PUBLIC_APP_URL ? new URL(process.env.NEXT_PUBLIC_APP_URL).hostname : 'localhost'}`);
            } else if (step === 1 && code === 250) {
                // HELO accepted, send MAIL FROM
                step++;
                // Use a generic sender or one from config. Some servers reject empty/fake senders.
                send(`MAIL FROM: <verify@${process.env.NEXT_PUBLIC_APP_URL ? new URL(process.env.NEXT_PUBLIC_APP_URL).hostname : 'example.com'}>`);
            } else if (step === 2 && code === 250) {
                // MAIL FROM accepted, send RCPT TO (This is the real check)
                step++;
                send(`RCPT TO: <${email}>`);
            } else if (step === 3) {
                // Result of RCPT TO
                if (code === 250) {
                    status = 'valid';
                } else if (code >= 500 && code < 600) {
                    status = 'invalid'; // 550 User unknown
                } else {
                    status = 'unknown'; // Greylisting or temporary error
                }
                socket.end(); // We are done
            } else {
                // Unexpected code, maybe error or blocking
                if (code >= 400) {
                    // status = 'd' ? 'unknown' : 'invalid'; // Removed dead code
                    // conservatively return unknown for 4xx (temp fail), invalid for 5xx
                    status = code >= 500 ? 'invalid' : 'unknown';
                }
                socket.end();
            }
        });

        socket.on('error', (err) => {
            console.error(`[SMTP] Error verifying ${email} on ${mxHost}:`, err.message);
            resolve('unknown'); // Network error = unknown
        });

        socket.on('timeout', () => {
            console.error(`[SMTP] Timeout verifying ${email} on ${mxHost}`);
            socket.destroy();
            resolve('unknown');
        });

        socket.on('close', () => {
            resolve(status);
        });
    });
}
