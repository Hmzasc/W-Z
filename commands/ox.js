/**
 * اكس - لعبة XO ضد البوت أو لاعب آخر (المصحح بالكامل)
 */

const games = {};

const botWinMessages = [
  "أنا فزت !! خسرت أيها الخاسر 😂!",
  "ههه، خسرت أيها البائس! أنا البطل 🏆!",
  "فزت بسهولة! هل هذا كل ما لديك؟ ",
  "أنا سيد اللعبة! خسرت بجدارة! 😎"
];

const botLoseMessages = [
  "لا اصدق انت فزت 😒 مستحيل، أكيد غششت!",
  "تبًا! خسرت وأنت فزت؟ هذا ظلم! 😣",
  "يا إلهي، فزت! لكنني سأنتقم المرة القادمة! 😤",
  "حسنًا، فزت... لكن الجولة القادمة لي! 😑"
];

const playerWinMessages = [
  "@winner يفوز وقام بسحق @loser شر سحق! 🔥",
  "@winner دمر @loser بلا رحمة! يا للعار! ",
  "@winner هو البطل الحقيقي، بينما @loser يبكي في الزاوية! ",
  "@winner سحق @loser كما لو كان مجرد هاوي! 🏅"
];

const config = {
    name: 'اكس',
    aliases: ['tictactoe', 'xo', 'اكساو'],
    description: 'لعبة XO ضد البوت أو لاعب آخر',
    usage: '.اكس [@منشن] - رد بـ "إنهاء" لإيقاف اللعبة',
    category: 'الالعاب'
};

function checkWinner(board) {
    const patterns = [
        [0,1,2], [3,4,5], [6,7,8],
        [0,3,6], [1,4,7], [2,5,8],
        [0,4,8], [2,4,6]
    ];
    for (const [a,b,c] of patterns) {
        if (board[a] && board[a] === board[b] && board[a] === board[c]) {
            return board[a];
        }
    }
    return null;
}

function isBoardFull(board) {
    return board.every(cell => cell !== null);
}

function displayBoard(board) {
    let display = "";
    for (let i = 0; i < 9; i++) {
        display += board[i] ? board[i] : "⬜";
        display += (i + 1) % 3 === 0 ? "\n" : " ";
    }
    return display;
}

function makeBotMove(board, botSymbol) {
    // محاولة الفوز
    for (let i = 0; i < 9; i++) {
        if (board[i] === null) {
            board[i] = botSymbol;
            if (checkWinner(board)) return;
            board[i] = null;
        }
    }

    // منع اللاعب من الفوز
    const playerSymbol = botSymbol === "❌" ? "⭕" : "❌";
    for (let i = 0; i < 9; i++) {
        if (board[i] === null) {
            board[i] = playerSymbol;
            if (checkWinner(board)) {
                board[i] = botSymbol;
                return;
            }
            board[i] = null;
        }
    }

    // حركة عشوائية
    const emptyCells = board.reduce((acc, cell, idx) => {
        if (cell === null) acc.push(idx);
        return acc;
    }, []);

    if (emptyCells.length > 0) {
        const randomIdx = Math.floor(Math.random() * emptyCells.length);
        board[emptyCells[randomIdx]] = botSymbol;
    }
}

