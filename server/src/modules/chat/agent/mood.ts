// What the customer is in the mood for, read from plain words. The catalog is
// tagged in its own words (light, comfort, dessert, sharing…), the customer
// writes "عايز حاجة خفيفة" or "مش عايز سوشي" — this file is the bridge.
//
// It is used by both routers: the rules decider (no LLM) and the search action,
// so "خفيفة" never ends up as a literal search word that matches nothing.

export interface Mood {
  /** Food words they named themselves ("سوشي", "pizza"). */
  food: string[];
  /** Catalog words their mood maps to (light → light, healthy, salad…). */
  include: string[];
  /** Dishes of a cuisine they named ("سوري" → shawarma, manakish…). */
  cuisine: string[];
  /** Words no suggested dish may match ("مش عايز سوشي", savory → no desserts). */
  avoid: string[];
  /** Upper price per dish, from a number or "رخيص". */
  maxPrice: number | null;
  /** "اقترح انت", "anything": they handed the choice to us. */
  anything: boolean;
  /** "أرخص", "cheaper": cheaper than the dish on screen. */
  cheaper: boolean;
  /** "رخيص" / "مش غالية" with no number: cheap dishes, not a budget. */
  cheap: boolean;
  /** They answered something about mood, budget or company. */
  signal: boolean;
  /** "جعان" and nothing else: hungry, but no hint of what. */
  hungryOnly: boolean;
  /** "تكفي ٥", "احنا 4", "for 3 people": how many are eating. */
  people: number | null;
  /** A crowd: "عزومة", "جماعة", or three people or more. */
  group: boolean;
}

// The customer types sentences, the catalog stores words. Fillers would match
// dish names by accident, so they go before anything is searched.
export const STOP_WORDS = new Set([
  'كتير',
  'كتيير',
  'ناس',
  'لناس',
  'عندي',
  'عندنا',
  'مفيش',
  'اجيب',
  'أجيب',
  'نجيب',
  'هجيب',
  'يسطا',
  'ياسطا',
  'فود',
  'وسي',
  'تبقا',
  'تبقى',
  'and',
  'another',
  'any',
  'change',
  'different',
  'eat',
  'else',
  'food',
  'for',
  'get',
  'give',
  'have',
  'like',
  'me',
  'more',
  'next',
  'not',
  'now',
  'one',
  'other',
  'please',
  'some',
  'something',
  'that',
  'the',
  'this',
  'want',
  'with',
  'you',
  'عايز',
  'عاوز',
  'عايزة',
  'عايزين',
  'عاوزين',
  'حاجة',
  'حاجه',
  'حاجات',
  'شيء',
  'اكل',
  'أكل',
  'ياكل',
  'هاكل',
  'ناكل',
  'تاني',
  'تانية',
  'تانيه',
  'غير',
  'غيره',
  'غيرها',
  'بديل',
  'عاجبني',
  'عجبني',
  'ممكن',
  'ابغى',
  'اريد',
  'أريد',
  'بفكر',
  'نفسي',
  'اقترح',
  'اقترحلي',
  'انت',
  'إنت',
  'اختار',
  'اختارلي',
  'قلت',
  'قولت',
  'بقولك',
  'بقى',
  'بقا',
  'كده',
  'كدا',
  'يعني',
  'اللي',
  'النهارده',
  'انهارده',
  'دلوقتي',
  'شوية',
  'اوي',
  'أوي',
  'جدا',
  'حلو',
  'تمام',
  'ماشي',
  'جميل',
  'جنيه',
  'يبأف',
  'يباف',
  'ياعم',
  'يعم',
  'يسطا',
  'ياسطا',
  'يابني',
  'ايه',
  'إيه',
  'egp',
  'pounds',
  'وجبة',
  'وجبه',
  'وجبات',
  'meal',
  'meals',
  // Money talk: "معايا ٢٠٠", "٢٢٠ ومش مزود" are budgets, not dish names.
  'معايا',
  'معايه',
  'معاك',
  'عندك',
  'عندي',
  'عندكم',
  'ومش',
  'مزود',
  'هزود',
  'ازود',
  'أزود',
  'اكتر',
  'أكتر',
  'كفاية',
  'فلوس',
  'بالجنيه',
  'دولار',
  'اهو',
  'أهو',
  'money',
  'dollars',
  // Offers: the app has none yet; never a dish name.
  'عروض',
  'العروض',
  'عرض',
  'خصم',
  'خصومات',
  'offer',
  'offers',
  'discount',
  'discounts',
  'deal',
  'deals',
  'promo',
  'promos',
  // Greetings and small words: "اهلا" or "اقترح عليا" names no dish.
  'اهلا',
  'أهلا',
  'هلا',
  'مرحبا',
  'هاي',
  'هالو',
  'السلام',
  'سلام',
  'عليكم',
  'ازيك',
  'إزيك',
  'ازيكم',
  'صباح',
  'مساء',
  'الخير',
  'النور',
  'hello',
  'hey',
  'على',
  'علي',
  'عليا',
  'عليه',
  'ليا',
  'لينا',
  'عشان',
  'علشان',
  'mood',
  'فين',
  'وين',
  'where',
  'cheaper',
  'cheap',
  'ارخص',
  'أرخص',
]);

