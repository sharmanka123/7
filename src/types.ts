export interface Profile {
  age: number;
  height: number;
  weight: number;
  sex: 'male' | 'female';
  activity: 'low' | 'light' | 'medium' | 'high';
  goal: 'lose' | 'maintain' | 'gain';
  bmr: number;
  tdee: number;
}

export type SceneState = 'idle' | 'waiting_age' | 'waiting_height' | 'waiting_weight' | 'waiting_sex' | 'waiting_activity' | 'waiting_goal' | 'waiting_meal';

export interface MealItem {
  name: string;
  grams: number;
  calories: number;
}

export interface MealAIResponse {
  items: MealItem[];
  total_calories: number;
  confidence: number;
}

export interface Meal {
  id?: number;
  user_id: number;
  raw_text: string;
  calories_estimated: number;
  timestamp?: string;
  notes?: string;
  ai_response_json?: string;
}

export interface UserData {
  profile?: Profile;
  state: SceneState;
  tempProfile?: Partial<Profile>;
  tempMeal?: Partial<Meal>;
}
