/**
 * @fileoverview Localization strings for Guru across Hinglish, Hindi, English, and Tamil.
 *
 * Provides all user-facing copy across tutoring modes, hint ladders, twin problems,
 * CBSE step-marks, Teach Guru role-reversal, Explain-Your-Step copy-proof checks,
 * Parent Voice Notes, hesitation check-ins, daily revision, and textbook import.
 */

import type { TutorLanguage } from '../types/guru';

export interface TutorLocaleStrings {
  languageLabel: string;
  classLabel: string;
  ttsLocale: string;
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  flowSteps: {
    step1Title: string;
    step1Desc: string;
    step2Title: string;
    step2Desc: string;
    step3Title: string;
    step3Desc: string;
    step3Quote: string;
    step4Title: string;
    step4Desc: string;
  };
  modes: {
    notebook: string;
    live: string;
    stepPhoto: string;
    teach: string;
    testPaper: string;
  };
  actions: {
    checkStep: string;
    checkingStep: string;
    startLive: string;
    connectingLive: string;
    stopLive: string;
    finishReport: string;
    buildingReport: string;
    resetWork: string;
    loadDemo: string;
    copyProofLabel: string;
    copyProofDesc: string;
    importTextbook: string;
    importingTextbook: string;
    pickTextbookProblem: string;
    verifyTwin: string;
  };
  timeline: {
    title: string;
    subtitle: string;
    emptyTitle: string;
    emptyBody: string;
    doubtPlaceholder: string;
    askButton: string;
    askingButton: string;
    needMoreHelp: string;
    hintLevelLabel: string;
    tryTwinProblem: string;
    loadingTwin: string;
    explainPlaceholder: string;
    explainSubmit: string;
    explaining: string;
    explainedBadge: string;
    needsClarityBadge: string;
    hesitationMessage: string;
    twinFixedBadge: string;
    mistakeHighlightTag: string;
  };
  teachMode: {
    heading: string;
    subheading: string;
    generateButton: string;
    generatingButton: string;
    instructionBanner: string;
    fixPlaceholder: string;
    submitFix: string;
    checkingFix: string;
    caughtBadge: string;
    attemptsLabel: string;
    stepButtonPrompt: string;
  };
  reports: {
    cbseEstimatePrefix: string;
    estimateDisclaimer: string;
    independenceLabel: string;
    hintsByLevelLabel: string;
    parentVoiceNote: string;
    generatingVoice: string;
    downloadAudio: string;
    shareAudio: string;
    voiceFallbackNotice: string;
    copyProofSummaryLabel: string;
    teachSummaryLabel: string;
  };
  dailyRevision: {
    title: string;
    subtitle: string;
    doneButton: string;
    completedBadge: string;
    refreshButton: string;
    loadingText: string;
    openQuestion: string;
  };
  testPaper: {
    heading: string;
    subheading: string;
    uploadPrompt: string;
    uploadSubprompt: string;
    addPages: string;
    clearAll: string;
    checkButton: string;
    checkingButton: string;
    pageLabel: string;
    scoreEstimateLabel: string;
    scoreDisclaimer: string;
    groupedMistakesTitle: string;
    noMistakesNote: string;
    questionsTitle: string;
    statusCorrect: string;
    statusWrong: string;
    statusPartial: string;
    l1HintLabel: string;
    explainButton: string;
    explainingButton: string;
    retryButton: string;
    twinDrillsTitle: string;
    practiceTwinButton: string;
    highlightMissingNote: string;
  };
  trend: {
    title: string;
    subtitle: string;
    accuracyLegend: string;
    independenceLegend: string;
    mistakesFixedLabel: string;
    emptyState: string;
    lastSessionsPrefix: string;
  };
  classroom: {
    title: string;
    subtitle: string;
    studentTab: string;
    teacherTab: string;
    signInPrompt: string;
    joinPlaceholder: string;
    joinButton: string;
    joiningButton: string;
    joinedClassesLabel: string;
    syncNote: string;
    assignedDrillLabel: string;
    practiceAssignedButton: string;
    createTitlePlaceholder: string;
    createButton: string;
    creatingButton: string;
    classCodeLabel: string;
    copyCodeButton: string;
    copiedLabel: string;
    studentsRosterLabel: string;
    weakTopicsLabel: string;
    assignDrillTitle: string;
    assignTopicPlaceholder: string;
    assignPromptPlaceholder: string;
    assignButton: string;
    assigningButton: string;
    noStudentsYet: string;
  };
}

export const LANGUAGE_OPTIONS: {
  id: TutorLanguage;
  label: string;
  nativeLabel: string;
  ttsLocale: string;
  hintPreview: string;
}[] = [
  {
    id: 'Hinglish',
    label: 'Hinglish',
    nativeLabel: 'Hinglish',
    ttsLocale: 'en-IN',
    hintPreview: '“Step 3 dekho, carry karna bhool gaye?”',
  },
  {
    id: 'Hindi',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    ttsLocale: 'hi-IN',
    hintPreview: '“स्टेप 3 देखो, क्या हासिल (carry) जोड़ना भूल गए?”',
  },
  {
    id: 'English',
    label: 'English',
    nativeLabel: 'English',
    ttsLocale: 'en-IN',
    hintPreview: '“Look at Step 3 — did you forget the carry-over?”',
  },
  {
    id: 'Tamil',
    label: 'Tamil',
    nativeLabel: 'தமிழ்',
    ttsLocale: 'ta-IN',
    hintPreview: '“Step 3 பாருங்கள் — carry-ஐ சேர்க்க மறந்துவிட்டீர்களா?”',
  },
];

