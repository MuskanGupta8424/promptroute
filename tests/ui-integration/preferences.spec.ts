import { test, expect } from '@playwright/test';

test('User can update preferences (Theme & Model)', async ({ page }) => {
  // 🛑 MOCK ALL APIS
  await page.route('**/api/auth/login', (route) => route.fulfill({ status: 200, json: { success: true } }));
  await page.route('**/api/auth/me', (route) => route.fulfill({ status: 200, json: { user: { id: 'u1', name: 'Muskan', email: 'muskangupta.frontend@gmail.com', initials: 'MG', preferences: { defaultModel: 'gpt-4o-mini', tone: 'neutral', language: 'en', enableCache: true, enableFallback: true, theme: 'light' } } } }));
  await page.route('**/api/chats', (route) => route.fulfill({ json: { chats: [] } }));
  await page.route('**/api/users/me/preferences', (route) => route.fulfill({ status: 200, json: { user: { id: 'u1', name: 'Muskan', email: 'muskangupta.frontend@gmail.com', initials: 'MG', preferences: { theme: 'dark', defaultModel: 'claude-3.5-sonnet', tone: 'neutral', language: 'en', enableCache: true, enableFallback: true } } } }));

  // Login
  await page.goto('/login');
  await page.locator('input[type="email"]').fill('muskangupta.frontend@gmail.com');
  await page.locator('input[type="password"]').fill('Muskan@123');
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL('/');

  // 🛑 Go directly to preferences page
  await page.goto('/preferences');
  await expect(page.getByRole('heading', { name: 'User Preferences' })).toBeVisible();

  // Change Theme to Dark 
  const themeSelect = page.locator('select').nth(3);
  await themeSelect.selectOption('dark');
  
  // Change Default Model
  const modelSelect = page.locator('select').first();
  await modelSelect.selectOption('claude-3.5-sonnet');

  // Save
  await page.getByRole('button', { name: 'Save preferences' }).click();
  await expect(page.getByText('Preferences saved to PostgreSQL.')).toBeVisible({ timeout: 10000 });
});