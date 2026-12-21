import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const api='http://127.0.0.1:3211';
test.afterEach(async({request})=>{try{await request.delete(`${api}/__test/clock`)}catch{}});
async function makeTree(request,{name,kind='family',unlockDate='2026-12-25'}){
  const response=await request.post(`${api}/api/trees`,{data:{name,kind,timezone:'Africa/Lagos',unlockDate}});
  expect(response.status()).toBe(201);return response.json();
}
async function setClock(request,now){const r=await request.post(`${api}/__test/clock`,{data:{now}});expect(r.status()).toBe(200)}
async function addMessages(request,slug,messages,reset=true){const r=await request.post(`${api}/__test/trees/${slug}/wishes/bulk`,{data:{messages,reset}});expect(r.status()).toBe(201)}

test('self-hosted fonts load in wizard, form, buttons and legal page',async({page})=>{
  const cdp=await page.context().newCDPSession(page);await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
  await page.route(/\.woff2(?:$|\?)/,route=>route.continue({url:`${route.request().url()}?launch-proof=${Date.now()}`}));
  const errors=[],fontResponses=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});page.on('request',r=>requests.push(r.url()));page.on('response',r=>{if(/\.woff2(?:$|\?)/.test(r.url()))fontResponses.push({url:r.url(),status:r.status()})});
  await page.goto('/?home=1');await page.getByRole('button',{name:/Plant your tree/}).first().click();await page.evaluate(()=>document.fonts.ready);
  const wizard=await page.evaluate(()=>({loaded:['Gloock','Newsreader','Reenie Beanie'].map(f=>document.fonts.check(`16px "${f}"`)),families:[...document.querySelectorAll('.wizard h2,.wizard label,.wizard input,.wizard button,.wizard-top')].map(e=>getComputedStyle(e).fontFamily)}));
  expect(wizard.loaded.every(Boolean)).toBe(true);expect(wizard.families.every(f=>['Gloock','Newsreader'].includes(f.split(',')[0].replaceAll('\"','').trim()))).toBe(true);
  await page.screenshot({path:'test-results/screenshots/fonts-wizard.png',fullPage:true});
  await page.getByPlaceholder('The Okafor Family').fill('Font test tree');await page.getByRole('button',{name:'Next step'}).click();await page.getByRole('button',{name:/Classic/}).click();await page.getByRole('button',{name:'Next step'}).click();await page.getByRole('button',{name:'Plant our tree'}).click();await page.getByRole('button',{name:'Enter your tree'}).last().click();await page.getByRole('button',{name:/Leave a message/}).click();
  const form=await page.evaluate(()=>[...document.querySelectorAll('.wish-dialog h2,.wish-dialog label,.wish-dialog input,.wish-dialog textarea,.wish-dialog button')].map(e=>getComputedStyle(e).fontFamily));expect(form.every(f=>['Gloock','Newsreader'].includes(f.split(',')[0].replaceAll('\"','').trim()))).toBe(true);
  await page.screenshot({path:'test-results/screenshots/fonts-message-form.png',fullPage:true});
  await page.goto('/privacy.html');await page.evaluate(()=>document.fonts.ready);await page.evaluate(()=>Promise.all(['Gloock','Newsreader','Reenie Beanie'].map(f=>document.fonts.load(`16px "${f}"`))));const legal=await page.evaluate(()=>({families:[getComputedStyle(document.querySelector('h1')).fontFamily,getComputedStyle(document.querySelector('p')).fontFamily],loaded:['Gloock','Newsreader','Reenie Beanie'].map(f=>document.fonts.check(`16px "${f}"`))}));
  expect(legal.families[0]).toContain('Gloock');expect(legal.families[1]).toContain('Newsreader');expect(legal.loaded.every(Boolean),JSON.stringify(legal)).toBe(true);expect(errors).toEqual([]);
  await page.screenshot({path:'test-results/screenshots/fonts-privacy.png',fullPage:true});
  expect(fontResponses.length).toBeGreaterThanOrEqual(2);expect(fontResponses.every(f=>new URL(f.url).origin===new URL(page.url()).origin&&f.status===200),JSON.stringify(fontResponses)).toBe(true);
  expect(requests.some(u=>/fonts\.(googleapis|gstatic)\.com/.test(u))).toBe(false);
});

