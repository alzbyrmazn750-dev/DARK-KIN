// replies.js
const replies = {
    morning: ["صباح الفل والياسمين ☀️", "صباحك سكر يا غالي 🍯", "صباح النور والسرور ✨", "أجمل صباح لشخص مثلك 🌹"],
    evening: ["مساء الورد والهدوء 🌙", "مساءك نور وسرور ✨", "مساءك فل وكادي 🦋", "مساء السعادة والهنا 🌟"],
    hello: ["أهلاً وسهلاً 🌹", "هلا والله ومليون غلا ✨", "نورت المكان يا غالي 🤍", "ألو؟ مين معي؟ 😂"],
    
    love: ["يا سلام على الكلام الجميل 🤍", "الله يديم المحبة ❤️", "تدلل يا غالي 🌹", "قلبك بخير 🤍", "فداك الكلام الحلو ❤️"],
    sad: ["لا تزعل، الدنيا ما تسوى 🤍", "ابتسم، الفرج قريب ✨", "الله يفرج همك 🌹", "كن قوياً، فأنت تستطيع 💪"],
    happy: ["دوم الفرحة يا رب 🎉", "الحمدلله، الله يديمها عليك ❤️", "أخبار حلوة! أسعدتني 🤍", "عقبال الفرحة الكبيرة 🎊"],
    tired: ["لا تعبت يا غالي، ارتاح شوي 🤍", "الله يعينك ويقويك 🌹", "خذ قسطاً من الراحة 🌸"],
    
    mazen: ["يا هلا ومرحبا بمازن، صاحب البوت الأسطوري! أمرك تدلل 👑", "تفضل يا مازن، أخوك المبرمج تحت خدمتك 🤍✨", "𝑫𝑨𝑹𝑲 𝑲𝑰𝑵؟ هذا الاسم اللي يرفع الراس! 👑"],
    thanks: ["العفو، يسعدنا خدمتك 🤍", "لا شكر على واجب 🌷", "في خدمتك دائماً ✨"],
    bye: ["في أمان الله 🤍", "إلى اللقاء ✨", "مع السلامة يا غالي 👋"],
    sleep: ["نمت؟ يا بختك! أنا البوت ما أنام 😂👀", "نوم العوافي يا غالي 💤🌙", "تصبح على خير، لا تنسى تحلم فيني 😜💭"],
    
    jokes: ["مرة واحد اشترى سرير، نام عليه بالتقسيط 😂", "واحد سأل الكمبيوتر: ليش زعلان؟ قال عندي مشاكل في الذاكرة 🤣", "واحد دخل اختبار ذكاء، خرج يسأل عن النتيجة 😂"],
    islamic: ["سبحان الله وبحمده 🤍", "الله أكبر 🌹", "لا إله إلا الله 🤲", "أستغفر الله العظيم 🤍", "الحمدلله على كل حال 🙏"],
    thoughts: ["لا تيأس، فبعد العسر يسراً 🌹", "ابتسم، فالحياة أجمل بابتسامتك ✨", "من جد وجد ومن زرع حصد 🤍", "السعادة قرار، فاختر أن تكون سعيداً 😊"]
};

const emojiReplies = {
    '😂': ['ضحكتك تفتح النفس 😂', 'الله يبعد عنك الحزن 😂'], '🤣': ['دوم هالضحكة 🤣', 'ضحكتك من القلب 😂'],
    '😊': ['ابتسامتك حلوة 😊', 'نورت المكان بابتسامتك ✨'], '😍': ['عيونك الحلوة 😍', 'ذوقك رفيع 🌹'],
    '❤️': ['قلبي معك ❤️', 'الحب كله لك ❤️'], '💖': ['قلوب وردية لك 💖', 'حبك في قلبي 💖'],
    '💔': ['لا تزعل، القلب يتصلح 💔', 'الله يجبر بخاطرك 🤍'], '🌹': ['وردة لشخص يستاهل 🌹', 'يا زين الورد 🌹'],
    '🥺': ['لا تنظر لي بهذه العيون 🥺', 'قلبي راح يرحمك 🥺'], '😡': ['غاضب جداً 😡', 'هدي شوي 😡']
};

const random = (list) => list[Math.floor(Math.random() * list.length)];

function getAutoReply(text) {
    const msg = text.toLowerCase().trim();
    
    for (const [emoji, repliesList] of Object.entries(emojiReplies)) {
        if (text.includes(emoji)) return random(repliesList);
    }

    if (msg.includes('صباح')) return random(replies.morning);
    if (msg.includes('مساء')) return random(replies.evening);
    if (msg.includes('السلام') || msg.includes('سلام') || msg.includes('هلا') || msg.includes('مرحبا')) return random(replies.hello);
    if (msg.includes('أحبك') || msg.includes('حبيبي') || msg.includes('يا قلبي') || msg.includes('يا روحي')) return random(replies.love);
    if (msg.includes('زعلان') || msg.includes('حزين')) return random(replies.sad);
    if (msg.includes('فرحان') || msg.includes('مبسوط')) return random(replies.happy);
    if (msg.includes('تعبان') || msg.includes('تعبت')) return random(replies.tired);
    if (msg.includes('مازن') || msg.includes('دارك كين') || msg.includes('𝑫𝑨𝑹𝑲 𝑲𝑰𝑵')) return random(replies.mazen);
    if (msg.includes('شكرا') || msg.includes('مشكور')) return random(replies.thanks);
    if (msg.includes('باي') || msg.includes('مع السلامة') || msg.includes('تصبح على خير')) return random(replies.bye);
    if (msg.includes('نمت') || msg.includes('نوم')) return random(replies.sleep);
    if (msg.includes('نكتة')) return random(replies.jokes);
    if (msg.includes('إسلاميات') || msg.includes('اسلاميات')) return random(replies.islamic);
    if (msg.includes('خاطرة') || msg.includes('خواطر')) return random(replies.thoughts);

    return null;
}

module.exports = { getAutoReply };
