// Test 2: a new student sets up a plan, and it is still there after a refresh.
// PATHWAY saves everything in the browser, so a refresh is where lost data would show.
import { test, expect } from '@playwright/test';

const STUDENT = 'test.student@kent.edu'; // made up: any Kent email can be a student

// Every check starts the same way: sign in, keep Kent State as the school,
// and arrive at the "Tell us about you" step.
test.beforeEach(async ({ page }) => {
  await page.goto('/sign-in.html');
  await page.locator('#email').fill(STUDENT);
  await page.getByRole('button', { name: 'Start a new plan' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Tell us about you' })).toBeVisible();
});

test('a brand new student keeps their plan after a refresh', async ({ page }) => {
  await page.getByLabel('First name').fill('Jordan');
  await page.getByText('Just starting out').click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByText('Accounting B.B.A.').click();
  await page.getByRole('button', { name: 'Finish setup' }).click();

  await expect(page).toHaveURL(/overview\.html/);
  await expect(page.locator('#first-name')).toHaveText('Jordan');

  await page.reload();

  await expect(page.locator('#first-name')).toHaveText('Jordan');
  await expect(page.locator('#earned-line')).toHaveText('0 of 120 credits completed toward your Accounting B.B.A.');
});

test('a returning student keeps their completed course after a refresh', async ({ page }) => {
  await page.getByLabel('First name').fill('Jordan');
  await page.getByText('I’ve already completed semesters').click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByText('Accounting B.B.A.').click();
  await page.getByRole('button', { name: 'Next' }).click();

  // Find one 3-credit course, tick it, and give it a grade.
  await page.getByLabel('Search courses').fill('ACCT 23020');
  await page.getByRole('checkbox', { name: 'ACCT 23020' }).check();
  await page.getByLabel('Grade').selectOption('B');
  await page.getByRole('button', { name: 'Finish setup' }).click();

  await expect(page).toHaveURL(/overview\.html/);
  await page.reload();

  await expect(page.locator('#earned-line')).toHaveText('3 of 120 credits completed toward your Accounting B.B.A.');
});

test('setup does not continue without a name', async ({ page }) => {
  await page.getByText('Just starting out').click();
  await page.getByRole('button', { name: 'Next' }).click();

  await expect(page.getByText('Enter your first name.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tell us about you' })).toBeVisible();
});