test('personal-tree visitors cannot read messages after unlock; owner private link can unbox',async({page,browser,request})=>{
  const tree=await makeTree(request,{name:'Personal privacy check',kind:'personal'});const secret='PERSONAL_PRIVATE_MESSAGE_7fd2';await addMessages(request,tree.slug,[{message:secret,sealed:true},{message:'Second private note',author:'Auntie',sealed:true}]);
  const vc=await browser.newContext();const visitor=await vc.newPage();const responses=[];visitor.on('response',async r=>{if(r.url().includes('/api/trees/'))try{responses.push(await r.text())}catch{}});
  await visitor.goto(`/tree/${tree.slug}`);await expect(visitor.locator('.wish-counter')).toContainText('2');await visitor.getByRole('button',{name:/Read the wishes/}).click();await expect(visitor.getByText('A private message is waiting for the tree owner.').first()).toBeVisible();
  await expect(visitor.getByRole('button',{name:'Change the lights'})).toHaveCount(0);
  await setClock(request,'2026-12-24T23:00:00.000Z');await visitor.reload();await expect(visitor.getByRole('button',{name:'Unbox your messages'})).toHaveCount(0);await expect(visitor.getByText(secret)).toHaveCount(0);expect(responses.join('\n')).not.toContain(secret);
  const oc=await browser.newContext();const owner=await oc.newPage();await owner.goto(`/tree/${tree.slug}#owner=${tree.ownerKey}`);await owner.getByRole('button',{name:'Unbox your messages'}).click();await expect(owner.locator('.unbox-progress')).toHaveText('1 of 2');await expect(owner.getByText(secret)).toBeVisible();
  await expect(owner.getByRole('button',{name:'Change the lights'})).toBeVisible();
  await owner.getByRole('button',{name:'Next'}).click();await expect(owner.locator('.unbox-progress')).toHaveText('2 of 2');await owner.getByRole('button',{name:'Previous'}).click();await expect(owner.locator('.unbox-progress')).toHaveText('1 of 2');await owner.getByRole('button',{name:'Read all messages'}).click();await expect(owner.getByText(secret)).toBeVisible();await vc.close();await oc.close();
});

test('tree:set-unlock CLI, family unboxing, sealed-response omission, and owner removal work',async({page,browser,request})=>{
  const tree=await makeTree(request,{name:'Family unboxing check',unlockDate:'2026-12-27'});const secret='SEALED_NEVER_LEAK_3c41';await addMessages(request,tree.slug,[{message:secret,author:'Auntie',sealed:true},{message:'Anonymous sealed note',sealed:true},{message:'Third note',author:'Uncle',sealed:true}]);
  const bodies=[],networkBodies=[];let capture=true;page.on('response',async r=>{try{const body=await r.text();if(capture)networkBodies.push(body);if(r.url().includes('/api/trees/'))bodies.push(body)}catch{}});await page.goto(`/tree/${tree.slug}`);await expect(page.locator('.wish-counter')).toContainText('3');
  await expect(page.getByRole('button',{name:'Unbox your messages'})).toHaveCount(0);await expect.poll(()=>bodies.join('\n')).not.toContain(secret);
  const visitorHtml=await(await page.request.get(`/tree/${tree.slug}`)).text();expect(visitorHtml).not.toContain(secret);await expect.poll(()=>networkBodies.join('\n')).not.toContain(secret);await expect(page.locator('body')).not.toContainText(secret);
  for(const file of (await fs.readdir('dist/assets')).filter(n=>n.endsWith('.js')))expect(await fs.readFile(path.join('dist/assets',file),'utf8')).not.toContain(secret);
  const changed=spawnSync(process.execPath,['scripts/set-unlock.js',tree.slug,'2026-12-25'],{cwd:process.cwd(),encoding:'utf8',env:{...process.env,NODE_ENV:'test',DB_PATH:path.join(os.tmpdir(),'a-wish-tree-e2e-launch.sqlite')}});expect(changed.status,changed.stderr).toBe(0);expect(changed.stdout).toContain('will unlock at midnight on 2026-12-25');
  capture=false;await setClock(request,'2026-12-24T22:59:00.000Z');await page.reload();await expect(page.getByRole('button',{name:'Unbox your messages'})).toHaveCount(0);await setClock(request,'2026-12-24T23:00:00.000Z');await page.reload();await page.getByRole('button',{name:'Unbox your messages'}).click();
  await expect(page.locator('.unbox-progress')).toHaveText('1 of 3');await page.getByRole('button',{name:'Next'}).click();await expect(page.locator('.unbox-progress')).toHaveText('2 of 3');await page.getByRole('button',{name:'Previous'}).click();await page.getByRole('button',{name:'Read all messages'}).click();await expect(page.getByText(secret)).toBeVisible();
  const oc=await browser.newContext();const owner=await oc.newPage();await owner.goto(`/tree/${tree.slug}#owner=${tree.ownerKey}`);await owner.getByRole('button',{name:/Read the wishes/}).click();const card=owner.locator('.wish-card').filter({hasText:secret});await expect(card).toBeVisible();await card.locator('.remove').click();await expect(card).toHaveCount(0);await page.reload();await expect(page.locator('.wish-counter')).toContainText('2');await oc.close();
});

