import { Telegraf, Context, Markup } from 'telegraf';
import { getMemoryState, saveMemoryState, saveProfile, loadProfile, addMeal, getTodayMeals } from './storage.js';
import { UserData, Profile, Meal } from './types.js';
import { estimateCalories, chatWithAI } from './gemini.js';

export function calculateBMR(weight: number, height: number, age: number, sex: 'male' | 'female'): number {
  if (sex === 'male') {
    return 10 * weight + 6.25 * height - 5 * age + 5;
  } else {
    return 10 * weight + 6.25 * height - 5 * age - 161;
  }
}

export function calculateTDEE(bmr: number, activity: 'low' | 'light' | 'medium' | 'high'): number {
  const factors = {
    low: 1.2,
    light: 1.375,
    medium: 1.55,
    high: 1.725
  };
  return bmr * factors[activity];
}

export function setupBot(token: string) {
  const bot = new Telegraf<Context>(token);
  const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

  bot.start((ctx) => {
    ctx.reply('Привіт! 👋 Я бот для підрахунку калорій з AI.\nВикористовуй /set_profile, щоб налаштувати свій профіль.', Markup.keyboard([
      ['/add_meal', '/today'],
      ['/my_profile', '📋 Plan'],
      ['/help']
    ]).resize());
  });

  bot.help((ctx) => {
    ctx.reply('Доступні команди:\n/set_profile - Налаштувати дані профілю\n/my_profile - Переглянути свій профіль\n/plan - Ваш план харчування\n/add_meal - Додати прийом їжі (оцінить AI)\n/today - Прийоми їжі за сьогодні\n/help - Список команд');
  });

  bot.command('set_profile', (ctx) => {
    const userId = ctx.from!.id;
    const userData: UserData = { state: 'waiting_age', tempProfile: {} };
    saveMemoryState(userId, userData);
    ctx.reply('Введіть свій вік (10-100):', Markup.removeKeyboard());
  });

  bot.command('my_profile', async (ctx) => {
    const userId = ctx.from!.id;
    const profile = await loadProfile(userId);

    if (!profile) {
      return ctx.reply('Ваш профіль ще не налаштований. Використовуйте /set_profile.');
    }

    const { age, height, weight, sex, activity, goal, bmr, tdee } = profile;
    const goalText = goal === 'lose' ? 'Схуднення' : goal === 'gain' ? 'Набір маси' : 'Підтримка';
    
    const msg = `📋 *Ваш профіль:*\n\n` +
                `🎂 Вік: ${age}\n` +
                `📏 Зріст: ${height} см\n` +
                `⚖️ Вага: ${weight} кг\n` +
                `🚻 Стать: ${sex === 'male' ? 'Чоловік' : 'Жінка'}\n` +
                `⚡ Активність: ${activity}\n` +
                `🎯 Ціль: ${goalText}\n\n` +
                `🔥 *BMR:* ${bmr.toFixed(2)} ккал\n` +
                `🚀 *TDEE:* ${tdee.toFixed(2)} ккал`;
    
    ctx.replyWithMarkdown(msg);
  });

  bot.command('add_meal', (ctx) => {
    const userId = ctx.from!.id;
    const userData = getMemoryState(userId);
    userData.state = 'waiting_meal';
    saveMemoryState(userId, userData);
    ctx.reply('Що ви їли? (Опишіть страву, наприклад: "2 яйця та тост")', Markup.removeKeyboard());
  });

  bot.command('today', async (ctx) => {
    const userId = ctx.from!.id;
    const meals = await getTodayMeals(userId);

    if (meals.length === 0) {
      return ctx.reply('Сьогодні ще немає записаних прийомів їжі.');
    }

    let totalCalories = 0;
    let msg = `📅 *Сьогодні ви зʼїли:*\n\n`;

    meals.forEach((meal, index) => {
      totalCalories += meal.calories_estimated;
      const time = meal.timestamp ? meal.timestamp.split(' ')[1].substring(0, 5) : '';
      msg += `${index + 1}. 🍴 ${meal.raw_text} — *${Math.round(meal.calories_estimated)}* kcal [${time}]\n`;
    });

    msg += `\n🔥 *Всього:* ${Math.round(totalCalories)} kcal`;
    ctx.replyWithMarkdown(msg);
  });

  bot.command('plan', async (ctx) => {
    const userId = ctx.from!.id;
    const profile = await loadProfile(userId);

    if (!profile) {
      return ctx.reply('Спочатку заповніть профіль через /set_profile');
    }

    if (!profile.goal) {
      return ctx.reply('Оновіть профіль і виберіть вашу ціль через /set_profile');
    }

    let adjustment = 0;
    let goalText = '';
    let explanation = '';

    if (profile.goal === 'lose') {
      adjustment = -400;
      goalText = 'Схуднення 🔻';
      explanation = 'Це помірний дефіцит калорій для поступового зниження ваги.';
    } else if (profile.goal === 'gain') {
      adjustment = 300;
      goalText = 'Набір маси 🔺';
      explanation = 'Це профіцит калорій для підтримки росту мʼязової маси при тренуваннях.';
    } else {
      goalText = 'Підтримка ⚖️';
      explanation = 'Ця кількість калорій дозволить вам підтримувати поточну вагу.';
    }

    const recommended = Math.round(profile.tdee + adjustment);

    let msg = `📋 *Ваш план харчування:*\n\n` +
              `🎯 Ваша ціль: *${goalText}*\n` +
              `🔥 Рекомендована норма: *${recommended} kcal / день*\n\n` +
              `ℹ️ ${explanation}\n\n`;

    if (GEMINI_API_KEY) {
      try {
        await ctx.sendChatAction('typing');
        const aiIdeas = await chatWithAI(`Запропонуй 3 прості ідеї здорових страв для цілі "${goalText}" з нормою ${recommended} ккал на день. Пиши коротко, тільки назви страв.`, GEMINI_API_KEY);
        msg += `🍴 *Ідеї страв:*\n${aiIdeas}\n\n`;
      } catch (e) {
        msg += `🍴 *Ідеї страв:*\n• Вівсянка з ягодами\n• Куряче філе з гречкою\n• Сир з горіхами\n\n`;
      }
    }

    msg += `_⚠️ Це загальні рекомендації, а не медична порада._`;
    
    ctx.replyWithMarkdown(msg);
  });

  // Handle Plan button from keyboard
  bot.hears('📋 Plan', async (ctx) => {
    const userId = ctx.from!.id;
    const profile = await loadProfile(userId);
    if (!profile) return ctx.reply('Спочатку заповніть профіль через /set_profile');
    
    // Trigger the plan command logic
    return (bot as any).handleUpdate({ message: { text: '/plan', from: ctx.from, chat: ctx.chat, date: Date.now() } });
  });

  bot.on('text', async (ctx) => {
    const userId = ctx.from!.id;
    const userData = getMemoryState(userId);
    const text = ctx.message.text.trim();
    
    console.log(`[Bot] User ${userId} in state ${userData.state} sent: ${text}`);

    if (text.startsWith('/')) return;
    if (text === '📋 Plan') return; // Handled by bot.hears

    if (userData.state === 'idle') {
      if (!GEMINI_API_KEY) return ctx.reply('Помилка: API ключ не налаштовано.');
      
      try {
        await ctx.sendChatAction('typing');
        const response = await chatWithAI(text, GEMINI_API_KEY);
        return ctx.reply(response);
      } catch (error: any) {
        console.error('Chat Error:', error.message);
        return ctx.reply('❌ Вибачте, сталася помилка при зверненні до AI. Спробуйте інший запит або пізніше.');
      }
    }

    switch (userData.state) {
      case 'waiting_age': {
        const age = parseInt(text);
        if (isNaN(age) || age < 10 || age > 100) {
          return ctx.reply('Будь ласка, введіть коректний вік (число від 10 до 100):');
        }
        userData.tempProfile!.age = age;
        userData.state = 'waiting_height';
        saveMemoryState(userId, userData);
        ctx.reply('Введіть свій зріст у см (100-250):');
        break;
      }

      case 'waiting_height': {
        const height = parseInt(text);
        if (isNaN(height) || height < 100 || height > 250) {
          return ctx.reply('Будь ласка, введіть коректний зріст (число від 100 до 250):');
        }
        userData.tempProfile!.height = height;
        userData.state = 'waiting_weight';
        saveMemoryState(userId, userData);
        ctx.reply('Введіть свою вагу у кг (30-300):');
        break;
      }

      case 'waiting_weight': {
        const weight = parseInt(text);
        if (isNaN(weight) || weight < 30 || weight > 300) {
          return ctx.reply('Будь ласка, введіть коректну вагу (число від 30 до 300):');
        }
        userData.tempProfile!.weight = weight;
        userData.state = 'waiting_sex';
        saveMemoryState(userId, userData);
        ctx.reply('Оберіть стать:', Markup.keyboard([['male', 'female']]).oneTime().resize());
        break;
      }

      case 'waiting_sex': {
        if (text !== 'male' && text !== 'female') {
          return ctx.reply('Будь ласка, оберіть варіант male або female:');
        }
        userData.tempProfile!.sex = text as 'male' | 'female';
        userData.state = 'waiting_activity';
        saveMemoryState(userId, userData);
        ctx.reply('Оберіть рівень активності:', Markup.keyboard([
          ['low', 'light'],
          ['medium', 'high']
        ]).oneTime().resize());
        break;
      }

      case 'waiting_activity': {
        const activities = ['low', 'light', 'medium', 'high'];
        if (!activities.includes(text)) {
          return ctx.reply('Будь ласка, оберіть один із варіантів (low, light, medium, high):');
        }
        
        userData.tempProfile!.activity = text as Profile['activity'];
        userData.state = 'waiting_goal';
        saveMemoryState(userId, userData);
        ctx.reply('Яка ваша ціль?', Markup.keyboard([
          ['🔻 Схуднення', '⚖️ Підтримка', '🔺 Набір маси']
        ]).oneTime().resize());
        break;
      }

      case 'waiting_goal': {
        let goal: Profile['goal'];
        if (text.includes('Схуднення')) goal = 'lose';
        else if (text.includes('Набір')) goal = 'gain';
        else if (text.includes('Підтримка')) goal = 'maintain';
        else return ctx.reply('Будь ласка, оберіть один із варіантів на клавіатурі.');

        const temp = userData.tempProfile!;
        const bmr = calculateBMR(temp.weight!, temp.height!, temp.age!, temp.sex!);
        const tdee = calculateTDEE(bmr, temp.activity!);

        const profile: Profile = {
          age: temp.age!,
          height: temp.height!,
          weight: temp.weight!,
          sex: temp.sex!,
          activity: temp.activity!,
          goal: goal,
          bmr: bmr,
          tdee: tdee
        };

        await saveProfile(userId, profile);
        userData.state = 'idle';
        userData.tempProfile = undefined;
        saveMemoryState(userId, userData);

        const resultMsg = `✅ Профіль збережено!\n\n` +
                          `🔥 Ваш TDEE: ${tdee.toFixed(2)} ккал\n` +
                          `🎯 Ціль: ${text}\n\n` +
                          `Використовуйте /plan для деталей.`;
        
        ctx.reply(resultMsg, Markup.keyboard([
          ['/add_meal', '/today'],
          ['/my_profile', '📋 Plan'],
          ['/help']
        ]).resize());
        break;
      }

      case 'waiting_meal': {
        if (!GEMINI_API_KEY) {
          userData.state = 'idle';
          saveMemoryState(userId, userData);
          return ctx.reply('Помилка: GEMINI_API_KEY не налаштовано.');
        }

        ctx.reply('Аналізую вашу їжу... ⏳');
        
        const aiResponse = await estimateCalories(text, GEMINI_API_KEY);

        if (!aiResponse || aiResponse.items.length === 0) {
          userData.state = 'idle';
          saveMemoryState(userId, userData);
          return ctx.reply('Не вдалося проаналізувати їжу. Спробуйте описати простіше.');
        }

        const meal: Meal = {
          user_id: userId,
          raw_text: text,
          calories_estimated: aiResponse.total_calories,
          ai_response_json: JSON.stringify(aiResponse)
        };
        
        await addMeal(meal);
        userData.state = 'idle';
        saveMemoryState(userId, userData);

        let resultMsg = `✅ *Знайдено:*\n\n`;
        aiResponse.items.forEach(item => {
          resultMsg += `• ${item.name}: ${Math.round(item.calories)} kcal (${item.grams}g)\n`;
        });
        resultMsg += `\n🔥 *Всього:* ${Math.round(aiResponse.total_calories)} kcal\n`;
        resultMsg += `📊 *Confidence:* ${Math.round(aiResponse.confidence * 100)}%\n\n`;
        resultMsg += `_Примітка: це орієнтовна оцінка калорій._`;

        ctx.replyWithMarkdown(resultMsg, Markup.keyboard([
          ['/add_meal', '/today'],
          ['/my_profile', '📋 Plan'],
          ['/help']
        ]).resize());
        break;
      }
    }
  });

  return bot;
}
