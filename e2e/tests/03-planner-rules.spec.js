// Test 3: adding courses, and the two rules that stop a student from adding one:
// a missing prerequisite, and more than 21 credits in a semester.
import { test, expect } from '@playwright/test';

const STUDENT = 'test.student@kent.edu'; // made up: any Kent email can be a student

// Clicks the Add button for one course in the course library.
async function addCourse(page, code) {
  await page.getByRole('button', { name: `Add ${code} to` }).click();
}

// Every check starts with a new student who has an empty plan, in the course library.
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
  await page.goto('/courses.html');
});

test('a course with no prerequisites is added to the plan', async ({ page }) => {
  await addCourse(page, 'ECON 22060');
  await expect(page.getByRole('status')).toContainText('ECON 22060 added to');

  await page.goto('/plan.html');
  await expect(page.locator('#semesters')).toContainText('ECON 22060');
});

test('a course is refused when its prerequisite is missing', async ({ page }) => {
  // MKTG 25010 needs ECON 22060, and this plan is empty.
  await addCourse(page, 'MKTG 25010');
  await expect(page.getByRole('dialog')).toContainText('MKTG 25010 needs ECON 22060 first.');

  await page.goto('/plan.html');
  await expect(page.locator('#semesters')).toContainText('0 credits');
  await expect(page.locator('#semesters')).not.toContainText('MKTG 25010');
});

test('the same course is allowed after its prerequisite is planned', async ({ page }) => {
  await addCourse(page, 'ECON 22060');
  await expect(page.getByRole('status')).toContainText('ECON 22060 added to');

  // Make a second semester, then choose it in the course library.
  await page.goto('/plan.html');
  await page.getByRole('button', { name: 'Add new semester' }).click();
  await page.goto('/courses.html');
  await page.getByLabel('Adding to').selectOption({ index: 1 });
  await addCourse(page, 'MKTG 25010');

  await expect(page.getByRole('status')).toContainText('MKTG 25010 added to');
});

test('a semester can reach 21 credits but not 22', async ({ page }) => {
  // Seven 3-credit courses make exactly 21 credits.
  const sevenCourses = ['ACCT 23020', 'ANTH 18210', 'ARCH 10001', 'BUS 10123', 'COMM 15000', 'ECON 22060', 'PHIL 11001'];
  for (const code of sevenCourses) {
    await addCourse(page, code);
    await expect(page.getByRole('status')).toContainText(`${code} added to`);
  }

  // One more credit would make 22.
  await addCourse(page, 'UC 10001');
  await expect(page.getByRole('status')).toContainText('at 22 credits');

  await page.goto('/plan.html');
  await expect(page.locator('#semesters')).toContainText('21 credits');
  await expect(page.locator('#semesters')).not.toContainText('UC 10001');
});