test('five, twenty-four, and eighty messages keep a bounded non-overlapping pile at every viewport',async({page,request})=>{
  const tree=await makeTree(request,{name:'Pile measurement tree'});const messages=Array.from({length:80},(_,i)=>({message:`Pile note ${i+1}`,author:i%2?`Sender ${i}`:'',sealed:true}));const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.goto(`/tree/${tree.slug}#owner=${tree.ownerKey}`);
  for(const count of [5,24,80]){await addMessages(request,tree.slug,messages.slice(0,count),true);await page.reload();await expect(page.locator('.message-envelope')).toHaveCount(Math.min(24,count));if(count===80){await expect(page.getByRole('button',{name:'+56 more'})).toBeVisible();await page.getByRole('button',{name:'+56 more'}).click();await expect(page.locator('.wish-card')).toHaveCount(80)}else await expect(page.locator('.pile-more')).toHaveCount(0);
    for(const [width,height] of [[390,844],[768,1024],[1440,900],[1920,1080]]){await page.setViewportSize({width,height});const g=await page.evaluate(()=>{const boxes=[...document.querySelectorAll('.message-envelope')].map(e=>e.getBoundingClientRect().toJSON()),more=document.querySelector('.pile-more')?.getBoundingClientRect().toJSON(),action=document.querySelector('.room-actions').getBoundingClientRect().toJSON(),trunk=document.querySelector('.tree-trunk').getBoundingClientRect().toJSON(),overlap=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;let pile=0,actions=0,base=0;for(let i=0;i<boxes.length;i++){if(overlap(boxes[i],action))actions++;if(overlap(boxes[i],trunk))base++;for(let j=i+1;j<boxes.length;j++)if(overlap(boxes[i],boxes[j]))pile++}return{pile,actions,base,moreActions:more&&overlap(more,action),moreTrunk:more&&overlap(more,trunk),morePile:more&&boxes.some(b=>overlap(more,b)),moreLeft:more?.left,moreRight:more?.right,moreTop:more?.top,scroll:document.documentElement.scrollWidth}});expect(g.pile).toBe(0);expect(g.actions).toBe(0);expect(g.base).toBe(0);if(count===80){expect(g.moreActions,JSON.stringify(g)).toBe(false);expect(g.moreTrunk,JSON.stringify(g)).toBe(false);expect(g.morePile,JSON.stringify(g)).toBe(false);expect(g.moreRight).toBeLessThanOrEqual(width)}expect(g.scroll).toBeLessThanOrEqual(width);await page.screenshot({path:`test-results/screenshots/pile-${count}-${width}x${height}.png`,fullPage:true})}
  }expect(errors).toEqual([]);
});

test('deleted remembered trees recover home; mistyped links show a themed not-found page',async({page})=>{
  await page.goto('/?home=1');await page.evaluate(()=>{localStorage.setItem('wish-trees',JSON.stringify(['deleted-tree-slug']));localStorage.setItem('wish-tree-last-visited','deleted-tree-slug')});await page.goto('/tree/deleted-tree-slug');await expect(page.getByText("That tree isn't there any more.")).toBeVisible();await expect(page).toHaveURL(/\?home=1$/);await page.screenshot({path:'test-results/screenshots/missing-remembered-tree.png',fullPage:true});
  await page.goto('/tree/not-a-real-tree');await expect(page.getByRole('heading',{name:"This tree isn't here."})).toBeVisible();await expect(page.getByRole('link',{name:'Back to the beginning'})).toHaveAttribute('href','/?home=1');await page.screenshot({path:'test-results/screenshots/mistyped-tree.png',fullPage:true});
});

