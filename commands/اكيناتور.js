/**
 * اكيناتور - لعبة التخمين الشهيرة (نسخة محسّنة بـ User-Agent)
 */

const { Aki } = require('aki-api');
const axios = require('axios');

const games = {};

const config = {
    name: 'اكيناتور',
    aliases: ['akinator', 'aki', 'تخمين'],
    description: 'لعبة اكيناتور - سيخمن ما تفكر به!',
    usage: '.اكيناتور - رد بـ "إنهاء" لإيقاف',
    category: 'العاب'
};

const answerMap = {
    'نعم': '0',
    'لا': '1',
    'لا اعلم': '2',
    'على الأرجح': '3',
    'على الأرجح لا': '4',
    'yes': '0',
    'no': '1',
    "don't know": '2',
    'probably': '3',
    'probably not': '4',
    '0': '0',
    '1': '1',
    '2': '2',
    '3': '3',
    '4': '4'
};

// إعداد axios العام
axios.defaults.headers.common['User-Agent'] = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

async function execute(sock, chatId, message, args) {
    try {
        if (games[chatId]) {
            await sock.sendMessage(chatId, {
                text: '⚠️ يوجد لعبة نشطة بالفعل!\n\nأكمل اللعبة أو أرسل "إنهاء" لإيقافها'
            }, { quoted: message });
            return;
        }

        await sock.sendMessage(chatId, {
            react: { text: '🎮', key: message.key }
        });

        const waitMsg = await sock.sendMessage(chatId, {
            text: '🎮 جاري تشغيل اكيناتور...\n\n⏳ انتظر قليلاً...'
        }, { quoted: message });

        const regions = ['ar', 'en'];
        let aki = null;
        let lastError = null;

        for (const region of regions) {
            try {
                aki = new Aki({ 
                    region: region,
                    childMode: false,
                    proxy: undefined
                });
                
                await aki.start();
                
                if (aki.question) {
                    console.log(`✅ Akinator started with region: ${region}`);
                    break;
                }
            } catch (err) {
                console.error(`❌ Failed with region ${region}:`, err.message);
                lastError = err;
                aki = null;
            }
        }

        if (!aki || !aki.question) {
            try {
                await sock.sendMessage(chatId, { delete: waitMsg.key });
            } catch (e) {}

            await sock.sendMessage(chatId, {
                text: '❌ فشل بدء اللعبة\n\n⚠️ الخطأ: ' + (lastError?.message || 'غير معروف') + '\n\nحاول مرة أخرى بعد قليل'
            }, { quoted: message });
            return;
        }

        games[chatId] = {
            aki: aki,
            step: 0
        };

        try {
            await sock.sendMessage(chatId, { delete: waitMsg.key });
        } catch (e) {}

        let questionText = `🎮 *اكيناتور - لعبة التخمين*\n\n`;
        questionText += `❓ السؤال ${aki.currentStep + 1}:\n`;
        questionText += `*${aki.question}*\n\n`;
        questionText += `📊 التقدم: ${aki.progress.toFixed(1)}%\n\n`;
        questionText += `━━━━━━━━━━━━━━\n`;
        questionText += `*الإجابات المتاحة:*\n`;
        questionText += `0️⃣ نعم\n`;
        questionText += `1️⃣ لا\n`;
        questionText += `2️⃣ لا أعلم\n`;
        questionText += `3️⃣ على الأرجح\n`;
        questionText += `4️⃣ على الأرجح لا\n\n`;
        questionText += `📝 رد بـ "إنهاء" لإيقاف اللعبة`;

        const sent = await sock.sendMessage(chatId, {
            text: questionText
        }, { quoted: message });

        global.onReplyData.set(sent.key.id, {
            commandName: config.name,
            messageID: sent.key.id
        });

        setTimeout(() => {
            if (games[chatId] && global.onReplyData.has(sent.key.id)) {
                global.onReplyData.delete(sent.key.id);
                delete games[chatId];
            }
        }, 300000);

    } catch (error) {
        console.error('❌ Akinator Error:', error.message);
        console.error('Stack:', error.stack);
        
        try {
            await sock.sendMessage(chatId, {
                text: `❌ حدث خطأ في بدء اللعبة\n\n⚠️ التفاصيل: ${error.message}`
            }, { quoted: message });
        } catch (e) {
            console.error('❌ فشل إرسال رسالة الخطأ');
        }
    }
}

