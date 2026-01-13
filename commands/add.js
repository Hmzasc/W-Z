// ================== الإعدادات ==================
const config = {
  name: 'add',
  aliases: ['اضافة', 'ادخال', 'invite'],
  description: 'إضافة عضو للمجموعة برقمه',
  usage: '.اضافة <رقم> أو .اضافة <رقم1> <رقم2> ...',
  category: 'اوامر المشرفين',
  ownerOnly: false,
  adminOnly: true,
  groupOnly: true
};

// ================== دالة تنظيف الرقم ==================
function cleanPhoneNumber(number) {
  // إزالة كل شيء ما عدا الأرقام
  let cleaned = number.replace(/[^0-9]/g, '');
  
  // إزالة الصفر من البداية إذا كان موجوداً
  if (cleaned.startsWith('0')) {
    cleaned = cleaned.substring(1);
  }
  
  // إضافة @ في النهاية
  return cleaned + '@s.whatsapp.net';
}

// ================== دالة استخراج اسم المستخدم ==================
async function getUserInfo(sock, userId) {
  try {
    // محاولة جلب الاسم من معلومات المستخدم
    const [contact] = await sock.onWhatsApp(userId);
    const phoneNumber = userId.split('@')[0];
    
    return {
      name: contact?.name || contact?.notify || `مستخدم ${phoneNumber}`,
      phone: phoneNumber,
      jid: userId,
      // إذا كان المستخدم له اسم معروف
      hasName: !!(contact?.name || contact?.notify)
    };
  } catch (e) {
    const phoneNumber = userId.split('@')[0];
    return {
      name: `مستخدم ${phoneNumber}`,
      phone: phoneNumber,
      jid: userId,
      hasName: false
    };
  }
}

// ================== دالة فحص إذا كان البوت أدمن ==================
async function isBotAdmin(sock, chatId) {
  try {
    const groupMeta = await sock.groupMetadata(chatId);
    
    // جمع جميع معرفات البوت الممكنة
    const botIdentifiers = [];
    try {
      const mainNumber = sock.user.id.split(':')[0];
      botIdentifiers.push(mainNumber);
      botIdentifiers.push(mainNumber + '@s.whatsapp.net');
      botIdentifiers.push(mainNumber + '@c.us');
      if (sock.user.lid) botIdentifiers.push(sock.user.lid);
      if (sock.user.jid) botIdentifiers.push(sock.user.jid);
      
      // من المعرفات المحفوظة عالمياً
      if (global.botIdentifiers && global.botIdentifiers.size > 0) {
        global.botIdentifiers.forEach(id => botIdentifiers.push(id));
      }
    } catch (e) {
      console.error('⚠️ خطأ في جمع معرفات البوت:', e.message);
    }
    
    // البحث عن البوت في قائمة الأعضاء
    for (const participant of groupMeta.participants) {
      // فحص مباشر
      if (botIdentifiers.includes(participant.id)) {
        return participant.admin === 'admin' || participant.admin === 'superadmin';
      }
      
      // فحص بعد التنظيف
      const cleanParticipant = participant.id.split('@')[0].split(':')[0];
      const matched = botIdentifiers.some(botId => {
        const cleanBot = botId.split('@')[0].split(':')[0];
        return cleanParticipant === cleanBot;
      });
      
      if (matched) {
        return participant.admin === 'admin' || participant.admin === 'superadmin';
      }
    }
    
    return false;
  } catch (error) {
    console.error('⚠️ خطأ في فحص صلاحيات البوت:', error.message);
    return false;
  }
}