// "البيتزا" is "بيتزا" on the menu: the article goes before matching.
const bare = (w: string): string =>
  w.length >= 5 && w.startsWith('ال') ? w.slice(2) : w;

const tokens = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => !STOP_WORDS.has(w))
    .map(bare)
    .filter(
      (w) =>
        w.length > 2 &&
        !STOP_WORDS.has(w) &&
        !/^\p{N}+$/u.test(w) &&
        !/^(?:خ+|ه+|ha(?:ha)+)$/u.test(w),
    );

// Each mood: how the customer says it, and the catalog words it maps to.
const LIGHT =
  /خفيف|خفيفه|خفيفة|صحي|صحية|صحيه|دايت|سلطة|سلطه|light|healthy|diet|salad/i;
const HEAVY =
  /تقيل|تقيله|تقيلة|جعان|جعانه|جعانة|مفجوع|يشبع|مشبع|heavy|hungry|starving|filling/i;
// "جعان" says how much, not what: on its own it gets the mood question.
const HUNGRY = /جعان|جعانه|جعانة|جعانين|مفجوع|hungry|starving/gi;
const SWEET =
  /حلويات|حلوى|حاجه حلوه|حاجة حلوة|حاجة حلوه|حاجه حلوة|dessert|sweet/i;
const SAVORY = /حادق|حادقه|حادقة|مالح|مالحة|savou?ry|salty/i;
const SPICY = /حراق|حراقة|حراقه|سبايسي|spicy/i;
// "عندي عزومة" / "اكل كتير لناس كتير" / "صنية": a crowd, not a dish.
const GROUP =
  /جماعة|جماعه|عيلة|عيله|العيلة|العيله|اصحابي|أصحابي|صحابي|لمة|لمه|عزومة|عزومه|عزومات|عزايم|ناس كتير|صنية|صنيه|صينية|صينيه|صواني|group|family|friends|sharing|party|gathering|platter|tray/i;
const ALONE = /لوحدي|alone|just me/i;

const PEOPLE_WORDS: Record<string, number> = {
  اتنين: 2,
  اثنين: 2,
  إتنين: 2,
  تنين: 2,
  تلاتة: 3,
  تلاته: 3,
  ثلاثة: 3,
  ثلاثه: 3,
  اربعة: 4,
  أربعة: 4,
  اربعه: 4,
  أربعه: 4,
  خمسة: 5,
  خمسه: 5,
  ستة: 6,
  سته: 6,
  سبعة: 7,
  سبعه: 7,
  تمانية: 8,
  تمانيه: 8,
  تسعة: 9,
  تسعه: 9,
  عشرة: 10,
  عشره: 10,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};
const COUNT = `(\\d{1,2}|${Object.keys(PEOPLE_WORDS).join('|')})`;
const PERSONS =
  '(?:أشخاص|اشخاص|شخص|أفراد|افراد|فرد|نفر|انفار|أنفار|people|persons|of us|ppl)';
