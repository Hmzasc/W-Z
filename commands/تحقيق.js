const fs = require('fs');
const path = require('path');

// ================== تحميل البيانات من JSON ==================
const crimeDataPath = path.join(__dirname, 'crime_data.json');
const crimeData = JSON.parse(fs.readFileSync(crimeDataPath, 'utf8'));

// ================== الإعدادات ==================
const config = {
  name: 'جريمة',
  aliases: ['تحقيق', 'جريمة_فندق', 'لغز'],
  description: 'لعبة تحقيق جريمة قتل - اكتشف القاتل الحقيقي',
  usage: '.جريمة',
  category: 'الالعاب',
  ownerOnly: false,
  adminOnly: false,
  groupOnly: false
};

// ================== متغيرات اللعبة ==================
const activeGames = new Map();

// ================== وظائف المساعدة ==================
function checkTimeLimit(gameState) {
  if (!gameState.startTime) return false;
  const elapsed = Date.now() - gameState.startTime;
  return elapsed > crimeData.gameConfig.timeLimit;
}

function getRemainingTime(gameState) {
  if (!gameState.startTime) return crimeData.gameConfig.timeLimit;
  const elapsed = Date.now() - gameState.startTime;
  const remaining = crimeData.gameConfig.timeLimit - elapsed;
  return Math.max(0, Math.floor(remaining / 1000));
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${minutes}:${secs < 10 ? '0' : ''}${secs}`;
}

function getLocationMenu(gameState, currentLocation) {
  const location = crimeData.locations[currentLocation];
  let text = `📍 **أنت الآن في: ${location.name}**\n\n`;
  text += `${location.description}\n\n`;
  
  if (location.characters && location.characters.length > 0) {
    text += `👤 **الأشخاص الموجودون:**\n`;
    location.characters.forEach(charKey => {
      const char = crimeData.characters[charKey];
      text += `- ${char.name} (${char.role})\n`;
    });
    text += '\n';
  }
  
  const remaining = getRemainingTime(gameState);
  text += `⏳ **الوقت المتبقي:** ${formatTime(remaining)}\n`;
  text += `🎒 **الأدوات:** ${gameState.inventory && gameState.inventory.length > 0 ? gameState.inventory.join(', ') : 'لا شيء'}\n`;
  text += `📋 **الأدلة:** ${gameState.evidenceCollected ? gameState.evidenceCollected.length : 0}/${Object.keys(crimeData.evidenceList).length}\n`;
  text += `👥 **المستجوبين:** ${gameState.suspectsQuestioned ? gameState.suspectsQuestioned.length : 0}/${Object.keys(crimeData.characters).length}\n`;
  text += `🎯 **النقاط:** ${gameState.score || 0}\n\n`;
  
  text += `❓ **ماذا تريد أن تفعل؟**\n`;
  text += `1. 🔍 فحص المكان\n`;
  text += `2. 👥 التحدث مع ${location.characters && location.characters.length > 0 ? 'الأشخاص هنا' : '(لا أحد هنا)'}\n`;
  text += `3. 🗺️ الانتقال إلى مكان آخر\n`;
  text += `4. 📋 عرض قائمة الأدلة\n`;
  text += `5. 🎒 فحص المخزون\n`;
  text += `6. ⚖️ اتهام مشتبه به\n`;
  
  return text;
}

// ================== الوظائف الرئيسية المعدلة ==================
async function handleExamineLocation(sock, chatId, gameId, gameData) {
  const { gameState, currentLocation } = gameData;
  const location = crimeData.locations[currentLocation];
  let evidenceText = '';
  
  if (location.evidence && Array.isArray(location.evidence)) {
    location.evidence.forEach(evidenceKey => {
      const evidence = crimeData.evidenceList[evidenceKey];
      if (evidence && !gameState.evidenceCollected.includes(evidenceKey)) {
        // تحقق من المتطلبات
        if (!evidence.requires || evidence.requires.every(req => gameState.evidenceCollected.includes(req))) {
          gameState.evidenceCollected.push(evidenceKey);
          gameState.score += evidence.points;
          
          evidenceText += `🎉 **وجدت دليلاً جديداً!**\n\n`;
          evidenceText += `🔍 **${evidence.name}**\n`;
          evidenceText += `📍 ${evidence.location}\n`;
          evidenceText += `📝 ${evidence.description}\n`;
          evidenceText += `🎯 +${evidence.points} نقطة\n`;
          evidenceText += `🔗 ${evidence.misleading ? '⚠️ دليل مضلل' : '✅ دليل حقيقي'}\n\n`;
          
          // إضافة أدوات إذا لزم
          if (evidenceKey === 'عقد_تأمين_مزور') {
            gameState.inventory.push('مفتاح_المكتب');
            evidenceText += `🔑 **حصلت على: مفتاح المكتب**\n`;
          } else if (evidenceKey === 'دم_على_مئزر') {
            gameState.inventory.push('تقرير_مبدئي');
            evidenceText += `📄 **حصلت على: تقرير مبدئي**\n`;
          } else if (evidenceKey === 'رسائل_تهديد') {
            gameState.inventory.push('إذن_الزوجة');
            evidenceText += `📝 **حصلت على: إذن الزوجة**\n`;
          } else if (evidenceKey === 'فاتورة_مزورة') {
            gameState.inventory.push('كلمة_سر_الأمن');
            evidenceText += `🔐 **حصلت على: كلمة سر غرفة الأمن**\n`;
          }
        }
      }
    });
  }
  
  if (evidenceText === '') {
    evidenceText = '🔍 لم تجد أي أدلة جديدة في هذا المكان.\n';
  }
  
  const remaining = getRemainingTime(gameState);
  evidenceText += `\n⏳ **الوقت المتبقي:** ${formatTime(remaining)}\n`;
  evidenceText += `🎒 **الأدوات:** ${gameState.inventory.join(', ') || 'لا شيء'}\n`;
  evidenceText += `🎯 **النقاط:** ${gameState.score}\n\n`;
  evidenceText += 'أرسل أي شيء للعودة';
  
  const sent = await sock.sendMessage(chatId, { text: evidenceText });
  
  // تحديث البيانات
  gameData.gameState = gameState;
  activeGames.set(gameId, gameData);
  
  global.onReplyData.set(sent.key.id, {
    commandName: config.name,
    step: 1,
    chatId: gameId
  });
}

async function handleTalkToCharacter(sock, chatId, gameId, gameData) {
  const { gameState, currentLocation } = gameData;
  const location = crimeData.locations[currentLocation];
  
  if (!location.characters || location.characters.length === 0) {
    const sent = await sock.sendMessage(chatId, { text: '❌ لا يوجد أحد هنا للتحدث معه.' });
    global.onReplyData.set(sent.key.id, {
      commandName: config.name,
      step: 1,
      chatId: gameId
    });
    return;
  }
  
  const characterKey = location.characters[0];
  const character = crimeData.characters[characterKey];
  
  const conversationText = `👤 **التحدث مع: ${character.name} (${character.role})**\n\n`;
  conversationText += `${character.alibi}\n\n`;
  conversationText += `❓ **أسئلة يمكنك طرحها:**\n`;
  character.questions.forEach((q, i) => {
    conversationText += `${i + 1}. ${q}\n`;
  });
  conversationText += `4. عرض أدلة لديك\n`;
  conversationText += `5. العودة`;
  
  const sent = await sock.sendMessage(chatId, { text: conversationText });
  
  // تحديث البيانات
  gameData.currentCharacter = characterKey;
  activeGames.set(gameId, gameData);
  
  global.onReplyData.set(sent.key.id, {
    commandName: config.name,
    step: 2,
    chatId: gameId
  });
}

async function handleMoveLocation(sock, chatId, gameId, gameData) {
  let locationsText = `🗺️ **اختر مكاناً للانتقال إليه:**\n\n`;
  
  const locationList = [
    { key: 'المطبخ', name: 'المطبخ' },
    { key: 'غرفة_الضحية', name: 'غرفة الضحية' },
    { key: 'مكتب_المدير', name: 'مكتب المدير' },
    { key: 'غرفة_الزوجة', name: 'غرفة الزوجة' },
    { key: 'غرفة_الغسيل', name: 'غرفة الغسيل' },
    { key: 'ممر_الخدم', name: 'ممر الخدم' },
    { key: 'غرفة_الأمن', name: 'غرفة الأمن' },
    { key: 'غرفة_الإسعاف', name: 'غرفة الإسعاف' },
    { key: 'مكتب_الاستقبال', name: 'مكتب الاستقبال' }
  ];
  
  locationList.forEach((loc, index) => {
    const location = crimeData.locations[loc.key];
    let status = '✅';
    
    if (!location.accessible) {
      if (location.requires && location.requires.length > 0) {
        const hasReq = location.requires.every(req => gameData.gameState.inventory.includes(req));
        status = hasReq ? '✅' : '🔒';
      } else {
        status = '❌';
      }
    }
    
    locationsText += `${index + 1}. ${loc.name} ${status}\n`;
  });
  
  locationsText += `\n10. العودة`;
  locationsText += `\n\nأرسل رقم المكان (1-10)`;
  
  const sent = await sock.sendMessage(chatId, { text: locationsText });
  global.onReplyData.set(sent.key.id, {
    commandName: config.name,
    step: 3,
    chatId: gameId
  });
}

async function handleLocationSelection(sock, chatId, gameId, gameData, text) {
  if (text === '10') {
    const menuText = getLocationMenu(gameData.gameState, gameData.currentLocation);
    const sent = await sock.sendMessage(chatId, { text: menuText });
    global.onReplyData.set(sent.key.id, {
      commandName: config.name,
      step: 1,
      chatId: gameId
    });
    return;
  }
  
  const locationMap = {
    '1': 'المطبخ',
    '2': 'غرفة_الضحية',
    '3': 'مكتب_المدير',
    '4': 'غرفة_الزوجة',
    '5': 'غرفة_الغسيل',
    '6': 'ممر_الخدم',
    '7': 'غرفة_الأمن',
    '8': 'غرفة_الإسعاف',
    '9': 'مكتب_الاستقبال'
  };
  
  const newLocationKey = locationMap[text];
  if (!newLocationKey) {
    const sent = await sock.sendMessage(chatId, { text: '❌ مكان غير صالح.' });
    global.onReplyData.set(sent.key.id, {
      commandName: config.name,
      step: 3,
      chatId: gameId
    });
    return;
  }
  
  const location = crimeData.locations[newLocationKey];
  
  // التحقق من المتطلبات
  if (!location.accessible && location.requires && location.requires.length > 0) {
    const hasReq = location.requires.every(req => gameData.gameState.inventory.includes(req));
    if (!hasReq) {
      const sent = await sock.sendMessage(
        chatId,
        { text: `❌ **المكان مقفل!**\n\nتحتاج إلى: ${location.requires.join(', ')}` }
      );
      global.onReplyData.set(sent.key.id, {
        commandName: config.name,
        step: 1,
        chatId: gameId
      });
      return;
    }
  }
  
  // تحديث الموقع
  const oldLocation = gameData.currentLocation;
  gameData.currentLocation = newLocationKey;
  
  // إضافة نقاط للموقع الجديد
  if (!gameData.gameState.locationsVisited.includes(newLocationKey)) {
    gameData.gameState.locationsVisited.push(newLocationKey);
    gameData.gameState.score += 10;
  }
  
  const menuText = getLocationMenu(gameData.gameState, newLocationKey);
  const sent = await sock.sendMessage(chatId, { text: menuText });
  
  // حفظ التغييرات
  activeGames.set(gameId, gameData);
  
  global.onReplyData.set(sent.key.id, {
    commandName: config.name,
    step: 1,
    chatId: gameId
  });
}

async function handleShowEvidence(sock, chatId, gameId, gameData) {
  const { gameState } = gameData;
  let evidenceText = '📋 **قائمة الأدلة المجمعة:**\n\n';
  
  if (!gameState.evidenceCollected || gameState.evidenceCollected.length === 0) {
    evidenceText += 'لم تجمع أي أدلة بعد.\n';
  } else {
    gameState.evidenceCollected.forEach(evidenceKey => {
      const evidence = crimeData.evidenceList[evidenceKey];
      if (evidence) {
        evidenceText += `🔍 **${evidence.name}**\n`;
        evidenceText += `📍 ${evidence.location}\n`;
        evidenceText += `📝 ${evidence.description}\n`;
        evidenceText += `🎯 ${evidence.points} نقطة | ${evidence.misleading ? '⚠️ مضلل' : '✅ حقيقي'}\n\n`;
      }
    });
  }
  
  const remaining = getRemainingTime(gameState);
  evidenceText += `\n⏳ **الوقت المتبقي:** ${formatTime(remaining)}\n`;
  evidenceText += `🎯 **إجمالي النقاط:** ${gameState.score}\n`;
  evidenceText += `📊 **الأدلة:** ${gameState.evidenceCollected ? gameState.evidenceCollected.length : 0}/${Object.keys(crimeData.evidenceList).length}\n\n`;
  evidenceText += 'أرسل أي شيء للعودة';
  
  const sent = await sock.sendMessage(chatId, { text: evidenceText });
  global.onReplyData.set(sent.key.id, {
    commandName: config.name,
    step: 1,
    chatId: gameId
  });
}

async function handleShowInventory(sock, chatId, gameId, gameData) {
  const { gameState } = gameData;
  let inventoryText = '🎒 **المخزون:**\n\n';
  
  if (!gameState.inventory || gameState.inventory.length === 0) {
    inventoryText += 'لا تملك أي أدوات.\n';
  } else {
    gameState.inventory.forEach(item => {
      inventoryText += `• ${item}\n`;
    });
  }
  
  inventoryText += '\nأرسل أي شيء للعودة';
  
  const sent = await sock.sendMessage(chatId, { text: inventoryText });
  global.onReplyData.set(sent.key.id, {
    commandName: config.name,
    step: 1,
    chatId: gameId
  });
}

async function handleAccuse(sock, chatId, gameId, gameData) {
  const { gameState } = gameData;
  
  // التحقق من الشروط
  if (!gameState.evidenceCollected || gameState.evidenceCollected.length < crimeData.gameConfig.minEvidence) {
    const sent = await sock.sendMessage(
      chatId,
      { text: `❌ **لا يمكنك الاتهام الآن!**\n\nتحتاج إلى جمع ${crimeData.gameConfig.minEvidence} أدلة على الأقل.\nالأدلة الحالية: ${gameState.evidenceCollected ? gameState.evidenceCollected.length : 0}/${crimeData.gameConfig.minEvidence}` }
    );
    global.onReplyData.set(sent.key.id, {
      commandName: config.name,
      step: 1,
      chatId: gameId
    });
    return;
  }
  
  if (!gameState.suspectsQuestioned || gameState.suspectsQuestioned.length < crimeData.gameConfig.minSuspects) {
    const sent = await sock.sendMessage(
      chatId,
      { text: `❌ **لا يمكنك الاتهام الآن!**\n\nتحتاج إلى استجواب ${crimeData.gameConfig.minSuspects} مشتبه بهم على الأقل.\nالمستجوبين: ${gameState.suspectsQuestioned ? gameState.suspectsQuestioned.length : 0}/${crimeData.gameConfig.minSuspects}` }
    );
    global.onReplyData.set(sent.key.id, {
      commandName: config.name,
      step: 1,
      chatId: gameId
    });
    return;
  }
  
  const remaining = getRemainingTime(gameState);
  const accuseText = `⚖️ **اتهام المشتبه به** ⚖️\n\n` +
    `من تعتقد أنه القاتل؟\n\n` +
    `1. المدير أحمد\n` +
    `2. الشيف مصطفى\n` +
    `3. النادل سامي\n` +
    `4. الزوجة ليلى\n\n` +
    `⏳ **الوقت المتبقي:** ${formatTime(remaining)}\n\n` +
    `⚠️ **تحذير:** إذا اتهمت الشخص الخطأ، ستنتهي اللعبة!\n` +
    `تأكد من جمع كل الأدلة وتحليلها جيداً.\n\n` +
    `أرسل رقم القاتل الذي تعتقد أنه المذنب (1-4)`;
  
  const sent = await sock.sendMessage(chatId, { text: accuseText });
  global.onReplyData.set(sent.key.id, {
    commandName: config.name,
    step: 4,
    chatId: gameId
  });
}

async function handleConversation(sock, chatId, gameId, gameData, text) {
  const { gameState, currentCharacter } = gameData;
  
  if (!currentCharacter) {
    const sent = await sock.sendMessage(chatId, { text: '❌ لا يوجد شخص محدد للمحادثة.' });
    global.onReplyData.set(sent.key.id, {
      commandName: config.name,
      step: 1,
      chatId: gameId
    });
    return;
  }
  
  const character = crimeData.characters[currentCharacter];
  
  if (['1', '2', '3'].includes(text)) {
    const questionIndex = parseInt(text) - 1;
    let answer = '';
    
    switch(currentCharacter) {
      case 'المدير_أحمد':
        if (questionIndex === 0) answer = 'كنت في مكتبي أوقع عقود التأمين. يمكنك التحقق من كاميرات الممر.';
        else if (questionIndex === 1) answer = 'كنت أدين له ببعض المال، لكننا اتفقنا على سداده الشهر القادم.';
        else answer = 'سمعت أنه كان يهدد الشيف مصطفى بشيء، لكنني لست متأكداً من التفاصيل.';
        break;
        
      case 'الشيف_مصطفى':
        if (questionIndex === 0) answer = 'كان هناك مشكلة في إمدادات اللحم، اضطررت لتحضير بديل.';
        else if (questionIndex === 1) answer = 'رأيته مساءً يطلب مشروباً في البار، بدا عليه التوتر.';
        else answer = 'لا أعرف شيئاً عن ذلك، المحاسب هو المسؤول عن الفواتير.';
        break;
        
      case 'النادل_سامي':
        if (questionIndex === 0) answer = 'رأيت الشيف مصطفى يخرج من المطبخ مسرعاً حوالي الساعة 9:30.';
        else if (questionIndex === 1) answer = 'قدمت له الويسكي الساعة 9:15، كان وحيداً.';
        else answer = 'كسرت نظارتي عندما اصطدمت بالباب المفتوح في الممر الخلفي.';
        break;
        
      case 'الزوجة_ليلى':
        if (questionIndex === 0) answer = 'علاقتنا كانت متوترة مؤخراً بسبب مشاكل مالية.';
        else if (questionIndex === 1) answer = 'كان الشيف مصطفى يهدده مؤخراً، لا أعرف السبب.';
        else answer = 'كنت أخطط لزيارة أختي، لكن قررت البقاء بعد ما حدث.';
        break;
    }
    
    // إضافة الشخص لقائمة المستجوبين
    if (!gameState.suspectsQuestioned.includes(currentCharacter)) {
      gameState.suspectsQuestioned.push(currentCharacter);
      gameState.score += 15;
    }
    
    const remaining = getRemainingTime(gameState);
    let answerText = `⏳ **الوقت المتبقي:** ${formatTime(remaining)}\n\n`;
    answerText += `❓ **سؤال:** ${character.questions[questionIndex]}\n\n`;
    answerText += `💬 **الإجابة:** ${answer}\n\n`;
    
    answerText += `❓ **أسئلة أخرى:**\n`;
    character.questions.forEach((q, i) => {
      answerText += `${i + 1}. ${q}\n`;
    });
    answerText += `4. عرض أدلة لديك\n`;
    answerText += `5. العودة`;
    
    const sent = await sock.sendMessage(chatId, { text: answerText });
    
    // حفظ التغييرات
    gameData.gameState = gameState;
    activeGames.set(gameId, gameData);
    
    global.onReplyData.set(sent.key.id, {
      commandName: config.name,
      step: 2,
      chatId: gameId
    });
    return;
  }
  
  if (text === '4') {
    let evidenceText = `🔍 **عرض الأدلة لـ ${character.name}**\n\n`;
    
    if (!gameState.evidenceCollected || gameState.evidenceCollected.length === 0) {
      evidenceText += 'لا تملك أي أدلة لعرضها.\n';
      evidenceText += '\nاكتب "رجوع" للعودة';
    } else {
      evidenceText += 'اختر دليلاً لعرضه:\n\n';
      gameState.evidenceCollected.forEach((evidenceKey, index) => {
        const evidence = crimeData.evidenceList[evidenceKey];
        if (evidence) {
          evidenceText += `${index + 1}. ${evidence.name}\n`;
        }
      });
      evidenceText += `\nأرسل رقم الدليل (1-${gameState.evidenceCollected.length}) أو اكتب 'رجوع'`;
    }
    
    const sent = await sock.sendMessage(chatId, { text: evidenceText });
    global.onReplyData.set(sent.key.id, {
      commandName: config.name,
      step: 5,
      chatId: gameId
    });
    return;
  }
  
  if (text === '5') {
    const menuText = getLocationMenu(gameState, gameData.currentLocation);
    const sent = await sock.sendMessage(chatId, { text: menuText });
    global.onReplyData.set(sent.key.id, {
      commandName: config.name,
      step: 1,
      chatId: gameId
    });
    return;
  }
  
  // إذا لم يكن الإدخال صحيحاً، أعد عرض قائمة الأسئلة
  let conversationText = `👤 **التحدث مع: ${character.name} (${character.role})**\n\n`;
  conversationText += `${character.alibi}\n\n`;
  conversationText += `❓ **أسئلة يمكنك طرحها:**\n`;
  character.questions.forEach((q, i) => {
    conversationText += `${i + 1}. ${q}\n`;
  });
  conversationText += `4. عرض أدلة لديك\n`;
  conversationText += `5. العودة`;
  
  const sent = await sock.sendMessage(chatId, { text: conversationText });
  global.onReplyData.set(sent.key.id, {
    commandName: config.name,
    step: 2,
    chatId: gameId
  });
}
async function handleShowEvidenceToCharacter(sock, chatId, gameId, gameData, text) {
  const { gameState, currentCharacter } = gameData;
  
  if (text.toLowerCase() === 'رجوع') {
    const character = crimeData.characters[currentCharacter];
    
    let conversationText = `👤 **التحدث مع: ${character.name} (${character.role})**\n\n`;
    conversationText += `${character.alibi}\n\n`;
    conversationText += `❓ **أسئلة يمكنك طرحها:**\n`;
    character.questions.forEach((q, i) => {
      conversationText += `${i + 1}. ${q}\n`;
    });
    conversationText += `4. عرض أدلة لديك\n`;
    conversationText += `5. العودة`;
    
    const sent = await sock.sendMessage(chatId, { text: conversationText });
    global.onReplyData.set(sent.key.id, {
      commandName: config.name,
      step: 2,
      chatId: gameId
    });
    return;
  }
  
  const evidenceIndex = parseInt(text) - 1;
  if (isNaN(evidenceIndex) || evidenceIndex < 0 || !gameState.evidenceCollected || 
      evidenceIndex >= gameState.evidenceCollected.length) {
    const sent = await sock.sendMessage(chatId, { text: '❌ رقم غير صالح.' });
    global.onReplyData.set(sent.key.id, {
      commandName: config.name,
      step: 5,
      chatId: gameId
    });
    return;
  }
  
  const evidenceKey = gameState.evidenceCollected[evidenceIndex];
  const evidence = crimeData.evidenceList[evidenceKey];
  const character = crimeData.characters[currentCharacter];
  
  // الحصول على رد الشخص من البيانات
  const reactions = crimeData.characterReactions[currentCharacter];
  let reaction = reactions && reactions[evidenceKey] ? reactions[evidenceKey] : reactions.default;
  let points = 5; // نقاط ثابتة لكل تفاعل
  
  gameState.score += points;
  
  const remaining = getRemainingTime(gameState);
  let reactionText = `⏳ **الوقت المتبقي:** ${formatTime(remaining)}\n\n`;
  reactionText += `🔍 **عرضت: ${evidence.name}**\n\n`;
  reactionText += `💬 **رد ${character.name}:**\n"${reaction}"\n\n`;
  reactionText += `🎯 **نقاط:** +${points}\n\n`;
  reactionText += `هل تريد عرض دليل آخر؟\nاكتب 'رجوع' للعودة`;
  
  const sent = await sock.sendMessage(chatId, { text: reactionText });
  
  // حفظ التغييرات
  gameData.gameState = gameState;
  activeGames.set(gameId, gameData);
  
  global.onReplyData.set(sent.key.id, {
    commandName: config.name,
    step: 5,
    chatId: gameId
  });
}

async function handleAccusationResult(sock, chatId, gameId, gameData, text) {
  const { gameState } = gameData;
  
  const accuseMap = {
    '1': 'المدير_أحمد',
    '2': 'الشيف_مصطفى',
    '3': 'النادل_سامي',
    '4': 'الزوجة_ليلى'
  };
  
  const accused = accuseMap[text];
  
  if (!accused) {
    const sent = await sock.sendMessage(chatId, { text: '❌ رقم غير صالح.' });
    global.onReplyData.set(sent.key.id, {
      commandName: config.name,
      step: 4,
      chatId: gameId
    });
    return;
  }
  
  // تحليل التحقيق
  const analysis = analyzeInvestigation(gameState);
  
  if (accused === 'الشيف_مصطفى') {
    // فوز
    const requiredEvidence = ['سكين_مطبخ_ناقص', 'دم_على_مئزر', 'فاتورة_مزورة', 'تسجيلات_كاميرات', 'تقرير_الطبيب_الشرعي'];
    const hasAllEvidence = requiredEvidence.every(ev => gameState.evidenceCollected.includes(ev));
    const misleadingEvidence = gameState.evidenceCollected.filter(ev => 
      crimeData.evidenceList[ev] && crimeData.evidenceList[ev].misleading
    ).length;
    
    let bonus = 0;
    if (hasAllEvidence) bonus += 100;
    if (misleadingEvidence <= 3) bonus += 50;
    
    gameState.score += bonus;
    
    const remainingTime = getRemainingTime(gameState);
    const timeBonus = Math.floor(remainingTime / 10);
    gameState.score += timeBonus;
    
    let endingText = `🎉 **تهانينا! لقد كشفت القاتل الحقيقي!** 🎉\n\n`;
    endingText += `🔪 **القاتل:** الشيف مصطفى\n`;
    endingText += `💀 **السلاح:** سكين مطبخ\n`;
    endingText += `💰 **الدافع:** ابتزاز مالي\n\n`;
    endingText += `${analysis}\n\n`;
    endingText += `📊 **نتيجة التحقيق:**\n`;
    endingText += `✅ الأدلة المجمعة: ${gameState.evidenceCollected.length}/${Object.keys(crimeData.evidenceList).length}\n`;
    endingText += `✅ الأدلة الحقيقية: ${gameState.evidenceCollected.filter(ev => 
      crimeData.evidenceList[ev] && !crimeData.evidenceList[ev].misleading
    ).length}\n`;
    endingText += `⚠️ الأدلة المضللة: ${misleadingEvidence}\n`;
    endingText += `✅ المشتبه بهم المستجوبين: ${gameState.suspectsQuestioned.length}/${Object.keys(crimeData.characters).length}\n`;
    endingText += `✅ الأماكن التي زُرتها: ${gameState.locationsVisited.length}/${Object.keys(crimeData.locations).length}\n`;
    endingText += `⏳ الوقت المتبقي: ${formatTime(remainingTime)}\n`;
    endingText += `🎯 **النقاط النهائية:** ${gameState.score}\n\n`;
    
    if (hasAllEvidence) endingText += `🎖️ **تحقيق مثالي!** حصلت على جميع الأدلة الحاسمة!\n`;
    if (misleadingEvidence <= 3) endingText += `🧠 **تحليل دقيق!** لم تنخدع بكثير من الأدلة المضللة!\n`;
    if (timeBonus > 0) endingText += `⚡ **سرعة بديهة!** حصلت على ${timeBonus} نقطة إضافية للوقت المتبقي!\n`;
    
    endingText += `\n📜 **القصة الكاملة:**\n`;
    endingText += `الشيف مصطفى كان يسرق مواد طعام ويبيعها خارج الفندق.\n`;
    endingText += `الضحية وليد اكتشف السرقة وبدأ بابتزاز الشيف.\n`;
    endingText += `حاول الشيف الدفع في البداية، لكن عندما طلب وليد مبلغاً كبيراً، قرر التخلص منه.\n`;
    endingText += `استخدم سكين مطبخ وخطط لجعل الأمر يبدو كسرقة.\n\n`;
    endingText += `هل تريد اللعب مرة أخرى؟\n`;
    endingText += `اكتب 'نعم' لإعادة اللعبة\n`;
    endingText += `اكتب 'لا' للخروج`;
    
    gameState.gameEnded = true;
    const sent = await sock.sendMessage(chatId, { text: endingText });
    
    // حفظ التغييرات
    gameData.gameState = gameState;
    activeGames.set(gameId, gameData);
    
    global.onReplyData.set(sent.key.id, {
      commandName: config.name,
      step: 6,
      chatId: gameId
    });
  } else {
    // خسارة
    const character = crimeData.characters[accused];
    
    let endingText = `💀 **لقد اتهمت الشخص الخطأ!**\n\n`;
    endingText += `⚖️ **اتهامك:** ${character.name}\n`;
    endingText += `\n`;
    endingText += `${analysis}\n\n`;
    endingText += `❌ **أخطاؤك:**\n`;
    
    if (accused === 'المدير_أحمد') {
      endingText += `- تجاهلت أن المدير لديه حجة غياب قوية (كاميرات الممر)\n`;
      endingText += `- لم تتحقق من أن الرسائل المزورة يمكن تزويرها من قبل أي شخص\n`;
      endingText += `- أغفلت أن الدافع المالي لم يكن كافياً للقتل\n`;
    } else if (accused === 'النادل_سامي') {
      endingText += `- تجاهلت أن النادل كان شاهداً وليس مشتبهاً\n`;
      endingText += `- لم تحقق في سبب كسر نظارته (حادث وليس جريمة)\n`;
      endingText += `- ظننت أن بطاقة الغرفة المفقودة دليل إدانة\n`;
    } else {
      endingText += `- تجاهلت أن الزوجة كانت تتحدث مع أبنائها عبر الهاتف\n`;
      endingText += `- ظننت أن تذكرة السفر دليل على الهروب\n`;
      endingText += `- لم تتحقق من أن الخاتم يمكن أن يكون ضائعاً\n`;
    }
    
    endingText += `\n💡 **الدروس المستفادة:**\n`;
    endingText += `1. لا تتسرع في الاتهام\n`;
    endingText += `2. تحقق من جميع حجج الغياب\n`;
    endingText += `3. تمييز الأدلة الحقيقية عن المضللة\n`;
    endingText += `4. اربط الأدلة معاً بشكل منطقي\n\n`;
    endingText += `هل تريد المحاولة مرة أخرى؟\n`;
    endingText += `اكتب 'نعم' لإعادة اللعبة\n`;
    endingText += `اكتب 'لا' للخروج`;
    
    gameState.gameEnded = true;
    const sent = await sock.sendMessage(chatId, { text: endingText });
    
    // حفظ التغييرات
    gameData.gameState = gameState;
    activeGames.set(gameId, gameData);
    
    global.onReplyData.set(sent.key.id, {
      commandName: config.name,
      step: 6,
      chatId: gameId
    });
  }
}

function analyzeInvestigation(gameState) {
  let analysis = `📊 **تحليل تحقيقاتك:**\n\n`;
  
  if (!gameState.evidenceCollected || gameState.evidenceCollected.length === 0) {
    analysis += `❌ **لم تجمع أي أدلة!**\n`;
    return analysis;
  }
  
  // نسبة الأدلة الحقيقية
  const totalEvidence = gameState.evidenceCollected.length;
  const realEvidence = gameState.evidenceCollected.filter(ev => 
    crimeData.evidenceList[ev] && !crimeData.evidenceList[ev].misleading
  ).length;
  const misleadingEvidence = totalEvidence - realEvidence;
  
  const realPercentage = Math.round((realEvidence / totalEvidence) * 100);
  
  if (realPercentage >= 70) {
    analysis += `✅ **ممتاز في تمييز الأدلة:** ${realPercentage}% من أدلتك كانت حقيقية\n`;
  } else if (realPercentage >= 50) {
    analysis += `⚠️ **جيد ولكن يمكن التحسين:** ${realPercentage}% من أدلتك كانت حقيقية\n`;
  } else {
    analysis += `❌ **ضعيف في التحليل:** ${realPercentage}% فقط من أدلتك كانت حقيقية\n`;
  }
  
  // الأدلة الحاسمة
  const crucialEvidence = ['سكين_مطبخ_ناقص', 'دم_على_مئزر', 'فاتورة_مزورة', 'تسجيلات_كاميرات', 'تقرير_الطبيب_الشرعي'];
  const foundCrucial = gameState.evidenceCollected.filter(ev => crucialEvidence.includes(ev)).length;
  
  analysis += `\n🔍 **الأدلة الحاسمة:** وجدت ${foundCrucial} من ${crucialEvidence.length}\n`;
  
  // الاستجواب
  const totalSuspects = Object.keys(crimeData.characters).length;
  const questioned = gameState.suspectsQuestioned ? gameState.suspectsQuestioned.length : 0;
  const questionedPercentage = Math.round((questioned / totalSuspects) * 100);
  
  if (questionedPercentage >= 75) {
    analysis += `👥 **استجواب شامل:** استجبت ${questionedPercentage}% من المشتبه بهم\n`;
  } else if (questionedPercentage >= 50) {
    analysis += `👥 **استجواب متوسط:** استجبت ${questionedPercentage}% من المشتبه بهم\n`;
  } else {
    analysis += `👥 **استجواب ناقص:** استجبت ${questionedPercentage}% فقط من المشتبه بهم\n`;
  }
  
  // التنقل
  const totalLocations = Object.keys(crimeData.locations).length;
  const visited = gameState.locationsVisited ? gameState.locationsVisited.length : 0;
  const visitedPercentage = Math.round((visited / totalLocations) * 100);
  
  analysis += `\n🗺️ **الأماكن التي زُرتها:** ${visitedPercentage}% من الأماكن\n`;
  
  // التوصيات
  analysis += `\n💡 **توصيات للتحقيق القادم:**\n`;
  
  if (misleadingEvidence > 3) {
    analysis += `- انتبه أكثر للأدلة المضللة\n`;
  }
  
  if (foundCrucial < 3) {
    analysis += `- ابحث عن الأدلة الحاسمة في غرفة الأمن والإسعاف\n`;
  }
  
  if (questioned < 3) {
    analysis += `- استجوب جميع المشتبه بهم للحصول على معلومات كاملة\n`;
  }
  
  return analysis;
}

// ================== التنفيذ الرئيسي ==================
async function execute(sock, chatId, message, args) {
  try {
    // إرسال الرسالة التمهيدية
    const sent = await sock.sendMessage(
      chatId,
      { text: crimeData.gameTexts.intro },
      { quoted: message }
    );

    // تهيئة حالة اللعبة
    const initialGameState = {
      startTime: Date.now(),
      evidenceCollected: [],
      suspectsQuestioned: [],
      locationsVisited: ['اللوبي'],
      inventory: [],
      score: 0,
      gameEnded: false,
      killerRevealed: false
    };

    // حفظ بيانات اللعبة
    const gameData = {
      gameState: initialGameState,
      currentLocation: 'اللوبي',
      conversationStep: 0,
      currentCharacter: null
    };

    activeGames.set(chatId, gameData);

    global.onReplyData.set(sent.key.id, {
      commandName: config.name,
      step: 0,
      chatId: chatId
    });

  } catch (error) {
    console.error('خطأ في execute:', error);
    await sock.sendMessage(
      chatId,
      { text: '❌ حدث خطأ أثناء بدء اللعبة' },
      { quoted: message }
    );
  }
}

// ================== معالجة الردود ==================
async function onReply(sock, chatId, message, replyData, rawText) {
  try {
    const text = rawText.trim();
    const gameId = replyData.chatId || chatId;
    const gameData = activeGames.get(gameId);
    
    if (!gameData) {
      await sock.sendMessage(chatId, { text: '❌ لا توجد لعبة نشطة. اكتب .جريمة للبدء.' });
      return;
    }
    
    // التحقق من انتهاء الوقت
    if (checkTimeLimit(gameData.gameState) && !gameData.gameState.gameEnded) {
      const analysis = analyzeInvestigation(gameData.gameState);
      const timeUpText = `⏰ **انتهى وقت التحقيق!**\n\n` +
        `💀 **الجريمة لم تحل بعد**\n\n` +
        `${analysis}\n\n` +
        `🔪 **\n` +
        `هل تريد المحاولة مرة أخرى؟\n` +
        `اكتب 'نعم' لإعادة اللعبة\n` +
        `اكتب 'لا' للخروج`;
      
      gameData.gameState.gameEnded = true;
      activeGames.set(gameId, gameData);
      
      const sent = await sock.sendMessage(chatId, { text: timeUpText });
      global.onReplyData.set(sent.key.id, {
        commandName: config.name,
        step: 6,
        chatId: gameId
      });
      return;
    }
    
    // حذف الرد السابق
    const quotedId = message.message?.extendedTextMessage?.contextInfo?.stanzaId;
    if (quotedId) {
      try {
        global.onReplyData.delete(quotedId);
      } catch (e) {
        console.log('لم أستطع حذف الرد السابق:', e);
      }
    }
    
    // توجيه إلى الدالة المناسبة بناءً على الخطوة
    switch (replyData.step) {
      case 0:
        if (text === 'بدء') {
          const menuText = getLocationMenu(gameData.gameState, gameData.currentLocation);
          const sent = await sock.sendMessage(chatId, { text: menuText });
          global.onReplyData.set(sent.key.id, {
            commandName: config.name,
            step: 1,
            chatId: gameId
          });
        } else if (text === 'قواعد') {
          const sent = await sock.sendMessage(chatId, { text: crimeData.gameTexts.rules });
          global.onReplyData.set(sent.key.id, {
            commandName: config.name,
            step: 0,
            chatId: gameId
          });
        }
        break;
        
      case 1:
        if (text === '1') {
          await handleExamineLocation(sock, chatId, gameId, gameData);
        } else if (text === '2') {
          await handleTalkToCharacter(sock, chatId, gameId, gameData);
        } else if (text === '3') {
          await handleMoveLocation(sock, chatId, gameId, gameData);
        } else if (text === '4') {
          await handleShowEvidence(sock, chatId, gameId, gameData);
        } else if (text === '5') {
          await handleShowInventory(sock, chatId, gameId, gameData);
        } else if (text === '6') {
          await handleAccuse(sock, chatId, gameId, gameData);
        } else {
          // إعادة إرسال القائمة
          const menuText = getLocationMenu(gameData.gameState, gameData.currentLocation);
          const sent = await sock.sendMessage(chatId, { text: menuText });
          global.onReplyData.set(sent.key.id, {
            commandName: config.name,
            step: 1,
            chatId: gameId
          });
        }
        break;
        
      case 2:
        await handleConversation(sock, chatId, gameId, gameData, text);
        break;
        
      case 3:
        await handleLocationSelection(sock, chatId, gameId, gameData, text);
        break;
        
      case 4:
        await handleAccusationResult(sock, chatId, gameId, gameData, text);
        break;
        
      case 5:
        await handleShowEvidenceToCharacter(sock, chatId, gameId, gameData, text);
        break;
        
      case 6:
        if (text.toLowerCase() === 'نعم') {
          await execute(sock, chatId, message, []);
          activeGames.delete(gameId);
        } else {
          await sock.sendMessage(chatId, { text: 'شكراً للعب! اكتب .جريمة للعب مرة أخرى.' });
          activeGames.delete(gameId);
        }
        break;
        
      default:
        await sock.sendMessage(chatId, { text: '❌ خطوة غير معروفة. ابدأ اللعبة من جديد.' });
        activeGames.delete(gameId);
        break;
    }
    
  } catch (error) {
    console.error('خطأ في onReply:', error);
    await sock.sendMessage(chatId, { 
      text: '❌ حدث خطأ غير متوقع في اللعبة. ابدأ من جديد بـ .جريمة' 
    });
    activeGames.delete(replyData.chatId || chatId);
  }
}

// ================== التصدير ==================
module.exports = { config, execute, onReply };