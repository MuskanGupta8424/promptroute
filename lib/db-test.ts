
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

async function testConnection() {
  try {
    // Import db only after loading environment variables
    const { sql } = await import('./db');

    const result = await sql`
      SELECT NOW() AS current_time
    `;

    console.log('Neon connected successfully!');
    console.log('Database time:', result[0].current_time);
  } catch (error) {
    console.error('Neon connection failed:', error);
  }
}

testConnection();
