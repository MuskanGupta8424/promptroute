import { test, expect } from '@playwright/test';

test('User can open RAG modal and delete a document', async ({ page }) => {
  // 🛑 MOCK ALL APIS
  await page.route('**/api/auth/login', (route) => route.fulfill({ status: 200, json: { success: true } }));
  await page.route('**/api/auth/me', (route) => route.fulfill({ status: 200, json: { user: { id: 'u1', name: 'Muskan', email: 'muskangupta.frontend@gmail.com', initials: 'MG', preferences: { defaultModel: 'gpt-4o-mini', tone: 'neutral', language: 'en', enableCache: true, enableFallback: true, theme: 'light' } } } }));
  await page.route('**/api/chats', (route) => route.fulfill({ json: { chats: [] } }));
  
  // Mock RAG Documents
  await page.route('**/api/documents*', (route) => {
    if (route.request().method() === 'GET') {
      return route.fulfill({ json: { documents: [{ id: 'doc-1', filename: 'test-doc.pdf', chunkCount: 12, uploadedAt: new Date().toISOString() }] } });
    }
    if (route.request().method() === 'DELETE') {
      return route.fulfill({ json: { success: true } });
    }
    return route.continue();
  });

  // Login
  await page.goto('/login');
  await page.locator('input[type="email"]').fill('muskangupta.frontend@gmail.com');
  await page.locator('input[type="password"]').fill('Muskan@123');
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL('/');

  // Open RAG Modal
  await page.getByRole('button', { name: 'Attach PDF' }).click();
  
  const modal = page.getByRole('dialog');
  await expect(modal.getByRole('heading', { name: 'RAG Documents' })).toBeVisible();
  
  // 🛑 Wait for the list item to appear (RAG Modal me fetch async hota hai)
  const docItem = modal.getByRole('listitem').filter({ hasText: 'test-doc.pdf' });
  await expect(docItem).toBeVisible({ timeout: 10000 });

  page.once('dialog', async (dialog) => await dialog.accept());

  await docItem.hover();
  await docItem.getByRole('button', { name: 'Delete document' }).click();

  // Check if it's removed
  await expect(docItem).toBeHidden();
});