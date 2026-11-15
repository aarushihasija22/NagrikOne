const fs = require('fs');
const path = require('path');

const additions = {
  en: {
    home: {
      city_hotspots: 'Gurugram City Hotspots',
      issues_active: 'Issues Active',
      worked_example_label: 'Worked Example: School gate pothole',
      open_map: 'Open Interactive Full Map →'
    },
    priority: {
      high: 'High Priority',
      medium: 'Medium Priority',
      low: 'Low Priority'
    },
    report: {
      civic_intake: 'Civic Issue Intake',
      step_counter: 'Step {step} of {total}'
    },
    scoreboard: {
      overall_completion: 'overall completion',
      time_all: 'All Time',
      time_month: 'Past 30 Days',
      time_week: 'This Week',
      equity_explanation: 'Comparing average wait times against the city median ({median}h). Highlights municipal delays and active equity adjustments.'
    },
    map: {
      subtitle: 'Real-time verified reports prioritized by algorithmic impact',
      filter_all: 'All',
      all_categories: 'All Categories',
      all_priorities: 'All Priorities',
      view_pins: 'Pins',
      view_heatmap: 'Heatmap',
      showing_count: 'Showing {count} issues in Gurugram',
      reset_filters: 'Reset filters',
      issues_list: 'Issues List',
      swipe_up: 'Swipe up for list',
      collapse: 'Collapse Map',
      expand: 'Expand',
      view_details_timeline: 'View Details & Timeline →'
    }
  },
  hi: {
    home: {
      city_hotspots: 'गुरुग्राम सिटी हॉटस्पॉट',
      issues_active: 'सक्रिय समस्याएं',
      worked_example_label: 'व्याख्यात्मक उदाहरण: स्कूल गेट का गड्ढा',
      open_map: 'इंटरैक्टिव पूरा नक्शा खोलें →'
    },
    priority: {
      high: 'उच्च प्राथमिकता',
      medium: 'मध्यम प्राथमिकता',
      low: 'निम्न प्राथमिकता'
    },
    report: {
      civic_intake: 'नागरिक समस्या पंजीकरण',
      step_counter: 'चरण {step} / {total}'
    },
    scoreboard: {
      overall_completion: 'कुल समाधान',
      time_all: 'सभी समय',
      time_month: 'पिछले 30 दिन',
      time_week: 'इस सप्ताह',
      equity_explanation: 'शहर के औसत समय ({median} घंटे) के साथ वार्डों की प्रतीक्षा अवधि की तुलना। नगर निगम के विलंब और सक्रिय समानता समायोजन को दर्शाता है।'
    },
    map: {
      subtitle: 'एल्गोरिथम प्रभाव द्वारा प्राथमिकता प्राप्त रीयल-टाइम सत्यापित रिपोर्ट',
      filter_all: 'सभी',
      all_categories: 'सभी श्रेणियां',
      all_priorities: 'सभी प्राथमिकताएं',
      view_pins: 'पिन',
      view_heatmap: 'हीटमैप',
      showing_count: 'गुरुग्राम में {count} समस्याएं दिखाई जा रही हैं',
      reset_filters: 'फ़िल्टर रीसेट करें',
      issues_list: 'समस्याओं की सूची',
      swipe_up: 'सूची के लिए ऊपर स्वाइप करें',
      collapse: 'नक्शा छोटा करें',
      expand: 'विस्तार करें',
      view_details_timeline: 'विवरण और टाइमलाइन देखें →'
    }
  },
  mr: {
    home: {
      city_hotspots: 'गुरुग्राम शहर हॉटस्पॉट',
      issues_active: 'सक्रिय समस्या',
      worked_example_label: 'उदाहरण: शाळेच्या गेटजवळील खड्डा',
      open_map: 'परस्परसंवादी पूर्ण नकाशा उघडा →'
    },
    priority: {
      high: 'उच्च प्राधान्य',
      medium: 'मध्यम प्राधान्य',
      low: 'कमी प्राधान्य'
    },
    report: {
      civic_intake: 'नागरी समस्या नोंदणी',
      step_counter: 'टप्पा {step} / {total}'
    },
    scoreboard: {
      overall_completion: 'एकूण निवारण',
      time_all: 'सर्व वेळ',
      time_month: 'मागील ३० दिवस',
      time_week: 'या आठवड्यात',
      equity_explanation: 'शहराच्या सरासरी वेळेसह ({median} तास) प्रभागांच्या प्रतीक्षा कालावधीची तुलना.'
    },
    map: {
      subtitle: 'अल्गोरिदम प्रभावाद्वारे प्राधान्य दिलेले रिअल-टाइम सत्यापित अहवाल',
      filter_all: 'सर्व',
      all_categories: 'सर्व वर्ग',
      all_priorities: 'सर्व प्राधान्ये',
      view_pins: 'पिन',
      view_heatmap: 'हीटमॅप',
      showing_count: 'गुरुग्राममध्ये {count} समस्या दर्शवित आहे',
      reset_filters: 'फिल्टर रीसेट करा',
      issues_list: 'समस्यांची यादी',
      swipe_up: 'यादीसाठी वर स्वाइप करा',
      collapse: 'नकाशा लहान करा',
      expand: 'विस्तार करा',
      view_details_timeline: 'तपशील आणि टाइमलाइन पहा →'
    }
  },
  pa: {
    home: {
      city_hotspots: 'ਗੁਰੂਗ੍ਰਾਮ ਸਿਟੀ ਹੌਟਸਪੌਟ',
      issues_active: 'ਸਰਗਰਮ ਸਮੱਸਿਆਵਾਂ',
      worked_example_label: 'ਮਿਸਾਲੀ ਉਦਾਹਰਣ: ਸਕੂਲ ਗੇਟ ਦਾ ਖੱਡਾ',
      open_map: 'ਪੂਰਾ ਇੰਟਰਐਕਟਿਵ ਨਕਸ਼ਾ ਖੋਲ੍ਹੋ →'
    },
    priority: {
      high: 'ਉੱਚ ਤਰਜੀਹ',
      medium: 'ਦਰਮਿਆਨੀ ਤਰਜੀਹ',
      low: 'ਘੱਟ ਤਰਜੀਹ'
    },
    report: {
      civic_intake: 'ਨਾਗਰਿਕ ਸਮੱਸਿਆ ਰਜਿਸਟ੍ਰੇਸ਼ਨ',
      step_counter: 'ਕਦਮ {step} / {total}'
    },
    scoreboard: {
      overall_completion: 'ਕੁੱਲ ਹੱਲ',
      time_all: 'ਹਰ ਸਮੇਂ',
      time_month: 'ਪਿਛਲੇ 30 ਦਿਨ',
      time_week: 'ਇਸ ਹਫ਼ਤੇ',
      equity_explanation: 'ਸ਼ਹਿਰ ਦੇ ਔਸਤ ਸਮੇਂ ({median} ਘੰਟੇ) ਨਾਲ ਵਾਰਡਾਂ ਦੇ ਉਡੀਕ ਸਮੇਂ ਦੀ ਤੁਲਨਾ।'
    },
    map: {
      subtitle: 'ਐਲਗੋਰਿਦਮ ਪ੍ਰਭਾਵ ਦੁਆਰਾ ਤਰਜੀਹ ਦਿੱਤੀਆਂ ਰੀਅਲ-ਟਾਈਮ ਪ੍ਰਮਾਣਿਤ ਰਿਪੋਰਟਾਂ',
      filter_all: 'ਸਾਰੇ',
      all_categories: 'ਸਾਰੀਆਂ ਸ਼੍ਰੇਣੀਆਂ',
      all_priorities: 'ਸਾਰੀਆਂ ਤਰਜੀਹਾਂ',
      view_pins: 'ਪਿੰਨ',
      view_heatmap: 'ਹੀਟਮੈਪ',
      showing_count: 'ਗੁਰੂਗ੍ਰਾਮ ਵਿੱਚ {count} ਸਮੱਸਿਆਵਾਂ ਦਿਖਾਈਆਂ ਜਾ ਰਹੀਆਂ ਹਨ',
      reset_filters: 'ਫਿਲਟਰ ਰੀਸੈਟ ਕਰੋ',
      issues_list: 'ਸਮੱਸਿਆਵਾਂ ਦੀ ਸੂਚੀ',
      swipe_up: 'ਸੂਚੀ ਲਈ ਉੱਪਰ ਵੱਲ ਸਵਾਈਪ ਕਰੋ',
      collapse: 'ਨਕਸ਼ਾ ਸਮੇਟੋ',
      expand: 'ਫੈਲਾਓ',
      view_details_timeline: 'ਵੇਰਵੇ ਅਤੇ ਸਮਾਂ-ਰੇਖਾ ਦੇਖੋ →'
    }
  },
  ta: {
    home: {
      city_hotspots: 'குருகிராம் நகரின் தீவிர பகுதிகள்',
      issues_active: 'செயலில் உள்ள பிரச்சினைகள்',
      worked_example_label: 'எடுத்துக்காட்டு: பள்ளி வாசல் குழி',
      open_map: 'முழு ஊடாடும் வரைபடத்தைத் திறக்கவும் →'
    },
    priority: {
      high: 'உயர் முன்னுரிமை',
      medium: 'நடுத்தர முன்னுரிமை',
      low: 'குறைந்த முன்னுரிமை'
    },
    report: {
      civic_intake: 'குடிமக்கள் பிரச்சினை பதிவு',
      step_counter: 'படி {step} / {total}'
    },
    scoreboard: {
      overall_completion: 'முழுமையான தீர்வு',
      time_all: 'எல்லா நேரமும்',
      time_month: 'கடந்த 30 நாட்கள்',
      time_week: 'இந்த வாரம்',
      equity_explanation: 'நகர சராசரி நேரத்துடன் ({median} மணி) வார்டுகளின் காத்திருப்பு நேரத்தை ஒப்பிடுதல்.'
    },
    map: {
      subtitle: 'அல்காரிதம் தாக்கத்தால் முன்னுரிமை அளிக்கப்பட்ட நிகழ்நேர சரிபார்க்கப்பட்ட புகார்கள்',
      filter_all: 'அனைத்தும்',
      all_categories: 'அனைத்து பிரிவுகள்',
      all_priorities: 'அனைத்து முன்னுரிமைகள்',
      view_pins: 'ஊசிகள்',
      view_heatmap: 'வெப்ப வரைபடம்',
      showing_count: 'குருகிராமில் {count} பிரச்சினைகள் காட்டப்படுகின்றன',
      reset_filters: 'வடிப்பான்களை மீட்டமைக்கவும்',
      issues_list: 'பிரச்சினைகளின் பட்டியல்',
      swipe_up: 'பட்டியலுக்கு மேலே ஸ்வைப் செய்யவும்',
      collapse: 'வரைபடத்தை சுருக்கவும்',
      expand: 'விரிவாக்கு',
      view_details_timeline: 'விவரங்கள் மற்றும் காலவரிசையைக் காண்க →'
    }
  },
  bn: {
    home: {
      city_hotspots: 'গুরুগ্রাম সিটি হটস্পট',
      issues_active: 'সক্রিয় সমস্যা',
      worked_example_label: 'দৃষ্টান্তমূলক উদাহরণ: স্কুলের গেটের গর্ত',
      open_map: 'ইন্টারেক্টিভ সম্পূর্ণ মানচিত্র খুলুন →'
    },
    priority: {
      high: 'উচ্চ অগ্রাধিকার',
      medium: 'মাঝারি অগ্রাধিকার',
      low: 'কম অগ্রাধিকার'
    },
    report: {
      civic_intake: 'নাগরিক সমস্যা নিবন্ধন',
      step_counter: 'ধাপ {step} / {total}'
    },
    scoreboard: {
      overall_completion: 'সামগ্রিক সমাধান',
      time_all: 'সর্বকালীন',
      time_month: 'বিগত ৩০ দিন',
      time_week: 'এই সপ্তাহ',
      equity_explanation: 'শহরের মধ্যক সময়ের ({median} ঘণ্টা) সাথে ওয়ার্ডের অপেক্ষার সময়ের তুলনা।'
    },
    map: {
      subtitle: 'অ্যালগরিদম প্রভাব দ্বারা অগ্রাধিকার প্রাপ্ত রিয়েল-টাইম যাচাইকৃত প্রতিবেদন',
      filter_all: 'সব',
      all_categories: 'সব বিভাগ',
      all_priorities: 'সব অগ্রাধিকার',
      view_pins: 'পিন',
      view_heatmap: 'হিটম্যাপ',
      showing_count: 'গুরুগ্রামে {count} টি সমস্যা দেখানো হচ্ছে',
      reset_filters: 'ফিল্টার পুনরায় সেট করুন',
      issues_list: 'সমস্যার তালিকা',
      swipe_up: 'তালিকার জন্য উপরে সোয়াইপ করুন',
      collapse: 'মানচিত্র সঙ্কুচিত করুন',
      expand: 'প্রসারিত করুন',
      view_details_timeline: 'বিবরণ এবং টাইমলাইন দেখুন →'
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
