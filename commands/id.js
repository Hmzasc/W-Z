// ================== الإعدادات ==================
const config = {
  name: 'userinfo',
  aliases: ['معرف', 'info', 'معلومات', 'id'],
  description: 'عرض معلومات أي مستخدم (صورة، اسم، رقم، ID)',
  usage: '.معرف [@منشن] أو [رد على رسالة]',
  category: 'عامة',
  ownerOnly: false,
  adminOnly: false,
  groupOnly: false
};

// ================== دالة استخراج رقم من ID ==================
function extractNumber(userId) {
  if (!userId) return 'غير معروف';
  return userId.split('@')[0].split(':')[0];
}

// ================== دالة استخراج اسم المستخدم ==================
async function getUserName(sock, userId, message, chatId) {
  try {
    // 1. من pushName (إذا كان المرسل نفسه)
    const senderId = message.key.participant || message.key.remoteJid;
    if (userId === senderId && message.pushName) {
      return message.pushName;
    }
    
    // 2. من معلومات المجموعة (الأفضل!)
    const isGroup = chatId.endsWith('@g.us');
    if (isGroup) {
      try {
        const groupMeta = await sock.groupMetadata(chatId);
        // البحث عن المشارك في قائمة الأعضاء
        for (const participant of groupMeta.participants) {
          // مقارنة بطرق متعددة
          if (participant.id === userId || 
              participant.id.split('@')[0] === userId.split('@')[0] ||
              participant.lid === userId) {
            
            // محاولة الحصول على الاسم من الكونتاكت
            try {
              const contact = await sock.onWhatsApp(participant.id);
              if (contact && contact[0]?.notify) {
                return contact[0].notify;
              }
            } catch (e) {
              // تجاهل
            }
            
            // استخدام الرقم الأساسي كاحتياطي
            const mainNumber = participant.id.split('@')[0].split(':')[0];
            if (mainNumber && !mainNumber.includes('lid')) {
              return mainNumber;
            }
          }
        }
      } catch (e) {
        console.error('⚠️ خطأ في groupMetadata:', e.message);
      }
    }
    
    // 3. من onWhatsApp مباشرة
    try {
      const contact = await sock.onWhatsApp(userId);
      if (contact && contact[0]?.notify) {
        return contact[0].notify;
      }
    } catch (e) {
      // تجاهل
    }
    
    // 4. الرقم كاحتياطي نهائي
    return extractNumber(userId);
  } catch (error) {
    console.error('⚠️ خطأ في getUserName:', error.message);
    return extractNumber(userId);
  }
}

// ================== التنفيذ ==================
async function execute(sock, chatId, message, args) {
  try {
    let targetUser = null;
    
    // فحص إذا كان رد على رسالة
    const quotedMsg = message.message?.extendedTextMessage?.contextInfo?.participant;
    if (quotedMsg) {
      targetUser = quotedMsg;
    }
    
    // فحص إذا كان منشن
    const mentionedJid = message.message?.extendedTextMessage?.contextInfo?.mentionedJid;
    if (!targetUser && mentionedJid && mentionedJid.length > 0) {
      targetUser = mentionedJid[0];
    }
    
    // إذا لم يتم تحديد، استخدم المرسل
    if (!targetUser) {
      targetUser = message.key.participant || message.key.remoteJid;
    }
    
    console.log(`🔍 معالجة معلومات المستخدم: ${targetUser}`);
    
    // استخراج المعلومات
    const userNumber = extractNumber(targetUser);
    const userName = await getUserName(sock, targetUser, message, chatId);
    
    console.log(`📝 الاسم المستخرج: ${userName}`);
    console.log(`📱 الرقم المستخرج: ${userNumber}`);
    
    // محاولة الحصول على الصورة
    let profilePic = null;
    try {
      profilePic = await sock.profilePictureUrl(targetUser, 'image');
    } catch (e) {
      console.log(`ℹ️ لا توجد صورة للمستخدم ${userNumber}`);
    }
    
    // بناء الرسالة
    const displayName = userName || userNumber;
    const displayNumber = userNumber.includes('lid') ? 'معرّف مؤقت (LID)' : `+${userNumber}`;
    
    const infoMessage = `
╭━━━━━━━━━━━━━━━━━╮
┃   👤 *معلومات المستخدم*
╰━━━━━━━━━━━━━━━━━╯

┏━━━━━━━━━━━━━━━━━┓
┃ 📝 *الاسم:*
┃ ${displayName}
┣━━━━━━━━━━━━━━━━━┫
┃ 📱 *الرقم:*
┃ ${displayNumber}
┣━━━━━━━━━━━━━━━━━┫
┃ 🆔 *المعرّف:*
┃ ${targetUser}
┗━━━━━━━━━━━━━━━━━┛

╭━━━━━━━━━━━━━━━━━╮
┃ ⚡ *Z A C K  Bot*
╰━━━━━━━━━━━━━━━━━╯
`.trim();

    // إرسال الرد
    if (profilePic) {
      await sock.sendMessage(chatId, {
        image: { url: profilePic },
        caption: infoMessage,
        contextInfo: {
          mentionedJid: [targetUser]
        }
      }, { quoted: message });
    } else {
      await sock.sendMessage(chatId, {
        text: `⚠️ *لا توجد صورة شخصية*\n\n${infoMessage}`,
        contextInfo: {
          mentionedJid: [targetUser]
        }
      }, { quoted: message });
    }
    
    console.log(`✅ تم عرض معلومات: ${userName} (+${userNumber})`);
    
  } catch (error) {
    console.error('❌ خطأ في أمر معرف:', error);
    try {
      await sock.sendMessage(chatId, {
        text: '❌ حدث خطأ أثناء استخراج معلومات المستخدم'
      }, { quoted: message });
    } catch (e) {
      console.error('❌ فشل إرسال رسالة الخطأ');
    }
  }
}

// ================== التصدير ==================
module.exports = { config, execute };