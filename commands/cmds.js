/**
 * cmds - قائمة الأوامر (تصميم جديد أنيق بدون كسر في الزخارف)
 * Bot: زاك
 * Dev: حمزة سكوربيون
 */

const fs = require('fs');
const path = require('path');
const settings = require('../settings');

const config = {
    name: 'cmds',
    aliases: ['الاوامر', 'commands', 'list', 'help', 'menu','اوامر'],
    description: 'عرض قائمة الأوامر أو تفاصيل أمر معين',
    usage: '.cmds [اسم الأمر]',
    category: 'عامة'
};

async function execute(sock, chatId, message) {
    try {
        /* ====== استخراج نص الرسالة ====== */
        const body =
            message?.message?.conversation ||
            message?.message?.extendedTextMessage?.text ||
            '';
        
        const prefix = body.trim()[0] || '.';
        const commandName = body.slice(1).split(/\s+/)[0]?.toLowerCase() || '';
        const query = body.slice(1 + commandName.length).trim().toLowerCase();

        const commandsDir = path.join(__dirname, '../commands');
        const files = fs.readdirSync(commandsDir).filter(f => f.endsWith('.js'));

        const categories = {};
        const allCommands = [];
        let totalCommands = 0;

        /* ====== تحميل الأوامر ====== */
        for (const file of files) {
            try {
                const filePath = path.join(commandsDir, file);
                delete require.cache[require.resolve(filePath)];
                const cmd = require(filePath);

                if (!cmd?.config?.name) continue;

                const data = {
                    name: cmd.config.name.toLowerCase(),
                    displayName: cmd.config.name,
                    aliases: (cmd.config.aliases || []).map(a => a.toLowerCase()),
                    description: cmd.config.description || 'لا يوجد وصف',
                    usage: cmd.config.usage || 'غير محدد',
                    category: cmd.config.category?.trim() || 'أخرى'
                };

                allCommands.push(data);

                if (!categories[data.category]) {
                    categories[data.category] = [];
                }

                categories[data.category].push(data);
                totalCommands++;
            } catch {
                continue;
            }
        }

        /* ====== عرض تفاصيل أمر معين ====== */
        if (query) {
            const found = allCommands.find(c =>
                c.name === query || c.aliases.includes(query)
            );

            if (!found) {
                return sock.sendMessage(
                    chatId,
                    { 
                        text: `⨳•┉━━━━❪𝙴𝚁𝚁𝙾𝚁❫━━━┅┅━┅━⨳\n⌔︙لم يتم العثور على الأمر المطلوب ❌` 
                    },
                    { quoted: message }
                );
            }

            const aliasesText = found.aliases.length 
                ? found.aliases.map(a => `❨ ${a} ❩`).join(' • ')
                : 'لا توجد';

            const info = `
⨳•┉━━━━❪𝘿𝙀𝙏𝘼𝙄𝙇𝙎❫━┅━┅━⨳
⌔︙تفاصيل أمر ❨ *${found.displayName}* ❩
⨳┅━━━━❪𝚉𝙰𝙲𝙺 𝙰𝙸❫━━┅━┅━⨳

⌯ الاسم ↢ ❨ ${found.displayName} ❩
⌯ الأسماء البديلة ↢ ${aliasesText}
⌯ الوصف ↢ ❨ ${found.description} ❩
⌯ الاستخدام ↢ ❨ \`${found.usage}\` ❩
⌯ الفئة ↢ ❨ ${found.category} ❩

⨳•┉━━━━❪𝚂𝙲𝙾𝚁𝙿𝙸𝙾𝙽❫━━┅┅━┅━⨳
₊❏❜⋮ ✦ أكتب ${prefix}cmds لعرض جميع الأوامر
₊❏❜⋮ ✦ استخدم ${prefix}مساعدة لعرض الشرح المفصل
`.trim();

            return sock.sendMessage(chatId, { text: info }, { quoted: message });
        }

        /* ====== عرض القائمة الكاملة بتصميم أنيق ====== */
        let text = `
⨳•┉━━━━❪𝙴𝙽𝙹𝙾𝚈❫━┅┅━┅━⨳
⌔︙اوامــر زاك الرئيسيـة 🤖
⨳┅━━━━❪𝚉𝙰𝙲𝙺 𝙰𝙸❫━━┅━┅━⨳
`.trim();

        const orderedCategories = Object.entries(categories).sort((a, b) => a[0].localeCompare(b[0]));

        for (const [category, cmds] of orderedCategories) {
            // تصميم خاص للفئات مع اسم أكبر
            const totalWidth = 35; // العرض الإجمالي الثابت
            const categoryName = `❬ ${category} ❭`;
            const nameLength = categoryName.length;
            const dashLength = totalWidth - nameLength - 6; // 6 = طول "╭─" + "⊙"
            
            // التأكد من أن طول الخطوط لا يكون سالبًا
            const dashes = '─'.repeat(Math.max(dashLength, 1));
            
            // استخدام النص العريض لجعل الفئة تبدو أكبر (في واتساب، النص بين * سيظهر عريضًا)
            text += `\n╭─❬ *${category}* ❭${dashes}⊙`;
            
            cmds.forEach((cmd) => {
                const mainName = cmd.displayName;
                const hasAliases = cmd.aliases.length > 0;
                
                // حساب الطول لتنسيق متسق
                let aliasText = '';
                if (hasAliases) {
                    // عرض أول اسم بديل فقط مع تنسيق ثابت
                    aliasText = ` ❨ ${cmd.aliases[0]} ❩`;
                }
                
                // تحديد ما إذا كان الاسم عربيًا أو إنجليزيًا
                const isArabic = /[\u0600-\u06FF]/.test(mainName);
                
                // إضافة مسافات للتوازن البصري
                let displayLine;
                if (isArabic) {
                    // للأسماء العربية: اسم + مسافات قليلة + الاسم البديل
                    const spaces = 22 - mainName.length;
                    displayLine = `${mainName}${' '.repeat(Math.max(spaces, 2))}↢${aliasText}`;
                } else {
                    // للأسماء الإنجليزية: اسم + مسافات أكثر + الاسم البديل
                    const spaces = 20 - mainName.length;
                    displayLine = `${mainName}${' '.repeat(Math.max(spaces, 4))}↢${aliasText}`;
                }
                
                text += `\n│✧ ${displayLine}`;
            });
            
            text += `\n╰────────────────────⊙\n`;
        }

        text += `\n⨳•┉━━━❪𝚂𝙲𝙾𝚁𝙿𝙸𝙾𝙽❫┅┅━┅━⨳`;
        text += `\n₊❏❜⋮ الإصدار : ${settings.version || 'v1.0.0'}`;
        text += `\n₊❏❜⋮ عدد الأوامر : ${totalCommands}`;
        text += `\n₊❏❜⋮ البادئة : ${prefix}`;
        text += `\n₊❏❜⋮ لعرض تفاصيل أمر ↢ ${prefix}cmds اسم_الأمر`;
        text += `\n₊❏❜⋮ ✦ أكتب ${prefix}مساعدة للشرح المفصل`;
        text += `\n\n╭─⊙『  𝐨𝐰𝐧𝐞𝐫  』`;
        text += `\n│✧ @22231411832`;
        text += `\n╰────────────⊙`;

        await sock.sendMessage(chatId, { text }, { quoted: message });

    } catch (err) {
        console.error('CMDs Error:', err);
        await sock.sendMessage(
            chatId,
            { 
                text: `⨳•┉━━━━❪𝙴𝚁𝚁𝙾𝚁❫━━┅━┅━⨳\n⌔︙حدث خطأ غير متوقع ⚠️` 
            },
            { quoted: message }
        );
    }
}

module.exports = { config, execute };