const axios = require('axios');
const fs = require('fs');
const path = require('path');

const API_ENDPOINT = "https://dev.oculux.xyz/api/mj-proxy-pub";

// دالة لتنزيل الصور
async function downloadImage(url, filePath) {
    try {
        const response = await axios({
            method: 'GET',
            url: url,
            responseType: 'stream',
            timeout: 120000
        });

        const writer = fs.createWriteStream(filePath);
        response.data.pipe(writer);

        return new Promise((resolve, reject) => {
            writer.on('finish', resolve);
            writer.on('error', reject);
        });
    } catch (error) {
        throw new Error(`فشل تنزيل الصورة: ${error.message}`);
    }
}

module.exports = {
    config: {
        name: "midjourney",
        aliases: ["mj", "imagine", "امجي", "تخيل", "تصميم"],
        description: "إنشاء صور باستخدام Midjourney",
        category: "الذكاء الاصطناعي",
        usage: ".midjourney [وصف الصورة]"
    },

    execute: async function (sock, chatId, message, args) {
        try {
            const prompt = typeof args === 'string' ? args : args.join(' ');
            
            if (!prompt || prompt.trim() === '') {
                return await sock.sendMessage(chatId, {
                    text: "❌ يرجى كتابة وصف للصورة.\n📝 مثال:\n.midjourney قطة لطيفة\n.midjourney منظر طبيعي غروب الشمس"
                }, { quoted: message });
            }

            const cleanedPrompt = prompt.trim();

            // إرسال رسالة معالجة
            const processingMsg = await sock.sendMessage(chatId, {
                text: `⏳ جاري إنشاء صور Midjourney...\n📝 "${cleanedPrompt}"`
            }, { quoted: message });

            try {
                const response = await axios.get(
                    `${API_ENDPOINT}?prompt=${encodeURIComponent(cleanedPrompt)}&usepolling=false`,
                    { timeout: 300000 }
                );

                const data = response.data;

                if (!data.status || data.status === "failed" || !data.results || data.results.length < 4) {
                    throw new Error(data.message || "فشل في إنشاء الصور أو لم يتم إنشاء 4 صور كاملة");
                }

                const imageUrls = data.results.slice(0, 4);
                const cacheDir = path.join(__dirname, '../cache');
                
                if (!fs.existsSync(cacheDir)) {
                    fs.mkdirSync(cacheDir, { recursive: true });
                }

                const imageBuffers = [];
                const tempFiles = [];

                // تنزيل جميع الصور
                for (let i = 0; i < imageUrls.length; i++) {
                    try {
                        const tempPath = path.join(cacheDir, `mj_${Date.now()}_${i}.jpg`);
                        await downloadImage(imageUrls[i], tempPath);
                        
                        const buffer = fs.readFileSync(tempPath);
                        imageBuffers.push(buffer);
                        tempFiles.push(tempPath);
                        
                        // حذف الملف المؤقت بعد القراءة
                        fs.unlinkSync(tempPath);
                    } catch (error) {
                        console.error(`❌ فشل تنزيل الصورة ${i + 1}:`, error.message);
                    }
                }

                if (imageBuffers.length === 0) {
                    throw new Error("فشل تنزيل جميع الصور");
                }

                // حذف رسالة المعالجة
                await sock.sendMessage(chatId, {
                    delete: {
                        id: processingMsg.key.id,
                        remoteJid: chatId,
                        fromMe: true
                    }
                });

                // إرسال الصور
                await sock.sendMessage(chatId, {
                    text: `✨ *تم إنشاء 4 صور بواسطة Midjourney*\n\n📝 **الوصف:** ${cleanedPrompt}\n\n📌 **اختر صورة:**\nالرد بـ U1-U4 أو V1-V4\n\nمثال:\nU1 ← الصورة الأولى\nU2 ← الصورة الثانية\nإلخ...`
                }, { quoted: message });

                // إرسال كل صورة على حدة
                for (let i = 0; i < imageBuffers.length; i++) {
                    await sock.sendMessage(chatId, {
                        image: imageBuffers[i],
                        caption: `الصورة ${i + 1}/4`
                    });
                    
                    // تأخير بسيط بين الصور
                    if (i < imageBuffers.length - 1) {
                        await new Promise(resolve => setTimeout(resolve, 500));
                    }
                }

                // حفظ آخر رسالة كمرجع للردود
                const lastImageMessage = await sock.sendMessage(chatId, {
                    text: `🎨 *اختر رقم الصورة المفضلة:*\n\nU1 - U2 - U3 - U4\n\n📝 الرد برقم الصورة المطلوبة`
                });

                // حفظ بيانات الرد
                if (!global.onReplyData) global.onReplyData = new Map();
                
                global.onReplyData.set(lastImageMessage.key.id, {
                    commandName: "midjourney",
                    data: {
                        imageUrls: imageUrls,
                        chatId: chatId,
                        prompt: cleanedPrompt
                    }
                });

                console.log(`✅ تم إنشاء صور Midjourney لـ: "${cleanedPrompt}"`);

            } catch (error) {
                console.error('❌ خطأ في Midjourney:', error.message);
                
                // حذف رسالة المعالجة
                try {
                    await sock.sendMessage(chatId, {
                        delete: {
                            id: processingMsg.key.id,
                            remoteJid: chatId,
                            fromMe: true
                        }
                    });
                } catch (e) {}
                
                let errorMsg = "❌ فشل إنشاء الصور";
                if (error.message.includes("timeout")) {
                    errorMsg = "⏱️ انتهت مهلة الاتصال بالخادم";
                } else if (error.message.includes("failed")) {
                    errorMsg = "❌ فشل الخادم في إنشاء الصور";
                }
                
                await sock.sendMessage(chatId, {
                    text: `${errorMsg}\n\n⚠️ جرب وصفاً مختلفاً أو حاول مرة أخرى لاحقاً.`
                }, { quoted: message });
            }

        } catch (error) {
            console.error('❌ خطأ عام في Midjourney:', error.message);
            await sock.sendMessage(chatId, {
                text: `❌ حدث خطأ غير متوقع:\n${error.message}`
            }, { quoted: message });
        }
    },

    onReply: async function (sock, chatId, message, replyData, rawText) {
        try {
            const { imageUrls, prompt } = replyData.data;
            const userChoice = rawText.trim().toUpperCase();
            
            // التحقق من صحة الإدخال
            const validChoices = ['U1', 'U2', 'U3', 'U4', 'V1', 'V2', 'V3', 'V4'];
            
            if (!validChoices.includes(userChoice)) {
                return await sock.sendMessage(chatId, {
                    text: '❌ اختيار غير صالح!\n📝 الرجاء الرد بـ U1-U4 أو V1-V4\n\nمثال:\nU1 ← للصورة الأولى\nV3 ← لتحسين الصورة الثالثة'
                }, { quoted: message });
            }

            const index = parseInt(userChoice[1]) - 1;
            
            if (index < 0 || index >= imageUrls.length) {
                return await sock.sendMessage(chatId, {
                    text: `❌ رقم الصورة غير صحيح!\n📝 اختر من 1 إلى 4 فقط`
                }, { quoted: message });
            }

            const selectedUrl = imageUrls[index];
            
            // إرسال رسالة معالجة
            const processingMsg = await sock.sendMessage(chatId, {
                text: `⏳ جاري تحضير الصورة المختارة...`
            }, { quoted: message });

            try {
                // تنزيل الصورة المختارة
                const cacheDir = path.join(__dirname, '../cache');
                if (!fs.existsSync(cacheDir)) {
                    fs.mkdirSync(cacheDir, { recursive: true });
                }

                const tempPath = path.join(cacheDir, `mj_selected_${Date.now()}.jpg`);
                await downloadImage(selectedUrl, tempPath);

                const imageBuffer = fs.readFileSync(tempPath);
                
                // حذف رسالة المعالجة
                await sock.sendMessage(chatId, {
                    delete: {
                        id: processingMsg.key.id,
                        remoteJid: chatId,
                        fromMe: true
                    }
                });

                // إرسال الصورة المختارة
                await sock.sendMessage(chatId, {
                    image: imageBuffer,
                    caption: `✨ *الصورة المختارة*\n\n📝 **الوصف:** ${prompt}\n🔢 **الاختيار:** ${userChoice}\n\n🎨 تم الإنشاء بواسطة Midjourney`
                }, { quoted: message });

                // تنظيف الملف المؤقت
                fs.unlinkSync(tempPath);

                // حذف بيانات الرد بعد الانتهاء
                const quotedMsgId = message.message?.extendedTextMessage?.contextInfo?.stanzaId;
                if (quotedMsgId && global.onReplyData.has(quotedMsgId)) {
                    global.onReplyData.delete(quotedMsgId);
                }

            } catch (error) {
                console.error('❌ خطأ في تحميل الصورة المختارة:', error.message);
                
                // حذف رسالة المعالجة
                try {
                    await sock.sendMessage(chatId, {
                        delete: {
                            id: processingMsg.key.id,
                            remoteJid: chatId,
                            fromMe: true
                        }
                    });
                } catch (e) {}
                
                await sock.sendMessage(chatId, {
                    text: `❌ فشل تحميل الصورة المختارة:\n${error.message}`
                }, { quoted: message });
            }

        } catch (error) {
            console.error('❌ خطأ في onReply لـ Midjourney:', error.message);
            await sock.sendMessage(chatId, {
                text: `❌ حدث خطأ أثناء معالجة اختيارك`
            }, { quoted: message });
        }
    }
};