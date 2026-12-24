// Test 6: a student submits their plan, and their advisor sees it in a second tab.
// Both tabs are in the same browser, because PATHWAY saves everything there.
import { test, expect } from '@playwright/test';

const STUDENT = 'test.student@kent.edu'; // made up: any Kent email can be a student
const OTHER_ADVISOR = 'dreyes@kent.edu'; // fictional advisor who isn't assigned to this student

// The student's tab: sets up a plan and stops on My plan.
async function openStudentPlan(page) {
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
}

// The advisor's tab: the "Demo advisor" button fills in the email of the advisor
// every new student is assigned to.
async function openAdvisorTab(context) {
  const advisorTab = await context.newPage();
  await advisorTab.goto('/sign-in.html');
  await advisorTab.getByRole('button', { name: 'Demo advisor' }).click();
  await advisorTab.getByRole('button', { name: 'Open advisor workspace' }).click();
  await expect(advisorTab).toHaveURL(/advisor\.html/);
  return advisorTab;
}

async function submitPlan(page, note) {
  await page.getByRole('button', { name: 'Submit for advisor review' }).click();
  await page.getByLabel('Note to your advisor').fill(note);
  await page.getByRole('button', { name: 'Submit plan' }).click();
}

test('a submitted plan shows up in the advisor tab without a refresh', async ({ page, context }) => {
  await openStudentPlan(page);
  const advisorTab = await openAdvisorTab(context);
  const studentRow = advisorTab.getByRole('listitem').filter({ hasText: STUDENT });
  await expect(studentRow).toContainText('Not submitted');

  await submitPlan(page, 'Is this a good start?');

  await expect(page.locator('#review-panel')).toContainText('Needs review');
  await expect(studentRow).toContainText('Needs review');
});

test('the advisor is notified and can read the student\'s note', async ({ page, context }) => {
  await openStudentPlan(page);
  const advisorTab = await openAdvisorTab(context);

  await submitPlan(page, 'Is this a good start?');

  await advisorTab.getByRole('button', { name: 'Notifications, 1 unread' }).click();
  await expect(advisorTab.getByRole('list', { name: 'Notifications' })).toContainText(
    'Jordan submitted their plan for review with a note: “Is this a good start?”',
  );
});

test('an advisor who is not assigned to the student cannot see the plan', async ({ page, context }) => {
  await openStudentPlan(page);
  await submitPlan(page, 'Is this a good start?');

  const otherTab = await context.newPage();
  await otherTab.goto('/sign-in.html');
  await otherTab.locator('#email').fill(OTHER_ADVISOR);
  await otherTab.getByRole('button', { name: 'Open advisor workspace' }).click();

  await expect(otherTab.getByText('Assigned students')).toBeVisible();
  await expect(otherTab.locator('#advisee-list')).not.toBeEmpty();
  await expect(otherTab.locator('#advisee-list')).not.toContainText(STUDENT);

  // Typing the review page's address doesn't get around it.
  await otherTab.goto('/review.html?student=me');
  await expect(otherTab).toHaveTitle(/Student not found/);
  await expect(otherTab.locator('#main')).not.toContainText('Jordan');
});
