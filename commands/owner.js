const settings = require('../settings');

// ✅ تكوين الأمر
const config = {
    name: 'owner',
    aliases: ['المطور', 'مطور', 'dev', 'مالك'],
    description: 'عرض معلومات مطور البوت',
    usage: '.owner',
    category: 'عامة',
    ownerOnly: false,
    adminOnly: false,
    groupOnly: false
};

// ✅ دالة التنفيذ
async function execute(sock, chatId, message, args) {
    try {
        const ownerName = settings.botOwner || 'حمزة سكوربيون';
        const ownerNumbers = Array.isArray(settings.ownerNumber) 
            ? settings.ownerNumber 
            : [settings.ownerNumber];
        
        // استخدام أول رقم في القائمة
        const ownerPhone = ownerNumbers[0].replace('@s.whatsapp.net', '');
        
        const vcard = `BEGIN:VCARD
VERSION:3.0
FN:${ownerName}
TEL;waid=${ownerPhone}:+${ownerPhone}
END:VCARD`;
        
        await sock.sendMessage(chatId, {
            contacts: { 
                displayName: ownerName, 
                contacts: [{ vcard }] 
            },
        }, { quoted: message });

        // رسالة إضافية
        const ownerMsg = `
👤 *مطور البوت*

📛 *الاسم:* ${ownerName}
📱 *الرقم:* +${ownerPhone}

💬 يمكنك التواصل مع المطور لأي استفسارات
`.trim();

        await sock.sendMessage(chatId, { 
            text: ownerMsg,
            contextInfo: {
                forwardingScore: 1,
                isForwarded: true,
            }
        }, { quoted: message });

    } catch (error) {
        console.error('خطأ في أمر المطور:', error);
        await sock.sendMessage(chatId, { 
            text: '❌ حدث خطأ في عرض معلومات المطور' 
        }, { quoted: message });
    }
}

// ✅ التصدير الصحيح
module.exports = { config, execute };
