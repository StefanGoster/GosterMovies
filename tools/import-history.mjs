import { readFileSync } from 'node:fs';
import { library } from '../server/library.mjs';
if (process.argv.length !== 3) throw Error('Usage: node tools/import-history.mjs path-to-backup.json');
const counts = library('.private').importBackup(readFileSync(process.argv[2], 'utf8'));
console.log('Imported and verified', counts.watched, 'watched and', counts.possible, 'possibly watched.');