// ================== التنفيذ ==================
async function execute(sock, chatId, message, args) {
  try {
    // تحويل chatId لـ string إذا لم يكن
    const chatIdStr = typeof chatId === 'string' ? chatId : String(chatId);
    
    console.log(`📝 ChatId: ${chatIdStr}`);
    
    // فحص إذا كان في مجموعة
    if (!chatIdStr.endsWith('@g.us')) {
      return await sock.sendMessage(chatIdStr, {
        text: '❌ هذا الأمر يعمل في المجموعات فقط!'
      }, { quoted: message });
    }
    
    // فحص إذا كان البوت أدمن
    const botIsAdmin = await isBotAdmin(sock, chatIdStr);
    if (!botIsAdmin) {
      return await sock.sendMessage(chatIdStr, {
        text: '❌ يجب أن أكون مشرفاً لإضافة أعضاء!'
      }, { quoted: message });
    }
    
    // استخراج الأرقام من الرسالة
    const text = args.slice(config.name.length + 1).trim();
    if (!text) {
      return await sock.sendMessage(chatIdStr, {
        text: `❌ الاستخدام: ${config.usage}\n\n📝 مثال:\n.اضافة 22231411832\n ضع مفتاح الدولة اولا قبل اي رقم :222`
      }, { quoted: message });
    }
    
    // استخراج جميع الأرقام
    const numbers = text.split(/\s+/);
    console.log(`📝 الأرقام المطلوب إضافتها: ${numbers.join(', ')}`);
    
    // نتائج الإضافة
    const results = {
      success: [],
      failed: []
    };
    
    // إضافة كل رقم
    for (const num of numbers) {
      try {
        const userId = cleanPhoneNumber(num);
        const phoneNumber = userId.split('@')[0];
        
        console.log(`🔄 جاري إضافة: ${phoneNumber}`);
        
        // محاولة الإضافة
        try {
          const response = await sock.groupParticipantsUpdate(
            chatIdStr,
            [userId],
            'add'
          );
          
          console.log(`✅ استجابة الإضافة:`, response);
          
          // الحصول على معلومات المستخدم
          const userInfo = await getUserInfo(sock, userId);
          
          results.success.push(userInfo);
          
          // انتظار قصير بين الإضافات
          await new Promise(resolve => setTimeout(resolve, 1000));
          
        } catch (addError) {
          console.error(`❌ فشل إضافة ${phoneNumber}:`, addError.message);
          results.failed.push({
            number: phoneNumber,
            reason: addError.message || 'خطأ غير معروف'
          });
        }
        
      } catch (cleanError) {
        console.error(`❌ خطأ في معالجة الرقم ${num}:`, cleanError.message);
        results.failed.push({
          number: num,
          reason: 'رقم غير صالح'
        });
      }
    }
    
    // ========== **بناء رسالة النتائج مع المنشن الصحيح** ==========
    let resultMessage = '';
    const mentions = [];
    
    if (results.success.length > 0) {
      resultMessage += '✅ *تمت الإضافة بنجاح:*\n\n';
      
      for (const user of results.success) {
        const phoneNumber = user.phone;
        
        // **إصلاح: المنشن للاسم فقط، الرقم كنص منفصل**
        resultMessage += `👤 @${phoneNumber}\n`;           // هذا سيكون منشن
        resultMessage += `📱 +${phoneNumber}\n`;           // هذا نص عادي
        
        // إضافة اسم المستخدم الفعلي إذا كان مختلفاً عن الرقم
        if (user.hasName && user.name !== `مستخدم ${phoneNumber}`) {
          resultMessage += `🏷️ ${user.name}\n`;
        }
        
        resultMessage += `━━━━━━━━━━━━━━\n`;
        
        // إضافة JID للـ mentions
        if (user.jid) {
          mentions.push(user.jid);
        }
      }
    }
    
    if (results.failed.length > 0) {
      resultMessage += '\n❌ *فشلت الإضافة:*\n\n';
      for (const fail of results.failed) {
        resultMessage += `📱 ${fail.number}\n`;
        resultMessage += `⚠️ ${fail.reason}\n`;
        resultMessage += `━━━━━━━━━━━━━━\n`;
      }
    }
    
    // **تحسين: إضافة إحصائية**
    if (results.success.length > 0) {
      resultMessage += `\n📊 *الإحصائية:*\n`;
      resultMessage += `✅ نجاح: ${results.success.length}\n`;
      resultMessage += `❌ فشل: ${results.failed.length}\n`;
      
      // رسائل عشوائية حسب النجاح
      const successMessages = [
        `🎉 تمت إضافة الأعضاء الجدد بنجاح!`,
        `✨ المجموعة الآن أكثر نشاطاً بأعضائها الجدد!`,
        `👥 تم توسيع دائرة المجموعة بنجاح!`,
        `🚀 الأعضاء الجدد على الطريق!`,
        `💫 مرحباً بالأعضاء الجدد في المجموعة!`
      ];
      
      const randomMessage = successMessages[Math.floor(Math.random() * successMessages.length)];
      resultMessage += `\n${randomMessage}`;
    }
    
    // إرسال النتائج مع المنشن الصحيح
    await sock.sendMessage(chatIdStr, {
      text: resultMessage.trim(),
      mentions: mentions.length > 0 ? mentions : undefined
    }, { quoted: message });
    
    // **إضافة رد فعل لتأكيد العملية**
    try {
      if (results.success.length > 0) {
        await sock.sendMessage(chatIdStr, {
          react: {
            text: '✅',
            key: message.key
          }
        });
      } else if (results.failed.length > 0) {
        await sock.sendMessage(chatIdStr, {
          react: {
            text: '❌',
            key: message.key
          }
        });
      }
    } catch (e) {
      console.log('⚠️ فشل إرسال رد الفعل');
    }
    
    console.log(`✅ اكتمل الأمر: ${results.success.length} نجح، ${results.failed.length} فشل`);
    
  } catch (error) {
    console.error('❌ خطأ في أمر اضافة:', error);
    try {
      const chatIdStr = typeof chatId === 'string' ? chatId : String(chatId);
      await sock.sendMessage(chatIdStr, {
        text: '❌ حدث خطأ أثناء إضافة الأعضاء'
      }, { quoted: message });
    } catch (e) {
      console.error('❌ فشل إرسال رسالة الخطأ');
    }
  }
}

// ================== التصدير ==================
module.exports = { config, execute };