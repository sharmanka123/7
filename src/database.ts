import sqlite3 from 'sqlite3';
import { open, Database } from 'sqlite';

const DB_PATH = './data/bot_database.db';

export async function initDB(): Promise<Database> {
  const db = await open({
    filename: DB_PATH,
    driver: sqlite3.Database
  });

  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      telegram_id INTEGER PRIMARY KEY,
      age INTEGER,
      weight REAL,
      height REAL,
      sex TEXT,
      activity_level TEXT,
      goal TEXT,
      bmr REAL,
      tdee REAL
    );

    CREATE TABLE IF NOT EXISTS meals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      raw_text TEXT,
      calories_estimated INTEGER,
      timestamp DATETIME DEFAULT (datetime('now', 'localtime')),
      notes TEXT,
      ai_response_json TEXT,
      FOREIGN KEY (user_id) REFERENCES users (telegram_id)
    );
  `);

  return db;
}
