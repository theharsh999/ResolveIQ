const LANGUAGE_TEMPLATES = {
  Hindi: {
    greeting: 'Namaste',
    sampleOpener:
      'Namaste, main ResolveIQ se aapke loan account ke repayment options par sahayata karne ke liye baat kar raha/rahi hoon.',
    borrowerWelcome:
      'Namaste! Yahan aap apna baki balance, payment status, promise-to-pay aur shikayat (grievance) aasani se dekh aur manage kar sakte hain.',
    guidance: 'Use respectful, formal Hindi (Aap) and summarize agreed dates in simple terms.',
  },
  Marathi: {
    greeting: 'Namaskar',
    sampleOpener:
      'Namaskar, ResolveIQ kadun tumchya loan khateyasathi sulabh repayment paryayavar madat karnyasathi sampark sadhat aahot.',
    borrowerWelcome:
      'Namaskar! Yethe tumhi tumchi baki rakkam, payment sthiti, promise-to-pay ani takrar (grievance) sahajpane pahu wa nondavu shakta.',
    guidance: 'Use polite Marathi and clearly confirm preferred callback timing or UPI/portal options.',
  },
  Gujarati: {
    greeting: 'Namaste',
    sampleOpener:
      'Namaste, ResolveIQ tarafthi tamara loan account na repayment vikalpo vishe madad karva mate sampark karyo che.',
    borrowerWelcome:
      'Namaste! Ahin tame tamari baki rakam, payment sthiti, promise-to-pay ane fariyad (grievance) saraltathi joi ane nondhavi shako cho.',
    guidance: 'Keep tone courteous in Gujarati and offer clear installment or portal confirmation steps.',
  },
  English: {
    greeting: 'Hello',
    sampleOpener:
      'Hello, I am reaching out from ResolveIQ to review comfortable repayment options for your loan account.',
    borrowerWelcome:
      'Welcome! Here you can review your outstanding balance, check payment verification status, submit a promise to pay, or raise a support query.',
    guidance: 'Use calm, solution-focused English without urgency pressure or threats.',
  },
  Tamil: {
    greeting: 'Vanakkam',
    sampleOpener:
      'Vanakkam, ResolveIQ sarbaga ungal loan account repayment thittangalai pathi pesa thodarbu kolgiren.',
    borrowerWelcome:
      'Vanakkam! Ingu ungal meedhi thogai, payment nilai, promise-to-pay matrum pugaargalai elidhaaga paarkkalaam.',
    guidance: 'Respect preferred Tamil communication and avoid restricted evening hours.',
  },
  Telugu: {
    greeting: 'Namaskaram',
    sampleOpener:
      'Namaskaram, ResolveIQ nundi mee loan account repayment options gurinchi sahayam cheyadaniki matladutunnanu.',
    borrowerWelcome:
      'Namaskaram! Ikkada meeru mee baki motham, payment sthiti, promise-to-pay mariyu phiryadulanu chudavachu.',
    guidance: 'Keep communication empathetic in Telugu and confirm promises clearly.',
  },
  Kannada: {
    greeting: 'Namaskara',
    sampleOpener:
      'Namaskara, ResolveIQ kadeinda nimma loan account repayment aykegala bagge sahaya madalu samparkisuttiddene.',
    borrowerWelcome:
      'Namaskara! Illi neevu nimma baki mottaa, payment sthiti, promise-to-pay mattu doorugalannu nodabahudu.',
    guidance: 'Use respectful Kannada and document any requested callback window.',
  },
  Bengali: {
    greeting: 'Nomoshkar',
    sampleOpener:
      'Nomoshkar, ResolveIQ theke apnar loan account-er repayment option niye shohojogita korte jogajog korchi.',
    borrowerWelcome:
      'Nomoshkar! Ekhane apni apnar baki taka, payment obostha, promise-to-pay ebong ovijog sohoje dekhte o janaate parben.',
    guidance: 'Use polite Bengali and record exact repayment commitment dates.',
  },
}

export function buildLanguageCue(preferredLanguage = 'English') {
  const tpl = LANGUAGE_TEMPLATES[preferredLanguage] || LANGUAGE_TEMPLATES.English
  return {
    preferredLanguage,
    guidanceType: 'rule_based_language_template',
    aiTranslationExecuted: false,
    ...tpl,
  }
}

