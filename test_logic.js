
const accounts = [
    { id: '1', email: 'a@test.com' },
    { id: '2', email: 'b@test.com' }
];

function getAccounts(accountId) {
    return accounts.filter(acc => {
        // Simulate Prisma WHERE
        const where = {
            isActive: true,
            ...(accountId ? { id: accountId } : {})
        };

        // Manual match
        if (where.id && acc.id !== where.id) return false;
        return true;
    });
}

console.log('No accountId:', getAccounts(undefined).map(a => a.email));
console.log('accountId=1:', getAccounts('1').map(a => a.email));
console.log('accountId="":', getAccounts('').map(a => a.email));
console.log('accountId=null:', getAccounts(null).map(a => a.email));
