const settings = require("../settings");

// ✅ تكوين الأمر
const config = {
    name: 'alive',
    aliases: ['حي', 'bot', 'a', 'نشط'],
    description: 'فحص نشاط البوت',
    usage: '.alive',
    category: 'المطور',
    ownerOnly: true,
    adminOnly: false,
    groupOnly: false
};

// ✅ دالة التنفيذ
async function execute(sock, chatId, message, args) {
    try {
        const message1 = `*🤖 بوت زاك نشط!*\n\n` +
                       `*الإصدار:* ${settings.version}\n` +
                       `*الحالة:* متصل ✅\n` +
                       `*الوضع:* عام 🌍\n\n` +
                       `*🌟 المميزات:*\n` +
                       `• إدارة المجموعات\n` +
                       `• حماية من الروابط\n` +
                       `• أوامر ترفيهية\n` +
                       `• والمزيد!\n\n` +
                       `اكتب *.القائمة* أو *.cmds* لعرض قائمة الأوامر`;

        await sock.sendMessage(chatId, {
            text: message1,
            contextInfo: {
                forwardingScore: 999,
                isForwarded: true,
            }
        }, { quoted: message });
    } catch (error) {
        console.error('خطأ في أمر التحقق من النشاط:', error);
        await sock.sendMessage(chatId, { text: 'البوت نشط ويعمل! ✅' }, { quoted: message });
    }
}

// ✅ التصدير الصحيح
module.exports = { config, execute };