import {randomBytes} from 'node:crypto';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
for(const name of ['api/session','server/web-session.mjs','api/media','api/catalog','api/resolve','public/app','public/playback','public/player'])execFileSync(process.execPath,['--check',name.endsWith('.mjs')?name:name+'.js']);
for(const file of ['public/index.html','server/contracts.json','public/assets/movieverse.png'])readFileSync(file);
mkdirSync('server/generated',{recursive:true});
writeFileSync('server/generated/media-key.json',JSON.stringify({key:randomBytes(32).toString('hex')}),{mode:0o600});
writeFileSync('server/generated/channels.json',readFileSync('public/live.json'));
console.log('Movieverse web build ready');