async function onReply(sock, chatId, message, replyData, rawText) {
    try {
        const game = games[chatId];
        if (!game) {
            await sock.sendMessage(chatId, {
                text: '⚠️ لا توجد لعبة نشطة!\n\nاستخدم `.اكيناتور` لبدء لعبة جديدة'
            }, { quoted: message });
            return;
        }

        const input = rawText.trim().toLowerCase();

        if (input === 'إنهاء' || input === 'end' || input === 'انهاء') {
            global.onReplyData.delete(replyData.messageID);
            delete games[chatId];
            
            await sock.sendMessage(chatId, {
                text: '🏁 تم إنهاء اللعبة!\n\nشكراً للعب معي 😊'
            }, { quoted: message });
            return;
        }

        const answer = answerMap[input];

        if (answer === undefined) {
            await sock.sendMessage(chatId, {
                text: '❌ إجابة غير صحيحة!\n\nاختر من:\n0️⃣ نعم\n1️⃣ لا\n2️⃣ لا أعلم\n3️⃣ على الأرجح\n4️⃣ على الأرجح لا'
            }, { quoted: message });
            return;
        }

        await sock.sendMessage(chatId, {
            react: { text: '🤔', key: message.key }
        });

        const waitMsg = await sock.sendMessage(chatId, {
            text: '🤔 جاري التفكير...'
        }, { quoted: message });

        const aki = game.aki;

        try {
            await aki.step(parseInt(answer));
        } catch (stepError) {
            console.error('❌ Step Error:', stepError.message);
            
            try {
                await sock.sendMessage(chatId, { delete: waitMsg.key });
            } catch (e) {}
            
            await sock.sendMessage(chatId, {
                text: '❌ حدث خطأ في اللعبة\n\nحاول بدء لعبة جديدة'
            }, { quoted: message });
            
            global.onReplyData.delete(replyData.messageID);
            delete games[chatId];
            return;
        }

        try {
            await sock.sendMessage(chatId, { delete: waitMsg.key });
        } catch (e) {}

        if (aki.progress >= 85 || aki.currentStep >= 78) {
            try {
                await aki.win();
            } catch (winError) {
                console.error('❌ Win Error:', winError.message);
            }

            if (aki.answers && aki.answers.length > 0) {
                const guess = aki.answers[0];

                global.onReplyData.delete(replyData.messageID);
                delete games[chatId];

                let finalText = `🎉 *وجدتها!*\n\n`;
                finalText += `👤 *${guess.name}*\n\n`;
                
                if (guess.description) {
                    finalText += `📝 ${guess.description}\n\n`;
                }
                
                finalText += `✨ هل خمنت بشكل صحيح؟`;

                if (guess.absolute_picture_path) {
                    try {
                        const imgResponse = await axios.get(guess.absolute_picture_path, { 
                            responseType: 'arraybuffer',
                            timeout: 10000,
                            headers: {
                                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
                            }
                        });

                        await sock.sendMessage(chatId, {
                            image: Buffer.from(imgResponse.data),
                            caption: finalText
                        }, { quoted: message });
                    } catch (imgError) {
                        await sock.sendMessage(chatId, {
                            text: finalText
                        }, { quoted: message });
                    }
                } else {
                    await sock.sendMessage(chatId, {
                        text: finalText
                    }, { quoted: message });
                }

                await sock.sendMessage(chatId, {
                    text: '🎮 للعب مرة أخرى استخدم `.اكيناتور`'
                }, { quoted: message });

                return;
            }
        }

        let questionText = `🎮 *اكيناتور*\n\n`;
        questionText += `❓ السؤال ${aki.currentStep + 1}:\n`;
        questionText += `*${aki.question}*\n\n`;
        questionText += `📊 التقدم: ${aki.progress.toFixed(1)}%\n\n`;
        questionText += `━━━━━━━━━━━━━━\n`;
        questionText += `*الإجابات:*\n`;
        questionText += `0️⃣ نعم | 1️⃣ لا | 2️⃣ لا أعلم\n`;
        questionText += `3️⃣ على الأرجح | 4️⃣ على الأرجح لا\n\n`;
        questionText += `📝 "إنهاء" للتوقف`;

        const sent = await sock.sendMessage(chatId, {
            text: questionText
        }, { quoted: message });

        global.onReplyData.delete(replyData.messageID);
        global.onReplyData.set(sent.key.id, {
            commandName: config.name,
            messageID: sent.key.id
        });

    } catch (error) {
        console.error('❌ Akinator onReply Error:', error.message);
        
        try {
            await sock.sendMessage(chatId, {
                text: '❌ حدث خطأ في اللعبة'
            }, { quoted: message });
        } catch (e) {
            console.error('❌ فشل إرسال رسالة الخطأ');
        }

        global.onReplyData.delete(replyData.messageID);
        delete games[chatId];
    }
}

module.exports = { config, execute, onReply };