test('named and anonymous messages survive leaving, return, and an API server restart',async({page,request})=>{
  const dbPath=path.join(os.tmpdir(),'a-wish-tree-e2e-launch.sqlite');
  const start=async()=>{
    const child=spawn(process.execPath,['scripts/e2e-child.js'],{cwd:process.cwd(),env:{...process.env,NODE_ENV:'test',PORT:'3212',DB_PATH:dbPath},stdio:'ignore'});
    for(let i=0;i<60;i++){try{if((await fetch('http://127.0.0.1:3212/api/health')).ok)return child}catch{}await new Promise(r=>setTimeout(r,250))}
    child.kill();throw new Error('Restart test server did not become ready.');
  };
  const stop=child=>new Promise(resolve=>{child.once('exit',resolve);child.kill()});
  let child=await start();
  const created=await fetch('http://127.0.0.1:3212/api/trees',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'Restarted browser tree',kind:'family',timezone:'Africa/Lagos',unlockDate:'2026-12-25'})});expect(created.status).toBe(201);const tree=await created.json();
  for(const value of [{author:'A named sender',message:'NAMED_SURVIVES_RESTART',sealed:false},{author:'',message:'ANONYMOUS_SURVIVES_RESTART',sealed:false}]){const r=await fetch(`http://127.0.0.1:3212/api/trees/${tree.slug}/wishes`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(value)});expect(r.status).toBe(201)}
  await stop(child);child=await start();
  const afterRestart=await (await fetch(`http://127.0.0.1:3212/api/trees/${tree.slug}?visitor=after-restart`)).json();expect(afterRestart.wishes).toHaveLength(2);expect(afterRestart.wishes.map(w=>w.message)).toEqual(['NAMED_SURVIVES_RESTART','ANONYMOUS_SURVIVES_RESTART']);
  await page.goto(`/tree/${tree.slug}`);await expect(page.locator('.wish-counter')).toContainText('2');await page.getByRole('button',{name:/Read the wishes/}).click();await expect(page.getByText('NAMED_SURVIVES_RESTART')).toBeVisible();await expect(page.getByText('ANONYMOUS_SURVIVES_RESTART')).toBeVisible();
  await stop(child);
});

test('wizard draft survives refresh and family and personal trees plant end to end',async({page})=>{
  await page.goto('/?home=1');await page.getByRole('button',{name:/Plant your tree/}).first().click();await page.getByPlaceholder('The Okafor Family').fill('Refresh Draft Personal');await page.getByText('A tree just for me',{exact:true}).click();await page.getByRole('button',{name:'Next step'}).click();await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('wish-tree-draft')||'{}')._step)).toBe(1);await page.reload();await page.getByRole('button',{name:/Plant your tree/}).first().click();await expect(page.getByRole('button',{name:/Classic/})).toBeVisible();await page.getByRole('button',{name:'Back'}).click();await expect(page.getByPlaceholder('The Okafor Family')).toHaveValue('Refresh Draft Personal');await expect(page.getByText('A tree just for me',{exact:true})).toBeVisible();await page.getByRole('button',{name:'Next step'}).click();await page.getByRole('button',{name:/Classic/}).click();await page.getByRole('button',{name:'Next step'}).click();await page.getByRole('button',{name:'Plant our tree'}).click();await expect(page.getByRole('heading',{name:/tree is ready/i})).toBeVisible();await page.getByRole('button',{name:'Enter your tree'}).last().click();await expect(page.locator('.tree-stage h1')).toHaveText('Refresh Draft Personal');
  await page.goto('/?home=1');await page.getByRole('button',{name:/Plant your tree/}).first().click();await page.getByPlaceholder('The Okafor Family').fill('Family Flow Tree');await page.getByRole('button',{name:'Next step'}).click();await page.getByRole('button',{name:/Snowy/}).click();await page.getByRole('button',{name:'Next step'}).click();await page.getByRole('button',{name:'Plant our tree'}).click();await expect(page.getByRole('heading',{name:/tree is ready/i})).toBeVisible();await page.getByRole('button',{name:'Enter your tree'}).last().click();await expect(page.locator('.tree-stage h1')).toHaveText('Family Flow Tree');
});

