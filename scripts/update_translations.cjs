const fs = require('fs');

const newEnKeys = {
  common: {
    refresh: "Refresh",
    back: "Back",
    cancel: "Cancel",
    prototype_notice: "Prototype with demo data"
  },
  map: {
    title: "Civic Issue Resolution Tracker",
    filter_status: "Status",
    filter_priority: "Priority",
    filter_category: "Category",
    sorted_by_score: "Sorted by priority score",
    no_issues: "No issues found matching filters",
    view_details: "View Details"
  },
  report: {
    btn_next_location: "Next: Location",
    btn_next_details: "Next: Details",
    btn_next_review: "Next: Review & Submit",
    factor_contribution: "Factor Contribution",
    priority_boost_applied: "Priority Boost Applied",
    view_issue_timeline: "View Issue & Timeline"
  },
  issue: {
    loading: "Loading civic issue details...",
    not_found: "Issue Not Found",
    not_found_desc: "This issue may have been removed or does not exist.",
    back_to_map: "Back to City Map & Issues",
    ranking_explanation: "Algorithmic Priority Ranking Explanation:",
    share: "Share",
    btn_fixed: "Yes, It Is Fixed (+5 Points)",
    btn_broken: "No, Still Broken (Reopen +5 Boost)",
    verification_proof: "Photographic Verification Proof",
    no_proof_yet: "Work underway. Officer resolution photo will be uploaded upon completion.",
    audit_timeline: "Audit Timeline & Status Events",
    registered: "Report registered"
  },
  scoreboard: {
    title: "Public Civic Audit & Equity Intelligence",
    subtitle: "Live public transparency dashboard tracking municipal turnaround speed, spatial equity deficits, citizen dispute rates, and community contributions.",
    reported_stat: "Reported",
    reported_stat_sub: "Total verified citizen issues",
    resolved_stat: "Resolved",
    speed_stat: "City Median Speed",
    speed_stat_sub: "Benchmark city resolution turnaround",
    reopen_stat: "Public Reopen Rate",
    reopen_stat_sub: "Citizen disputed fixes audit",
    ward_equity_title: "Ward Equity & Resolution Time View",
    ward_equity_desc: "Comparing average wait times against the city median. Highlights municipal delays and active equity adjustments.",
    learn_equity_boost: "Learn how Equity Boost is calculated",
    avg_wait: "Avg Wait Time",
    total_issues: "Total Issues",
    backlog: "Backlog",
    disputed: "Disputed",
    dept_sla_title: "Department SLA Compliance & Backlog",
    col_dept: "Department",
    col_assigned: "Total Assigned",
    col_resolved: "Resolved",
    col_backlog: "Active Backlog",
    col_sla: "Within SLA (%)",
    col_speed: "Avg Speed",
    col_grade: "Grade",
    leaderboard_title: "Civic Leaderboard (Real Community Karma)",
    real_points: "Real Points",
    ward_cta_title: "Help Your Ward Overcome Its Infrastructure Deficit",
    ward_cta_sub: "Submit a verified photo report in Gurugram or confirm a recent repair to earn community points."
  }
};

