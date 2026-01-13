const fs = require('fs');
const path = require('path');

const config = {
  name: 'antilink',
  aliases: ['م_الروابط', 'حماية'],
  description: 'مكافحة الروابط وحماية إعدادات المجموعة',
  usage: '.antilink on/off',
  category: 'اوامر المشرفين',
  ownerOnly: false,
  adminOnly: true,
  groupOnly: true
};

const dataPath = path.join(__dirname, '../data/antilink.json');

// ================== دوال البيانات ==================
function getData() {
  try {
    if (!fs.existsSync(dataPath)) {
      const dir = path.dirname(dataPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(dataPath, JSON.stringify({ groups: {} }, null, 2));
    }
    return JSON.parse(fs.readFileSync(dataPath, 'utf8'));
  } catch (error) {
    console.error('⚠️ خطأ في قراءة بيانات antilink:', error.message);
    return { groups: {} };
  }
}

function saveData(data) {
  try {
    const dir = path.dirname(dataPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(dataPath, JSON.stringify(data, null, 2));
    return true;
  } catch (error) {
    console.error('⚠️ خطأ في حفظ بيانات antilink:', error.message);
    return false;
  }
}

// ================== دالة فحص إذا كان البوت أدمن ==================
async function isBotAdmin(sock, chatId) {
  try {
    const groupMeta = await sock.groupMetadata(chatId);
    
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
    
    for (const participant of groupMeta.participants) {
      if (botIdentifiers.includes(participant.id)) {
        return participant.admin === 'admin' || participant.admin === 'superadmin';
      }
      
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
      if (participant.id === userId) {
        return participant.admin === 'admin' || participant.admin === 'superadmin';
      }
      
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

// ================== التنفيذ ==================
async function execute(sock, chatId, message, args) {
  try {
    const chatIdStr = typeof chatId === 'string' ? chatId : String(chatId);
    
    // فحص إذا كانت مجموعة
    if (!chatIdStr.endsWith('@g.us')) {
      return await sock.sendMessage(chatIdStr, {
        text: '❌ هذا الأمر للمجموعات فقط!'
      }, { quoted: message });
    }
    
    // فحص صلاحيات البوت
    const botIsAdmin = await isBotAdmin(sock, chatIdStr);
    
    if (!botIsAdmin) {
      console.log('❌ البوت ليس أدمن في antilink!');
      return await sock.sendMessage(chatIdStr, {
        text: '❌ يجب أن أكون مشرفاً لتفعيل الحماية!\n\n🔧 اجعلني مشرفاً أولاً.\n\n💡 الحماية تشمل:\n• حذف الروابط\n• حماية الإعدادات'
      }, { quoted: message });
    }
    
    console.log('✅ البوت أدمن، متابعة antilink...');
    
    // استخراج الأمر
    const action = args.split(' ')[1]?.toLowerCase();
    
    if (!action || !['on', 'off', 'تشغيل', 'ايقاف', 'إيقاف'].includes(action)) {
      return await sock.sendMessage(chatIdStr, {
        text: `🛡️ *نظام الحماية*

📝 الاستخدام:
• .antilink on (تشغيل)
• .antilink off (إيقاف)

🔒 الحماية تشمل:
• حذف الروابط تلقائياً
• حماية اسم المجموعة
• حماية وصف المجموعة

⚠️ يجب أن أكون مشرفاً!`
      }, { quoted: message });
    }
    
    const enable = ['on', 'تشغيل'].includes(action);
    
    console.log(`${enable ? '🔛' : '📴'} ${enable ? 'تفعيل' : 'تعطيل'} الحماية في ${chatIdStr}`);
    
    const data = getData();
    
    if (!data.groups[chatIdStr]) {
      data.groups[chatIdStr] = {};
    }
    
    data.groups[chatIdStr].antilink = enable;
    data.groups[chatIdStr].protectSettings = enable;
    
    // حفظ الإعدادات الأصلية عند التفعيل
    if (enable) {
      try {
        const groupMetadata = await sock.groupMetadata(chatIdStr);
        data.groups[chatIdStr].originalName = groupMetadata.subject;
        data.groups[chatIdStr].originalDesc = groupMetadata.desc || '';
        console.log(`📝 تم حفظ الإعدادات الأصلية: ${groupMetadata.subject}`);
      } catch (e) {
        console.error('⚠️ فشل حفظ الإعدادات الأصلية:', e.message);
      }
    }
    
    // حفظ البيانات
    const saved = saveData(data);
    
    if (!saved) {
      return await sock.sendMessage(chatIdStr, {
        text: '❌ فشل حفظ الإعدادات!'
      }, { quoted: message });
    }
    
    // رسالة النجاح
    await sock.sendMessage(chatIdStr, {
      text: enable ?
        `✅ *تم تشغيل الحماية بنجاح!*

🔒 الآن سيتم:
• حذف الروابط تلقائياً
• حماية اسم المجموعة
• حماية وصف المجموعة

⚡ النظام يعمل الآن!` :
        `⚠️ *تم إيقاف الحماية!*

📢 الروابط والإعدادات غير محمية الآن.`
    }, { quoted: message });
    
    console.log(`✅ ${enable ? 'تم التفعيل' : 'تم التعطيل'} بنجاح`);
    
  } catch (error) {
    console.error('❌ خطأ في أمر antilink:', error);
    try {
      const chatIdStr = typeof chatId === 'string' ? chatId : String(chatId);
      await sock.sendMessage(chatIdStr, {
        text: '❌ حدث خطأ أثناء تنفيذ الأمر'
      }, { quoted: message });
    } catch (e) {
      console.error('❌ فشل إرسال رسالة الخطأ');
    }
  }
}

// ================== فحص الروابط - يُستدعى من main.js ==================
async function checkMessage(sock, message) {
  try {
    const chatId = message.key.remoteJid;
    
    // فقط في المجموعات
    if (!chatId || !chatId.endsWith('@g.us')) return;
    
    const data = getData();
    
    // فحص إذا كان النظام مفعل
    if (!data.groups[chatId]?.antilink) return;
    
    console.log(`🔍 فحص رسالة في ${chatId}`);
    
    // استخراج النص
    const text =
      message.message?.conversation ||
      message.message?.extendedTextMessage?.text ||
      message.message?.imageMessage?.caption ||
      message.message?.videoMessage?.caption ||
      '';
    
    if (!text) return;
    
    // regex للروابط
    const linkRegex = /(https?:\/\/|www\.|wa\.me|whatsapp\.com|t\.me|bit\.ly|tinyurl\.com|chat\.whatsapp\.com)/gi;
    
    if (linkRegex.test(text)) {
      console.log(`🔗 تم اكتشاف رابط!`);
      
      const senderId = message.key.participant || message.key.remoteJid;
      
      // فحص إذا كان المرسل أدمن
      const senderIsAdmin = await isUserAdmin(sock, chatId, senderId);
      
      if (senderIsAdmin) {
        console.log(`✅ المرسل ${senderId} مشرف، السماح بالرابط`);
        return;
      }
      
      console.log(`🚫 المرسل ${senderId} ليس مشرف، حذف الرسالة...`);
      
      // محاولة حذف الرسالة
      try {
        await sock.sendMessage(chatId, { delete: message.key });
        console.log('✅ تم حذف الرسالة');
        
        // إرسال تحذير
        try {
          const userName = senderId.split('@')[0];
          await sock.sendMessage(chatId, {
            text: `⚠️ *تم حذف رابط!*

❌ الروابط ممنوعة في هذه المجموعة
👤 المرسل: @${userName}

🛡️ نظام الحماية`,
            mentions: [senderId]
          });
        } catch (e) {
          console.error('⚠️ فشل إرسال رسالة التحذير:', e.message);
        }
        
      } catch (deleteError) {
        console.error('❌ فشل حذف الرسالة:', deleteError.message);
        
        // إرسال رسالة توضيحية
        try {
          await sock.sendMessage(chatId, {
            text: '❌ لا أستطيع حذف الرسائل!\n\n🔧 تأكد من أنني مشرف ولدي صلاحية حذف الرسائل.'
          });
        } catch (e) {
          console.error('⚠️ فشل إرسال رسالة الخطأ');
        }
      }
    }
    
  } catch (error) {
    console.error('❌ خطأ في checkMessage:', error);
  }
}

// ================== حماية الإعدادات - يُستدعى من main.js ==================
async function protectGroupSettings(sock, update) {
  try {
    const chatId = update.id;
    
    if (!chatId || !chatId.endsWith('@g.us')) return;
    
    const data = getData();
    
    // فحص إذا كانت الحماية مفعلة
    if (!data.groups[chatId]?.protectSettings) return;
    
    const action = update.action;
    
    console.log(`🛡️ فحص تغيير في ${chatId}: ${action}`);
    
    // حماية الاسم
    if (action === 'subject' && update.subject) {
      const originalName = data.groups[chatId].originalName;
      
      if (originalName && update.subject !== originalName) {
        console.log(`🔄 محاولة تغيير الاسم من "${originalName}" إلى "${update.subject}"`);
        
        // فحص صلاحيات البوت
        const botIsAdmin = await isBotAdmin(sock, chatId);
        
        if (!botIsAdmin) {
          console.log('❌ البوت ليس أدمن، لا يمكن حماية الاسم');
          return;
        }
        
        try {
          // إعادة الاسم الأصلي
          await sock.groupUpdateSubject(chatId, originalName);
          console.log('✅ تم إعادة الاسم الأصلي');
          
          // إرسال إشعار
          await sock.sendMessage(chatId, {
            text: `🛡️ *تم إعادة اسم المجموعة*

📝 الاسم المحمي: ${originalName}

⚠️ الاسم محمي من التغيير`
          });
          
        } catch (e) {
          console.error('❌ فشل إعادة الاسم:', e.message);
        }
      }
    }
    
    // حماية الوصف
    if (action === 'desc' && update.desc !== undefined) {
      const originalDesc = data.groups[chatId].originalDesc || '';
      
      if (update.desc !== originalDesc) {
        console.log(`🔄 محاولة تغيير الوصف`);
        
        const botIsAdmin = await isBotAdmin(sock, chatId);
        
        if (!botIsAdmin) {
          console.log('❌ البوت ليس أدمن، لا يمكن حماية الوصف');
          return;
        }
        
        try {
          await sock.groupUpdateDescription(chatId, originalDesc);
          console.log('✅ تم إعادة الوصف الأصلي');
          
          await sock.sendMessage(chatId, {
            text: '🛡️ *تم إعادة وصف المجموعة*\n\n⚠️ الوصف محمي من التغيير'
          });
          
        } catch (e) {
          console.error('❌ فشل إعادة الوصف:', e.message);
        }
      }
    }
    
  } catch (error) {
    console.error('❌ خطأ في protectGroupSettings:', error);
  }
}

// ================== التصدير ==================
module.exports = { config, execute, checkMessage, protectGroupSettings };