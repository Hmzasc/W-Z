/**
 * sticker - تحويل الصور والفيديوهات إلى ستيكرات
 */

const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');

const config = {
    name: 'sticker',
    aliases: ['ستيكر', 's', 'ملصق'],
    description: 'تحويل صورة أو فيديو إلى ستيكر',
    usage: '.sticker (بالرد على صورة أو فيديو)',
    category: 'خدمات'
};

async function execute(sock, chatId, message, args) {
    try {
        const quotedMsg = message.message?.extendedTextMessage?.contextInfo?.quotedMessage;
        
        if (!quotedMsg) {
            await sock.sendMessage(chatId, {
                text: '❌ يرجى الرد على صورة أو فيديو!'
            }, { quoted: message });
            return;
        }

        const type = Object.keys(quotedMsg)[0];
        
        if (!['imageMessage', 'videoMessage'].includes(type)) {
            await sock.sendMessage(chatId, {
                text: '❌ يرجى الرد على صورة أو فيديو فقط!'
            }, { quoted: message });
            return;
        }

        await sock.sendMessage(chatId, {
            text: '⏳ جاري تحويل الميديا إلى ستيكر...'
        }, { quoted: message });

        const stream = await downloadContentFromMessage(quotedMsg[type], type.split('Message')[0]);
        let buffer = Buffer.from([]);
        
        for await (const chunk of stream) {
            buffer = Buffer.concat([buffer, chunk]);
        }

        const tempDir = path.join(__dirname, '../temp');
        if (!fs.existsSync(tempDir)) {
            fs.mkdirSync(tempDir, { recursive: true });
        }

        const tempInput = path.join(tempDir, `temp_${Date.now()}.${type === 'imageMessage' ? 'jpg' : 'mp4'}`);
        const tempOutput = path.join(tempDir, `sticker_${Date.now()}.webp`);

        fs.writeFileSync(tempInput, buffer);

        await new Promise((resolve, reject) => {
            const cmd = type === 'imageMessage' 
                ? `ffmpeg -i "${tempInput}" -vf "scale='min(320,iw)':min'(320,ih)':force_original_aspect_ratio=decrease" "${tempOutput}"`
                : `ffmpeg -i "${tempInput}" -vf "scale='min(320,iw)':min'(320,ih)':force_original_aspect_ratio=decrease" -c:v libwebp -preset default -loop 0 -vsync 0 -t 6 "${tempOutput}"`;
            
            exec(cmd, (error) => {
                if (error) reject(error);
                else resolve();
            });
        });

        await sock.sendMessage(chatId, { 
            sticker: fs.readFileSync(tempOutput) 
        }, { quoted: message });

        fs.unlinkSync(tempInput);
        fs.unlinkSync(tempOutput);

        console.log('✅ تم إنشاء ستيكر بنجاح');

    } catch (error) {
        console.error('❌ Sticker Error:', error.message);
        
        try {
            await sock.sendMessage(chatId, {
                text: '❌ فشل إنشاء الستيكر!\n\n⚠️ تأكد من تثبيت ffmpeg على السيرفر'
            }, { quoted: message });
        } catch (err) {
            console.error('❌ فشل إرسال رسالة الخطأ');
        }
    }
}

module.exports = { config, execute };