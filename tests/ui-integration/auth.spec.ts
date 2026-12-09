// tests/auth.spec.ts

import { test, expect } from '@playwright/test';

test('User can see login page and validate empty form', async ({ page }) => {
  await page.goto('/login');
  
  await expect(page.locator('h1')).toContainText('Sign in to PromptRoute');
  
  await page.locator('button[type="submit"]').click();
  
  // ✅ FIX: Use getByRole and filter by text to ignore Next.js hidden alerts
  await expect(
    page.getByRole('alert').filter({ hasText: 'Please enter a valid email address' })
  ).toBeVisible();
});