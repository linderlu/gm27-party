const vm=require('vm'),fs=require('fs');const ctx={window:{}};vm.createContext(ctx);
vm.runInContext(fs.readFileSync(process.argv[2],'utf8'),ctx);
const d=ctx.window.GM_DATA.fourWords;const seen=new Map();let bad=[],dup=[],n=0;
for(const [c,s] of Object.entries(d)){const w=s.split(/\s+/).filter(Boolean);let k=0;
for(const x of w){if(!/^[가-힣]{4}$/.test(x.replace(/\s/g,''))){bad.push(c+':'+x);continue}
if(seen.has(x)){dup.push(x+'('+seen.get(x)+'/'+c+')');continue}seen.set(x,c);k++;n++}
console.log(c,k)}
console.log('TOTAL',n);console.log('BAD',bad.join(' '));console.log('DUP',dup.join(' '));
