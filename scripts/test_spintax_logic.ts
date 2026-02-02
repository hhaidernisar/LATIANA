
import { processSpintax } from '../src/lib/spintax';
import { replaceVariables } from '../src/lib/variables';

console.log('--- Starting Spintax Tests ---');

// Test 1: Basic Spintax
const basic = "{Hi|Hello|Hey}";
const r1 = processSpintax(basic);
console.log(`1. Basic "${basic}" -> "${r1}"`);
if (!['Hi', 'Hello', 'Hey'].includes(r1)) console.error('FAIL: Basic spintax failed');

// Test 2: Nested Spintax
const nested = "{A|{B|C}}";
// Should pick A, or ({B|C} -> B or C)
const results = new Set();
for (let i = 0; i < 50; i++) results.add(processSpintax(nested));
console.log(`2. Nested "${nested}" -> found variants:`, Array.from(results));
if (!results.has('A') || (!results.has('B') && !results.has('C'))) console.error('FAIL: Nested spintax distribution suspect');

// Test 3: Variables + Spintax
const vars = "{Hi|Hello} {{name}}";
const contact = { name: "John" };
const r3 = replaceVariables(vars, contact);
console.log(`3. Vars+Spin "${vars}" -> "${r3}"`);
if (!['Hi John', 'Hello John'].includes(r3)) console.error('FAIL: Variable + Spintax failed');

// Test 4: Variable INSIDE Spintax
// Logic: replaceVariables runs first -> {Hi John|Hello} -> Hi John / Hello
const innerVar = "{Hi {{name}}|Hello}";
const r4 = replaceVariables(innerVar, contact);
console.log(`4. Inner Var "${innerVar}" -> "${r4}"`);
if (!['Hi John', 'Hello'].includes(r4)) console.error('FAIL: Inner Variable failed');

// Test 5: Broken Variable
const broken = "{Hi|Hello} {{missing}}";
const r5 = replaceVariables(broken, contact); // missing fallback default is '' (wait, code says default is '')
// replaceVariables signature: fallback: string = ''
// If fallback empty, it returns match '{{missing}}'
console.log(`5. Broken Var "${broken}" -> "${r5}"`);
// Expect: "Hi {{missing}}" or "Hello {{missing}}"
if (!r5.includes('{{missing}}')) console.error('FAIL: Broken variable handling failed');

// Test 6: Spintax with no braces
const plain = "Hello world";
const r6 = processSpintax(plain);
console.log(`6. Plain "${plain}" -> "${r6}"`);
if (r6 !== plain) console.error('FAIL: Clean text failed');

console.log('--- Tests Complete ---');
