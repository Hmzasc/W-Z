const axios = require('axios');
const fs = require('fs-extra');
const path = require('path');
const FormData = require('form-data');
const { downloadMediaMessage } = require('@whiskeysockets/baileys');

const config = {
  name: '4k',
  aliases: ['جودة', 'hd', 'enhance',],
  description: 'رفع جودة الصورة إلى 4K باستخدام الذكاء الاصطناعي',
  usage: '.4k <رابط_الصورة>\nأو أرسل صورة وقم بالرد عليها بـ .4k',
  category: 'خدمات',
  ownerOnly: false,
  adminOnly: false,
  groupOnly: false
};

// استخدام APIs متعددة للتنوع
const UPSCALE_APIS = [
  {
    name: 'API 1',
    url: 'https://api-inference.huggingface.co/models/stabilityai/stable-diffusion-x4-upscaler',
    method: 'POST',
    needsAuth: false
  },
  {
    name: 'API 2', 
    url: 'https://free-goat-api.onrender.com/4k',
    method: 'GET',
    needsAuth: false
  }
];

const CACHE_DIR = path.join(__dirname, '..', 'temp');

function ensureCacheDir() {
  if (!fs.existsSync(CACHE_DIR)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
  }
}

// رفع الصورة لخدمة مختلفة (imgbb بدلاً من imgur)
async function uploadToImageHost(imagePath) {
  try {
    const imageBuffer = fs.readFileSync(imagePath);
    const base64Image = imageBuffer.toString('base64');
    
    // استخدام imgbb (أكثر استقراراً)
    const formData = new FormData();
    formData.append('image', base64Image);
    
    const response = await axios.post('https://api.imgbb.com/1/upload', formData, {
      params: {
        key: '2d2f522c7bdf5dfc0df265166c6953c3' // مفتاح عام للتجربة
      },
      headers: formData.getHeaders(),
      timeout: 30000
    });
    
    if (response.data?.data?.url) {
      return response.data.data.url;
    }
    
    throw new Error("فشل الحصول على رابط");
  } catch (error) {
    console.error("خطأ في imgbb، محاولة postimages...");
    
    // بديل 2: استخدام freeimage.host
    try {
      const formData2 = new FormData();
      formData2.append('source', fs.createReadStream(imagePath));
      formData2.append('type', 'file');
      formData2.append('action', 'upload');
      
      const response2 = await axios.post('https://freeimage.host/api/1/upload', formData2, {
        params: {
          key: '6d207e02198a847aa98d0a2a901485a5'
        },
        headers: formData2.getHeaders(),
        timeout: 30000
      });
      
      if (response2.data?.image?.url) {
        return response2.data.image.url;
      }
    } catch (err2) {
      console.error("خطأ في freeimage.host أيضاً");
    }
    
    throw new Error("فشل رفع الصورة لجميع الخدمات");
  }
}

async function extractImage(args, message, sock) {
  try {
    const urlFromArgs = args.find(arg => 
      arg.startsWith('http://') || arg.startsWith('https://')
    );
    if (urlFromArgs) {
      return { type: 'url', data: urlFromArgs };
    }

    if (message.message?.imageMessage) {
      const buffer = await downloadMediaMessage(message, 'buffer', {});
      const tempPath = path.join(CACHE_DIR, `input_${Date.now()}.jpg`);
      fs.writeFileSync(tempPath, buffer);
      return { type: 'file', data: tempPath };
    }

    const contextInfo = message.message?.extendedTextMessage?.contextInfo;
    
    if (contextInfo?.quotedMessage?.imageMessage) {
      const quotedMsg = {
        key: {
          remoteJid: message.key.remoteJid,
          fromMe: false,
          id: contextInfo.stanzaId || contextInfo.participant
        },
        message: {
          imageMessage: contextInfo.quotedMessage.imageMessage
        }
      };
      
      const buffer = await downloadMediaMessage(quotedMsg, 'buffer', {});
      const tempPath = path.join(CACHE_DIR, `input_${Date.now()}.jpg`);
      fs.writeFileSync(tempPath, buffer);
      return { type: 'file', data: tempPath };
    }

    return null;
  } catch (error) {
    console.error("خطأ في استخراج الصورة:", error);
    return null;
  }
}

async function downloadImage(url, outputPath) {
  const response = await axios({
    method: 'GET',
    url: url,
    responseType: 'stream',
    timeout: 60000
  });

  const writer = fs.createWriteStream(outputPath);
  response.data.pipe(writer);

  return new Promise((resolve, reject) => {
    writer.on('finish', resolve);
    writer.on('error', reject);
  });
}