async function execute(sock, chatId, message, args) {
    try {
        const senderId = message.key.participant || message.key.remoteJid;
        
        // التحقق من وجود لعبة نشطة
        if (games[chatId]) {
            return await sock.sendMessage(chatId, {
                text: '⚠️ هناك لعبة نشطة بالفعل في هذه المجموعة!\n📝 أكمل اللعبة الحالية أو اكتب "إنهاء" لإنهائها.'
            }, { quoted: message });
        }

        // استخراج المنشن من الرسالة
        let mentionedJid = null;
        const messageText = message.message?.extendedTextMessage?.text || 
                           message.message?.conversation || '';
        
        // البحث عن المنشن في النص
        if (messageText.includes('@')) {
            // استخراج الـ JIDs المذكورين
            const mentionedJids = message.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
            if (mentionedJids.length > 0) {
                mentionedJid = mentionedJids[0];
                
                // التحقق من أن المنشن ليس لنفس المستخدم
                if (mentionedJid === senderId) {
                    return await sock.sendMessage(chatId, {
                        text: '❌ لا يمكنك لعب نفسك! قم بمنشن لاعب آخر.'
                    }, { quoted: message });
                }
            }
        }

        // **تحسين: اختيار عشوائي للرموز**
        const symbols = Math.random() > 0.5 ? ["❌", "⭕"] : ["⭕", "❌"];
        const player1Symbol = symbols[0];
        const player2Symbol = symbols[1];
        
        // **تحسين: اختيار عشوائي للاعب الذي يبدأ**
        const starter = Math.random() > 0.5 ? "player1" : "player2";
        const currentPlayer = starter === "player1" ? player1Symbol : player2Symbol;

        // إنشاء لعبة جديدة
        games[chatId] = {
            board: Array(9).fill(null),
            mode: mentionedJid ? 'player' : 'bot',
            player1ID: senderId,
            player2ID: mentionedJid || null,
            player1Symbol: player1Symbol,
            player2Symbol: player2Symbol,
            currentPlayer: currentPlayer,
            boardMessageId: null,
            lastAction: Date.now()
        };

        const game = games[chatId];
        
        // **تحسين: إذا كان البوت يبدأ، يقوم بالحركة فوراً**
        if (game.mode === 'bot' && game.currentPlayer === game.player2Symbol) {
            makeBotMove(game.board, game.player2Symbol);
            game.currentPlayer = game.player1Symbol;
        }

        // بناء رسالة البداية
        let startMsg = `🎮 *لعبة XO بدأت!*\n\n`;
        
        if (game.mode === 'bot') {
            startMsg += `🤖 أنت ضد البوت\n`;
            startMsg += `🎯 رمزك: ${game.player1Symbol}\n`;
            startMsg += `🤖 رمز البوت: ${game.player2Symbol}\n\n`;
            
            if (starter === "player1") {
                startMsg += `✅ *دورك!* أرسل رقم من 1-9`;
            } else {
                startMsg += `⏳ *دوري!* لقد بدأت أنا أولاً`;
            }
        } else {
            // طريقة المنشن
            const player1Number = game.player1ID.split('@')[0];
            const player2Number = game.player2ID.split('@')[0];
            
            startMsg += `👥 أنت ضد @${player2Number}\n`;
            startMsg += `🎯 رمزك: ${game.player1Symbol}\n`;
            startMsg += `🎯 رمز الخصم: ${game.player2Symbol}\n\n`;
            
            if (starter === "player1") {
                startMsg += `✅ @${player1Number} يبدأ أولاً!`;
            } else {
                startMsg += `✅ @${player2Number} يبدأ أولاً!`;
            }
        }

        startMsg += `\n\n━━━━━━━━━━━━━━\n📝 *رد بـ "إنهاء"* لإيقاف اللعبة في أي وقت`;

        // إعداد المنشن للاعبين
        const mentions = [];
        if (game.mode === 'player') {
            mentions.push(game.player1ID, game.player2ID);
        }

        // إرسال رسالة البداية
        await sock.sendMessage(chatId, {
            text: startMsg,
            mentions: mentions
        }, { quoted: message });

        // إرسال اللوحة الأولية
        await sendBoardMessage(sock, chatId, game, false);

        console.log(`✅ بدأت لعبة XO في ${chatId} - النمط: ${game.mode} - البادئ: ${starter}`);

    } catch (error) {
        console.error('❌ XO Error:', error.message);
        await sock.sendMessage(chatId, {
            text: '❌ حدث خطأ في بدء اللعبة'
        }, { quoted: message });
    }
}

