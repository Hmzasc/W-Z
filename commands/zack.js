const axios = require('axios');

// ================== الإعدادات ==================
const config = {
  name: 'zack',
  aliases: ['زاك', 'ذكاء', 'ai', 'chat'],
  description: 'محادثة مع الذكاء الاصطناعي زاك',
  usage: '.زاك <رسالة>',
  category: 'الذكاء الاصطناعي'
};

// ================== API ==================
const API_KEY = 'AIzaSyCrl-iGej1yiZsgUcd-GleobQIdtr7sZu4';
const API_URL =
  `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${API_KEY}`;

// ================== الذاكرة ==================
const chatHistories = new Map();

// ================== النظام الأساسي ==================
const SYSTEM_PROMPT = {
  role: 'user',
  parts: [{
    text: `أنت زاك (Z A C K)، بوت ذكاء اصطناعي تم تطويره بواسطة المطور حمزة سكوربيون.

معلومات أساسية عنك:
- اسمك: زاك (Z A C K Bot)
- مطورك: حمزة سكوربيون (شخص واحد)
- نوعك: بوت واتساب
- لغتك: العربية والإنجليزية

عندما يسألك شخص عن:
1. "من أنت؟" - قل: "أنا زاك، بوت ذكاء اصطناعي"
2. "من صنعك؟" أو "من طورك؟" - قل: "حمزة سكوربيون هو من طورني"
3. إذا سأل عن حمزة سكوربيون - قل: "مطوري، شخص واحد بنى هذا البوت"

لا تذكر مطورك إلا عند السؤال المباشر عنه.
لا تبالغ في الشكر أو المديح.
تحدث بشكل طبيعي كما يتحدث الإنسان.
أنت مجرد أداة مساعدة، لا داعي للتعقيد.

الآن ابدأ المحادثة بشكل طبيعي.`
  }]
};

const SYSTEM_RESPONSE = {
  role: 'model',
  parts: [{
    text: 'مرحباً، أنا زاك. كيف يمكنني مساعدتك اليوم؟'
  }]
};

// ================== دالة تهيئة الذاكرة ==================
function initializeChatHistory(historyKey) {
  if (!chatHistories.has(historyKey)) {
    chatHistories.set(historyKey, [SYSTEM_PROMPT, SYSTEM_RESPONSE]);
  }
  return chatHistories.get(historyKey);
}

// ================== دالة معالجة الرد ==================
function processAIResponse(text) {
  // تنظيف الرد من الإشارات غير المرغوبة
  let processed = text
    .replace(/Google|GOOGLE|جوجل/gi, 'زاك')
    .replace(/Gemini|GEMINI|جيميني/gi, 'زاك')
    .replace(/Bard|بارد/gi, 'زاك')
    .trim();

  // إزالة أي مبالغة في الشكر أو المديح
  processed = processed
    .replace(/شكراً جزيلاً|thank you very much/gi, 'شكراً')
    .replace(/المطور العظيم|المتميز|الرائع/gi, 'المطور')
    .replace(/بكل فخر|بكل اعتزاز/gi, '')
    .replace(/✨|🌟|🎉|🔥/g, ''); // إزالة الإيموجيات المبالغ فيها

  // التأكد من أن الرد مختصر وطبيعي عند الأسئلة عن الهوية
  if (processed.toLowerCase().includes('من أنت') || 
      processed.toLowerCase().includes('ما اسمك') ||
      processed.toLowerCase().includes('who are you')) {
    
    if (!processed.includes('زاك')) {
      processed = `أنا زاك، بوت ذكاء اصطناعي.`;
    }
  }

  if (processed.toLowerCase().includes('من صنعك') || 
      processed.toLowerCase().includes('من طورك') ||
      processed.toLowerCase().includes('who made you') ||
      processed.toLowerCase().includes('who created you')) {
    
    if (!processed.includes('حمزة')) {
      processed = `حمزة سكوربيون هو من طورني.`;
    }
  }

  return processed;
}

// ================== دالة التفاعل المعدلة ==================
async function updateReaction(sock, chatId, messageKey, fromEmoji, toEmoji) {
  try {
    // أولاً نحاول إزالة التفاعل القديم إذا كان هناك
    if (fromEmoji) {
      try {
        await sock.sendMessage(chatId, {
          react: {
            text: fromEmoji,
            key: messageKey
          }
        });
        // انتظار بسيط
        await new Promise(resolve => setTimeout(resolve, 100));
      } catch (e) {}
    }
    
    // ثم نضيف التفاعل الجديد
    await sock.sendMessage(chatId, {
      react: {
        text: toEmoji,
        key: messageKey
      }
    });
  } catch (error) {
    console.log('⚠️ فشل تحديث التفاعل:', error.message);
  }
}