const newHiKeys = {
  common: {
    refresh: "ताज़ा करें",
    back: "पीछे जाएं",
    cancel: "रद्द करें",
    prototype_notice: "डेमो डेटा के साथ प्रोटोटाइप"
  },
  map: {
    title: "नागरिक समस्या समाधान ट्रैकर",
    filter_status: "स्थिति",
    filter_priority: "प्राथमिकता",
    filter_category: "श्रेणी",
    sorted_by_score: "प्राथमिकता स्कोर अनुसार क्रमबद्ध",
    no_issues: "फ़िल्टर से मेल खाती कोई समस्या नहीं मिली",
    view_details: "विवरण देखें"
  },
  report: {
    btn_next_location: "आगे: स्थान चुनें",
    btn_next_details: "आगे: विवरण दर्ज करें",
    btn_next_review: "आगे: समीक्षा और सबमिट",
    factor_contribution: "स्कोर घटक योगदान",
    priority_boost_applied: "प्राथमिकता बूस्ट लागू",
    view_issue_timeline: "समस्या और टाइमलाइन देखें"
  },
  issue: {
    loading: "समस्या का विवरण लोड हो रहा है...",
    not_found: "समस्या नहीं मिली",
    not_found_desc: "यह समस्या हटा दी गई है या उपलब्ध नहीं है।",
    back_to_map: "शहर के नक्शे और समस्याओं पर वापस जाएं",
    ranking_explanation: "एल्गोरिथम प्राथमिकता रैंकिंग स्पष्टीकरण:",
    share: "साझा करें",
    btn_fixed: "हाँ, ठीक हो गया (+5 अंक)",
    btn_broken: "नहीं, अभी भी टूटा हुआ है (रीओपन +5 बूस्ट)",
    verification_proof: "मरम्मत सत्यापन फ़ोटो प्रमाण",
    no_proof_yet: "कार्य प्रगति पर है। पूरा होने पर अधिकारी की फ़ोटो अपलोड होगी।",
    audit_timeline: "ऑडिट टाइमलाइन और स्थिति इतिहास",
    registered: "रिपोर्ट पंजीकृत"
  },
  scoreboard: {
    title: "सार्वजनिक नागरिक ऑडिट और समानता डैशबोर्ड",
    subtitle: "नगर निगम गति, वार्ड समानता अंतर, नागरिक विवाद दर और सामुदायिक योगदान की लाइव ट्रैकिंग।",
    reported_stat: "रिपोर्ट की गईं",
    reported_stat_sub: "कुल सत्यापित नागरिक समस्याएं",
    resolved_stat: "हल की गईं",
    speed_stat: "शहर औसत गति",
    speed_stat_sub: "औसत समाधान समय बेंचमार्क",
    reopen_stat: "पुनः खोलने की दर",
    reopen_stat_sub: "नागरिक विवाद ऑडिट",
    ward_equity_title: "वार्ड समानता और समाधान समय विश्लेषण",
    ward_equity_desc: "शहर के औसत समय के साथ वार्डों की प्रतीक्षा अवधि की तुलना।",
    learn_equity_boost: "जानें इक्विटी बूस्ट की गणना कैसे होती है",
    avg_wait: "औसत प्रतीक्षा समय",
    total_issues: "कुल समस्याएं",
    backlog: "लंबित समस्याएं",
    disputed: "विवादित",
    dept_sla_title: "विभाग SLA अनुपालन और कार्यभार",
    col_dept: "विभाग",
    col_assigned: "कुल सौंपी गईं",
    col_resolved: "समाधानित",
    col_backlog: "सक्रिय लंबित",
    col_sla: "समय पर पूर्ण (%)",
    col_speed: "औसत गति",
    col_grade: "ग्रेड",
    leaderboard_title: "नागरिक लीडरबोर्ड (सच्चे सामुदायिक अंक)",
    real_points: "वास्तविक अंक",
    ward_cta_title: "अपने वार्ड के ढांचागत अभाव को दूर करने में सहयोग करें",
    ward_cta_sub: "सत्यापित फ़ोटो रिपोर्ट दर्ज करें या मरम्मत की पुष्टि कर अंक अर्जित करें।"
  }
};

function deepMerge(target, source) {
  for (const key of Object.keys(source)) {
    if (source[key] instanceof Object && !Array.isArray(source[key])) {
      if (!target[key]) target[key] = {};
      deepMerge(target[key], source[key]);
    } else {
      if (!target[key]) target[key] = source[key];
    }
  }
  return target;
}

// 1. Update en.json
const enFile = 'locales/en.json';
const en = JSON.parse(fs.readFileSync(enFile, 'utf8'));
deepMerge(en, newEnKeys);
fs.writeFileSync(enFile, JSON.stringify(en, null, 2), 'utf8');

// 2. Update hi.json
const hiFile = 'locales/hi.json';
const hi = JSON.parse(fs.readFileSync(hiFile, 'utf8'));
deepMerge(hi, newHiKeys);
fs.writeFileSync(hiFile, JSON.stringify(hi, null, 2), 'utf8');

// 3. For other locales, merge en keys as fallback
['locales/pa.json', 'locales/mr.json', 'locales/ta.json', 'locales/bn.json'].forEach(f => {
  if (fs.existsSync(f)) {
    const loc = JSON.parse(fs.readFileSync(f, 'utf8'));
    deepMerge(loc, newEnKeys);
    fs.writeFileSync(f, JSON.stringify(loc, null, 2), 'utf8');
  }
});

console.log('Successfully added translation keys to all locale dictionaries.');
