import { test, expect } from '@playwright/test';

test('User sees error message when API rate limit is hit', async ({ page }) => {
  // 🛑 MOCK ALL APIS FOR SPEED
  await page.route('**/api/auth/login', (route) => route.fulfill({ status: 200, json: { success: true } }));
  await page.route('**/api/auth/me', (route) => route.fulfill({ status: 200, json: { user: { id: 'u1', name: 'Muskan', email: 'muskangupta.frontend@gmail.com', initials: 'MG', preferences: { defaultModel: 'gpt-4o-mini', tone: 'neutral', language: 'en', enableCache: true, enableFallback: true, theme: 'light' } } } }));
  
  // Mock Chats API (Taki "New chat" par click karte hi turant new chat ban jaye)
  await page.route('**/api/chats', (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { chats: [] } });
    if (route.request().method() === 'POST') return route.fulfill({ json: { chat: { id: 'chat-123', numericId: 1, title: 'New PromptRoute conversation', group: 'today', updatedAt: new Date().toISOString(), model: 'gpt-4o-mini', messages: [] } } });
    return route.continue();
  });

  // Mock Chat (429 Error)
  await page.route('**/api/chat', (route) => route.fulfill({ status: 429, json: { error: 'Rate limit exceeded. Please wait a minute.' } }));

  // Login
  await page.goto('/login');
  await page.locator('input[type="email"]').fill('muskangupta.frontend@gmail.com');
  await page.locator('input[type="password"]').fill('Muskan@123');
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL('/');

  // Send message
  await page.getByRole('button', { name: 'New chat' }).click();
  await expect(page.getByRole('heading', { name: 'New PromptRoute conversation' })).toBeVisible();
  
  await page.getByPlaceholder('Ask a question or paste code...').fill('Test rate limit');
  await page.getByRole('button', { name: 'Send prompt' }).click();

  // Check error alert
  await expect(page.getByRole('alert').filter({ hasText: 'Rate limit exceeded' })).toBeVisible();
});