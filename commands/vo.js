/**
 * viewonce - عرض الصور/الفيديوهات التي تُشاهد مرة واحدة
 * يقوم بتحويل الميديا "view once" إلى ميديا عادية
 */

const { downloadContentFromMessage } = require('@whiskeysockets/baileys');

// ================== الإعدادات ==================
const config = {
    name: 'viewonce',
    aliases: ['مرة', 'vo', 'مره', 'عرض'],
    description: 'عرض الصور/الفيديوهات التي تُشاهد مرة واحدة',
    usage: '.viewonce (بالرد على رسالة view once)',
    category: 'خدمات'
};

// ================== التنفيذ ==================
async function execute(sock, chatId, message, args) {
    try {
        // تحقق من وجود sock
        if (!sock || typeof sock.sendMessage !== 'function') {
            console.error('❌ sock غير صالح:', typeof sock);
            return;
        }

        // استخراج الرسالة المقتبسة
        const quotedMsg = message.message?.extendedTextMessage?.contextInfo?.quotedMessage;
        
        if (!quotedMsg) {
            await sock.sendMessage(chatId, {
                text: '❌ *يرجى الرد على رسالة تحتوي على صورة/فيديو view once*\n\nℹ️ الاستخدام: قم بالرد على الرسالة واكتب `.viewonce`'
            }, { quoted: message });
            return;
        }

        // فحص الصورة
        const imgMsg = quotedMsg.imageMessage;
        if (imgMsg?.viewOnce) {
            await sock.sendMessage(chatId, {
                text: '⏳ جاري تحميل الصورة...'
            }, { quoted: message });

            try {
                const stream = await downloadContentFromMessage(imgMsg, 'image');
                let buffer = Buffer.from([]);
                
                for await (const chunk of stream) {
                    buffer = Buffer.concat([buffer, chunk]);
                }

                await sock.sendMessage(chatId, {
                    image: buffer,
                    caption: `✅ *تم استخراج الصورة!*\n\n${imgMsg.caption || ''}`
                }, { quoted: message });

                console.log('✅ تم استخراج صورة view once');
                return;

            } catch (err) {
                console.error('❌ خطأ تحميل صورة:', err.message);
                await sock.sendMessage(chatId, {
                    text: '❌ فشل تحميل الصورة - قد تكون منتهية الصلاحية'
                }, { quoted: message });
                return;
            }
        }

        // فحص الفيديو
        const vidMsg = quotedMsg.videoMessage;
        if (vidMsg?.viewOnce) {
            await sock.sendMessage(chatId, {
                text: '⏳ جاري تحميل الفيديو... قد يستغرق وقتاً'
            }, { quoted: message });

            try {
                const stream = await downloadContentFromMessage(vidMsg, 'video');
                let buffer = Buffer.from([]);
                
                for await (const chunk of stream) {
                    buffer = Buffer.concat([buffer, chunk]);
                }

                await sock.sendMessage(chatId, {
                    video: buffer,
                    caption: `✅ *تم استخراج الفيديو!*\n\n${vidMsg.caption || ''}`
                }, { quoted: message });

                console.log('✅ تم استخراج فيديو view once');
                return;

            } catch (err) {
                console.error('❌ خطأ تحميل فيديو:', err.message);
                await sock.sendMessage(chatId, {
                    text: '❌ فشل تحميل الفيديو - قد يكون منتهي الصلاحية أو كبير الحجم'
                }, { quoted: message });
                return;
            }
        }

        // ليست view once
        await sock.sendMessage(chatId, {
            text: '❌ *الرسالة ليست view once*\n\nيجب الرد على صورة أو فيديو view once'
        }, { quoted: message });

    } catch (error) {
        console.error('❌ ViewOnce Error:', error);
        
        // محاولة إرسال رسالة خطأ
        try {
            await sock.sendMessage(chatId, {
                text: `❌ حدث خطأ: ${error.message}`
            }, { quoted: message });
        } catch (sendErr) {
            console.error('❌ فشل إرسال رسالة الخطأ:', sendErr);
        }
    }
}

// ================== التصدير ==================
module.exports = { config, execute };