// "تكفي ٥", "لـ 5 أفراد", "احنا اربعة", "5 people", "for four".
const PEOPLE_PATTERNS = [
  new RegExp(
    `(?:تكفي|تكفى|يكفي|يكفى|تكفيني|تشبع|يشبع)\\s+${COUNT}(?:\\s*${PERSONS})?`,
    'i',
  ),
  new RegExp(
    `(?:احنا|إحنا|we are|we're|feeds?|serves?|for)\\s+${COUNT}(?:\\s*${PERSONS})?`,
    'i',
  ),
  new RegExp(`(?:^|\\s)(?:لـ|ل)\\s*${COUNT}\\s*${PERSONS}`, 'i'),
  new RegExp(`(?:^|\\s)${COUNT}\\s*${PERSONS}`, 'i'),
  // "بتاع ٨": the one for eight, in answer to "هتكونوا كام واحد؟".
  new RegExp(`(?:^|\\s)(?:بتاع|بتاعة|بتاعه|بتاعت|بتوع)\\s+${COUNT}`, 'i'),
  // "عزومة لـ 12", "صنية ل 10": with a crowd word, "لـ N" is a head count.
  new RegExp(
    `(?:عزومة|عزومه|صنية|صنيه|صينية|صينيه|جماعة|جماعه|party|gathering)\\s+(?:لـ|ل|for)\\s*${COUNT}`,
    'i',
  ),
];

/** How many are eating, and the text without those words. */
export function readPeople(text: string): {
  people: number | null;
  rest: string;
} {
  const raw = westernDigits(text);
  for (const re of PEOPLE_PATTERNS) {
    const m = re.exec(raw);
    if (!m) continue;
    const w = m[1].toLowerCase();
    const n = /^\d+$/.test(w) ? Number(w) : PEOPLE_WORDS[w];
    if (n && n >= 2 && n <= 30) {
      return { people: n, rest: raw.replace(m[0], ' ') };
    }
  }
  return { people: null, rest: raw };
}
const CHEAP =
  /رخيص|رخيصة|رخيصه|مش غالي|مش غاليه|مش غالية|على قد|ع قد|اقتصادي|مفلس|cheap|budget|affordable|not expensive|not too pricey/i;
const CHEAPER = /أرخص|ارخص|ارخص شوية|cheaper|less expensive|lower price/i;
const ANYTHING =
  /اي حاجة|أي حاجة|اي حاجه|أي حاجه|اقترح|انت اختار|إنت اختار|اختارلي|على ذوقك|مش فارقة|مش فارقه|anything|whatever|you pick|surprise me|up to you/i;

// A cuisine is not a word on any dish ("سوري" is on nothing), so each one maps
// to the dishes and restaurants that stand for it in the catalog.
const CUISINES: Array<[RegExp, string[], string[]?]> = [
  [
    /سوري|سورى|سوريا|سورية|سوريه|شامي|شامى|شوام|لبناني|لبنانى|لبنان|حلبي|syrian|syria|levant|lebanese|shami/i,
    [
      'shawarma',
      'manakish',
      'kibbeh',
      'fatteh',
      'muhammara',
      'musakhan',
      'mansaf',
      'taouk',
      'fattoush',
      'tabbouleh',
      'mezze',
      'halawet',
      'syrian',
      'شاورما',
      'مناقيش',
    ],
  ],
  [
    /مصري|مصرى|بلدي|بلدى|egyptian/i,
    [
      'koshary',
      'koshari',
      'foul',
      "ta'meya",
      'hawawshi',
      'feteer',
      'molokhia',
      'macarona',
      'كشري',
      'فول',
      'طعمية',
      'حواوشي',
      'فطير',
    ],
  ],
  [
    /ايطالي|إيطالي|ايطالى|إيطالى|طلياني|italian/i,
    [
      'pizza',
      'pasta',
      'lasagna',
      'risotto',
      'penne',
      'fettuccine',
      'parmigiana',
      'tiramisu',
      'بيتزا',
      'باستا',
    ],
    // Koshary is tagged pasta; it is not what "Italian" means.
    ['koshary', 'koshari', 'كشري', 'macarona', 'مكرونة بشاميل'],
  ],
  [
    /ياباني|يابانى|صيني|صينى|كوري|كورى|اسيوي|آسيوي|japanese|chinese|korean|asian/i,
    [
      'sushi',
      'teriyaki',
      'tempura',
      'miso',
      'edamame',
      'california',
      'sichuan',
      'korean',
      'سوشي',
    ],
  ],
  [
    /هندي|هندى|indian/i,
    [
      'masala',
      'biryani',
      'curry',
      'naan',
      'tikka',
      'makhani',
      'rogan',
      'lassi',
      'butter chicken',
    ],
  ],
  [
    /سي فود|سيفود|بحري|بحرى|اسماك|أسماك|seafood/i,
    [
      'seafood',
      'fish',
      'shrimp',
      'calamari',
      'sea bass',
      'bolti',
      'sayadeya',
      'سمك',
      'جمبري',
    ],
  ],
  [
    /امريكاني|أمريكاني|امريكانى|امريكي|أمريكي|فاست فود|american|fast ?food/i,
    ['burger', 'fried chicken', 'wings', 'zinger', 'strips', 'fries', 'برجر'],
  ],
  [
    /مشويات|مشوي|مشوى|grill|bbq|barbecue/i,
    [
      'grill',
      'kebab',
      'kofta',
      'tawook',
      'lamb chops',
      'مشويات',
      'كباب',
      'كفتة',
    ],
  ],
];
const CUISINE_WORD = new RegExp(CUISINES.map(([r]) => r.source).join('|'), 'i');

