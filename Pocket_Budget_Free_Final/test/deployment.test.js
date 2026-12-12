import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const manifest=readFileSync(new URL('../render.yaml',import.meta.url),'utf8');
test('Render blueprint only provisions a free web service',()=>{
 assert.match(manifest,/type:\s*web/);
 assert.match(manifest,/plan:\s*free/);
 assert.doesNotMatch(manifest,/type:\s*cron|^databases:|plan:\s*(starter|basic-256mb)/m);
});
test('external private database is required',()=>{
 assert.match(manifest,/- key: DATABASE_URL\n\s+sync: false/);
 assert.match(manifest,/- key: TOKEN_ENCRYPTION_KEY\n\s+sync: false/);
});
