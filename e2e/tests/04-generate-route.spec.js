// Test 4: Generate route drafts the student's whole degree, and saving puts it in the plan.
import { test, expect } from '@playwright/test';

const STUDENT = 'test.student@kent.edu'; // made up: any Kent email can be a student

// Every check starts with a new student who has an empty plan, with the
// Generate route window open.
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
  await page.goto('/plan.html');
  await page.getByRole('button', { name: 'Generate route' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('a saved route matches its preview and covers the whole degree', async ({ page }) => {
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Covers every remaining requirement');

  // Remember every course code shown in the preview.
  const previewCourses = await dialog.locator('.route-codes li').allTextContents();
  expect(previewCourses.length).toBeGreaterThan(0);

  await dialog.getByRole('button', { name: 'Save route' }).click();
  await expect(page.getByRole('status')).toContainText('Route saved');
  await page.reload();

  // The same courses, in the same order, are now in the plan.
  await expect(page.locator('#semesters .tile-code')).toHaveText(previewCourses);
  await expect(page.locator('#completion-line')).toHaveText('120 of 120 degree credits accounted for');
});

test('canceling a route changes nothing', async ({ page }) => {
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Covers every remaining requirement');
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  await expect(dialog).toBeHidden();
  await expect(page.locator('#completion-line')).toHaveText('0 of 120 degree credits accounted for');
});

test('a student can plan only the next semester', async ({ page }) => {
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('How far to plan').selectOption('Next semester only');
  await expect(dialog).toContainText('credits still to plan after this');
  await dialog.getByRole('button', { name: 'Save route' }).click();

  await expect(page.locator('#summary-chips')).toContainText(/1\s*semester mapped/);
});