/** Catalog words for every cuisine named in the text. */
const cuisineTerms = (text: string): string[] =>
  CUISINES.filter(([r]) => r.test(text)).flatMap(([, terms]) => terms);

// Names for a chat's title, in the same order as CUISINES.
const CUISINE_LABELS: Array<[string, string]> = [
  ['أكل سوري', 'Syrian food'],
  ['أكل مصري', 'Egyptian food'],
  ['أكل إيطالي', 'Italian food'],
  ['أكل آسيوي', 'Asian food'],
  ['أكل هندي', 'Indian food'],
  ['سي فود', 'Seafood'],
  ['أكل أمريكاني', 'American food'],
  ['مشويات', 'Grills'],
];

/** "اكل سوري تحت 200" → "أكل سوري", for a chat's title. */
export const cuisineLabel = (text: string, ar: boolean): string | null => {
  const i = CUISINES.findIndex(([r]) => r.test(text));
  return i >= 0 ? CUISINE_LABELS[i][ar ? 0 : 1] : null;
};

/** Dishes a named cuisine rules out even when their tags match it. */
export const cuisineExclusions = (text: string): string[] =>
  CUISINES.filter(([r]) => r.test(text)).flatMap(([, , not]) => not ?? []);

/** True when the message names a cuisine ("اكل سوري", "italian"). */
export const namesCuisine = (text: string): boolean => CUISINE_WORD.test(text);

const MOOD_WORD = new RegExp(
  [LIGHT, HEAVY, SAVORY, SPICY, GROUP, ALONE, CHEAP]
    .map((r) => r.source)
    .concat(['حلويات', 'حلوى', 'حلوه', 'حلوة', 'dessert', 'sweet'])
    .join('|'),
  'i',
);

const INCLUDE = {
  light: ['light', 'healthy', 'salad', 'soup'],
  heavy: ['comfort', 'grill', 'burger'],
  sweet: ['dessert', 'sweet'],
  spicy: ['spicy', 'حراق'],
  group: ['sharing'],
};
const NOT_SWEET = ['dessert', 'drink'];

/** Without a number, "رخيص" means a dish up to this many pounds. */
const CHEAP_PRICE = 150;

