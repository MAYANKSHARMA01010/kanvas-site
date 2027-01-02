import puppeteer from 'puppeteer-core';
import lighthouse, {desktopConfig} from 'lighthouse';
import {spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import {writeFileSync,readFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
const exec=promisify(execFile);
const root=process.cwd();
const evidence='/Users/mayanksharma/.no-mistakes/evidence/01MB97FHKS92ZE3390HEPSAYR6';
const versions=['upstream','candidate'];
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const output={};
const record=(key,data)=>{ output[key]=data; writeFileSync(evidence+'/'+process.argv.slice(2).join('-')+'-measurements.json',JSON.stringify(output,null,2)); console.log(key,JSON.stringify(data)); };
const server=spawn('python3',['-m','http.server','0','--bind','127.0.0.1','--directory','.phase'],{stdio:['ignore','pipe','inherit']});
const origin=await new Promise((resolve,reject)=>{
 server.once('error',reject); server.once('exit',reject);
 server.stdout.once('data',d=>resolve('http://127.0.0.1:'+String(d).match(/port (\d+)/)[1]));
});
const url=v=>origin+'/'+v+'/public/';
// Serve each production build at the root of its own localhost origin.
let servers=[];
let browser;
const axi=(...args)=>exec(root+'/.phase/tools/node_modules/.bin/chrome-devtools-axi',args,{env:{
 ...process.env, PATH:root+'/.phase/tools/node_modules/node/bin:'+process.env.PATH, HOME:root+'/.phase/profile-home', XDG_CONFIG_HOME:root+'/.phase/profile-home', XDG_CACHE_HOME:root+'/.phase/cache',
 CHROME_DEVTOOLS_AXI_SESSION:'logo-test', CHROME_DEVTOOLS_AXI_PORT:'19857',
 CHROME_DEVTOOLS_AXI_BROWSER_URL:new URL(browser.wsEndpoint()).origin.replace('ws:','http:'),
 CHROME_DEVTOOLS_AXI_MCP_PATH:root+'/.phase/tools/node_modules/.bin/chrome-devtools-mcp'
},timeout:35000});
try {
 const urls={};
 for (const v of versions) {
  const child=spawn('python3',['-m','http.server','0','--bind','127.0.0.1','--directory','.phase/'+v+'/public'],{stdio:['ignore','pipe','ignore']});
  servers.push(child);
  urls[v]=await new Promise((resolve,reject)=>{child.once('error',reject); child.once('exit',reject); child.stdout.once('data',d=>resolve('http://127.0.0.1:'+String(d).match(/port (\d+)/)[1]+'/'));});
 }
 browser=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',userDataDir:root+'/.phase/chrome-'+process.argv.slice(2).join('-'),args:['--disable-crash-reporter','--no-default-browser-check','--disable-dev-shm-usage','--disable-gpu','--disable-background-networking']});
 console.log(await browser.version());
 if(process.argv[2]==='axi') try { console.log((await axi('open',urls.candidate)).stdout.slice(0,350)); } catch(error) {console.log('axi:',error.message);} finally { try { await axi('stop'); } catch(error) {console.log('axi stop:',error.message);} }
 async function load(page,v) {
  page.on('pageerror',err=>console.log(v,'page error',err.message));
  await page.goto(urls[v],{waitUntil:'load',timeout:45000});
  await page.waitForSelector('.scroll-piece-anchor',{timeout:12000});
 }
 async function scroll(page,marker,delta=0){
  await page.evaluate((marker,delta)=>{
   const section=document.querySelector('.browser');
   window.scrollTo({top:section.getBoundingClientRect().top+scrollY-innerHeight*marker+delta,behavior:'instant'});
  },marker,delta);
  await wait(300);
 }
 async function state(page){
  return page.evaluate(()=>{
   const float=document.querySelector('.reunited-float');
   const wrapper=document.querySelector('.reunited-position')||float;
   const body=document.querySelector('.browser-body-inner');
   const shell=document.querySelector('.browser-shell');
   const stages=[...document.querySelectorAll('.scroll-piece-stage')];
   return {viewport:innerWidth, scroll:scrollY, disclosure:document.querySelector('details.example-manifest').open,
    browserTop:document.querySelector('.browser').getBoundingClientRect().top,
    stageWidths:stages.map(s=>s.getBoundingClientRect().width),
    blurs:stages.map(s=>s.style.filter),
    pieceOpacity:stages.map(s=>Number(getComputedStyle(s.parentElement).opacity)),
    overlap:stages.map(s=>{
     const a=s.getBoundingClientRect();
     return [...document.querySelectorAll('.glass,.glass--dark')].some(g=>{
      const b=g.getBoundingClientRect();
      return a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top;
     });
    }),
    trigger:ScrollTrigger.getAll().filter(t=>t.trigger===document.querySelector('.browser')).map(t=>[t.start,t.end,t.progress]),
    bodyScale:Number(getComputedStyle(body).scale),
    shellScale:gsap.getProperty(shell,'scaleX'), width:wrapper.getBoundingClientRect().width,
    opacity:Number(getComputedStyle(float).opacity),
    visible:float.getBoundingClientRect().top<innerHeight && float.getBoundingClientRect().bottom>0};
  });
 }
 if(process.argv[2]==='desktop') for(const v of [process.argv[3]]) {
  const page=await browser.newPage();
  await page.setViewport({width:1440,height:900});
  
  await page.evaluateOnNewDocument(()=>{
   const original=Element.prototype.getBoundingClientRect;
   Element.prototype.getBoundingClientRect=function() {
    if (!this.matches('.scroll-piece-stage,.glass,.glass--dark,.reunited-float,.reunited-position,.browser-shell')) return original.call(this);
    performance.mark('rect:start');
    try { return original.call(this); } finally {performance.mark('rect:end');}
   };
  });
  await page.tracing.start({categories:['devtools.timeline','disabled-by-default-devtools.timeline','blink.user_timing']});
  await load(page,v);
  await page.mouse.move(660,310); await page.mouse.move(780,380,{steps:10});
  const top=await page.$eval('.browser',e=>e.getBoundingClientRect().top+scrollY);
  let blur=null;
  for(let i=0;i<44;i++){
   await page.mouse.wheel({deltaY:Math.round((top+50)/44)}); await wait(105);
   const s=await state(page);
   if(!blur && s.blurs.some((b,i)=>b==='blur(2px)' && s.pieceOpacity[i]>0 && s.overlap[i])){
    blur=s; await page.screenshot({path:evidence+'/'+v+'-desktop-overlap.png'});
   }
  }
  await page.setViewport({width:1210,height:850}); await wait(450);
  await scroll(page,.09);
  const settled=await state(page);
  await page.screenshot({path:evidence+'/'+v+'-desktop-settled.png'});
  const data=Buffer.from(await page.tracing.stop());
  writeFileSync(evidence+'/'+v+'-chrome-trace.json.gz',gzipSync(data));
  const events=JSON.parse(data).traceEvents;
  const depth=new Map(); let reads=0, layouts=0;
  for (const e of events.sort((a,b)=>a.ts-b.ts)){
   const k=e.pid+':'+e.tid;
   if(e.name==='rect:start'){depth.set(k,(depth.get(k)||0)+1); reads++;}
   if(e.name==='rect:end')depth.set(k,(depth.get(k)||0)-1);
   if(e.name==='Layout'&&e.ph==='X'&&depth.get(k)>0)layouts++;
  }
  record(v+' desktop',{reads,layouts,blur,settled});
  await page.close();
 }
 if(process.argv[2]==='mobile') for(const v of [process.argv[3]]){
  for(const open of [process.argv[4]==='open']){
   const page=await browser.newPage();
   await page.setViewport({width:392,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:1});
   await load(page,v);
   if(open){await page.tap('details.example-manifest summary'); await wait(400);}
   for(const [index,width] of [392,480,392].entries()){
    if(index){
     await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
     await wait(350);
     await page.setViewport({width,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:1});
     await wait(650);
    }
    await scroll(page,.4,-2); const before=await state(page);
    await scroll(page,.4,2); const after=await state(page);
    if(v==='candidate') await page.screenshot({path:evidence+'/mobile-'+open+'-'+width+'-'+index+'-handoff.png'});
    await scroll(page,.09); const settled=await state(page);
    if(v==='candidate') await page.screenshot({path:evidence+'/mobile-'+open+'-'+width+'-'+index+'-settled.png'});
    record(v+' mobile '+open+' '+width+' '+index,{before,after,settled});
   }
   await page.close();
  }
 }
 if(process.argv[2]==='lighthouse') for(const v of [process.argv[3]]){
  const isolated=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',userDataDir:root+'/.phase/lh-'+v});
  try {
   const port=Number(new URL(isolated.wsEndpoint()).port);
   const result=await lighthouse(urls[v],{port,output:['html','json'],logLevel:'error'},desktopConfig);
   const lhr=result.lhr;
   const forced=lhr.audits['forced-reflow-insight']||lhr.audits['forced-reflow'];
   writeFileSync(evidence+'/'+v+'-lighthouse.html',result.report[0]);
   writeFileSync(evidence+'/'+v+'-lighthouse.json',result.report[1]);
   record(v+' lighthouse',{version:lhr.lighthouseVersion,performance:lhr.categories.performance.score,forced:forced&&{score:forced.score,displayValue:forced.displayValue,details:forced.details},runtimeError:lhr.runtimeError,warnings:lhr.runWarnings});
   if(lhr.runtimeError || lhr.configSettings.formFactor!=='desktop')process.exitCode=1;
  } finally {await isolated.close();}
 }
} finally {
 if(browser) await browser.close();
 await Promise.all([...servers,server].map(child=>child.exitCode!==null?null:new Promise(resolve=>{child.once('exit',resolve); child.kill();})));
}
