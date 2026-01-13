const axios = require("axios");
const fs = require('fs');
const path = require('path');

// مسارات تخزين البيانات
const usersDataPath = path.join(__dirname, '../data/users.json');
const flagWinsPath = path.join(__dirname, '../data/flag_wins.json');

// دوال مساعدة لتخزين البيانات
function readJSON(filePath, defaultValue = {}) {
  try {
    if (!fs.existsSync(filePath)) {
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(filePath, JSON.stringify(defaultValue, null, 2));
      return defaultValue;
    }
    const data = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.error(`خطأ في قراءة ${filePath}:`, error.message);
    return defaultValue;
  }
}

function writeJSON(filePath, data) {
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
    return true;
  } catch (error) {
    console.error(`خطأ في كتابة ${filePath}:`, error.message);
    return false;
  }
}

// دالة للحصول على اسم المستخدم
async function getUserName(sock, userId) {
  try {
    // أولاً نحاول من التخزين المحلي
    const usersData = readJSON(usersDataPath, {});
    if (usersData[userId]?.name) {
      return usersData[userId].name;
    }
    
    // نحاول من جهات الاتصال
    try {
      const [contact] = await sock.onWhatsApp(userId);
      if (contact?.name || contact?.notify) {
        return contact.name || contact.notify;
      }
    } catch (e) {}
    
    // نرجع رقم الهاتف
    return userId.split('@')[0];
  } catch (error) {
    return userId.split('@')[0];
  }
}

