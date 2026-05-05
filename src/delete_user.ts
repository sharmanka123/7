import sqlite3 from 'sqlite3';
import { open } from 'sqlite';

const DB_PATH = './data/bot_database.db';
const USER_ID = 1007311301;

async function deleteUser() {
  const db = await open({
    filename: DB_PATH,
    driver: sqlite3.Database
  });

  console.log(`Deleting data for user ${USER_ID}...`);
  await db.run('DELETE FROM users WHERE telegram_id = ?', [USER_ID]);
  await db.run('DELETE FROM meals WHERE user_id = ?', [USER_ID]);
  console.log('Data deleted successfully.');
  
  await db.close();
}

deleteUser().catch(console.error);