test('landing, wizard step two, tree and legal footer proof screenshots at phone and desktop sizes',async({page})=>{
  for(const [width,height] of [[390,844],[1440,900]]){
    await page.setViewportSize({width,height});await page.goto('/?home=1');await expect(page).toHaveTitle('A Wish Tree');await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content','A Wish Tree');await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute('content','A Wish Tree');const hero=await page.evaluate(()=>{const h=document.querySelector('.hero h1').getBoundingClientRect(),c=document.querySelector('.hero-copy').getBoundingClientRect(),t=document.querySelector('.hero-tree').getBoundingClientRect();return{headline:{left:h.left,right:h.right,top:h.top,bottom:h.bottom},copy:{left:c.left,right:c.right},tree:{left:t.left,right:t.right,top:t.top,bottom:t.bottom},scroll:document.documentElement.scrollWidth}});expect(hero.headline.left,JSON.stringify(hero)).toBeGreaterThanOrEqual(0);expect(hero.headline.right).toBeLessThanOrEqual(width);expect(hero.scroll).toBeLessThanOrEqual(width);expect(hero.headline.right<=hero.tree.left||hero.headline.left>=hero.tree.right||hero.headline.bottom<=hero.tree.top||hero.headline.top>=hero.tree.bottom).toBe(true);await page.screenshot({path:`test-results/screenshots/landing-${width}x${height}.png`,fullPage:true});
    await page.getByRole('button',{name:/Plant your tree/}).first().click();await page.getByPlaceholder('The Okafor Family').fill('Screenshot family');await page.getByRole('button',{name:'Next step'}).click();await page.screenshot({path:`test-results/screenshots/wizard-step2-${width}x${height}.png`,fullPage:true});await page.getByRole('button',{name:'Next step'}).click();await page.getByRole('button',{name:'Plant our tree'}).click();await page.getByRole('button',{name:'Enter your tree'}).last().click();await expect(page.locator('.tree-stage h1')).toHaveText('Screenshot family');await expect(page).toHaveTitle('A Wish Tree');await page.screenshot({path:`test-results/screenshots/tree-page-${width}x${height}.png`,fullPage:true});
    await page.goto('/help');await expect(page.getByRole('link',{name:'Questions or help?'})).toBeVisible();await expect(page.getByRole('link',{name:'Chat on WhatsApp'})).toHaveAttribute('href',/https:\/\/wa\.me\/2348000000000/);await page.screenshot({path:`test-results/screenshots/help-footer-${width}x${height}.png`,fullPage:true});await page.goto('/terms.html');await expect(page.getByText('Local Test Operator')).toBeVisible();await expect(page.getByRole('link',{name:'Chat on WhatsApp'})).toHaveAttribute('href',/https:\/\/wa\.me\/2348000000000/);await page.screenshot({path:`test-results/screenshots/terms-footer-${width}x${height}.png`,fullPage:true});await page.goto('/privacy.html');await expect(page.getByText('Local Test Operator')).toBeVisible();await expect(page.getByRole('link',{name:'Chat on WhatsApp'})).toHaveAttribute('href',/https:\/\/wa\.me\/2348000000000/);await expect(page.locator('body')).not.toContainText('2348000000000');await page.screenshot({path:`test-results/screenshots/privacy-footer-${width}x${height}.png`,fullPage:true});
  }
});

test('remembered tree switcher and explicit home route work',async({page,request})=>{
  const first=await makeTree(request,{name:'Remembered first'}),second=await makeTree(request,{name:'Remembered second'});
  await page.goto('/?home=1');await page.evaluate(([a,b])=>{localStorage.setItem('wish-trees',JSON.stringify([a,b]));localStorage.removeItem('wish-tree-last-visited')},[first.slug,second.slug]);await page.goto('/');await expect(page.getByRole('heading',{name:'My trees'})).toBeVisible();await expect(page.getByRole('button',{name:new RegExp(first.slug.replaceAll('-',' '),'i')})).toBeVisible();await page.getByRole('button',{name:new RegExp(second.slug.replaceAll('-',' '),'i')}).click();await expect(page).toHaveURL(new RegExp(second.slug));await page.goto('/?home=1');await expect(page.getByRole('button',{name:/Plant your tree/}).first()).toBeVisible();
});

test('production server rejects the test-clock override endpoint',async({request})=>{
  const port=3214,database=path.join(os.tmpdir(),`wish-tree-prod-clock-${process.pid}.sqlite`);
  const child=spawn(process.execPath,['server/index.js'],{cwd:process.cwd(),env:{...process.env,NODE_ENV:'production',PORT:String(port),DB_PATH:database,OPERATOR_NAME:'Fake Test Operator',WHATSAPP_NUMBER:'2348000000000',BACKUP_RETENTION_DAYS:'5',PIN_PEPPER:'launch-round-pepper-value-at-least-32-characters',PIN_ENC_KEY:'b'.repeat(64)},stdio:'ignore'});
  try{
    let ready=false;for(let i=0;i<80;i++){try{if((await fetch(`http://127.0.0.1:${port}/api/health`)).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,100))}
    expect(ready).toBe(true);const response=await request.post(`http://127.0.0.1:${port}/__test/clock`,{data:{now:'2026-12-25T00:00:00.000Z'}});expect(response.status()).toBe(404);
  }finally{
    child.kill();await new Promise(resolve=>child.once('exit',resolve));for(const suffix of ['', '-wal', '-shm'])await fs.rm(database+suffix,{force:true});
  }
});