module.exports = {
  config: {
    name: "اعلام",
    aliases: ["لعبة_الأعلام", "flag", "flags"],
    description: "خـمِـن إســم الــدولــة مِـن خِــلال الــعــلــم 🌍🏳️",
    category: "الالعاب",
    usage: ".اعلام [قائمة]"
  },

  execute: async function(sock, chatId, message, args) {
    try {
      const body = message.message?.conversation || 
                   message.message?.extendedTextMessage?.text || '';
      const command = body.toLowerCase().trim();
      
      // إذا طلب القائمة
      if (command.includes('قائمة')) {
        const flagWins = readJSON(flagWinsPath, {});
        const chatWins = flagWins[chatId] || {};
        
        const sortedWins = Object.entries(chatWins)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 10); // أعلى 10 لاعبين
        
        if (sortedWins.length === 0) {
          return await sock.sendMessage(chatId, {
            text: "📭 لا توجد نتائج مسجلة بعد.\nابدأ اللعب باستخدام: `.اعلام`"
          }, { quoted: message });
        }
        
        let leaderboard = "🏆 ✧ ترتيب لاعبـي لُعْبَـة الأَعْـلَام ✧ 🏆\n\n";
        
        for (let i = 0; i < sortedWins.length; i++) {
          const [userId, wins] = sortedWins[i];
          const userName = await getUserName(sock, userId);
          leaderboard += `${i + 1}. ✧ ${userName} ✧\n🕹️ عدد مرات الفـــوز: ⟨${wins}⟩\n━━━━━━━━━━━━━━\n`;
        }
        
        return await sock.sendMessage(chatId, {
          text: leaderboard
        }, { quoted: message });
      }
      
      // اجلب كل الدول من REST Countries
      const response = await axios.get("https://restcountries.com/v3.1/all?fields=translations,name,flags");
      const countries = response.data;

      // اختر دولة عشوائية
      const random = countries[Math.floor(Math.random() * countries.length)];

      const flagUrl = random.flags?.png || random.flags?.svg;
      const country = random.name.common; 
      const country_ar = random.translations?.ara?.common || country;
      
      // حمل العلم كـ buffer
      const flagResponse = await axios.get(flagUrl, { responseType: 'arraybuffer' });
      const flagBuffer = Buffer.from(flagResponse.data, 'binary');

      const questionMessage = `━━━━━━━━━━━━━━
🏳️ ✧ لُـعْـبَـة الأَعْـلَام ✧ 🏳️
━━━━━━━━━━━━━━
💡 خــمــن إســم هــذه الــدولــة:
━━━━━━━━━━━━━━`;

      const sent = await sock.sendMessage(chatId, {
        image: flagBuffer,
        caption: questionMessage
      }, { quoted: message });

      // حفظ بيانات الرد
      if (!global.onReplyData) global.onReplyData = new Map();
      
      global.onReplyData.set(sent.key.id, {
        commandName: "اعلام",
        step: "guess",
        data: {
          flagUrl,
          country,
          country_ar,
          messageID: sent.key.id,
          chatId,
          senderId: message.key.participant || message.key.remoteJid
        }
      });

      console.log(`✅ سؤال علم جديد: ${country_ar} (${country})`);

    } catch (error) {
      console.error(`❌ خطأ في لعبة الأعلام:`, error.message);
      await sock.sendMessage(chatId, {
        text: `⚠️ حدث خطأ: ${error.message}`
      }, { quoted: message });
    }
  },

  onReply: async function(sock, chatId, message, replyData, rawText) {
    try {
      const { country, country_ar, messageID, senderId } = replyData.data;
      const userAnswer = rawText.toLowerCase().trim();
      
      const getCoin = 350; 
      const getExp = 200;
      
      // تحقق من الإجابة
      if (userAnswer === country.toLowerCase() || userAnswer === country_ar.toLowerCase()) {
        // ✅ الإجابة الصحيحة
        
        // حذف رسالة السؤال إن أمكن
        try {
          await sock.sendMessage(chatId, {
            delete: {
              id: messageID,
              remoteJid: chatId,
              fromMe: true
            }
          });
        } catch (e) {}
        
        // تحديث بيانات المستخدم
        const usersData = readJSON(usersDataPath, {});
        const userId = senderId;
        
        if (!usersData[userId]) {
          usersData[userId] = {
            name: await getUserName(sock, userId),
            money: 0,
            exp: 0,
            games: 0,
            wins: 0
          };
        }
        
        usersData[userId].money += getCoin;
        usersData[userId].exp += getExp;
        usersData[userId].games += 1;
        usersData[userId].wins += 1;
        usersData[userId].name = await getUserName(sock, userId); // تحديث الاسم
        
        writeJSON(usersDataPath, usersData);
        
        // تحديث سجل الفوز في هذه المجموعة
        const flagWins = readJSON(flagWinsPath, {});
        if (!flagWins[chatId]) flagWins[chatId] = {};
        if (!flagWins[chatId][userId]) flagWins[chatId][userId] = 0;
        flagWins[chatId][userId] += 1;
        writeJSON(flagWinsPath, flagWins);
        
        const successMessage = `━━━━━━━━━━━━━━
🎉 ✧ إجــابــة صــحــيــحــة ✧ 🎉
━━━━━━━━━━━━━━
✨ ربحت ✧ ${getCoin} ✧ عملة
⚡ ربحت ✧ ${getExp} ✧ خـبرة
━━━━━━━━━━━━━━`;
        
        await sock.sendMessage(chatId, {
          text: successMessage
        }, { quoted: message });
        
      } else {
        // ❌ الإجابة الخاطئة
        
        // حذف رسالة السؤال إن أمكن
        try {
          await sock.sendMessage(chatId, {
            delete: {
              id: messageID,
              remoteJid: chatId,
              fromMe: true
            }
          });
        } catch (e) {}
        
        const failMessage = `━━━━━━━━━━━━━━
❌ ✧ إجــابــة خــاطــئــة ✧ ❌
━━━━━━━━━━━━━━
💡 الــجــواب الــصــحــيــح هـو:
🌍 ${country_ar}  (${country})
━━━━━━━━━━━━━━`;
        
        await sock.sendMessage(chatId, {
          text: failMessage
        }, { quoted: message });
      }
      
      // حذف البيانات من onReplyData
      const quotedMsgId = message.message?.extendedTextMessage?.contextInfo?.stanzaId;
      if (quotedMsgId && global.onReplyData.has(quotedMsgId)) {
        global.onReplyData.delete(quotedMsgId);
      }
      
    } catch (error) {
      console.error(`❌ خطأ في onReply للأعلام:`, error.message);
    }
  }
};