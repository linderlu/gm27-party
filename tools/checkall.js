const vm=require('vm'),fs=require('fs');const ctx={window:{}};vm.createContext(ctx);
for(const f of ['four-words','charades','consonant','music','friends','five-seconds']){try{vm.runInContext(fs.readFileSync(__dirname+'/../data/'+f+'.js','utf8'),ctx)}catch(e){console.log('ERR',f,e.message)}}
const D=ctx.window.GM_DATA;const lines=s=>s.split('\n').map(x=>x.trim()).filter(Boolean);
function rep(name,obj){let tot=0;const seen=new Map();const dups=[];for(const[c,s]of Object.entries(obj)){const L=lines(s);let k=0;for(const x of L){const key=x.replace(/\s/g,'');if(seen.has(key)){dups.push(x+'['+seen.get(key)+'/'+c+']');continue}seen.set(key,c);k++}tot+=k;process.stdout.write(c+':'+k+' ')}console.log('\n'+name,'TOTAL',tot,'DUPS',dups.join(', '))}
rep('charades',D.charades);rep('consonant',D.consonant);rep('friends',D.friends);if(D.fiveSeconds)rep('five',D.fiveSeconds);
const M=lines(D.music).map(l=>l.split('|'));const ms=new Set();const md=[];let bad=[];for(const m of M){if(m.length!==4)bad.push(m.join('|'));const k=m[0]+'|'+m[1];if(ms.has(k))md.push(k);ms.add(k)}
console.log('music TOTAL',ms.size,'DUPS',md,'BAD',bad);const ar=new Set(M.map(m=>m[1]));console.log('artists',ar.size);
