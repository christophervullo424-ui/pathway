// Test 7: the advisor's decision. Requesting changes needs a comment, and the
// student sees the comment, the request and the approval in their own tab.
import { test, expect } from '@playwright/test';

const STUDENT = 'test.student@kent.edu'; // made up: any Kent email can be a student

let advisorTab; // the second tab, opened fresh before every check

// Every check starts with Jordan's plan submitted, My plan open in the student's
// tab, and Jordan's review page open in the advisor's tab.
test.beforeEach(async ({ page, context }) => {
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
  await page.getByRole('button', { name: 'Submit for advisor review' }).click();
  await page.getByRole('button', { name: 'Submit plan' }).click();
  await expect(page.locator('#review-panel')).toContainText('Needs review');

  advisorTab = await context.newPage();
  await advisorTab.goto('/sign-in.html');
  await advisorTab.getByRole('button', { name: 'Demo advisor' }).click();
  await advisorTab.getByRole('button', { name: 'Open advisor workspace' }).click();
  await advisorTab.getByRole('link', { name: 'Review Jordan’s roadmap' }).click();
  await expect(advisorTab.getByRole('heading', { name: 'Jordan' })).toBeVisible();
});

test('requesting changes without a comment is refused', async ({ page }) => {
  await advisorTab.getByRole('button', { name: 'Request changes' }).click();

  await expect(advisorTab.getByRole('alert')).toHaveText('Add a comment that explains the change before requesting changes.');
  await expect(page.locator('#review-panel')).toContainText('Needs review');
});

test('the student sees the comment and the request for changes', async ({ page }) => {
  await advisorTab.getByRole('textbox', { name: 'Comment' }).fill('Please add a math course.');
  await advisorTab.getByRole('button', { name: 'Add comment' }).click();
  await advisorTab.getByRole('button', { name: 'Request changes' }).click();

  const reviewPanel = page.locator('#review-panel');
  await expect(reviewPanel).toContainText('Changes requested');
  await expect(reviewPanel).toContainText('Please add a math course.');
  await expect(reviewPanel.getByRole('button', { name: 'Resubmit for review' })).toBeVisible();
});

test('the student sees the approval, and a later change is flagged', async ({ page }) => {
  await advisorTab.getByRole('button', { name: 'Approve roadmap' }).click();
  await advisorTab.getByRole('dialog').getByRole('button', { name: 'Approve' }).click();
  await expect(page.locator('#review-panel')).toContainText('Your advisor approved this plan.');

  // The student changes the plan after it was approved.
  await page.goto('/courses.html');
  await page.getByRole('button', { name: 'Add ECON 22060 to' }).click();
  await page.goto('/plan.html');

  await expect(page.locator('#review-panel')).toContainText('You’ve changed your plan since it was approved.');
});
