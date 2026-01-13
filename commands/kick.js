// ================== الإعدادات ==================
const config = {
  name: 'kick',
  aliases: ['طرد', 'كيك', 'إخراج'],
  description: 'طرد عضو أو أكثر من المجموعة (بالمنشن أو بالرد على رسالتهم)',
  usage: '.kick @منشن أو رد على رسالة العضو',
  category: 'اوامر المشرفين',
  ownerOnly: false,
  adminOnly: true,
  groupOnly: true
};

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

// ================== دالة فحص إذا كان المستخدم أدمن ==================
async function isUserAdmin(sock, chatId, userId) {
  try {
    const groupMeta = await sock.groupMetadata(chatId);
    
    for (const participant of groupMeta.participants) {
      // فحص مباشر
      if (participant.id === userId) {
        return participant.admin === 'admin' || participant.admin === 'superadmin';
      }
      
      // فحص بعد التنظيف
      const cleanParticipant = participant.id.split('@')[0].split(':')[0];
      const cleanUser = userId.split('@')[0].split(':')[0];
      
      if (cleanParticipant === cleanUser) {
        return participant.admin === 'admin' || participant.admin === 'superadmin';
      }
    }
    
    return false;
  } catch (error) {
    console.error('⚠️ خطأ في فحص صلاحيات المستخدم:', error.message);
    return false;
  }
}

// ================== دالة استخراج اسم المستخدم ورقمه ==================
async function getUserInfo(sock, userId) {
  try {
    const [contact] = await sock.onWhatsApp(userId);
    const phoneNumber = userId.split('@')[0];
    
    return {
      name: contact?.name || contact?.notify || phoneNumber,
      phone: phoneNumber,
      jid: userId
    };
  } catch (e) {
    const phoneNumber = userId.split('@')[0];
    return {
      name: phoneNumber,
      phone: phoneNumber,
      jid: userId
    };
  }
}