// دالة لإرسال اللوحة وإعداد نظام الردود
async function sendBoardMessage(sock, chatId, game, isUpdate = true) {
    try {
        // حذف الرسالة القديمة إذا كانت هناك تحديث
        if (isUpdate && game.boardMessageId) {
            try {
                await sock.sendMessage(chatId, {
                    delete: {
                        id: game.boardMessageId,
                        remoteJid: chatId,
                        fromMe: true
                    }
                });
            } catch (e) {
                console.log('⚠️ فشل حذف الرسالة القديمة:', e.message);
            }
        }

        // إعداد نص اللوحة مع المنشن
        let boardText = '';
        let mentions = [];
        
        if (game.mode === 'player') {
            const currentPlayerId = game.currentPlayer === game.player1Symbol ? game.player1ID : game.player2ID;
            const currentPlayerNumber = currentPlayerId.split('@')[0];
            boardText = `🎮 *دور @${currentPlayerNumber}*\n\n${displayBoard(game.board)}`;
            mentions = [currentPlayerId];
        } else {
            boardText = `🎮 *دور ${game.currentPlayer === game.player1Symbol ? "اللاعب" : "البوت"}*\n\n${displayBoard(game.board)}`;
        }

        boardText += `\n🛑 *اكتب "إنهاء" للإيقاف*`;

        // إرسال اللوحة الجديدة
        const boardMessage = await sock.sendMessage(chatId, {
            text: boardText,
            mentions: mentions
        });

        // حفظ معرف الرسالة
        game.boardMessageId = boardMessage.key.id;
        game.lastAction = Date.now();

        // **إصلاح رئيسي: تحديث onReplyData دائمًا**
        if (!global.onReplyData) global.onReplyData = new Map();
        
        // حذف القديم وإضافة الجديد
        if (isUpdate) {
            // حذف جميع الإدخالات القديمة لهذه اللعبة
            for (const [key, value] of global.onReplyData.entries()) {
                if (value.data?.chatId === chatId && value.commandName === 'اكس') {
                    global.onReplyData.delete(key);
                }
            }
        }
        
        // إضافة الإدخال الجديد
        global.onReplyData.set(boardMessage.key.id, {
            commandName: 'اكس',
            data: {
                chatId: chatId,
                gameId: chatId
            }
        });

        console.log(`✅ تم إرسال لوحة جديدة (ID: ${boardMessage.key.id.substring(0, 10)}...)`);

    } catch (error) {
        console.error('❌ خطأ في إرسال اللوحة:', error.message);
    }
}

async function onReply(sock, chatId, message, replyData, rawText) {
    try {
        const { chatId: targetChatId } = replyData?.data || {};
        
        // **إصلاح: البحث عن اللعبة**
        const game = games[targetChatId] || games[chatId];
        
        if (!game) {
            return await sock.sendMessage(chatId, {
                text: '⚠️ اللعبة انتهت أو لم تعد نشطة.\n📝 استخدم `.اكس` لبدء لعبة جديدة.'
            }, { quoted: message });
        }

        const senderId = message.key.participant || message.key.remoteJid;
        const input = rawText.trim().toLowerCase();

        // **إصلاح رئيسي: معالجة أمر "إنهاء" في أي وضع (بوت أو لاعب)**
        if (input === 'إنهاء' || input === 'end' || input === 'ايقاف') {
            // التحقق من أن المرسل هو أحد اللاعبين في اللعبة
            const isPlayerInGame = (
                (game.mode === 'player' && (senderId === game.player1ID || senderId === game.player2ID)) ||
                (game.mode === 'bot' && senderId === game.player1ID)
            );
            
            if (!isPlayerInGame) {
                return await sock.sendMessage(chatId, {
                    text: '❌ فقط اللاعبون في هذه اللعبة يمكنهم إنهاؤها.'
                }, { quoted: message });
            }
            
            delete games[chatId];
            await sock.sendMessage(chatId, {
                text: '🏁 تم إنهاء اللعبة!'
            }, { quoted: message });
            return;
        }

        // التحقق من أن اللعبة لم تنته بعد
        const winner = checkWinner(game.board);
        if (winner || isBoardFull(game.board)) {
            delete games[chatId];
            return await sock.sendMessage(chatId, {
                text: '⚠️ اللعبة انتهت بالفعل! استخدم `.اكس` لبدء لعبة جديدة.'
            }, { quoted: message });
        }

        // التحقق من أن المرسل هو أحد اللاعبين
        let isValidPlayer = false;
        let playerSymbol = null;
        
        if (game.mode === 'player') {
            if (senderId === game.player1ID) {
                isValidPlayer = true;
                playerSymbol = game.player1Symbol;
            } else if (senderId === game.player2ID) {
                isValidPlayer = true;
                playerSymbol = game.player2Symbol;
            }
        } else {
            // ضد البوت - فقط اللاعب الأول
            if (senderId === game.player1ID) {
                isValidPlayer = true;
                playerSymbol = game.player1Symbol;
            }
        }

        if (!isValidPlayer) {
            return await sock.sendMessage(chatId, {
                text: '⏳ أنت لست لاعباً في هذه اللعبة!'
            }, { quoted: message });
        }

        // التحقق من أن الدور للمرسل
        if (game.currentPlayer !== playerSymbol) {
            return await sock.sendMessage(chatId, {
                text: '⏳ ليس دورك الآن!'
            }, { quoted: message });
        }

        // معالجة الحركة
        const position = parseInt(input);
        if (isNaN(position) || position < 1 || position > 9) {
            return await sock.sendMessage(chatId, {
                text: '❌ اختر رقماً من 1 إلى 9'
            }, { quoted: message });
        }

        if (game.board[position - 1] !== null) {
            return await sock.sendMessage(chatId, {
                text: '❌ هذا المربع محجوز!'
            }, { quoted: message });
        }

        // تنفيذ الحركة
        game.board[position - 1] = game.currentPlayer;
        game.lastAction = Date.now();

        // التحقق من الفوز
        const newWinner = checkWinner(game.board);
        if (newWinner) {
            await sendBoardMessage(sock, chatId, game, true);
            await sendGameResult(sock, chatId, message, game, newWinner);
            delete games[chatId];
            return;
        }

        // التحقق من التعادل
        if (isBoardFull(game.board)) {
            await sendBoardMessage(sock, chatId, game, true);
            await sock.sendMessage(chatId, {
                text: '🤝 *تعادل!*\n\nانتهت اللعبة بدون فائز.'
            }, { quoted: message });
            delete games[chatId];
            return;
        }

        // تبديل الدور
        game.currentPlayer = game.currentPlayer === "❌" ? "⭕" : "❌";

        // إذا كان ضد البوت وكان دور البوت
        if (game.mode === 'bot' && game.currentPlayer === game.player2Symbol) {
            makeBotMove(game.board, game.player2Symbol);
            
            // التحقق من فوز البوت بعد حركته
            const botWinner = checkWinner(game.board);
            if (botWinner) {
                await sendBoardMessage(sock, chatId, game, true);
                await sendGameResult(sock, chatId, message, game, botWinner);
                delete games[chatId];
                return;
            }

            // التحقق من التعادل بعد حركة البوت
            if (isBoardFull(game.board)) {
                await sendBoardMessage(sock, chatId, game, true);
                await sock.sendMessage(chatId, {
                    text: '🤝 *تعادل!*\n\nانتهت اللعبة بدون فائز.'
                }, { quoted: message });
                delete games[chatId];
                return;
            }

            game.currentPlayer = game.player1Symbol;
        }

        // تحديث اللوحة
        await sendBoardMessage(sock, chatId, game, true);

    } catch (error) {
        console.error('❌ XO onReply Error:', error.message);
    }
}

