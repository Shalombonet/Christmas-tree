import {test,expect} from '@playwright/test';

test('planting opens the tree; the invite is public and message form works',async({page,request})=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/?home=1');
  await page.getByRole('button',{name:'Plant the tree'}).first().click();
  await page.getByPlaceholder('The Okafor Family').fill('A tree for everyone we love');
  await page.getByRole('button',{name:'Choose the look'}).click();
  await page.getByRole('button',{name:/Classic/}).click();
  await page.getByRole('button',{name:'Continue'}).click();
  await page.locator('.wizard').getByRole('button',{name:'Plant the tree'}).click();
  await expect(page.locator('.tree-stage h1')).toHaveText('A tree for everyone we love');
  await expect(page.getByText('Invite your family to leave you messages.')).toBeVisible();
  await page.getByRole('button',{name:'Copy the link'}).click();
  await expect(page.getByText('Invite link copied.')).toBeVisible();
  expect(page.url()).not.toContain('owner=');
  await page.getByRole('button',{name:'Leave a message'}).click();
  await page.getByLabel('Your message').fill('A kind note from the family.');
  await expect(page.locator('.message-count')).toContainText('/300');
  await page.getByRole('button',{name:'Need an idea?'}).click();
  await expect(page.locator('.idea-chip')).toContainText('My favourite memory of us this year is…');
  await page.locator('.idea-chip').click();
  await page.getByLabel('Your name (optional)').fill('Auntie Joy');
  await page.getByRole('button',{name:'Heart'}).click();
  await page.getByRole('button',{name:'Send',exact:true}).click();
  await expect(page.getByText('Your message is on the tree.')).toBeVisible();
  expect(errors).toEqual([]);
});