// "مش عايز سوشي", "فكك من البيتزا", "no seafood". The refused part runs to the
// end of the clause; "بس عايز…" or a comma starts the next wish.
const NEGATION =
  /(?:مش عايز|مش عاوز|مش عايزة|مش حابب|مليش نفس(?:\s+(?:في|ف))?|فكك من|فكك|فاكس من|فاكس|سيبك من|بلاش|من غير|بدون|ماعدا|ما عدا|\bno\b|\bnot\b|without|except|don'?t want)\s+([^،,.!؟?\n]+?)(?=\s+(?:بس|but|and)\s|\s+و(?:\s|عايز|عاوز)|[،,.!؟?\n]|$)/gi;

const PRICE =
  /(?:في حدود|حدود|تحت|اقل من|أقل من|مش اكتر من|مش أكتر من|ميزانيتي|ميزانية|بحد اقصى|بحد أقصى|معايا|معايه|معاي|عندي|under|below|max|budget|up to|i have)\s*(\d+)|(\d+)\s*(?:جنيه|ج\b|egp|pounds?|le\b)/i;

/** A bare amount ("٢٢٠ ومش مزود") with no dish named is a budget too. */
const BARE_AMOUNT = /(?:^|\s)(\d{2,5})(?=\s|$|[.!؟?])/;
const MIN_BUDGET = 30;

const OFFERS =
  /عروض|(?:^|\s)عرض(?=\s|$|[؟?!.])|خصم|خصومات|كوبون|برومو|offers?|discounts?|deals?|promos?|coupons?/i;
/** They asked about offers or discounts; the app has none yet. */
export const asksOffers = (text: string): boolean => OFFERS.test(text);

const westernDigits = (s: string): string =>
  s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));

const unique = (xs: string[]): string[] => [...new Set(xs)];

/**
 * Reads mood, refusals and budget out of one message.
 * `answeringMood`: we just asked "حادق ولا حلو؟", so a bare "حلو" is sweet,
 * not "nice".
 */
export function readMood(text?: string | null, answeringMood = false): Mood {
  const { people, rest: withoutPeople } = readPeople(text ?? '');
  const raw = westernDigits(withoutPeople);
  const include: string[] = [];
  const avoid: string[] = [];

  // Refusals first, and cut out of the text, so "مش عايز حاجة تقيلة" is not
  // read as "heavy" a few lines down.
  let rest = raw;
  for (const m of raw.matchAll(NEGATION)) {
    const phrase = m[1];
    rest = rest.replace(m[0], ' ');
    if (HEAVY.test(phrase)) include.push(...INCLUDE.light);
    else if (LIGHT.test(phrase)) include.push(...INCLUDE.heavy);
    if (SWEET.test(phrase) || /حلو/.test(phrase)) avoid.push(...NOT_SWEET);
    if (SPICY.test(phrase)) avoid.push(...INCLUDE.spicy);
    avoid.push(...cuisineTerms(phrase));
    avoid.push(
      ...tokens(phrase).filter(
        (w) => !MOOD_WORD.test(w) && !CUISINE_WORD.test(w),
      ),
    );
  }

  if (LIGHT.test(rest)) include.push(...INCLUDE.light);
  if (HEAVY.test(rest)) include.push(...INCLUDE.heavy);
  const bareSweet = answeringMood && /^\s*حلو(?:ه|ة)?\s*[.!؟?]*\s*$/.test(rest);
  if (SWEET.test(rest) || bareSweet) include.push(...INCLUDE.sweet);
  if (SAVORY.test(rest)) avoid.push(...NOT_SWEET);
  if (SPICY.test(rest)) include.push(...INCLUDE.spicy);
  if (GROUP.test(rest) || (people !== null && people >= 3)) {
    include.push(...INCLUDE.group);
  }

  const price = rest.match(PRICE);
  if (price) rest = rest.replace(price[0], ' ');

  const cuisine = unique(cuisineTerms(rest));
  const food = tokens(rest).filter(
    (w) => !MOOD_WORD.test(w) && !CUISINE_WORD.test(w) && !ANYTHING.test(w),
  );

  const bare = !price && !food.length ? rest.match(BARE_AMOUNT) : null;
  const named = price
    ? Number(price[1] ?? price[2])
    : bare
      ? Number(bare[1])
      : NaN;
  const hasNumber = Number.isFinite(named) && named >= (price ? 1 : MIN_BUDGET);
  const cheap = !hasNumber && CHEAP.test(rest) && !CHEAPER.test(rest);
  const maxPrice = hasNumber ? named : cheap ? CHEAP_PRICE : null;
  const anything = ANYTHING.test(raw);
  const cheaper = CHEAPER.test(rest);
  const finalAvoid = unique(avoid).filter((w) => !include.includes(w));
  const withoutHunger = rest.replace(HUNGRY, ' ');
  const hungryOnly =
    rest !== withoutHunger &&
    !price &&
    !cuisine.length &&
    !food.length &&
    !finalAvoid.length &&
    ![LIGHT, HEAVY, SWEET, SAVORY, SPICY, GROUP, ALONE, CHEAP, CHEAPER].some(
      (r) => r.test(withoutHunger),
    );
  return {
    food: unique(food).slice(0, 6),
    include: unique(include),
    cuisine,
    avoid: finalAvoid,
    maxPrice,
    anything,
    cheaper,
    cheap,
    signal:
      cheaper ||
      include.length > 0 ||
      cuisine.length > 0 ||
      finalAvoid.length > 0 ||
      maxPrice !== null ||
      anything ||
      people !== null ||
      ALONE.test(rest),
    hungryOnly,
    people,
    group: GROUP.test(rest) || (people !== null && people >= 3),
  };
}

