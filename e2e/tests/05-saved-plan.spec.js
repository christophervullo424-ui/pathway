// Test 5: "Start a new plan" must not delete a saved plan unless a new one really starts.
import { test, expect } from '@playwright/test';

const STUDENT = 'test.student@kent.edu'; // made up: any Kent email can be a student
const ADVISOR = 'dreyes@kent.edu'; // fictional advisor built into PATHWAY

// Every check starts with Jordan's plan already saved, back on the sign-in page.
test.beforeEach(async ({ page }) => {
  await page.goto('/sign-in.html');
  await page.locator('#email').fill(STUDENT);
  await page.getByRole('button', { name: 'Start a new plan' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('First name').fill('Jordan');
  await page.getByText('Just starting out').click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByText('Accounting B.B.A.').click();
  await page.getByRole('button', { name: 'Finish setup' }).click();
  await expect(page).toHaveURL(/overview\.html/);
  await page.goto('/sign-in.html');
  await expect(page.getByText('Jordan’s plan is saved in this browser.')).toBeVisible();
});

// This check found a real bug, now fixed. See bug-reports/BUG-01-refused-sign-in-deletes-plan.md
test('a refused sign-in does not delete the saved plan', async ({ page }) => {
  // An advisor's email can't be used for a student plan, so this is refused.
  await page.locator('#email').fill(ADVISOR);
  await page.getByRole('button', { name: 'Start a new plan' }).click();
  await page.getByRole('button', { name: 'Replace it' }).click();
  await expect(page.getByRole('alert')).toContainText('is registered as an advisor');

  await page.reload();

  await expect(page.getByText('Jordan’s plan is saved in this browser.')).toBeVisible();
});

test('choosing "Keep my plan" keeps the saved plan', async ({ page }) => {
  await page.getByRole('button', { name: 'Start a new plan' }).click();
  await page.getByRole('button', { name: 'Keep my plan' }).click();

  await page.reload();

  await expect(page.getByText('Jordan’s plan is saved in this browser.')).toBeVisible();
});

test('a student can still replace their plan on purpose', async ({ page }) => {
  await page.getByRole('button', { name: 'Start a new plan' }).click();
  await page.getByRole('button', { name: 'Replace it' }).click();

  await expect(page).toHaveURL(/setup\.html/);
  await expect(page.getByRole('heading', { name: 'Choose your school' })).toBeVisible();
});
