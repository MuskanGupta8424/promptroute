// lib/image.ts

/**
 * Generates an image using the free Pollinations.ai API.
 * No API key or credits are required.
 * 
 * @param prompt The text description of the image to generate.
 * @returns A promise that resolves to the URL of the generated image.
 */
export async function generateImage(prompt: string): Promise<string> {
  console.log(`Generating image via Pollinations.ai for: "${prompt}"`);

  // 1. URL-encode the prompt to make it safe for a URL.
  const encodedPrompt = encodeURIComponent(prompt);

  // 2. Construct the Pollinations.ai URL.
  // The 'nologo=true' parameter removes the watermark for a cleaner look.
  const imageUrl = `https://image.pollinations.ai/prompt/${encodedPrompt}?nologo=true`;

  try {
    // 3. Make a HEAD request to verify the image can be generated.
    // This helps catch errors (like safety filter blocks) before returning the URL.
    const response = await fetch(imageUrl, { method: 'HEAD' });

    if (!response.ok) {
      // If the service returns an error (e.g., 400 or 500), we throw an error
      // so the chat UI can display a failure message.
      throw new Error(`Pollinations API responded with status: ${response.status}`);
    }

    // 4. If the request is successful, return the image URL.
    return imageUrl;

  } catch (error) {
    console.error('Pollinations image generation failed:', error);
    // Re-throw the error so it can be caught in your API route.
    throw new Error('Image generation failed. Please try again.');
  }
}