// Sizes on the menu ("كشري صغير", "Koshary Large"). The word they say is
// a preference, not part of the dish name.
const SIZES: Array<[RegExp, string[]]> = [
  [/صغير|صغيرة|صغيره|سمول|small|mini/i, ['صغير', 'small', 'mini']],
  [
    /وسط|متوسط|ميديم|ميديوم|medium|regular|ريجولار/i,
    ['وسط', 'متوسط', 'medium', 'regular'],
  ],
  [/كبير|كبيرة|كبيره|لارج|large|big|جامبو|jumbo/i, ['كبير', 'large', 'big']],
];
const SIZE_WORD = new RegExp(SIZES.map(([r]) => r.source).join('|'), 'i');

/**
 * A dish named in a message, split into the words that must all be in its
 * name and the size they asked for, if any. "زود كشري ميديم" →
 * words ["كشري"], size ["وسط", "متوسط", "medium", "regular"].
 */
export function dishRequest(text: string): {
  words: string[];
  size: string[];
  sizeWord: string | null;
} {
  const raw = westernDigits(text);
  const found = SIZES.find(([r]) => r.test(raw));
  const sizeWord = found ? (raw.match(found[0])?.[0] ?? null) : null;
  const words = tokens(raw)
    .filter((w) => !SIZE_WORD.test(w) && !ADD_FILLER.has(w))
    .slice(0, 4);
  return { words, size: found ? found[1] : [], sizeWord };
}

// Words around "add X" that are not part of X.
const ADD_FILLER = new Set(
  'زود زوّد زودلي زوده ضيف ضيفلي ضيفه حط حطلي حطه هات هاتلي كمان واحد واحدة طبق add plus also'.split(
    ' ',
  ),
);

// "مش عايز سمك ولا فراخ" refuses both; it is not a choice.
const EITHER_OR_REFUSAL =
  /(^|\s)(مش|بلاش|من غير|ماعدا|ما عدا|الا|إلا|ابعد|بعيد|no|not|without|don'?t|except|avoid|neither|nor)(\s|$)/i;

/** "سي فود ولا مشويات؟": two kinds of food to choose between, each side
 *  with something to search for. Null for "مش عايز سمك ولا فراخ" (neither)
 *  and for anything that is not a choice between two kinds. */
export function eitherOr(
  query: string | null | undefined,
): [string, string] | null {
  const q = (query ?? '').trim();
  if (!q || EITHER_OR_REFUSAL.test(q)) return null;
  const parts = q.split(/\s+(?:ولا|وإلا|والا|أو|او|or)\s+/i);
  if (parts.length !== 2) return null;
  const kinds = (side: string): string[] => {
    const m = readMood(side);
    return [...m.cuisine, ...m.food].filter((w) => w !== 'sharing');
  };
  const a = kinds(parts[0]);
  const b = kinds(parts[1]);
  if (!a.length || !b.length) return null;
  if (a.every((w) => b.includes(w))) return null;
  return [parts[0], parts[1]];
}
