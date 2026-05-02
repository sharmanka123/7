import { GoogleGenerativeAI } from '@google/generative-ai';
import { MealAIResponse } from './types.js';

export async function estimateCalories(mealText: string, apiKey: string): Promise<MealAIResponse | null> {
  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

    const prompt = `
      Estimate calories for the following meal description: "${mealText}".
      Return the response ONLY as a valid JSON object with the following structure:
      {
        "items": [
          { "name": "item name", "grams": estimation in grams, "calories": estimation in kcal }
        ],
        "total_calories": sum of all items in kcal,
        "confidence": value between 0 and 1 representing your estimation confidence
      }
      If the description is not a meal or cannot be estimated, return an empty structure or null-like values within the JSON, but still return valid JSON.
    `;

    const result = await model.generateContent(prompt);
    const response = await result.response;
    let text = response.text();

    // Clean up response if it contains markdown code blocks
    text = text.replace(/```json|```/g, '').trim();

    const parsed: MealAIResponse = JSON.parse(text);

    // Validation
    if (
      Array.isArray(parsed.items) &&
      typeof parsed.total_calories === 'number' &&
      typeof parsed.confidence === 'number'
    ) {
      return parsed;
    }

    console.error('Invalid AI response structure:', parsed);
    return null;
  } catch (error) {
    console.error('Error estimating calories with Gemini:', error);
    return null;
  }
}
