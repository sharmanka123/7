import { GoogleGenerativeAI } from '@google/generative-ai';
import * as dotenv from 'dotenv';

dotenv.config();

async function test() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error('GEMINI_API_KEY is not set');
    return;
  }

  console.log('Key length:', apiKey.length);
  console.log('Key prefix:', apiKey.substring(0, 7));
  console.log('Testing Gemini API with key:', apiKey.substring(0, 10) + '...');
  
  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    // Try different models if one fails
    const models = ['gemini-1.5-flash', 'gemini-1.5-pro', 'gemini-pro'];
    
    for (const modelName of models) {
      console.log(`Trying model: ${modelName}...`);
      try {
        const model = genAI.getGenerativeModel({ model: modelName });
        const result = await model.generateContent('Say "Hello World"');
        const response = await result.response;
        console.log(`Success with ${modelName}:`, response.text());
        return; // Stop if any model works
      } catch (err: any) {
        console.error(`Failed with ${modelName}:`, err.message);
      }
    }
  } catch (globalErr: any) {
    console.error('Global error:', globalErr.message);
  }
}

test();