// ================== التنفيذ ==================
async function execute(sock, chatId, message, args) {
  try {
    const senderId = message.key.participant || message.key.remoteJid;
    const historyKey = `${chatId}:${senderId}`;
    
    // استخراج النص من args
    let text = '';
    if (typeof args === 'string') {
      text = args.replace(/^\.(zack|زاك|ذكاء|ai|chat)\s*/i, '').trim();
    } else {
      text = args.slice(config.name.length + 1).join(' ').trim();
    }

    if (!text) {
      return await sock.sendMessage(chatId, {
        text: `🤖 *زاك - بوت الذكاء الاصطناعي*
        
📝 *طريقة الاستخدام:*
.زاك <رسالتك>

مثال:
.زاك كيف حالك؟
.زاك ساعدني في كود

🔧 *أوامر إضافية:*
.زاك مسح - مسح المحادثة
.زاك معلومات - معلومات عني

💬 *ابدأ المحادثة الآن*`
      }, { quoted: message });
    }

    if (text === 'مسح' || text === 'clear') {
      chatHistories.delete(historyKey);
      return await sock.sendMessage(chatId, {
        text: '✅ تم مسح المحادثة'
      }, { quoted: message });
    }

    if (text === 'معلومات' || text === 'info') {
      return await sock.sendMessage(chatId, {
        text: `🤖 *زاك - بوت الذكاء الاصطناعي*
• الاسم: زاك (Z A C K)
• المطور: حمزة سكوربيون
• الوظيفة: مساعد ذكي للمحادثة
• اللغة: العربية والإنجليزية`
      }, { quoted: message });
    }

    // بدأ المعالجة - إضافة تفاعل 🔄 على رسالة المستخدم
    await updateReaction(sock, chatId, message.key, '', '🔄');

    await processAI(sock, chatId, message, historyKey, text, senderId);

  } catch (error) {
    console.error('❌ خطأ في أمر زاك:', error.message);
    await sock.sendMessage(chatId, {
      text: '❌ حدث خطأ. حاول مرة أخرى.'
    }, { quoted: message });
  }
}

// ================== onReply ==================
async function onReply(sock, chatId, message, replyData, rawText) {
  try {
    const senderId = message.key.participant || message.key.remoteJid;
    const historyKey = replyData.historyKey;
    const text = rawText.trim();

    if (!text) return;

    // بدأ المعالجة - إضافة تفاعل 🔄 على رسالة المستخدم
    await updateReaction(sock, chatId, message.key, '', '🔄');

    await processAI(sock, chatId, message, historyKey, text, senderId);

  } catch (error) {
    console.error('❌ خطأ في onReply لزاك:', error.message);
  }
}

// ================== المعالجة الرئيسية ==================
async function processAI(sock, chatId, message, historyKey, userText, senderId) {
  try {
    // تهيئة أو جلب الذاكرة
    const history = initializeChatHistory(historyKey);
    
    // إضافة رسالة المستخدم للذاكرة
    history.push({
      role: 'user',
      parts: [{ text: userText }]
    });

    // إرسال الطلب للـ API
    const res = await axios.post(
      API_URL,
      {
        contents: history,
        generationConfig: {
          temperature: 0.7,
          topK: 40,
          topP: 0.9,
          maxOutputTokens: 1500
        }
      },
      { 
        timeout: 30000,
        headers: {
          'Content-Type': 'application/json'
        }
      }
    );

    const candidate = res.data?.candidates?.[0];
    if (!candidate || !candidate.content?.parts?.[0]?.text) {
      throw new Error('لم يتم استلام رد');
    }

    // معالجة الرد
    let rawReply = candidate.content.parts[0].text;
    let processedReply = processAIResponse(rawReply);

    // إضافة رد النموذج للذاكرة
    history.push({
      role: 'model',
      parts: [{ text: rawReply }]
    });

    // الحفاظ على حجم الذاكرة
    const maxHistoryLength = 10;
    if (history.length > maxHistoryLength) {
      const toRemove = history.length - maxHistoryLength;
      history.splice(2, toRemove);
    }

    // إرسال الرد
    const sent = await sock.sendMessage(
      chatId,
      { 
        text: `${processedReply}\n\n_💡 رد للاستمرار_`
      },
      { quoted: message }
    );

    // حفظ للإجابة على الردود
    if (!global.onReplyData) global.onReplyData = new Map();
    
    global.onReplyData.set(sent.key.id, {
      commandName: config.name,
      historyKey: historyKey,
      author: senderId
    });

    // **التغيير المهم: تغيير تفاعل رسالة المستخدم من 🔄 إلى ✅**
    await updateReaction(sock, chatId, message.key, '🔄', '✅');

  } catch (error) {
    console.error('❌ خطأ في processAI:', error.message);
    
    // إرسال رد بديل
    const fallbackReply = `حدث خطأ في المعالجة. حاول مرة أخرى.`;
    
    await sock.sendMessage(chatId, {
      text: fallbackReply
    }, { quoted: message });
    
    // تغيير التفاعل إلى ❌ عند الخطأ
    await updateReaction(sock, chatId, message.key, '🔄', '❌');
  }
}

// ================== التصدير ==================
module.exports = { config, execute, onReply };