// تجربة APIs متعددة
async function tryUpscaleAPIs(imageUrl) {
  for (const api of UPSCALE_APIS) {
    try {
      console.log(`🔄 محاولة ${api.name}...`);
      
      if (api.method === 'GET') {
        const fullUrl = `${api.url}?url=${encodeURIComponent(imageUrl)}`;
        const response = await axios.get(fullUrl, { timeout: 60000 });
        
        if (response.data?.image) {
          console.log(`✅ نجح ${api.name}`);
          return response.data.image;
        }
      }
      
    } catch (error) {
      console.error(`❌ فشل ${api.name}:`, error.response?.data || error.message);
      continue;
    }
  }
  
  throw new Error("فشلت جميع APIs المتاحة");
}

async function execute(sock, chatId, message, args) {
  let tempFilePath = null;
  let inputFilePath = null;

  try {
    ensureCacheDir();

    await sock.sendMessage(chatId, {
      react: { text: '⏳', key: message.key }
    });

    const imageSource = await extractImage(
      args.slice(config.name.length + 1).trim().split(' '),
      message,
      sock
    );

    if (!imageSource) {
      await sock.sendMessage(chatId, {
        react: { text: '❌', key: message.key }
      });
      return await sock.sendMessage(
        chatId,
        { 
          text: '❌ لم يتم العثور على صورة!\n\n💡 الطرق المتاحة:\n\n1️⃣ إرسال رابط:\n.4k https://example.com/image.jpg\n\n2️⃣ الرد على صورة:\n• شخص يرسل صورة\n• أنت ترد عليها: .4k\n\n3️⃣ إرسال صورة مباشرة:\n• أرسل صورة\n• في التعليق اكتب: .4k'
        },
        { quoted: message }
      );
    }

    await sock.sendMessage(
      chatId,
      { 
        text: '🔄 جاري رفع جودة الصورة إلى 4K...\n⏱️ قد يستغرق هذا دقيقة\n✨ جاري المعالجة...'
      },
      { quoted: message }
    );

    let apiImageUrl;

    if (imageSource.type === 'file') {
      inputFilePath = imageSource.data;
      
      await sock.sendMessage(
        chatId,
        { text: '📤 جاري رفع الصورة...' },
        { quoted: message }
      );
      
      apiImageUrl = await uploadToImageHost(inputFilePath);
      console.log("✅ رابط الصورة المرفوعة:", apiImageUrl);
      
    } else {
      apiImageUrl = imageSource.data;
    }

    const upscaledImageUrl = await tryUpscaleAPIs(apiImageUrl);

    const fileHash = Date.now() + Math.random().toString(36).substring(2, 8);
    tempFilePath = path.join(CACHE_DIR, `4k_${fileHash}.jpg`);

    await downloadImage(upscaledImageUrl, tempFilePath);

    await sock.sendMessage(chatId, {
      react: { text: '✅', key: message.key }
    });

    await sock.sendMessage(
      chatId,
      {
        image: fs.readFileSync(tempFilePath),
        caption: '🖼️ ✨ تم رفع جودة الصورة إلى 4K بنجاح!\n\n💎 جودة عالية الدقة\n🤖 محسّنة بالذكاء الاصطناعي\nالمطور: حمزة سكوربيون'
      },
      { quoted: message }
    );

  } catch (error) {
    console.error("❌ خطأ:", error);

    await sock.sendMessage(chatId, {
      react: { text: '❌', key: message.key }
    });

    let errorMessage = '❌ فشل رفع جودة الصورة';

    if (error.message.includes('429') || error.response?.status === 429) {
      errorMessage = '❌ خطأ 429: الخدمة مشغولة حالياً\n\n💡 الرجاء المحاولة بعد دقيقة';
    } else if (error.response?.status === 500) {
      errorMessage = '❌ خطأ في خادم API\n\n💡 حاول مرة أخرى أو استخدم رابط مباشر';
    } else if (error.message.includes('timeout')) {
      errorMessage = '❌ انتهت المهلة\n\n💡 الصورة قد تكون كبيرة جداً';
    } else {
      errorMessage = `❌ ${error.message}\n\n💡 حاول مرة أخرى لاحقاً`;
    }

    await sock.sendMessage(
      chatId,
      { text: errorMessage },
      { quoted: message }
    );

  } finally {
    [tempFilePath, inputFilePath].forEach(filePath => {
      if (filePath && fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch (err) {
          console.error("خطأ في حذف ملف:", err);
        }
      }
    });
  }
}

module.exports = { config, execute };