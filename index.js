/**
 * index.js - نهائي مضاد للأعطال 100%
 */
require('./settings')
const { Boom } = require('@hapi/boom')
const fs = require('fs')
const chalk = require('chalk')
const path = require('path')

// معالج الأخطاء الشامل
process.on('uncaughtException', (error) => {
    console.error(chalk.red('❌ Uncaught Exception:'), error.message);
});

process.on('unhandledRejection', (reason) => {
    console.error(chalk.red('❌ Unhandled Rejection:'), reason);
});

process.on('SIGTERM', () => {
    console.log(chalk.yellow('⚠️ SIGTERM'));
    process.exit(0);
});

process.on('SIGINT', () => {
    console.log(chalk.yellow('⚠️ SIGINT'));
    process.exit(0);
});

// مراقبة الذاكرة
setInterval(() => {
    const memUsage = process.memoryUsage();
    const heapUsedMB = Math.round(memUsage.heapUsed / 1024 / 1024);
    
    if (heapUsedMB > 400) {
        console.warn(chalk.yellow(`⚠️ Memory: ${heapUsedMB} MB`));
        if (global.gc) {
            try {
                global.gc();
                console.log(chalk.green('♻️ GC'));
            } catch (e) {}
        }
    }
}, 30000);

const CommandManager = require('./lib/CommandManager');
global.commandManager = new CommandManager();
console.log('✅ CommandManager');

if (!global.onReplyData) {
    global.onReplyData = new Map();
    console.log('✅ onReply System');
}

const { handleMessages, handleGroupParticipantUpdate, handleStatus } = require('./main');

const PhoneNumber = require('awesome-phonenumber')
const { imageToWebp, videoToWebp, writeExifImg, writeExifVid } = require('./lib/exif')
const { smsg, isUrl, generateMessageTag, getBuffer, getSizeMedia, fetch, await, sleep, reSize } = require('./lib/myfunc')
const {
    default: makeWASocket,
    useMultiFileAuthState,
    DisconnectReason,
    fetchLatestBaileysVersion,
    delay
} = require("@whiskeysockets/baileys")
const pino = require("pino")
const readline = require("readline")
const { makeCacheableSignalKeyStore, jidNormalizedUser } = require("@whiskeysockets/baileys")

const store = require('./lib/lightweight_store')
store.readFromFile()
const settings = require('./settings')
setInterval(() => {
    try {
        store.writeToFile()
    } catch (e) {}
}, settings.storeWriteInterval || 10000)

const usePairingCode = settings.pairing?.enabled || false
const useMobile = process.argv.includes("--mobile")

const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
const question = (text) => new Promise((resolve) => rl.question(text, resolve))

