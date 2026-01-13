/**
 * صور - البحث في Pinterest
 */

const axios = require('axios');
const fs = require('fs-extra');
const path = require('path');

const config = {
    name: 'pinterst',
    aliases: ['صور', 'pin', 'بنترست'],
    description: 'البحث عن صور من Pinterest',
    usage: '.صور <كلمة البحث> [-عدد]\nمثال: .صور قطط -5',
    category: 'خدمات'
};

async function execute(sock, chatId, message, args) {
    try {
        const body = message.message?.conversation || 
                     message.message?.extendedTextMessage?.text || '';
        
        const params = body.slice(1).split(/\s+/).slice(1);
        
        let count = null;
        const countArg = params.find(arg => /^-\d+$/.test(arg));
        if (countArg) {
            count = parseInt(countArg.slice(1), 10);
            params.splice(params.indexOf(countArg), 1);
        }

        const query = params.join(' ').trim();
        
        if (!query) {
            await sock.sendMessage(chatId, {
                text: '❌ يرجى كتابة كلمة البحث!\n\nمثال: `.صور قطط`'
            }, { quoted: message });
            return;
        }

        const waitMsg = await sock.sendMessage(chatId, {
            text: '🔍 جاري البحث في Pinterest...'
        }, { quoted: message });

        const res = await axios.get(
            `https://egret-driving-cattle.ngrok-free.app/api/pin?query=${encodeURIComponent(query)}&num=90`
        );

        const allUrls = res.data.results || [];
        
        if (allUrls.length === 0) {
            try {
                await sock.sendMessage(chatId, { delete: waitMsg.key });
            } catch (e) {}
            
            await sock.sendMessage(chatId, {
                text: `❌ لم يتم العثور على صور لـ "${query}"`
            }, { quoted: message });
            return;
        }

        if (!count) {
            count = 6;
            const shuffled = allUrls.sort(() => 0.5 - Math.random());
            const selected = shuffled.slice(0, count);
            
            const attachments = [];
            for (const url of selected) {
                try {
                    const response = await axios.get(url, { responseType: 'arraybuffer' });
                    attachments.push(Buffer.from(response.data));
                } catch (e) {
                    console.error('❌ فشل تحميل صورة:', e.message);
                }
            }

            try {
                await sock.sendMessage(chatId, { delete: waitMsg.key });
            } catch (e) {}

            if (attachments.length === 0) {
                await sock.sendMessage(chatId, {
                    text: '❌ فشل تحميل الصور'
                }, { quoted: message });
                return;
            }

            for (const img of attachments) {
                await sock.sendMessage(chatId, {
                    image: img,
                    caption: `🖼️ نتائج البحث: ${query}`
                }, { quoted: message });
            }

            console.log(`✅ تم إرسال ${attachments.length} صور عشوائية`);
            return;
        }

        const urls = allUrls.slice(0, count);
        const attachments = [];
        
        for (const url of urls) {
            try {
                const response = await axios.get(url, { responseType: 'arraybuffer' });
                attachments.push(Buffer.from(response.data));
            } catch (e) {
                console.error('❌ فشل تحميل صورة:', e.message);
            }
        }

        try {
            await sock.sendMessage(chatId, { delete: waitMsg.key });
        } catch (e) {}

        if (attachments.length === 0) {
            await sock.sendMessage(chatId, {
                text: '❌ فشل تحميل الصور'
            }, { quoted: message });
            return;
        }

        for (const img of attachments) {
            await sock.sendMessage(chatId, {
                image: img,
                caption: `🖼️ نتائج البحث: ${query}`
            }, { quoted: message });
        }

        console.log(`✅ تم إرسال ${attachments.length} صور`);

    } catch (error) {
        console.error('❌ Pinterest Error:', error.message);
        
        try {
            await sock.sendMessage(chatId, {
                text: '❌ حدث خطأ في البحث\n\n⚠️ قد يكون السيرفر متوقفاً'
            }, { quoted: message });
        } catch (e) {
            console.error('❌ فشل إرسال رسالة الخطأ');
        }
    }
}

module.exports = { config, execute };