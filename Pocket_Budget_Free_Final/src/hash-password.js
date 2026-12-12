import { scryptSync,randomBytes } from 'node:crypto';
const password=process.argv.slice(2).join(' ');
if(!password||password.length<14){console.error('Usage: npm run password-hash -- "a private password at least 14 characters"');process.exit(1)}
const salt=randomBytes(16).toString('hex');console.log(`${salt}:${scryptSync(password,salt,64).toString('hex')}`);
