# BUG-01: A refused sign-in deletes the student's saved plan

| | |
|---|---|
| **Status** | Fixed in the same change that added this report |
| **Severity** | High: the student's plan is lost and can't be recovered. Few people are likely to hit it. |
| **Page** | Sign-in (`sign-in.html`) |
| **Found in** | Commit `e31ef0b`, Chromium on Windows 11, running locally |
| **Caught by** | `tests/05-saved-plan.spec.js`, "a refused sign-in does not delete the saved plan" |

## Steps to reproduce

1. Sign in as a student with any made-up Kent email, such as `test.student@kent.edu`, and finish setup.
2. Go back to the sign-in page. It says the student's plan is saved in this browser.
3. Change the email to a registered advisor's, such as `dreyes@kent.edu` (a fictional advisor).
4. In the student card, choose **Start a new plan**, then **Replace it**.
5. Refresh the page.

## Expected result

The sign-in is refused and the saved plan is still there, because no new plan was started.

## Actual result

The sign-in is refused with "dreyes@kent.edu is registered as an advisor", but the saved plan is gone.

## Cause

In `js/pages/sign-in.js`, the "Start a new plan" button cleared the saved plan before it checked whether the email can be used for a student plan.

## Fix

The button now checks the sign-in first, and clears the old plan only if it succeeds. The check in test 5 failed before this change and passes after it.
