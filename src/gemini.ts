import { MealAIResponse } from './types.js';
import OpenAI from 'openai';

const nvidia = (apiKey: string) => new OpenAI({
  apiKey: apiKey,
  baseURL: 'https://integrate.api.nvidia.com/v1',
});

export async function chatWithAI(text: string, apiKey: string): Promise<string> {
  try {
    const client = nvidia(apiKey);
    const completion = await client.chat.completions.create({
      model: "meta/llama-4-maverick-17b-128e-instruct",
      messages: [
        { role: "system", content: "Ти — корисний асистент з питань фітнесу, харчування та здорового способу життя. Відповідай коротко та інформативно українською мовою." },
        { role: "user", content: text }
      ],
      max_tokens: 512,
    });

    return completion.choices[0]?.message?.content || "Не вдалося отримати відповідь.";
  } catch (error: any) {
    console.error('NVIDIA Chat Error:', error.message);
    return "Вибачте, сталася помилка при з'єднанні з AI. Спробуйте пізніше.";
  }
}

export async function estimateCalories(mealText: string, apiKey: string): Promise<MealAIResponse | null> {
  // Simple internal database for common foods (Fallback/Mock)
  const commonFoods: { [key: string]: { grams: number, calories: number } } = {
    'яйце': { grams: 50, calories: 75 },
    'яйця': { grams: 100, calories: 150 },
    'eggs': { grams: 100, calories: 150 },
    'хліб': { grams: 30, calories: 80 },
    'bread': { grams: 30, calories: 80 },
    'apple': { grams: 150, calories: 75 },
    'яблуко': { grams: 150, calories: 75 },
    'борщ': { grams: 400, calories: 250 },
    'курка': { grams: 200, calories: 330 },
    'chicken': { grams: 200, calories: 330 },
    'rice': { grams: 150, calories: 195 },
    'рис': { grams: 150, calories: 195 },
    'бургер': { grams: 250, calories: 600 },
    'burger': { grams: 250, calories: 600 },
    'pizza': { grams: 300, calories: 800 },
    'піца': { grams: 300, calories: 800 }
  };

  try {
    const client = nvidia(apiKey);
    const prompt = `Estimate calories for "${mealText}". RETURN ONLY JSON: {"items": [{"name": "item", "grams": 100, "calories": 100}], "total_calories": 100, "confidence": 0.9}`;

    const completion = await client.chat.completions.create({
      model: "meta/llama-4-maverick-17b-128e-instruct",
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" } as any, // Some NIM endpoints support this, otherwise it defaults to text
    });

    const text = completion.choices[0]?.message?.content?.replace(/```json|```/g, '').trim();
    if (!text) return null;
    return JSON.parse(text);
  } catch (error) {
    console.log('Using Mock AI for:', mealText);
    
    // Logic to simulate AI analysis using commonFoods
    const words = mealText.toLowerCase().split(' ');
    const foundItems = [];
    let totalCals = 0;

    for (const word of words) {
      for (const [food, data] of Object.entries(commonFoods)) {
        if (word.includes(food)) {
          foundItems.push({ name: food, grams: data.grams, calories: data.calories });
          totalCals += data.calories;
          break;
        }
      }
    }

    if (foundItems.length === 0) {
      return {
        items: [{ name: mealText, grams: 200, calories: 350 }],
        total_calories: 350,
        confidence: 0.5
      };
    }

    return {
      items: foundItems,
      total_calories: totalCals,
      confidence: 0.95
    };
  }
}

