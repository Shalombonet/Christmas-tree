import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';

test('plant a tree and saved messages remain after leaving, returning, and reloading', async ({ page }) => {
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/?home=1');
  await page.getByRole('button',{name:/Plant your tree/}).first().click();
  const name='A tree for everyone we love';
  await page.getByPlaceholder('The Okafor Family').fill(name);
  await page.getByRole('button',{name:'Next step'}).click();
  await page.getByRole('button',{name:/Classic/}).click();
  await page.getByRole('button',{name:'Next step'}).click();
  await page.getByRole('button',{name:'Plant our tree'}).click();
  await expect(page.getByRole('heading',{name:/tree is ready/i})).toBeVisible();
  await page.getByRole('button',{name:'Enter your tree'}).last().click();
  await expect(page.locator('.tree-stage h1')).toHaveText(name);
  const treeUrl=page.url();

  await page.getByRole('button',{name:/Leave a message/}).click();
  await page.getByPlaceholder(/I wish us more laughter/).fill('A named message that should stay saved.');
  await page.getByPlaceholder('Leave blank to stay a mystery').fill('Auntie Joy');
  await page.getByLabel(/Open it on Christmas Day/).uncheck();
  await page.getByRole('button',{name:'Send'}).click();
  await expect(page.getByText(/Your message is wrapped and waiting under the tree/)).toBeVisible();
  await page.getByRole('button',{name:/Leave a message/}).click();
  await page.getByPlaceholder(/I wish us more laughter/).fill('An anonymous note that should stay saved.');
  await page.getByLabel(/Open it on Christmas Day/).uncheck();
  await page.getByRole('button',{name:'Send'}).click();
  await expect(page.getByText(/Your message is wrapped and waiting under the tree/)).toBeVisible();

  await page.goto('/?home=1');
  await expect(page.getByRole('button',{name:/Plant your tree/}).first()).toBeVisible();
  await page.goto('/');
  await expect(page).toHaveURL(treeUrl);
  await page.goto(treeUrl);
  await page.reload();
  await expect(page.locator('.wish-counter')).toContainText('2');
  await page.getByRole('button',{name:/Read the wishes/}).click();
  await expect(page.getByText('A named message that should stay saved.')).toBeVisible();
  await expect(page.getByText('An anonymous note that should stay saved.')).toBeVisible();
  const api=await page.request.get(`${new URL(treeUrl).origin}/api/trees/${new URL(treeUrl).pathname.split('/').pop()}`);
  expect((await api.json()).wishes).toHaveLength(2);

  await fs.mkdir('test-results/screenshots',{recursive:true});
  for(const [width,height] of [[390,844],[768,1024],[1440,900],[1920,1080]]){
    await page.setViewportSize({width,height});
    await page.goto(treeUrl);
    await expect(page.locator('.tree-stage h1')).toHaveText(name);
    await page.screenshot({path:`test-results/screenshots/tree-${width}x${height}.png`,fullPage:true});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.goto('/help');
  await expect(page.getByRole('heading',{name:'A little help'})).toBeVisible();
  expect(errors).toEqual([]);
});
