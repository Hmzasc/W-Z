const fs = require('fs');

// ✅ تكوين الأمر
const config = {
    name: 'settings',
    aliases: ['الاعدادات', 'config', 'set', 'اعدادات', 'الإعدادات'],
    description: 'عرض إعدادات البوت',
    usage: '.settings',
    category: 'المطور',
    ownerOnly: true,
    adminOnly: false,
    groupOnly: false
};

function readJsonSafe(path, fallback) {
    try {
        const txt = fs.readFileSync(path, 'utf8');
        return JSON.parse(txt);
    } catch (_) {
        return fallback;
    }
}

const isOwnerOrSudo = require('../lib/isOwner');

// ✅ دالة التنفيذ
async function execute(sock, chatId, message, args) {
    try {
        const senderId = message.key.participant || message.key.remoteJid;
        const isOwner = await isOwnerOrSudo(senderId, sock, chatId);
        
        if (!message.key.fromMe && !isOwner) {
            await sock.sendMessage(chatId, { text: '❌ فقط مالك البوت يمكنه استخدام هذا الأمر!' }, { quoted: message });
            return;
        }

        const isGroup = chatId.endsWith('@g.us');
        const dataDir = './data';

        const mode = readJsonSafe(`${dataDir}/messageCount.json`, { isPublic: true });
        const autoStatus = readJsonSafe(`${dataDir}/autoStatus.json`, { enabled: false });
        const autoread = readJsonSafe(`${dataDir}/autoread.json`, { enabled: false });
        const autotyping = readJsonSafe(`${dataDir}/autotyping.json`, { enabled: false });
        const pmblocker = readJsonSafe(`${dataDir}/pmblocker.json`, { enabled: false });
        const anticall = readJsonSafe(`${dataDir}/anticall.json`, { enabled: false });
        const userGroupData = readJsonSafe(`${dataDir}/userGroupData.json`, {
            antilink: {}, antibadword: {}, welcome: {}, goodbye: {}, chatbot: {}, antitag: {}
        });
        const autoReaction = Boolean(userGroupData.autoReaction);

        // إعدادات خاصة بالمجموعة
        const groupId = isGroup ? chatId : null;
        const antilinkOn = groupId ? Boolean(userGroupData.antilink && userGroupData.antilink[groupId]) : false;
        const antibadwordOn = groupId ? Boolean(userGroupData.antibadword && userGroupData.antibadword[groupId]) : false;
        const welcomeOn = groupId ? Boolean(userGroupData.welcome && userGroupData.welcome[groupId]) : false;
        const goodbyeOn = groupId ? Boolean(userGroupData.goodbye && userGroupData.goodbye[groupId]) : false;
        const chatbotOn = groupId ? Boolean(userGroupData.chatbot && userGroupData.chatbot[groupId]) : false;
        const antitagCfg = groupId ? (userGroupData.antitag && userGroupData.antitag[groupId]) : null;

        const lines = [];
        lines.push('⚙️ *إعدادات البوت*');
        lines.push('');
        lines.push(`🌍 الوضع: ${mode.isPublic ? 'عام ✅' : 'خاص 🔒'}`);
        lines.push(`📸 الحالة التلقائية: ${autoStatus.enabled ? 'مفعل ✅' : 'معطل ❌'}`);
        lines.push(`📖 القراءة التلقائية: ${autoread.enabled ? 'مفعل ✅' : 'معطل ❌'}`);
        lines.push(`⌨️ الكتابة التلقائية: ${autotyping.enabled ? 'مفعل ✅' : 'معطل ❌'}`);
        lines.push(`🚫 حظر الرسائل الخاصة: ${pmblocker.enabled ? 'مفعل ✅' : 'معطل ❌'}`);
        lines.push(`📵 منع المكالمات: ${anticall.enabled ? 'مفعل ✅' : 'معطل ❌'}`);
        lines.push(`😀 التفاعل التلقائي: ${autoReaction ? 'مفعل ✅' : 'معطل ❌'}`);
        
        if (groupId) {
            lines.push('');
            lines.push('📋 *إعدادات المجموعة:*');
            if (antilinkOn) {
                const al = userGroupData.antilink[groupId];
                lines.push(`🔗 منع الروابط: مفعل (الإجراء: ${al.action === 'delete' ? 'حذف' : al.action === 'warn' ? 'تحذير' : al.action})`);
            } else {
                lines.push('🔗 منع الروابط: معطل ❌');
            }
            if (antibadwordOn) {
                const ab = userGroupData.antibadword[groupId];
                lines.push(`🤬 منع الكلمات السيئة: مفعل (الإجراء: ${ab.action === 'delete' ? 'حذف' : ab.action === 'warn' ? 'تحذير' : ab.action})`);
            } else {
                lines.push('🤬 منع الكلمات السيئة: معطل ❌');
            }
            lines.push(`👋 الترحيب: ${welcomeOn ? 'مفعل ✅' : 'معطل ❌'}`);
            lines.push(`👋 الوداع: ${goodbyeOn ? 'مفعل ✅' : 'معطل ❌'}`);
            lines.push(`🤖 الدردشة التلقائية: ${chatbotOn ? 'مفعل ✅' : 'معطل ❌'}`);
            if (antitagCfg && antitagCfg.enabled) {
                lines.push(`🏷️ منع الوسم: مفعل (الإجراء: ${antitagCfg.action === 'delete' ? 'حذف' : antitagCfg.action === 'warn' ? 'تحذير' : antitagCfg.action})`);
            } else {
                lines.push('🏷️ منع الوسم: معطل ❌');
            }
        } else {
            lines.push('');
            lines.push('💡 *ملاحظة:* إعدادات المجموعة ستظهر عند استخدام الأمر داخل مجموعة.');
        }

        await sock.sendMessage(chatId, { 
            text: lines.join('\n'),
            contextInfo: {
                forwardingScore: 1,
                isForwarded: true,
            }
        }, { quoted: message });
    } catch (error) {
        console.error('خطأ في أمر الإعدادات:', error);
        await sock.sendMessage(chatId, { text: '❌ فشل في قراءة الإعدادات.' }, { quoted: message });
    }
}

// ✅ التصدير الصحيح
module.exports = { config, execute };