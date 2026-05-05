import { Database } from 'sqlite';
import { UserData, Profile, Meal } from './types.js';

let db: Database;

export function setDatabase(database: Database) {
  db = database;
}

const memoryState: { [userId: string]: UserData } = {};

export function getMemoryState(userId: number): UserData {
  return memoryState[userId.toString()] || { state: 'idle' };
}

export function saveMemoryState(userId: number, userData: UserData) {
  memoryState[userId.toString()] = userData;
}

export async function saveProfile(userId: number, profile: Profile) {
  await db.run(
    `INSERT OR REPLACE INTO users (telegram_id, age, weight, height, sex, activity_level, goal, bmr, tdee)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [userId, profile.age, profile.weight, profile.height, profile.sex, profile.activity, profile.goal, profile.bmr, profile.tdee]
  );
}

export async function loadProfile(userId: number): Promise<Profile | undefined> {
  const row = await db.get('SELECT * FROM users WHERE telegram_id = ?', [userId]);
  if (!row) return undefined;

  return {
    age: row.age,
    weight: row.weight,
    height: row.height,
    sex: row.sex,
    activity: row.activity_level,
    goal: row.goal,
    bmr: row.bmr,
    tdee: row.tdee
  };
}

export async function addMeal(meal: Meal) {
  await db.run(
    `INSERT INTO meals (user_id, raw_text, calories_estimated, notes, ai_response_json) VALUES (?, ?, ?, ?, ?)`,
    [meal.user_id, meal.raw_text, meal.calories_estimated, meal.notes || null, meal.ai_response_json || null]
  );
}

export async function getTodayMeals(userId: number): Promise<Meal[]> {
  const rows = await db.all(
    `SELECT * FROM meals WHERE user_id = ? AND date(timestamp) = date('now', 'localtime')`,
    [userId]
  );
  return rows.map(row => ({
    id: row.id,
    user_id: row.user_id,
    raw_text: row.raw_text,
    calories_estimated: row.calories_estimated,
    timestamp: row.timestamp,
    notes: row.notes,
    ai_response_json: row.ai_response_json
  }));
}
