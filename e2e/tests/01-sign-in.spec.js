// Test 1: signing in, and keeping people out of pages for other roles.
// Every email here is made up or belongs to one of PATHWAY's fictional people.
import { test, expect } from '@playwright/test';

const STUDENT = 'test.student@kent.edu'; // made up: any Kent email can be a student
const ADVISOR = 'dreyes@kent.edu'; // fictional advisor built into PATHWAY

// This runs before each test. Each test gets a fresh browser with nothing saved.
test.beforeEach(async ({ page }) => {
  await page.goto('/sign-in.html');
});

test('a student with a Kent email can start a plan', async ({ page }) => {
  await page.locator('#email').fill(STUDENT);
  await page.getByRole('button', { name: 'Start a new plan' }).click();

  await expect(page).toHaveURL(/setup\.html/);
});

test('an email that is not from Kent is refused', async ({ page }) => {
  await page.locator('#email').fill('test.student@gmail.com');
  await page.getByRole('button', { name: 'Start a new plan' }).click();

  await expect(page.getByRole('alert')).toHaveText('Use your Kent State email, ending in @kent.edu.');
  await expect(page).toHaveURL(/sign-in\.html/);
});

test('a registered advisor can open the advisor workspace', async ({ page }) => {
  await page.locator('#email').fill(ADVISOR);
  await page.getByRole('button', { name: 'Open advisor workspace' }).click();

  await expect(page).toHaveURL(/advisor\.html/);
  await expect(page.getByRole('heading', { name: 'My advisees' })).toBeVisible();
});

test('a student email cannot open the admin workspace', async ({ page }) => {
  await page.locator('#email').fill(STUDENT);
  await page.getByRole('button', { name: 'Open admin workspace' }).click();

  await expect(page.getByRole('alert')).toContainText('A catalog admin has to add you first.');
  await expect(page).toHaveURL(/sign-in\.html/);
});

test('a signed-in student who types the admin address is sent to sign-in', async ({ page }) => {
  await page.locator('#email').fill(STUDENT);
  await page.getByRole('button', { name: 'Start a new plan' }).click();
  await expect(page).toHaveURL(/setup\.html/);

  await page.goto('/admin.html');

  await expect(page).toHaveURL(/sign-in\.html/);
});