export const TUTOR_STRINGS: Record<TutorLanguage, TutorLocaleStrings> = {
  Hinglish: {
    languageLabel: 'Tutor Language',
    classLabel: 'Class',
    ttsLocale: 'en-IN',
    heroEyebrow: 'Class 5–10 Maths · Live Voice + Vision · Hinglish Mode',
    heroTitle: 'An AI tutor that watches you solve, not solves for you.',
    heroSubtitle:
      'Notebook par likho, camera dikhao, ya Teach Guru khel kar galti pakdo. Guru red box se exact galti point karta hai, L1–L3 hints deta hai, aur CBSE step-marks + Parent Voice Note banata hai.',
    flowSteps: {
      step1Title: 'Point & Spot Mistakes',
      step1Desc: 'Camera notebook par rakho ya ruled pad par likho — Guru galti waali line red ring se point karta hai.',
      step2Title: 'L1–L3 Hint Ladder',
      step2Desc: 'Nudge se lekar analogous example tak 3-level hints aur Copy-proof explain check.',
      step3Title: 'Twin & Teach Guru',
      step3Desc: 'Har galti par Twin problem practice ya Guru ki galti pakad kar seekho:',
      step3Quote: '“Step 3 dekho, carry karna bhool gaye?”',
      step4Title: 'Marks & Parent Audio',
      step4Desc: 'CBSE step-marks estimate, independence score, aur Hindi parent voice note.',
    },
    modes: {
      notebook: 'Ruled Notebook',
      live: 'Live Camera',
      stepPhoto: 'Photo-per-Step',
      teach: 'Teach Guru',
      testPaper: 'Check Test Paper',
    },
    actions: {
      checkStep: 'Check Current Step',
      checkingStep: 'Step padh rahe hain...',
      startLive: 'Start Live Voice Watch',
      connectingLive: 'Live Voice connect ho raha hai...',
      stopLive: 'Stop Live Voice',
      finishReport: 'Finish & Weak-Spot Report',
      buildingReport: 'Report ban rahi hai...',
      resetWork: 'Reset Work',
      loadDemo: 'Load Guided Mistake Demo',
      copyProofLabel: 'Copy-proof mode',
      copyProofDesc: 'Answer jump par explanation maange',
      importTextbook: 'Import from Textbook Photo',
      importingTextbook: 'Textbook sawaal padh rahe hain...',
      pickTextbookProblem: 'Extracted Textbook Questions — click to load:',
      verifyTwin: 'Check Twin Fix',
    },
    timeline: {
      title: 'Step-by-Step Hint Log',
      subtitle: 'Guru galti pakadta hai, final answer nahi batata',
      emptyTitle: 'Solve karna shuru karo — Guru dekh raha hai',
      emptyBody:
        'Ruled notebook par likho, photo upload karo, Live Voice chalao, ya Teach Guru mein Guru ki galti pakdo.',
      doubtPlaceholder: 'Guru se koi doubt poocho (bina answer spoiler ke)...',
      askButton: 'Poocho',
      askingButton: 'Soch rahe...',
      needMoreHelp: 'Need more help?',
      hintLevelLabel: 'Hint',
      tryTwinProblem: 'Try a twin problem',
      loadingTwin: 'Twin ban raha hai...',
      explainPlaceholder: 'Batao yeh step kaise aaya? (e.g., -7 right side jaake +7 hua)',
      explainSubmit: 'Explain Step',
      explaining: 'Check ho raha...',
      explainedBadge: 'EXPLAINED',
      needsClarityBadge: 'NEEDS CLARITY',
      hesitationMessage: 'Koi dikkat? Kahan atke ho? Chhota hint chahiye kya?',
      twinFixedBadge: 'Twin Mistake Fixed',
      mistakeHighlightTag: 'Yahan dekho',
    },
    teachMode: {
      heading: 'Teach Guru (Role Reversal)',
      subheading: 'Guru ne neeche solve karte waqt EK jaan-boojh kar galti ki hai. Galat step par tap karo aur fix batao!',
      generateButton: 'New Guru Attempt',
      generatingButton: 'Guru solve kar raha hai...',
      instructionBanner: 'Step par click karo jahan Guru galat gaya:',
      fixPlaceholder: 'Guru ko samjhao is step mein kya galti hui aur sahi kya hoga...',
      submitFix: 'Correct Guru',
      checkingFix: 'Guru sun raha hai...',
      caughtBadge: 'Mistake Caught!',
      attemptsLabel: 'Attempts',
      stepButtonPrompt: 'Tap if wrong',
    },
    reports: {
      cbseEstimatePrefix: 'Board exam estimate',
      estimateDisclaimer: 'CBSE-style step marking estimate (not an official board score)',
      independenceLabel: 'Independence Score',
      hintsByLevelLabel: 'Hints used',
      parentVoiceNote: 'Parent voice note',
      generatingVoice: 'Audio ban raha hai...',
      downloadAudio: 'Download WAV',
      shareAudio: 'Share',
      voiceFallbackNotice: 'Browser voice playback active hai.',
      copyProofSummaryLabel: 'Copy-proof checks',
      teachSummaryLabel: 'Teach Guru',
    },
    dailyRevision: {
      title: "Today's 3 Revision",
      subtitle: 'Tumhari pichhli galtiyon par aadharit 3 quick sawaal',
      doneButton: 'Mark Done for Today',
      completedBadge: 'Done for Today',
      refreshButton: 'Refresh 3',
      loadingText: 'Aaj ke 3 sawaal tayyar ho rahe hain...',
      openQuestion: 'Solve Now →',
    },
    testPaper: {
      heading: 'Check Test Paper (Whole Answer Sheet)',
      subheading: '1–4 solved notebook pages ya ek PDF upload karo — Guru har question check karega, red ring se pehli galat line dikhayega, aur L1 hint dega.',
      uploadPrompt: '1–4 answer sheet photos ya ek PDF upload karo',
      uploadSubprompt: 'JPG, PNG, WebP (up to 4 pages) ya PDF (up to 6 MB)',
      addPages: 'Pages / PDF Add Karo',
      clearAll: 'Clear Paper',
      checkButton: 'Check Full Test Paper',
      checkingButton: 'Poora paper check ho raha hai...',
      pageLabel: 'Page',
      scoreEstimateLabel: 'Estimated Paper Score',
      scoreDisclaimer: 'CBSE-style step-marking estimate (not an official score)',
      groupedMistakesTitle: 'Mistake Types Grouped',
      noMistakesNote: 'Sabhi checked questions bilkul clean hain!',
      questionsTitle: 'Question-by-Question Check',
      statusCorrect: 'Correct',
      statusWrong: 'Needs Fix',
      statusPartial: 'Partially Correct',
      l1HintLabel: 'L1 Hint',
      explainButton: 'Explain',
      explainingButton: 'Thinking...',
      retryButton: 'Retry this question',
      twinDrillsTitle: '3 Targeted Twin Drills',
      practiceTwinButton: 'Practice Twin →',
      highlightMissingNote: 'Is page par red ring dekhne ke liye galat question par tap karo.',
    },
    trend: {
      title: 'Mistake Trend Over Time',
      subtitle: 'Last 10 sessions mein tumhara Step Accuracy aur Independence Score kaise badha',
      accuracyLegend: 'Step Accuracy (%)',
      independenceLegend: 'Independence Score (%)',
      mistakesFixedLabel: 'Mistakes fixed this week',
      emptyState: 'Kam se kam 1 report save karo taaki trend chart dikhe.',
      lastSessionsPrefix: 'Last',
    },
    classroom: {
      title: 'Classroom Code (Teacher & Student)',
      subtitle: 'Class code join karo ya banao — sirf report summaries share hoti hain, raw notebook photos kabhi nahi.',
      studentTab: 'Student Join',
      teacherTab: 'Teacher View',
      signInPrompt: 'Classroom Code join ya create karne ke liye Google se Sign In karo.',
      joinPlaceholder: '6-letter Class Code (e.g. GURU8A)',
      joinButton: 'Join Class',
      joiningButton: 'Joining...',
      joinedClassesLabel: 'Joined Classes',
      syncNote: 'Sirf topic accuracy, independence aur recurring mistakes share hote hain — koi photo nahi.',
      assignedDrillLabel: 'Teacher Assigned Drill',
      practiceAssignedButton: 'Solve Assigned Drill →',
      createTitlePlaceholder: 'Class name (e.g. Class 7B Maths)',
      createButton: 'Create Class Code',
      creatingButton: 'Creating...',
      classCodeLabel: 'Class Code',
      copyCodeButton: 'Copy Code',
      copiedLabel: 'Copied',
      studentsRosterLabel: 'Student Summaries',
      weakTopicsLabel: 'Class Topic Weak Spots',
      assignDrillTitle: 'Assign Follow-Up Drill to Everyone',
      assignTopicPlaceholder: 'Topic (e.g. Linear Equations)',
      assignPromptPlaceholder: 'Problem statement for the whole class...',
      assignButton: 'Assign to Class',
      assigningButton: 'Assigning...',
      noStudentsYet: 'Abhi tak kisi student ne join nahi kiya. Class code share karo.',
    },
  },
  Hindi: {
    languageLabel: 'शिक्षण भाषा',
    classLabel: 'कक्षा',
    ttsLocale: 'hi-IN',
    heroEyebrow: 'कक्षा 5–10 गणित · लाइव वॉइस + विज़न · हिन्दी माध्यम',
    heroTitle: 'एक AI शिक्षक जो आपके हल करने का तरीका देखता है, खुद उत्तर नहीं लिखता।',
    heroSubtitle:
      'नोटबुक पर लिखें, कैमरा कॉपी पर रखें, या Teach Guru में गुरु की गलती पकड़ें। गुरु लाल घेरे से गलत पंक्ति दिखाता है, L1–L3 संकेत देता है, और CBSE स्टेप-मार्क्स व पैरेंट वॉइस नोट बनाता है।',
    flowSteps: {
      step1Title: 'कैमरा और लाल संकेत',
      step1Desc: 'कॉपी पर कैमरा रखें या डिजिटल पैड पर लिखें — गुरु गलत पंक्ति को लाल बॉक्स से दिखाता है।',
      step2Title: 'L1–L3 संकेत सीढ़ी',
      step2Desc: 'हल्के संकेत से मिलते-जुलते उदाहरण तक 3-स्तरीय मदद और कॉपी-प्रूफ़ जाँच।',
      step3Title: 'ट्विन व Teach Guru',
      step3Desc: 'हर गलती पर ट्विन प्रश्न हल करें या गुरु की जानबूझकर की गई गलती सुधारें:',
      step3Quote: '“स्टेप 3 देखो, क्या हासिल (carry) जोड़ना भूल गए?”',
      step4Title: 'स्टेप-मार्क्स व वॉइस नोट',
      step4Desc: 'CBSE अंक अनुमान, स्वतंत्रता स्कोर और माता-पिता के लिए हिन्दी ऑडियो सारांश।',
    },
    modes: {
      notebook: 'नोटबुक पैड',
      live: 'लाइव कैमरा',
      stepPhoto: 'फोटो-बाय-स्टेप',
      teach: 'गुरु को पढ़ाएँ',
      testPaper: 'टेस्ट पेपर जाँचें',
    },
    actions: {
      checkStep: 'वर्तमान चरण जाँचें',
      checkingStep: 'चरण पढ़ा जा रहा है...',
      startLive: 'लाइव वॉइस शुरू करें',
      connectingLive: 'लाइव वॉइस जुड़ रहा है...',
      stopLive: 'लाइव वॉइस रोकें',
      finishReport: 'सत्र समाप्त व रिपोर्ट बनाएँ',
      buildingReport: 'रिपोर्ट बन रही है...',
      resetWork: 'साफ़ करें',
      loadDemo: 'गलती उदाहरण लोड करें',
      copyProofLabel: 'कॉपी-प्रूफ़ मोड',
      copyProofDesc: 'सीधे उत्तर पर कारण पूछे',
      importTextbook: 'किताब के पेज से प्रश्न लें',
      importingTextbook: 'किताब के प्रश्न पढ़े जा रहे हैं...',
      pickTextbookProblem: 'किताब से निकले प्रश्न — लोड करने के लिए चुनें:',
      verifyTwin: 'ट्विन उत्तर जाँचें',
    },
    timeline: {
      title: 'चरण-दर-चरण संकेत लॉग',
      subtitle: 'गुरु गलती पकड़ता है, सीधा उत्तर नहीं बताता',
      emptyTitle: 'हल करना शुरू करें — गुरु देख रहा है',
      emptyBody:
        'नोटबुक पर चरण लिखें, फोटो अपलोड करें, लाइव वॉइस चलाएँ, या गुरु को पढ़ाएँ मोड आज़माएँ।',
      doubtPlaceholder: 'गुरु से अपना संदेह पूछें (बिना उत्तर बताए)...',
      askButton: 'पूछें',
      askingButton: 'सोच रहा है...',
      needMoreHelp: 'और मदद चाहिए?',
      hintLevelLabel: 'संकेत',
      tryTwinProblem: 'ट्विन प्रश्न हल करें',
      loadingTwin: 'ट्विन प्रश्न बन रहा है...',
      explainPlaceholder: 'बताएँ यह उत्तर कैसे आया? (जैसे: -7 दूसरी तरफ जाकर +7 हुआ)',
      explainSubmit: 'स्पष्ट करें',
      explaining: 'जाँच जारी...',
      explainedBadge: 'स्पष्ट किया गया',
      needsClarityBadge: 'स्पष्टीकरण अधूरा',
      hesitationMessage: 'कोई दिक्कत? कहाँ अटके हैं? क्या थोड़ा संकेत चाहिए?',
      twinFixedBadge: 'ट्विन गलती सुधरी',
      mistakeHighlightTag: 'यहाँ देखें',
    },
    teachMode: {
      heading: 'गुरु को पढ़ाएँ (भूमिका बदलें)',
      subheading: 'गुरु ने इस हल में जानबूझकर एक गलती की है। गलत चरण पर टैप करें और सुधार समझाएँ!',
      generateButton: 'नया हल दिखाएँ',
      generatingButton: 'गुरु हल कर रहा है...',
      instructionBanner: 'जिस चरण में गुरु की गलती है, उसे चुनें:',
      fixPlaceholder: 'बताएँ इस चरण में क्या गलती है और सही नियम क्या है...',
      submitFix: 'गुरु को सुधारें',
      checkingFix: 'गुरु सुन रहा है...',
      caughtBadge: 'गलती पकड़ी गई!',
      attemptsLabel: 'प्रयास',
      stepButtonPrompt: 'गलत हो तो चुनें',
    },
    reports: {
      cbseEstimatePrefix: 'बोर्ड परीक्षा अनुमान',
      estimateDisclaimer: 'यह केवल अभ्यास हेतु CBSE स्टेप-मार्किंग अनुमान है',
      independenceLabel: 'स्वतंत्रता स्कोर',
      hintsByLevelLabel: 'उपयोग किए गए संकेत',
      parentVoiceNote: 'पैरेंट वॉइस नोट',
      generatingVoice: 'ऑडियो बन रहा है...',
      downloadAudio: 'WAV डाउनलोड',
      shareAudio: 'शेयर करें',
      voiceFallbackNotice: 'ब्राउज़र आवाज़ से चलाया जा रहा है।',
      copyProofSummaryLabel: 'कॉपी-प्रूफ़ जाँच',
      teachSummaryLabel: 'गुरु को पढ़ाएँ',
    },
    dailyRevision: {
      title: 'आज के 3 अभ्यास प्रश्न',
      subtitle: 'आपकी पिछली कमजोरियों पर आधारित 3 छोटे प्रश्न',
      doneButton: 'आज का अभ्यास पूरा हुआ',
      completedBadge: 'आज का लक्ष्य पूरा',
      refreshButton: 'नए 3 प्रश्न',
      loadingText: 'आज के 3 प्रश्न तैयार हो रहे हैं...',
      openQuestion: 'अभी हल करें →',
    },
    testPaper: {
      heading: 'टेस्ट पेपर जाँच (पूरा उत्तर-पत्र)',
      subheading: 'हल किए हुए पेपर के 1–4 पेज या PDF अपलोड करें — गुरु हर प्रश्न जाँचेगा, पहली गलत पंक्ति पर लाल घेरा लगाएगा और L1 संकेत देगा।',
      uploadPrompt: '1–4 उत्तर-पत्र फ़ोटो या एक PDF अपलोड करें',
      uploadSubprompt: 'JPG, PNG, WebP (अधिकतम 4 पेज) या PDF (6 MB तक)',
      addPages: 'पेज / PDF जोड़ें',
      clearAll: 'साफ़ करें',
      checkButton: 'पूरा टेस्ट पेपर जाँचें',
      checkingButton: 'पूरा पेपर जाँचा जा रहा है...',
      pageLabel: 'पेज',
      scoreEstimateLabel: 'अनुमानित पेपर स्कोर',
      scoreDisclaimer: 'CBSE शैली में अनुमानित अंक (आधिकारिक अंक नहीं)',
      groupedMistakesTitle: 'गलतियों के प्रमुख प्रकार',
      noMistakesNote: 'सभी जाँचे गए प्रश्न बिल्कुल सही हैं!',
      questionsTitle: 'प्रश्न-वार जाँच',
      statusCorrect: 'सही',
      statusWrong: 'सुधार आवश्यक',
      statusPartial: 'आंशिक सही',
      l1HintLabel: 'L1 संकेत',
      explainButton: 'समझाएँ',
      explainingButton: 'सोच रहा है...',
      retryButton: 'इस प्रश्न को फिर हल करें',
      twinDrillsTitle: '3 लक्षित ट्विन अभ्यास प्रश्न',
      practiceTwinButton: 'ट्विन अभ्यास करें →',
      highlightMissingNote: 'गलत पंक्ति पर लाल घेरा देखने के लिए किसी गलत प्रश्न को चुनें।',
    },
    trend: {
      title: 'समय के साथ सुधार ग्राफ़',
      subtitle: 'पिछले 10 सत्रों में स्टेप सटीकता और स्वतंत्रता स्कोर का रुझान',
      accuracyLegend: 'स्टेप सटीकता (%)',
      independenceLegend: 'स्वतंत्रता स्कोर (%)',
      mistakesFixedLabel: 'इस सप्ताह सुधारी गई गलतियाँ',
      emptyState: 'प्रगति चार्ट देखने के लिए कम से कम 1 रिपोर्ट सहेजें।',
      lastSessionsPrefix: 'पिछले',
    },
    classroom: {
      title: 'क्लासरूम कोड (शिक्षक व छात्र)',
      subtitle: 'क्लास कोड से जुड़ें या नया कोड बनाएँ — केवल सारांश रिपोर्ट साझा होती है, कॉपी की फ़ोटो नहीं।',
      studentTab: 'छात्र जुड़ें',
      teacherTab: 'शिक्षक दृश्य',
      signInPrompt: 'क्लासरूम कोड उपयोग करने के लिए Google से साइन इन करें।',
      joinPlaceholder: '6-अक्षर क्लास कोड (जैसे GURU8A)',
      joinButton: 'क्लास जुड़ें',
      joiningButton: 'जुड़ रहा है...',
      joinedClassesLabel: 'जुड़ी हुई कक्षाएँ',
      syncNote: 'केवल विषय सटीकता और कमजोरियाँ साझा होती हैं — कोई फ़ोटो नहीं।',
      assignedDrillLabel: 'शिक्षक द्वारा दिया अभ्यास',
      practiceAssignedButton: 'यह अभ्यास हल करें →',
      createTitlePlaceholder: 'कक्षा का नाम (जैसे Class 5A Maths)',
      createButton: 'क्लास कोड बनाएँ',
      creatingButton: 'बन रहा है...',
      classCodeLabel: 'क्लास कोड',
      copyCodeButton: 'कोड कॉपी करें',
      copiedLabel: 'कॉपी हुआ',
      studentsRosterLabel: 'छात्र सारांश',
      weakTopicsLabel: 'कक्षा के कमजोर विषय',
      assignDrillTitle: 'पूरी कक्षा को अभ्यास प्रश्न दें',
      assignTopicPlaceholder: 'विषय (जैसे Fractions)',
      assignPromptPlaceholder: 'पूरी कक्षा के लिए गणित प्रश्न लिखें...',
      assignButton: 'पूरी कक्षा को भेजें',
      assigningButton: 'भेजा जा रहा है...',
      noStudentsYet: 'अभी कोई छात्र नहीं जुड़ा है। ऊपर दिया कोड साझा करें।',
    },
  },
  English: {
    languageLabel: 'Tutor Language',
    classLabel: 'Class',
    ttsLocale: 'en-IN',
    heroEyebrow: 'Class 5–10 Maths · Live Voice + Vision · English Mode',
    heroTitle: 'An AI tutor that watches you solve, not solves for you.',
    heroSubtitle:
      'Write on the ruled notebook, point your camera at paper, or spot Guru’s mistake in Teach Guru mode. Guru points a red ring at the exact wrong line, gives 3-level hints, and builds CBSE step-marks + Parent Voice Notes.',
    flowSteps: {
      step1Title: 'Point & Highlight',
      step1Desc: 'Point your camera or write on the pad — Guru outlines the exact incorrect line in red.',
      step2Title: 'L1–L3 Hint Ladder',
      step2Desc: 'Progressive nudges to analogous examples, plus Copy-proof explanation checks.',
      step3Title: 'Twin & Teach Guru',
      step3Desc: 'Fix misconceptions with Twin Problems or catch Guru’s deliberate mistake:',
      step3Quote: '“Look at Step 3 — did you forget the carry-over?”',
      step4Title: 'Step-Marks & Voice Note',
      step4Desc: 'CBSE step-marking estimate, independence score, and shareable Hindi parent audio.',
    },
    modes: {
      notebook: 'Ruled Notebook',
      live: 'Live Camera',
      stepPhoto: 'Photo-per-Step',
      teach: 'Teach Guru',
      testPaper: 'Check Test Paper',
    },
    actions: {
      checkStep: 'Check Current Step',
      checkingStep: 'Reading Your Step...',
      startLive: 'Start Live Voice Watch',
      connectingLive: 'Connecting Live Voice...',
      stopLive: 'Stop Live Voice',
      finishReport: 'Finish & Weak-Spot Report',
      buildingReport: 'Building Report...',
      resetWork: 'Reset Work',
      loadDemo: 'Load Guided Mistake Demo',
      copyProofLabel: 'Copy-proof mode',
      copyProofDesc: 'Verify skipped answers',
      importTextbook: 'Import from Textbook Photo',
      importingTextbook: 'Scanning textbook page...',
      pickTextbookProblem: 'Extracted Textbook Problems — pick one:',
      verifyTwin: 'Verify Twin Fix',
    },
    timeline: {
      title: 'Step-by-Step Hint Log',
      subtitle: 'Guru catches mistakes without spoiling the answer',
      emptyTitle: 'Ready to watch you solve',
      emptyBody:
        'Write on the ruled notebook, upload a photo, start Live Voice + Camera, or switch to Teach Guru.',
      doubtPlaceholder: 'Ask Guru a quick doubt (no answer spoilers)...',
      askButton: 'Ask',
      askingButton: 'Thinking...',
      needMoreHelp: 'Need more help?',
      hintLevelLabel: 'Hint',
      tryTwinProblem: 'Try a twin problem',
      loadingTwin: 'Creating twin...',
      explainPlaceholder: 'Explain how you got this step (e.g., transposed -7 as +7)...',
      explainSubmit: 'Verify Explanation',
      explaining: 'Checking...',
      explainedBadge: 'EXPLAINED',
      needsClarityBadge: 'NEEDS CLARITY',
      hesitationMessage: 'Stuck somewhere? Would you like a gentle nudge on this step?',
      twinFixedBadge: 'Twin Mistake Fixed',
      mistakeHighlightTag: 'Check here',
    },
    teachMode: {
      heading: 'Teach Guru (Role Reversal)',
      subheading: 'Guru solved this problem with ONE deliberate mistake. Tap the flawed step and explain the fix!',
      generateButton: 'New Guru Attempt',
      generatingButton: 'Guru is solving...',
      instructionBanner: 'Tap the step where Guru slipped up:',
      fixPlaceholder: 'Explain what Guru did wrong in that step and how to fix it...',
      submitFix: 'Correct Guru',
      checkingFix: 'Checking your fix...',
      caughtBadge: 'Mistake Caught!',
      attemptsLabel: 'Attempts',
      stepButtonPrompt: 'Tap if wrong',
    },
    reports: {
      cbseEstimatePrefix: 'Board exam estimate',
      estimateDisclaimer: 'CBSE-style step-marking estimate for practice guidance only',
      independenceLabel: 'Independence Score',
      hintsByLevelLabel: 'Hints used',
      parentVoiceNote: 'Parent voice note',
      generatingVoice: 'Creating voice note...',
      downloadAudio: 'Download WAV',
      shareAudio: 'Share',
      voiceFallbackNotice: 'Playing via browser speech synthesis.',
      copyProofSummaryLabel: 'Copy-proof checks',
      teachSummaryLabel: 'Teach Guru',
    },
    dailyRevision: {
      title: "Today's 3 Revision",
      subtitle: 'Three short drills tailored from your recurring weak spots',
      doneButton: 'Mark Done for Today',
      completedBadge: 'Done for Today',
      refreshButton: 'Refresh 3',
      loadingText: 'Preparing today’s 3 drills...',
      openQuestion: 'Solve Now →',
    },
    testPaper: {
      heading: 'Check Test Paper (Whole Answer Sheet)',
      subheading: 'Upload 1–4 solved answer sheet photos or a PDF. Guru grades each question CBSE-style, rings the first wrong line in red, and gives L1 hints only.',
      uploadPrompt: 'Upload 1–4 answer sheet photos or 1 PDF',
      uploadSubprompt: 'JPG, PNG, WebP (up to 4 pages) or PDF (up to 6 MB)',
      addPages: 'Add Pages / PDF',
      clearAll: 'Clear Paper',
      checkButton: 'Check Full Test Paper',
      checkingButton: 'Checking full test paper...',
      pageLabel: 'Page',
      scoreEstimateLabel: 'Estimated Paper Score',
      scoreDisclaimer: 'CBSE-style step-marking estimate (practice guidance only)',
      groupedMistakesTitle: 'Mistake Types Grouped',
      noMistakesNote: 'Every detected question looks mathematically sound!',
      questionsTitle: 'Question-by-Question Check',
      statusCorrect: 'Correct',
      statusWrong: 'Wrong',
      statusPartial: 'Partially Correct',
      l1HintLabel: 'L1 Hint',
      explainButton: 'Explain',
      explainingButton: 'Thinking...',
      retryButton: 'Retry this question',
      twinDrillsTitle: 'Three Targeted Twin Problems',
      practiceTwinButton: 'Practice Twin →',
      highlightMissingNote: 'Select any marked question below to highlight its first wrong line.',
    },
    trend: {
      title: 'Mistake Trend Over Time',
      subtitle: 'Step accuracy and independence score across your recent sessions',
      accuracyLegend: 'Step Accuracy (%)',
      independenceLegend: 'Independence Score (%)',
      mistakesFixedLabel: 'Mistakes fixed this week',
      emptyState: 'Complete at least 1 report to plot your progress trend.',
      lastSessionsPrefix: 'Last',
    },
    classroom: {
      title: 'Classroom Code (Lightweight Teacher View)',
      subtitle: 'Create or join a class code. Students share only diagnostic summaries — never raw notebook photos.',
      studentTab: 'Student Join',
      teacherTab: 'Teacher View',
      signInPrompt: 'Sign in with Google to join a class code or create a teacher classroom.',
      joinPlaceholder: 'Enter Class Code (e.g. GURU8A)',
      joinButton: 'Join Class',
      joiningButton: 'Joining...',
      joinedClassesLabel: 'Joined Classes',
      syncNote: 'Only topic accuracy, independence scores, and weak-spot names are shared — no photos.',
      assignedDrillLabel: 'Assigned Class Drill',
      practiceAssignedButton: 'Solve Assigned Drill →',
      createTitlePlaceholder: 'Class title (e.g. Class 5A Maths)',
      createButton: 'Create Class Code',
      creatingButton: 'Creating...',
      classCodeLabel: 'Class Code',
      copyCodeButton: 'Copy Code',
      copiedLabel: 'Copied',
      studentsRosterLabel: 'Student Summaries',
      weakTopicsLabel: 'Class-Wide Topic Weak Spots',
      assignDrillTitle: 'Assign Follow-Up Drill to Everyone',
      assignTopicPlaceholder: 'Topic (e.g. Fractions & Decimals)',
      assignPromptPlaceholder: 'Write a follow-up maths problem for all students in this class...',
      assignButton: 'Assign to Class',
      assigningButton: 'Assigning...',
      noStudentsYet: 'No student summaries synced yet. Share the class code with your students.',
    },
  },
  Tamil: {
    languageLabel: 'பயிற்று மொழி',
    classLabel: 'வகுப்பு',
    ttsLocale: 'ta-IN',
    heroEyebrow: 'வகுப்பு 5–10 கணிதம் · நேரடி குரல் + பார்வை · தமிழ்',
    heroTitle: 'நீங்கள் தீர்க்கும் விதத்தை கவனிக்கும் AI ஆசிரியர் — நேரடியாக விடை தராது.',
    heroSubtitle:
      'நோட்புக்கில் எழுதுங்கள், கேமராவை காட்டுங்கள், அல்லது Teach Guru-வில் குருவின் தவறை கண்டறியுங்கள். தவறான வரியை சிவப்பு வளையத்தில் சுட்டிக்காட்டி, L1–L3 குறிப்புகள் மற்றும் CBSE மதிப்பெண் மதிப்பீட்டைத் தரும்.',
    flowSteps: {
      step1Title: 'கேமரா & சிவப்பு அடையாளம்',
      step1Desc: 'நோட்புக் முன் கேமரா வையுங்கள் அல்லது எழுதுங்கள் — தவறான வரியை குரு சிவப்பில் சுட்டிக்காட்டும்.',
      step2Title: 'L1–L3 குறிப்பு படிநிலை',
      step2Desc: 'சிறிய குறிப்பிலிருந்து ஒத்த எடுத்துக்காட்டு வரை 3-நிலை வழிகாட்டல்.',
      step3Title: 'இரட்டை & Teach Guru',
      step3Desc: 'தவறுக்கான இரட்டை கணக்கு அல்லது குருவின் தவறை நீங்களே திருத்துங்கள்:',
      step3Quote: '“Step 3 பாருங்கள் — carry-ஐ சேர்க்க மறந்துவிட்டீர்களா?”',
      step4Title: 'மதிப்பெண் & பெற்றோர் குரல்',
      step4Desc: 'CBSE படிநிலை மதிப்பெண், சுயாதீன மதிப்பெண் மற்றும் பெற்றோர் குரல் குறிப்பு.',
    },
    modes: {
      notebook: 'நோட்புக் பக்கம்',
      live: 'நேரடி கேமரா',
      stepPhoto: 'புகைப்பட படி',
      teach: 'குருவுக்கு கற்பி',
      testPaper: 'தேர்வு தாள் சரிபார்',
    },
    actions: {
      checkStep: 'இந்த படியை சரிபார்',
      checkingStep: 'படிக்கிறது...',
      startLive: 'நேரடி குரல் தொடங்கு',
      connectingLive: 'இணைகிறது...',
      stopLive: 'நேரடி குரல் நிறுத்து',
      finishReport: 'முடித்து அறிக்கை பெறு',
      buildingReport: 'அறிக்கை தயாராகிறது...',
      resetWork: 'அழித்து தொடங்கு',
      loadDemo: 'மாதிரி தவறை ஏற்று',
      copyProofLabel: 'Copy-proof முறை',
      copyProofDesc: 'நேரடி விடைக்கு விளக்கம் கேள்',
      importTextbook: 'பாடப்புத்தக புகைப்படம் சேர்',
      importingTextbook: 'கணக்குகள் படிக்கப்படுகின்றன...',
      pickTextbookProblem: 'பாடப்புத்தக கணக்குகள் — ஒன்றை தேர்ந்தெடுக்கவும்:',
      verifyTwin: 'இரட்டை தீர்வை சரிபார்',
    },
    timeline: {
      title: 'படிப்படியான குறிப்பு பதிவு',
      subtitle: 'குரு தவறை சுட்டிக்காட்டும், இறுதி விடையை சொல்லாது',
      emptyTitle: 'தீர்க்க தொடங்குங்கள் — குரு கவனிக்கிறது',
      emptyBody:
        'நோட்புக்கில் எழுதுங்கள், புகைப்படம் சேருங்கள், நேரடி குரலைத் தொடங்குங்கள், அல்லது குருவுக்கு கற்பி பயன்முறையை முயற்சிக்கவும்.',
      doubtPlaceholder: 'குருவிடம் சந்தேகம் கேளுங்கள் (விடை இல்லாமல்)...',
      askButton: 'கேள்',
      askingButton: 'சிந்திக்கிறது...',
      needMoreHelp: 'மேலும் உதவி வேண்டுமா?',
      hintLevelLabel: 'குறிப்பு',
      tryTwinProblem: 'இரட்டை கணக்கை முயற்சி செய்',
      loadingTwin: 'உருவாகிறது...',
      explainPlaceholder: 'இந்த படி எப்படி வந்தது என விளக்குங்கள்...',
      explainSubmit: 'விளக்கத்தை சரிபார்',
      explaining: 'சரிபார்க்கிறது...',
      explainedBadge: 'விளக்கப்பட்டது',
      needsClarityBadge: 'மேலும் தெளிவு தேவை',
      hesitationMessage: 'எங்கேனும் தயக்கமா? இந்த படிக்கு சிறிய குறிப்பு வேண்டுமா?',
      twinFixedBadge: 'தவறு சரி செய்யப்பட்டது',
      mistakeHighlightTag: 'இங்கே பார்',
    },
    teachMode: {
      heading: 'குருவுக்கு கற்பி (பாத்திர மாற்றம்)',
      subheading: 'குரு கீழே தீர்க்கும்போது வேண்டுமென்றே ஒரு தவறு செய்துள்ளது. தவறான படியை தட்டி விளக்குங்கள்!',
      generateButton: 'புதிய கணக்கு',
      generatingButton: 'குரு தீர்க்கிறது...',
      instructionBanner: 'குரு தவறு செய்த படியை தேர்ந்தெடுக்கவும்:',
      fixPlaceholder: 'அந்த படியில் என்ன தவறு மற்றும் சரியான வழி என்ன என்று எழுதுங்கள்...',
      submitFix: 'குருவை திருத்து',
      checkingFix: 'சரிபார்க்கிறது...',
      caughtBadge: 'தவறு பிடிக்கப்பட்டது!',
      attemptsLabel: 'முயற்சிகள்',
      stepButtonPrompt: 'தவறெனில் தட்டுக',
    },
    reports: {
      cbseEstimatePrefix: 'தேர்வு மதிப்பெண் மதிப்பீடு',
      estimateDisclaimer: 'பயிற்சிக்கான CBSE படிநிலை மதிப்பீடு மட்டுமே',
      independenceLabel: 'சுயாதீன மதிப்பெண்',
      hintsByLevelLabel: 'பயன்படுத்திய குறிப்புகள்',
      parentVoiceNote: 'பெற்றோர் குரல் குறிப்பு',
      generatingVoice: 'குரல் உருவாகிறது...',
      downloadAudio: 'WAV பதிவிறக்கு',
      shareAudio: 'பகிர்',
      voiceFallbackNotice: 'உலாவி குரல் வழியாக இயக்கப்படுகிறது.',
      copyProofSummaryLabel: 'Copy-proof சோதனை',
      teachSummaryLabel: 'குருவுக்கு கற்பி',
    },
    dailyRevision: {
      title: 'இன்றைய 3 பயிற்சிகள்',
      subtitle: 'உங்கள் முந்தைய தவறுகளிலிருந்து உருவாக்கப்பட்ட 3 சுருக்க கணக்குகள்',
      doneButton: 'இன்று முடிந்தது என குறி',
      completedBadge: 'இன்றைய பயிற்சி முடிந்தது',
      refreshButton: 'புதிய 3',
      loadingText: 'இன்றைய 3 கணக்குகள் தயாராகின்றன...',
      openQuestion: 'இப்போது தீர்க்கவும் →',
    },
    testPaper: {
      heading: 'தேர்வு தாள் சரிபார்ப்பு (முழு விடைத்தாள்)',
      subheading: '1–4 விடைத்தாள் பக்கங்கள் அல்லது PDF பதிவேற்றுங்கள் — குரு ஒவ்வொரு கேள்வியையும் மதிப்பிட்டு, தவறான முதல் வரியை சிவப்பில் சுட்டிக்காட்டி L1 குறிப்பு தரும்.',
      uploadPrompt: '1–4 விடைத்தாள் படங்கள் அல்லது 1 PDF பதிவேற்றுங்கள்',
      uploadSubprompt: 'JPG, PNG, WebP (4 பக்கங்கள் வரை) அல்லது PDF (6 MB வரை)',
      addPages: 'பக்கங்கள் சேர்',
      clearAll: 'அழி',
      checkButton: 'முழு தேர்வு தாளை சரிபார்',
      checkingButton: 'முழு தாளும் சரிபார்க்கப்படுகிறது...',
      pageLabel: 'பக்கம்',
      scoreEstimateLabel: 'மதிப்பிடப்பட்ட மதிப்பெண்',
      scoreDisclaimer: 'CBSE படிநிலை மதிப்பெண் மதிப்பீடு மட்டுமே',
      groupedMistakesTitle: 'தவறு வகைகள் தொகுப்பு',
      noMistakesNote: 'அனைத்து கேள்விகளும் சரியாக தீர்க்கப்பட்டுள்ளன!',
      questionsTitle: 'கேள்வி வாரியான சரிபார்ப்பு',
      statusCorrect: 'சரி',
      statusWrong: 'தவறு',
      statusPartial: 'பகுதி சரி',
      l1HintLabel: 'L1 குறிப்பு',
      explainButton: 'விளக்கு',
      explainingButton: 'சிந்திக்கிறது...',
      retryButton: 'இந்த கேள்வியை மீண்டும் தீர்க்க',
      twinDrillsTitle: '3 இலக்கு இரட்டை கணக்குகள்',
      practiceTwinButton: 'இரட்டை பயிற்சி →',
      highlightMissingNote: 'சிவப்பு வளையம் காண தவறான கேள்வியை தேர்ந்தெடுக்கவும்.',
    },
    trend: {
      title: 'தவறு & முன்னேற்ற போக்கு',
      subtitle: 'சமீபத்திய அமர்வுகளில் படிநிலை துல்லியம் மற்றும் சுயாதீன மதிப்பெண்',
      accuracyLegend: 'படி துல்லியம் (%)',
      independenceLegend: 'சுயாதீன மதிப்பெண் (%)',
      mistakesFixedLabel: 'இந்த வாரம் சரிசெய்யப்பட்ட தவறுகள்',
      emptyState: 'முன்னேற்ற வரைபடத்தை காண குறைந்தது 1 அறிக்கையை சேமிக்கவும்.',
      lastSessionsPrefix: 'கடைசி',
    },
    classroom: {
      title: 'வகுப்பறை குறியீடு (ஆசிரியர் & மாணவர்)',
      subtitle: 'வகுப்பு குறியீட்டில் இணையுங்கள் — சுருக்க அறிக்கைகள் மட்டுமே பகிரப்படும், புகைப்படங்கள் அல்ல.',
      studentTab: 'மாணவர் இணைப்பு',
      teacherTab: 'ஆசிரியர் பார்வை',
      signInPrompt: 'வகுப்பு குறியீட்டைப் பயன்படுத்த Google மூலம் உள்நுழையவும்.',
      joinPlaceholder: 'வகுப்பு குறியீடு (எ.கா. GURU8A)',
      joinButton: 'வகுப்பில் சேர்',
      joiningButton: 'இணைகிறது...',
      joinedClassesLabel: 'இணைந்த வகுப்புகள்',
      syncNote: 'தலைப்பு துல்லியம் மற்றும் தவறு வகைகள் மட்டுமே பகிரப்படும் — புகைப்படங்கள் இல்லை.',
      assignedDrillLabel: 'ஆசிரியர் வழங்கிய பயிற்சி',
      practiceAssignedButton: 'பயிற்சியை தீர்க்க →',
      createTitlePlaceholder: 'வகுப்பு பெயர் (எ.கா. Class 5A Maths)',
      createButton: 'வகுப்பு குறியீடு உருவாக்கு',
      creatingButton: 'உருவாக்குகிறது...',
      classCodeLabel: 'வகுப்பு குறியீடு',
      copyCodeButton: 'நகலெடு',
      copiedLabel: 'நகலெடுக்கப்பட்டது',
      studentsRosterLabel: 'மாணவர் சுருக்கங்கள்',
      weakTopicsLabel: 'வகுப்பின் பலவீன தலைப்புகள்',
      assignDrillTitle: 'அனைத்து மாணவர்களுக்கும் பயிற்சி வழங்கு',
      assignTopicPlaceholder: 'தலைப்பு (எ.கா. Fractions)',
      assignPromptPlaceholder: 'அனைவருக்கும் கணித கணக்கை எழுதுங்கள்...',
      assignButton: 'வகுப்புக்கு அனுப்பு',
      assigningButton: 'அனுப்புகிறது...',
      noStudentsYet: 'இதுவரை மாணவர்கள் இணையவில்லை. வகுப்பு குறியீட்டைப் பகிரவும்.',
    },
  },
};

/**
 * Returns localized UI strings for the selected tutoring language.
 *
 * @param language - Selected language (`Hinglish`, `Hindi`, `English`, or `Tamil`).
 * @returns Localization dictionary for the UI.
 */
export function getTutorStrings(language: TutorLanguage): TutorLocaleStrings {
  return TUTOR_STRINGS[language] || TUTOR_STRINGS.Hinglish;
}
