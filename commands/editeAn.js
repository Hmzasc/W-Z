/**
 * انميز - فيديوهات اديت انمي من TikTok
 */

const axios = require('axios');

const config = {
    name: 'amv',
    aliases: ['انميز', 'anime', 'اديت'],
    description: 'فيديوهات AMV قصيرة من TikTok',
    usage: '.انميز [كلمة بحث]\nمثال: .انميز naruto',
    category: 'خدمات'
};

async function execute(sock, chatId, message, args) {
    try {
        const body = message.message?.conversation || 
                     message.message?.extendedTextMessage?.text || '';
        
        const query = body.slice(1).split(/\s+/).slice(1).join(' ').trim();

        if (!query) {
            await sock.sendMessage(chatId, {
                text: '❌ يرجى كتابة كلمة البحث!\n\nمثال: `.انميز naruto`'
            }, { quoted: message });
            return;
        }

        await sock.sendMessage(chatId, {
            react: { text: '✨', key: message.key }
        });

        const waitMsg = await sock.sendMessage(chatId, {
            text: '🔍 جاري البحث عن فيديوهات انمي...'
        }, { quoted: message });

        const modifiedQuery = `${query} anime edit`;
        
        const res = await axios.get(
            `https://lyric-search-neon.vercel.app/kshitiz?keyword=${encodeURIComponent(modifiedQuery)}`
        );

        const videos = res.data;

        if (!videos || videos.length === 0) {
            try {
                await sock.sendMessage(chatId, { delete: waitMsg.key });
            } catch (e) {}

            await sock.sendMessage(chatId, {
                text: `❌ لم يتم العثور على فيديوهات لـ "${query}"`
            }, { quoted: message });
            return;
        }

        const selectedVideo = videos[Math.floor(Math.random() * videos.length)];
        const videoUrl = selectedVideo.videoUrl;

        if (!videoUrl) {
            try {
                await sock.sendMessage(chatId, { delete: waitMsg.key });
            } catch (e) {}

            await sock.sendMessage(chatId, {
                text: '❌ خطأ: الفيديو غير متوفر'
            }, { quoted: message });
            return;
        }

        const videoResponse = await axios.get(videoUrl, { 
            responseType: 'arraybuffer',
            timeout: 30000
        });

        try {
            await sock.sendMessage(chatId, { delete: waitMsg.key });
        } catch (e) {}

        await sock.sendMessage(chatId, {
            video: Buffer.from(videoResponse.data),
            caption: `🎬 فيديو انمي: ${query}\n\n✨ AMV Edit`
        }, { quoted: message });

        console.log(`✅ تم إرسال فيديو انمي: ${query}`);

    } catch (error) {
        console.error('❌ Anime Error:', error.message);
        
        try {
            await sock.sendMessage(chatId, {
                text: '❌ حدث خطأ أثناء معالجة الفيديو\n\n⚠️ حاول مرة أخرى لاحقاً'
            }, { quoted: message });
        } catch (e) {
            console.error('❌ فشل إرسال رسالة الخطأ');
        }
    }
}

module.exports = { config, execute };