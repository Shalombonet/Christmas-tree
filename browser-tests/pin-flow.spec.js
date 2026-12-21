import { test, expect } from '@playwright/test';
const api='http://127.0.0.1:3211';
test.afterEach(async({request})=>{try{await request.delete(`${api}/__test/clock`)}catch{}});
test('family visitor enters the Christmas PIN before reading messages',async({page,request})=>{
  const created=await request.post(`${api}/api/trees`,{data:{name:'PIN family tree',kind:'family',timezone:'Africa/Lagos',unlockDate:'2026-12-25'}});
  expect(created.status()).toBe(201);const tree=await created.json();
  const pinResponse=await request.get(`${api}/api/trees/${tree.slug}/pin`,{headers:{'x-owner-key':tree.ownerKey}});
  expect(pinResponse.status()).toBe(200);const {pin}=await pinResponse.json();
  await request.post(`${api}/api/trees/${tree.slug}/wishes`,{data:{author:'Family member',message:'This message needs the PIN.'}});
  await request.post(`${api}/__test/clock`,{data:{now:'2026-12-24T23:00:00.000Z'}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`/tree/${tree.slug}`);await expect(page.locator('.tree-stage h1')).toHaveText('PIN family tree');
  await expect(page.getByRole('button',{name:'Enter Christmas PIN'})).toBeVisible();
  await page.getByRole('button',{name:'Enter Christmas PIN'}).click();
  await page.getByLabel('Four-digit PIN').fill(pin);
  await page.getByRole('button',{name:'Open the messages'}).click();
  await expect(page.getByText('This message needs the PIN.')).toBeVisible();
  expect(errors).toEqual([]);
});
