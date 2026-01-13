/**
 * groupinfo - عرض معلومات المجموعة
 */

const config = {
    name: 'gnfo',
    aliases: ['المجموعة', 'معلومات', 'جروب'],
    description: 'عرض معلومات تفصيلية عن المجموعة',
    usage: '.groupinfo',
    category: 'خدمات',
    groupOnly: true
};

async function execute(sock, chatId, message, args) {
    try {
        const isGroup = chatId.endsWith('@g.us');
        
        if (!isGroup) {
            await sock.sendMessage(chatId, {
                text: '❌ هذا الأمر يعمل في المجموعات فقط!'
            }, { quoted: message });
            return;
        }

        await sock.sendMessage(chatId, {
            text: '⏳ جاري جمع معلومات المجموعة...'
        }, { quoted: message });

        const groupMeta = await sock.groupMetadata(chatId);
        
        let pp;
        try {
            pp = await sock.profilePictureUrl(chatId, 'image');
        } catch {
            pp = 'https://i.imgur.com/2wzGhpF.jpeg';
        }

        const participants = groupMeta.participants;
        const groupAdmins = participants.filter(p => p.admin);
        const listAdmin = groupAdmins.map((v, i) => `${i + 1}. @${v.id.split('@')[0]}`).join('\n');
        
        const owner = groupMeta.owner || groupAdmins.find(p => p.admin === 'superadmin')?.id || chatId.split('-')[0] + '@s.whatsapp.net';

        const text = `
┌──「 *معلومات المجموعة* 」
▢ *🆔 المعرف:*
   • ${groupMeta.id}
▢ *📝 الاسم:* 
   • ${groupMeta.subject}
▢ *👥 الأعضاء:*
   • ${participants.length}
▢ *👑 المالك:*
   • @${owner.split('@')[0]}
▢ *🛡️ المشرفين:*
${listAdmin}
▢ *📌 الوصف:*
   • ${groupMeta.desc?.toString() || 'لا يوجد وصف'}
└───────────
`.trim();

        await sock.sendMessage(chatId, {
            image: { url: pp },
            caption: text,
            mentions: [...groupAdmins.map(v => v.id), owner]
        }, { quoted: message });

        console.log('✅ تم عرض معلومات المجموعة');

    } catch (error) {
        console.error('❌ GroupInfo Error:', error.message);
        
        try {
            await sock.sendMessage(chatId, {
                text: '❌ فشل جلب معلومات المجموعة!'
            }, { quoted: message });
        } catch (err) {
            console.error('❌ فشل إرسال رسالة الخطأ');
        }
    }
}

module.exports = { config, execute };