async function sendGameResult(sock, chatId, message, game, winnerSymbol) {
    try {
        if (winnerSymbol) {
            if (game.mode === 'bot') {
                if (winnerSymbol === game.player2Symbol) {
                    // **عشوائية: اختيار رسالة فوز عشوائية للبوت**
                    const randomIndex = Math.floor(Math.random() * botWinMessages.length);
                    const msg = botWinMessages[randomIndex];
                    await sock.sendMessage(chatId, {
                        text: `❌ *أنت خسرت!*\n\n${msg}`
                    }, { quoted: message });
                } else {
                    // **عشوائية: اختيار رسالة خسارة عشوائية للبوت**
                    const randomIndex = Math.floor(Math.random() * botLoseMessages.length);
                    const msg = botLoseMessages[randomIndex];
                    await sock.sendMessage(chatId, {
                        text: `✅ *أنت فزت!*\n\n${msg}`
                    }, { quoted: message });
                }
            } else {
                // طريقة المنشن
                const winnerID = winnerSymbol === game.player1Symbol ? game.player1ID : game.player2ID;
                const loserID = winnerSymbol === game.player1Symbol ? game.player2ID : game.player1ID;
                const winnerNumber = winnerID.split('@')[0];
                const loserNumber = loserID.split('@')[0];
                
                // **عشوائية: اختيار رسالة فوز عشوائية للاعبين**
                const randomIndex = Math.floor(Math.random() * playerWinMessages.length);
                const msg = playerWinMessages[randomIndex]
                    .replace('@winner', `@${winnerNumber}`)
                    .replace('@loser', `@${loserNumber}`);
                
                await sock.sendMessage(chatId, {
                    text: `🏆 *انتهت اللعبة!*\n\n${msg}`,
                    mentions: [winnerID, loserID]
                }, { quoted: message });
            }
        } else {
            await sock.sendMessage(chatId, {
                text: '🤝 *تعادل!*\n\nلا فائز في هذه الجولة!'
            }, { quoted: message });
        }
    } catch (error) {
        console.error('❌ Result Error:', error.message);
    }
}

module.exports = { config, execute, onReply };