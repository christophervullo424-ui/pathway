// Test 8: an admin's course edit stays a draft until it's published. Then students
// see it, and it's written to the audit log.
import { test, expect } from '@playwright/test';

const STUDENT = 'test.student@kent.edu'; // made up: any Kent email can be a student
const NEW_TITLE = 'Exploring Business and Careers'; // the real title is "Exploring Business"

let adminTab; // the second tab, opened fresh before every check

// Every check starts with Jordan browsing the course library in one tab, and the
// admin editing BUS 10123 in the other.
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
  await page.goto('/courses.html');

  adminTab = await context.newPage();
  await adminTab.goto('/sign-in.html');
  await adminTab.getByRole('button', { name: 'Demo admin' }).click();
  await adminTab.getByRole('button', { name: 'Open admin workspace' }).click();
  await adminTab.getByRole('button', { name: 'Edit BUS 10123' }).click();
  await expect(adminTab.getByRole('dialog')).toBeVisible();
});

async function saveDraft() {
  await adminTab.getByRole('dialog').getByLabel('Title').fill(NEW_TITLE);
  await adminTab.getByRole('button', { name: 'Save draft' }).click();
  await expect(adminTab.getByRole('status')).toContainText('BUS 10123 saved as a draft.');
}

async function publish() {
  await adminTab.getByRole('button', { name: 'Publish changes' }).click();
  await adminTab.getByRole('dialog').getByRole('button', { name: 'Publish' }).click();
  await expect(adminTab.getByRole('status')).toContainText('Published 1 change to students.');
}

test('students see an edit only after it is published', async ({ page }) => {
  const courseLibrary = page.locator('#results');

  await saveDraft();
  await page.reload();
  await expect(courseLibrary).toContainText('BUS 10123');
  await expect(courseLibrary).not.toContainText(NEW_TITLE);

  // No refresh this time: the student's open tab should update by itself.
  await publish();
  await expect(courseLibrary).toContainText(NEW_TITLE);
});

test('the audit log records a published change, but not a draft', async () => {
  await saveDraft();
  await adminTab.goto('/audit.html');
  await expect(adminTab.locator('#log')).toContainText('No changes published yet.');

  await adminTab.goto('/admin.html');
  await publish();
  await adminTab.goto('/audit.html');

  const entry = adminTab.getByRole('row').filter({ hasText: 'BUS 10123' });
  await expect(entry).toContainText('Updated course');
  await expect(entry).toContainText(`Changed title to “${NEW_TITLE}”`);
});

test('a course cannot be saved with 7 credits', async () => {
  // PATHWAY allows 1 to 6 credits, so 7 is just past the limit.
  await adminTab.getByRole('dialog').getByLabel('Credit hours').fill('7');
  await adminTab.getByRole('button', { name: 'Save draft' }).click();

  await expect(adminTab.getByText('Credits must be a whole number between 1 and 6.')).toBeVisible();
  await expect(adminTab.getByRole('dialog')).toBeVisible();
});
