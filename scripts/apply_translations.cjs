const fs = require('fs');
const path = require('path');

const additions = {
  en: {
    scoreboard: {
      leaderboard_sub: 'Citizens ranked strictly by points stored in the real database (+10 per verified report, +5 per confirmed fix).',
      no_points: 'No citizen points recorded yet. Be the first to report or confirm a fix!',
      issues_unit: 'issues',
      fixed_unit: 'fixed',
      hours_unit: 'hrs',
      grade_label: 'Grade'
    }
  },
  hi: {
    scoreboard: {
      leaderboard_sub: 'वास्तविक डेटाबेस में संग्रहीत अंकों के आधार पर नागरिकों की रैंकिंग (सत्यापित रिपोर्ट पर +10, मरम्मत पुष्टि पर +5)।',
      no_points: 'अभी तक कोई नागरिक अंक दर्ज नहीं हुए हैं। समस्या दर्ज करने या मरम्मत की पुष्टि करने वाले पहले नागरिक बनें!',
      issues_unit: 'शिकायतें',
      fixed_unit: 'हल',
      hours_unit: 'घंटे',
      grade_label: 'ग्रेड'
    }
  },
  mr: {
    scoreboard: {
      leaderboard_sub: 'वास्तविक डेटाबेसमधील गुणांच्या आधारे नागरिकांची क्रमवारी (+१० सत्यापित अहवाल, +५ दुरुस्ती पुष्टी).',
      no_points: 'अद्याप कोणतेही गुण नोंदवलेले नाहीत.',
      issues_unit: 'समस्या',
      fixed_unit: 'निवारण',
      hours_unit: 'तास',
      grade_label: 'श्रेणी'
    }
  },
  pa: {
    scoreboard: {
      leaderboard_sub: 'ਅਸਲ ਡਾਟਾਬੇਸ ਵਿੱਚ ਦਰਜ ਅੰਕਾਂ ਦੇ ਆਧਾਰ ਤੇ ਨਾਗਰਿਕਾਂ ਦੀ ਰੈਂਕਿੰਗ (+10 ਪ੍ਰਮਾਣਿਤ ਰਿਪੋਰਟ, +5 ਮੁਰੰਮਤ ਪੁਸ਼ਟੀ)।',
      no_points: 'ਅਜੇ ਕੋਈ ਅੰਕ ਦਰਜ ਨਹੀਂ ਕੀਤੇ ਗਏ।',
      issues_unit: 'ਸਮੱਸਿਆਵਾਂ',
      fixed_unit: 'ਹੱਲ',
      hours_unit: 'ਘੰਟੇ',
      grade_label: 'ਗ੍ਰੇਡ'
    }
  },
  ta: {
    scoreboard: {
      leaderboard_sub: 'உண்மையான தரவுத்தளத்தில் சேமிக்கப்பட்ட புள்ளிகளின் அடிப்படையில் குடிமக்களின் தரவரிசை (+10 சரிபார்க்கப்பட்ட அறிக்கை, +5 பழுது உறுதிப்படுத்தல்).',
      no_points: 'இன்னும் புள்ளிகள் பதிவு செய்யப்படவில்லை.',
      issues_unit: 'புகார்கள்',
      fixed_unit: 'தீர்க்கப்பட்டது',
      hours_unit: 'மணி',
      grade_label: 'தரம்'
    }
  },
  bn: {
    scoreboard: {
      leaderboard_sub: 'প্রকৃত ডাটাবেসে সংরক্ষিত পয়েন্টের ভিত্তিতে নাগরিকদের র্যাঙ্কিং (+১০ যাচাইকৃত প্রতিবেদন, +৫ মেরামত নিশ্চিতকরণ)।',
      no_points: 'এখনও কোনো পয়েন্ট রেকর্ড করা হয়নি।',
      issues_unit: 'সমস্যা',
      fixed_unit: 'সমাধান',
      hours_unit: 'ঘণ্টা',
      grade_label: 'গ্রেড'
    }
  }
};

for (const lang of Object.keys(additions)) {
  const filePath = path.join(process.cwd(), 'locales', `${lang}.json`);
  if (fs.existsSync(filePath)) {
    const existing = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    for (const section of Object.keys(additions[lang])) {
      existing[section] = Object.assign({}, existing[section] || {}, additions[lang][section]);
    }
    fs.writeFileSync(filePath, JSON.stringify(existing, null, 2), 'utf8');
    console.log(`Updated ${filePath}`);
  }
}
