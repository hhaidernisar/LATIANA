
import { SpamScoreService } from '../src/lib/services/deliverability/SpamScoreService';

const service = new SpamScoreService();

function testCase(name: string, subject: string, body: string) {
    console.log(`\n--- Test Case: ${name} ---`);
    console.log(`Subject: ${subject}`);
    const result = service.calculateSpamScore(subject, body);
    console.log('Result:', JSON.stringify(result, null, 2));
}

// 1. Clean Email
testCase('Clean Email', 'Meeting Request', 'Hi, can we meet tomorrow at 10am? Thanks.');

// 2. All Caps Subject
testCase('All Caps Subject', 'URGENT NOTICE', 'Please reply.');

// 3. Spam Words in Subject
testCase('Spam Words Subject', 'Apply now for free money', 'Details inside.');

// 4. CAPS in Body
testCase('SHOUTING Body', 'Hello', 'I AM SCREAMING AT YOU BECAUSE IT IS VERY URGENT AND IMPORTANT AND YOU MUST READ THIS NOW!!!');

// 5. Shortener
testCase('Link Shortener', 'Check this out', 'Click here: https://bit.ly/12345');

// 6. IP Address Link
testCase('IP Link', 'Login now', 'Go to http://192.168.1.1/login');

// 7. Combo of bad things
testCase('Spam Combo', 'FREE CASH NOW', 'CLICK HERE http://bit.ly/cash TO GET MILLIONS!!! URGENT APPLY NOW!!');
