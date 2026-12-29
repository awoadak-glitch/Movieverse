import {randomBytes} from 'node:crypto';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
for(const name of ['api/media','api/catalog','api/resolve','public/app','public/playback','public/player'])execFileSync(process.execPath,['--check',name+'.js']);
for(const name of ['server/palma/domains.mjs','server/palma/client.mjs','server/palma/cookie-store.mjs','scripts/register-identity.mjs'])execFileSync(process.execPath,['--check',name]);
for(const file of ['public/index.html','server/contracts.json','public/assets/movieverse.png'])readFileSync(file);
mkdirSync('server/generated',{recursive:true});
writeFileSync('server/generated/media-key.json',JSON.stringify({key:randomBytes(32).toString('hex')}),{mode:0o600});
console.log('Movieverse web build ready');