// ================== التنفيذ ==================
async function execute(sock, chatId, message, args) {
  try {
    // التحويل لـ string
    const chatIdStr = typeof chatId === 'string' ? chatId : String(chatId);
    
    console.log(`🔨 أمر الطرد في: ${chatIdStr}`);
    
    // فحص إذا كانت مجموعة
    if (!chatIdStr.endsWith('@g.us')) {
      return await sock.sendMessage(chatIdStr, {
        text: '❌ هذا الأمر يعمل في المجموعات فقط!'
      }, { quoted: message });
    }
    
    // فحص صلاحيات البوت أولاً
    const botIsAdmin = await isBotAdmin(sock, chatIdStr);
    
    if (!botIsAdmin) {
      console.log('❌ البوت ليس أدمن!');
      return await sock.sendMessage(chatIdStr, {
        text: '❌ يجب أن أكون مشرفاً لطرد الأعضاء!\n\n🔧 اجعلني مشرفاً أولاً.'
      }, { quoted: message });
    }
    
    console.log('✅ البوت أدمن، متابعة...');
    
    // فحص صلاحيات المرسل
    const senderId = message.key.participant || message.key.remoteJid;
    const isOwner = message.key.fromMe;
    
    if (!isOwner) {
      const senderIsAdmin = await isUserAdmin(sock, chatIdStr, senderId);
      
      if (!senderIsAdmin) {
        console.log(`❌ المرسل ${senderId} ليس أدمن!`);
        return await sock.sendMessage(chatIdStr, {
          text: '❌ هذا الأمر للمشرفين فقط!'
        }, { quoted: message });
      }
    }
    
    console.log('✅ المرسل مصرح له، متابعة...');
    
    // استخراج الأعضاء المراد طردهم
    let usersToKick = [];
    
    // من المنشن
    if (message.message?.extendedTextMessage?.contextInfo?.mentionedJid) {
      usersToKick = message.message.extendedTextMessage.contextInfo.mentionedJid;
    }
    // من الرد
    else if (message.message?.extendedTextMessage?.contextInfo?.participant) {
      usersToKick = [message.message.extendedTextMessage.contextInfo.participant];
    }
    
    if (usersToKick.length === 0) {
      return await sock.sendMessage(chatIdStr, {
        text: '❌ يرجى منشن العضو المراد طرده أو الرد على رسالته!\n\n📝 مثال:\n.kick @العضو'
      }, { quoted: message });
    }
    
    console.log(`👥 الأعضاء المراد طردهم: ${usersToKick.join(', ')}`);
    
    // جمع معرفات البوت لمنع طرد نفسه
    const botIdentifiers = [];
    try {
      const mainNumber = sock.user.id.split(':')[0];
      botIdentifiers.push(mainNumber);
      botIdentifiers.push(mainNumber + '@s.whatsapp.net');
      botIdentifiers.push(mainNumber + '@c.us');
      if (sock.user.lid) botIdentifiers.push(sock.user.lid);
      if (sock.user.jid) botIdentifiers.push(sock.user.jid);
      if (global.botIdentifiers) {
        global.botIdentifiers.forEach(id => botIdentifiers.push(id));
      }
    } catch (e) {
      console.error('⚠️ خطأ في جمع معرفات البوت:', e.message);
    }
    
    // فحص إذا كان يحاول طرد البوت
    const tryingToKickBot = usersToKick.some(userId => {
      if (botIdentifiers.includes(userId)) return true;
      
      const cleanUser = userId.split('@')[0].split(':')[0];
      return botIdentifiers.some(botId => {
        const cleanBot = botId.split('@')[0].split(':')[0];
        return cleanUser === cleanBot;
      });
    });
    
    if (tryingToKickBot) {
      console.log('🚫 محاولة طرد البوت نفسه!');
      return await sock.sendMessage(chatIdStr, {
        text: '🤖 لا أستطيع طرد نفسي!'
      }, { quoted: message });
    }
    
    // فحص الأدمنز - لا نطرد المشرفين
    const results = {
      kicked: [],   // تم طردهم بنجاح
      failed: []    // فشل طردهم
    };
    
    for (const userId of usersToKick) {
      try {
        // فحص إذا كان المستخدم أدمن
        const userIsAdmin = await isUserAdmin(sock, chatIdStr, userId);
        
        if (userIsAdmin) {
          const userInfo = await getUserInfo(sock, userId);
          results.failed.push({
            ...userInfo,
            reason: 'مشرف في المجموعة'
          });
          console.log(`⚠️ لا يمكن طرد ${userInfo.name} (مشرف)`);
          continue;
        }
        
        // محاولة الطرد
        console.log(`🔄 جاري طرد: ${userId}`);
        
        const response = await sock.groupParticipantsUpdate(
          chatIdStr,
          [userId],
          'remove'
        );
        
        console.log(`📊 استجابة الطرد:`, response);
        
        // فحص نجاح العملية
        if (response && response[0]) {
          const status = response[0].status;
          
          if (status === '200' || status === 200 || status === 'success') {
            // نجح الطرد
            const userInfo = await getUserInfo(sock, userId);
            results.kicked.push(userInfo);
            console.log(`✅ تم طرد ${userInfo.name} بنجاح`);
          } else {
            // فشل الطرد
            const userInfo = await getUserInfo(sock, userId);
            results.failed.push({
              ...userInfo,
              reason: `كود الخطأ: ${status}`
            });
            console.log(`❌ فشل طرد ${userInfo.name}: ${status}`);
          }
        } else {
          // لا توجد استجابة واضحة، نفترض النجاح
          const userInfo = await getUserInfo(sock, userId);
          results.kicked.push(userInfo);
          console.log(`⚠️ تم إرسال طلب الطرد لـ ${userInfo.name} (بدون تأكيد)`);
        }
        
        // انتظار قصير بين الطردات
        await new Promise(resolve => setTimeout(resolve, 500));
        
      } catch (error) {
        console.error(`❌ خطأ في طرد ${userId}:`, error.message);
        const userInfo = await getUserInfo(sock, userId);
        results.failed.push({
          ...userInfo,
          reason: error.message || 'خطأ غير معروف'
        });
      }
    }
    
    // ========== **بناء رسالة النتيجة مع المنشن الصحيح** ==========
    let resultMessage = '';
    const mentions = [];
    
    if (results.kicked.length > 0) {
      // **إصلاح: استخدام المنشن بشكل صحيح**
      resultMessage += '✅ *تم الطرد بنجاح:*\n\n';
      
      for (const user of results.kicked) {
        const phoneNumber = user.phone;
        resultMessage += `👤 @${phoneNumber}\n`;
        
        // إضافة JID للـ mentions
        if (user.jid) {
          mentions.push(user.jid);
        }
      }
      resultMessage += '\n';
    }
    
    if (results.failed.length > 0) {
      resultMessage += '❌ *فشل الطرد:*\n\n';
      
      for (const user of results.failed) {
        const phoneNumber = user.phone;
        resultMessage += `👤 @${phoneNumber}\n`;
        resultMessage += `⚠️ ${user.reason}\n\n`;
        
        // إضافة JID للـ mentions للفاشلين أيضاً
        if (user.jid) {
          mentions.push(user.jid);
        }
      }
    }
    
    if (!resultMessage) {
      resultMessage = '❌ لم يتم طرد أي عضو!';
    }
    
    // **تحسين: إضافة تذييل للرسالة**
    if (results.kicked.length > 0) {
      resultMessage += `\n📊 *الإحصائية:*\n`;
      resultMessage += `✅ ناجح: ${results.kicked.length}\n`;
      resultMessage += `❌ فاشل: ${results.failed.length}\n`;
      
      // رسائل عشوائية حسب عدد المطرودين
      const kickMessages = [
        `تم تنظيف المجموعة بنجاح! 🧹`,
        `وداعاً للمخربين! 👋`,
        `حافظنا على نظافة المجموعة! ✨`,
        `تم تطبيق القوانين بنجاح! ⚖️`,
        `المجموعة الآن أكثر أماناً! 🔒`
      ];
      
      const randomMessage = kickMessages[Math.floor(Math.random() * kickMessages.length)];
      resultMessage += `\n${randomMessage}`;
    }
    
    // إرسال النتيجة مع المنشن الصحيح
    await sock.sendMessage(chatIdStr, {
      text: resultMessage.trim(),
      mentions: mentions.length > 0 ? mentions : undefined
    }, { quoted: message });
    
    console.log(`✅ اكتمل الأمر: ${results.kicked.length} تم طردهم، ${results.failed.length} فشل`);
    
    // **إضافة: رد فعل لتأكيد العملية**
    try {
      if (results.kicked.length > 0) {
        await sock.sendMessage(chatIdStr, {
          react: {
            text: '✅',
            key: message.key
          }
        });
      }
    } catch (e) {
      console.log('⚠️ فشل إرسال رد الفعل');
    }
    
  } catch (error) {
    console.error('❌ خطأ عام في أمر kick:', error);
    try {
      const chatIdStr = typeof chatId === 'string' ? chatId : String(chatId);
      await sock.sendMessage(chatIdStr, {
        text: '❌ حدث خطأ أثناء تنفيذ الأمر\n\n⚠️ تأكد من أن البوت مشرف ولديه صلاحية إزالة الأعضاء.'
      }, { quoted: message });
    } catch (e) {
      console.error('❌ فشل إرسال رسالة الخطأ');
    }
  }
}

// ================== التصدير ==================
module.exports = { config, execute };