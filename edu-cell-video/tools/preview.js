// usage: node tools/preview.js outdir t1 t2 ...   (renders 540x960 previews)
const {chromium}=require('playwright');
(async()=>{
 const [out,...ts]=process.argv.slice(2);
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const p=await b.newPage({viewport:{width:1080,height:1920},deviceScaleFactor:.5});
 p.on('pageerror',e=>console.log('PAGEERR',e.message));p.on('console',m=>{if(m.type()==='error')console.log('CONSOLE',m.text())});
 await p.goto('http://localhost:8765/src/index.html?pr=.5');
 await p.waitForFunction('window.ready||window.loadError',null,{timeout:120000});
 const le=await p.evaluate('window.loadError');if(le){console.log(le);process.exit(1)}
 for(const t of ts){await p.evaluate(t=>renderAt(+t),t);await p.screenshot({path:`${out}/t${(+t).toFixed(2).padStart(6,'0')}.png`});}
 await b.close();
})();
