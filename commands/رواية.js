/**
 * رواية - إرسال روابط فقط (بدون تحميل - لحماية الاستضافة)
 */

const axios = require('axios');

const config = {
    name: 'رواية',
    aliases: ['novel', 'كتاب', 'pdf'],
    description: 'البحث عن روابط الروايات',
    usage: '.رواية <اسم الرواية>',
    category: 'خدمات'
};

// محركات بحث خفيفة
async function searchArchive(query) {
    try {
        const { data } = await axios.get('https://archive.org/advancedsearch.php', {
            params: {
                q: query,
                fl: 'identifier,title,creator',
                rows: 8,
                output: 'json'
            },
            timeout: 10000
        });
        
        if (data.response && data.response.docs) {
            return data.response.docs.map(doc => ({
                title: doc.title || 'بدون عنوان',
                link: `https://archive.org/details/${doc.identifier}`,
                type: 'archive'
            }));
        }
        return [];
    } catch (error) {
        return [];
    }
}

async function searchSearx(query) {
    const instances = ['https://searx.be', 'https://searx.ninja'];
    
    for (const instance of instances) {
        try {
            const { data } = await axios.get(`${instance}/search`, {
                params: {
                    q: query,
                    format: 'json',
                    categories: 'general'
                },
                timeout: 10000
            });
            
            if (data.results && data.results.length > 0) {
                return data.results.slice(0, 8).map(r => ({
                    title: r.title || '',
                    link: r.url || '',
                    type: 'web'
                }));
            }
        } catch (error) {
            continue;
        }
    }
    return [];
}

function cleanTitle(title) {
    return title
        .replace(/\s*-\s*PDF$/i, '')
        .replace(/\s*تحميل$/i, '')
        .replace(/\s*رواية$/i, '')
        .replace(/\s*\|.*$/i, '')
        .trim()
        .substring(0, 80);
}

async function searchNovel(query) {
    const allResults = [];
    
    // بحث خفيف - Archive فقط أولاً
    const archiveResults = await searchArchive(`${query} رواية`);
    allResults.push(...archiveResults);
    
    // إذا لم نجد نتائج كافية
    if (allResults.length < 3) {
        const searxResults = await searchSearx(`${query} رواية pdf`);
        allResults.push(...searxResults);
    }
    
    // فلترة
    const validResults = allResults.filter(r => 
        r.link && 
        r.title &&
        (r.link.includes('archive.org') ||
         r.link.includes('pdf') ||
         r.link.includes('drive') ||
         r.link.includes('kutub'))
    );
    
    // إزالة التكرار
    const uniqueResults = [];
    const seenLinks = new Set();
    
    for (const item of validResults) {
        const normalizedLink = item.link.toLowerCase();
        if (!seenLinks.has(normalizedLink)) {
            seenLinks.add(normalizedLink);
            uniqueResults.push({
                title: cleanTitle(item.title),
                link: item.link,
                type: item.type
            });
        }
    }
    
    return uniqueResults.slice(0, 8);
}

async function execute(sock, chatId, message, args) {
    try {
        const body = message.message?.conversation || 
                     message.message?.extendedTextMessage?.text || '';
        
        const query = body.slice(1).split(/\s+/).slice(1).join(' ').trim();

        if (!query) {
            await sock.sendMessage(chatId, {
                text: '❌ يرجى كتابة اسم الرواية\n\n📚 مثال:\n`.رواية أرض زيكولا`'
            }, { quoted: message });
            return;
        }

        const waitMsg = await sock.sendMessage(chatId, {
            text: '🔍 جاري البحث...'
        }, { quoted: message });

        const results = await searchNovel(query);

        try {
            await sock.sendMessage(chatId, { delete: waitMsg.key });
        } catch (e) {}

        if (results.length === 0) {
            await sock.sendMessage(chatId, {
                text: `❌ لم أجد نتائج لـ "${query}"\n\n💡 جرب:\n• اسم المؤلف\n• البحث بالإنجليزية`
            }, { quoted: message });
            return;
        }

        let resultText = `📚 *${results.length} نتيجة لـ:* ${query}\n\n`;
        
        results.forEach((item, i) => {
            resultText += `*${i + 1}.* ${item.title}\n`;
            
            if (item.type === 'archive') {
                resultText += `   🌐 Archive.org\n`;
            } else if (item.link.endsWith('.pdf')) {
                resultText += `   📄 PDF\n`;
            } else {
                resultText += `   🔗 رابط\n`;
            }
            resultText += `\n`;
        });
        
        resultText += `━━━━━━━━━━━━━━\n`;
        resultText += `📝 *رد برقم (1-${results.length}) للحصول على الرابط*`;

        const sent = await sock.sendMessage(chatId, {
            text: resultText
        }, { quoted: message });

        global.onReplyData.set(sent.key.id, {
            commandName: config.name,
            results: results,
            messageID: sent.key.id
        });

        setTimeout(() => {
            if (global.onReplyData.has(sent.key.id)) {
                global.onReplyData.delete(sent.key.id);
            }
        }, 120000);

    } catch (error) {
        console.error('❌ Novel Error:', error);
        await sock.sendMessage(chatId, {
            text: '❌ حدث خطأ'
        }, { quoted: message });
    }
}

async function onReply(sock, chatId, message, replyData, rawText) {
    try {
        const input = rawText.trim();
        const choice = parseInt(input);

        if (isNaN(choice) || choice < 1 || choice > replyData.results.length) {
            await sock.sendMessage(chatId, {
                text: `❌ اختر رقماً من 1 إلى ${replyData.results.length}`
            }, { quoted: message });
            return;
        }

        global.onReplyData.delete(replyData.messageID);

        const selected = replyData.results[choice - 1];

        // إرسال الرابط فقط - بدون تحميل
        let responseText = `✅ *تم العثور على الرواية*\n\n`;
        responseText += `📚 *العنوان:*\n${selected.title}\n\n`;
        responseText += `🔗 *رابط التحميل:*\n${selected.link}\n\n`;
        responseText += `━━━━━━━━━━━━━━\n\n`;
        
        if (selected.type === 'archive') {
            responseText += `💡 *طريقة التحميل:*\n`;
            responseText += `1. افتح الرابط\n`;
            responseText += `2. ابحث عن زر "PDF" في الجانب الأيمن\n`;
            responseText += `3. اضغط عليه للتحميل`;
        } else if (selected.link.includes('drive')) {
            responseText += `💡 *طريقة التحميل:*\n`;
            responseText += `1. افتح الرابط في المتصفح\n`;
            responseText += `2. اضغط "تنزيل"`;
        } else if (selected.link.endsWith('.pdf')) {
            responseText += `💡 *رابط مباشر*\n`;
            responseText += `افتح الرابط للتحميل مباشرة`;
        } else {
            responseText += `💡 *افتح الرابط في المتصفح*`;
        }

        await sock.sendMessage(chatId, {
            text: responseText
        }, { quoted: message });

        console.log(`✅ تم إرسال رابط: ${selected.title}`);

    } catch (error) {
        console.error('❌ Novel onReply Error:', error);
        await sock.sendMessage(chatId, {
            text: '❌ حدث خطأ'
        }, { quoted: message });
    }
}

module.exports = { config, execute, onReply };