async function startXeonBotInc() {
    try {
        let { version } = await fetchLatestBaileysVersion()
        const { state, saveCreds } = await useMultiFileAuthState(`./session`)
        
        const XeonBotInc = makeWASocket({
            version,
            logger: pino({ level: 'silent' }),
            printQRInTerminal: !usePairingCode,
            mobile: useMobile,
            browser: ['Chrome (Linux)', '', ''],
            auth: {
                creds: state.creds,
                keys: makeCacheableSignalKeyStore(state.keys, pino({ level: "fatal" }).child({ level: "fatal" })),
            },
            markOnlineOnConnect: true,
        })
        
        store.bind(XeonBotInc.ev)

        XeonBotInc.ev.process(async(events) => {
            try {
                if(events['connection.update']) {
                    const update = events['connection.update']
                    const { connection, lastDisconnect } = update
                    
                    if(connection === 'close') {
                        let reason = new Boom(lastDisconnect?.error)?.output?.statusCode
                        
                        if(reason === DisconnectReason.badSession) {
                            console.log(chalk.red('❌ جلسة خاطئة'));
                            await delay(3000);
                            startXeonBotInc();
                        } else if(reason === DisconnectReason.connectionClosed) {
                            console.log(chalk.yellow('🔄 إعادة الاتصال'));
                            await delay(2000);
                            startXeonBotInc();
                        } else if(reason === DisconnectReason.connectionLost) {
                            console.log(chalk.yellow('🔄 فقد الاتصال'));
                            await delay(2000);
                            startXeonBotInc();
                        } else if(reason === DisconnectReason.connectionReplaced) {
                            console.log(chalk.yellow('🔄 استبدال'));
                            await delay(2000);
                            startXeonBotInc();
                        } else if(reason === DisconnectReason.loggedOut) {
                            console.log(chalk.red('❌ تم تسجيل الخروج'));
                        } else if(reason === DisconnectReason.restartRequired) {
                            console.log(chalk.yellow('🔄 إعادة التشغيل'));
                            await delay(2000);
                            startXeonBotInc();
                        } else if(reason === DisconnectReason.timedOut) {
                            console.log(chalk.yellow('⏱️ انتهت المهلة'));
                            await delay(3000);
                            startXeonBotInc();
                        } else {
                            console.log(chalk.yellow(`🔄 انقطاع`));
                            await delay(3000);
                            startXeonBotInc();
                        }
                    } else if(connection === 'open') {
                        console.log(chalk.green('✅ متصل'))
                        
                        try {
                            const restartFile = path.join(__dirname, 'data', 'restart.json');
                            if (fs.existsSync(restartFile)) {
                                const restartData = JSON.parse(fs.readFileSync(restartFile, 'utf8'));
                                const timeTaken = ((Date.now() - restartData.timestamp) / 1000).toFixed(2);
                                
                                try {
                                    await XeonBotInc.sendMessage(restartData.chatId, {
                                        text: `✅ إعادة التشغيل: ${timeTaken}ث`
                                    });
                                } catch (e) {}
                                
                                fs.unlinkSync(restartFile);
                            }
                        } catch (e) {}
                    }
                }

                if(events['creds.update']) {
                    try {
                        await saveCreds()
                    } catch (error) {}
                }

                if(events['messages.upsert']) {
                    try {
                        await handleMessages(XeonBotInc, events['messages.upsert'])
                    } catch (error) {
                        console.error('⚠️ خطأ الرسائل:', error.message);
                    }
                }

                if(events['group-participants.update']) {
                    try {
                        await handleGroupParticipantUpdate(XeonBotInc, events['group-participants.update'])
                    } catch (error) {
                        console.error('⚠️ خطأ المجموعة:', error.message);
                    }
                }
                
                if(events['groups.update']) {
                    try {
                        const antilinkModule = require('./commands/antilink');
                        for (const update of events['groups.update']) {
                            if (antilinkModule && antilinkModule.protectGroupSettings) {
                                await antilinkModule.protectGroupSettings(XeonBotInc, update);
                            }
                        }
                    } catch (error) {}
                }
                
            } catch (eventError) {
                console.error('⚠️ خطأ الأحداث:', eventError.message);
            }
        })

        XeonBotInc.getName = (jid) => {
            try {
                const id = jidNormalizedUser(jid)
                return (store.contacts[id] || {}).name || 'User'
            } catch (error) {
                return 'User'
            }
        }

        XeonBotInc.public = true
        XeonBotInc.serializeM = (m) => {
            try {
                return smsg(XeonBotInc, m, store)
            } catch (error) {
                return m
            }
        }

        if (usePairingCode && !XeonBotInc.authState.creds.registered) {
            let phoneNumber = global.phoneNumber || await question(chalk.bgBlack(chalk.greenBright(`Phone: `)))
            phoneNumber = phoneNumber.replace(/[^0-9]/g, '')
            
            setTimeout(async () => {
                try {
                    let code = await XeonBotInc.requestPairingCode(phoneNumber)
                    code = code?.match(/.{1,4}/g)?.join("-") || code
                    console.log(chalk.bgGreen(`Code: ${code}`))
                } catch (error) {}
            }, 3000)
        }

        return XeonBotInc
    } catch (error) {
        console.error('❌ خطأ:', error.message)
        await delay(5000)
        startXeonBotInc()
    }
}

startXeonBotInc()