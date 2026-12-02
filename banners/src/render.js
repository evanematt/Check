const { chromium } = require('playwright');
const dir=process.argv[2];
(async()=>{const b=await chromium.launch();
for (const [v,w,h] of [['wide',1920,1080],['tall',1080,1350]]){
const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:2});
await p.goto('file://'+dir+'/banner.html?v='+v);await p.waitForLoadState('networkidle');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(500);
await p.screenshot({path:`${dir}/banner_${v}.png`});await p.close();}
await b.close();})();
