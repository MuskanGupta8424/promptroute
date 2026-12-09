import { test, expect } from '@playwright/test';

// 90 seconds timeout for slow AI generation
test.setTimeout(90000);

test('Real E2E: Message gets saved to Database and AI responds', async ({ page }) => {
  // 1. Login
  await page.goto('/login');
  await page.locator('input[type="email"]').fill('muskangupta.frontend@gmail.com');
  await page.locator('input[type="password"]').fill('Muskan@123');
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL('/', { timeout: 30000 });

  // 2. Click "New Chat" (Chahe API call ho ya na ho, UI toh change hogi hi)
  await page.getByRole('button', { name: 'New chat' }).click();
  
  // Wait for the textarea to be ready
  const input = page.getByPlaceholder('Ask a question or paste code...');
  await expect(input).toBeVisible();

  // 3. Send message
  const uniquePrompt = `Real DB test ${Date.now()}`;
  await input.fill(uniquePrompt);
  await page.getByRole('button', { name: 'Send prompt' }).click();

  // 4. Wait for REAL AI response (No mock)
  // Hum sirf chat area me last message ka wait karenge
  const lastAssistantMessage = page.getByRole('region', { name: 'Conversation messages' }).locator('article').last();
  
  // Ye line wait karegi jab tak AI apna jawab complete karke "Cache miss" ya "Cache hit" badge render nahi kar deta
  await expect(lastAssistantMessage.getByText(/Cache miss|Cache hit/)).toBeVisible({ timeout: 60000 });

  // 5. Refresh page to verify DB persistence
  await page.reload();
  
  // 6. Verify the message was actually saved in the database
  await expect(page.getByText(uniquePrompt).first()).toBeVisible({ timeout: 15000 });
});