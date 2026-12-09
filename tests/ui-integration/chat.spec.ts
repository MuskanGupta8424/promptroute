import { test, expect } from '@playwright/test';

test('User can login, create chat, send message, and delete it', async ({ page }) => {
  // 1. 🛑 MOCK AUTHENTICATION (Bypass Neon DB)
  await page.route('**/api/auth/login', async (route) => {
    await route.fulfill({ status: 200, json: { success: true } });
  });

  await page.route('**/api/auth/me', async (route) => {
    await route.fulfill({
      status: 200,
      json: { user: { id: 'user-1', name: 'Muskan', email: 'muskangupta.frontend@gmail.com', initials: 'MG', preferences: { defaultModel: 'gpt-4o-mini', tone: 'neutral', language: 'en', enableCache: true, enableFallback: true, theme: 'light' } } }
    });
  });

  // 2. 🛑 MOCK CHATS API (For new chat button)
  await page.route('**/api/chats', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ json: { chats: [] } });
    } else if (route.request().method() === 'POST') {
      await route.fulfill({
        json: { chat: { id: 'chat-123', numericId: 1, title: 'New PromptRoute conversation', group: 'today', updatedAt: new Date().toISOString(), model: 'gpt-4o-mini', messages: [] } }
      });
    }
  });

  // 3. 🛑 MOCK CHAT STREAM API
  await page.route('**/api/chat', async (route) => {
    const requestBody = route.request().postDataJSON();
    const chatId = requestBody.chatId;
    const prompt = requestBody.message;

    const mockChat = {
      id: chatId,
      numericId: 1, 
      title: prompt,
      group: 'today',
      updatedAt: new Date().toISOString(),
      model: 'gpt-4o-mini',
      messages: [
        { id: 'msg-1', role: 'user', content: prompt, model: 'gpt-4o-mini', createdAt: new Date().toISOString(), timestampLabel: '12:00' },
        { id: 'msg-2', role: 'assistant', content: 'Here is a mocked poem.', model: 'gpt-4o-mini', createdAt: new Date().toISOString(), timestampLabel: '12:00', cacheStatus: 'MISS', latencyMs: 100, inputTokens: 10, outputTokens: 10, cacheKey: 'mock-key' }
      ]
    };

    const mockResponse = 
      `event: meta\ndata: {"cacheStatus":"MISS","cacheKey":"mock-key","redisStatus":"MISS","model":"gpt-4o-mini"}\n\n` +
      `event: chunk\ndata: {"text":"Here is a mocked poem."}\n\n` +
      `event: done\ndata: {"cacheStatus":"MISS","latencyMs":100,"inputTokens":10,"outputTokens":10,"cacheKey":"mock-key","logNumber":1,"chat":${JSON.stringify(mockChat)}}\n\n`;

    await route.fulfill({
      status: 200,
      headers: { 'Content-Type': 'text/event-stream' },
      body: mockResponse,
    });
  });

  // --- AB TEST START KAREIN ---

  // 1. Login
  await page.goto('/login');
  await page.locator('input[type="email"]').fill('muskangupta.frontend@gmail.com');
  await page.locator('input[type="password"]').fill('Muskan@123');
  await page.locator('button[type="submit"]').click();

  // Ab ye instantly pass hoga kyunki API mock ho gayi hai
  await expect(page).toHaveURL('/', { timeout: 10000 });

  // 2. Click "New chat"
  await page.getByRole('button', { name: 'New chat' }).click();
  await expect(page.getByRole('heading', { name: 'New PromptRoute conversation' })).toBeVisible();

  // 3. Send message
  const uniquePrompt = `Hello AI, write a short poem. ${Date.now()}`;
  const input = page.getByPlaceholder('Ask a question or paste code...');
  await input.fill(uniquePrompt);
  await page.getByRole('button', { name: 'Send prompt' }).click();

  // 4. Wait for the mocked response to render
  const lastAssistantMessage = page.getByRole('region', { name: 'Conversation messages' }).locator('article').last();
  await expect(lastAssistantMessage.getByText(/Cache miss|Cache hit/)).toBeVisible({ timeout: 10000 });
  await expect(lastAssistantMessage.getByText('Here is a mocked poem.')).toBeVisible();

  // 5. Test Delete Functionality
  const sidebarChatItem = page.locator('aside li').filter({ hasText: uniquePrompt }).first();
  await sidebarChatItem.hover();

  page.once('dialog', async (dialog) => {
    await dialog.accept();
  });

  const deleteButton = sidebarChatItem.locator('button[title="Delete chat"]');
  await deleteButton.click({ force: true });

  await expect(sidebarChatItem).toBeHidden({ timeout: 10000 });
});