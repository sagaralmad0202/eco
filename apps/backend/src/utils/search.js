// Shopper search, read the way large marketplaces read a query.
//
//   "blck tshrts for mens under 1k"
//     spelling → black tshirts           the closest words the catalogue uses
//     intent   → department Men, price up to ₹1,000, "for" ignored
//     terms    → [black] [tshirt]        each may also match its synonyms
//
// A product matches when every term matches one of its fields. Words match
// whole once plural endings are removed ("shirts" = "shirt"), or from the
// start of a word when the catalogue has no such word yet ("sung" finds
// "Sunglasses" while the shopper types), never from the middle ("men" does
// not find "Women"). Ranking weighs where a term matched (name, then type,
// then category, ...) and how (the shopper's own word before a synonym).
//
// When nothing matches every term, the least important terms are dropped
// ("pants for men" shows pants) and the result says what was dropped, so a
// search does not dead-end while something close is in stock.
//
// Everything works on the plain catalogue index (product.service.js
// loadCatalogueIndex), so it is unit-tested without a database.

// ---------------------------------------------------------------------------
// Vocabulary
// ---------------------------------------------------------------------------

const FIELD_WEIGHTS = { name: 3, type: 2.5, category: 2, brand: 2, color: 1.5, detail: 1, description: 0.5 };
const STRONG_FIELDS = ["name", "type", "category", "brand", "color", "detail"];
const ALL_FIELDS = [...STRONG_FIELDS, "description"];

// A prefix match ("sung" → "sunglasses") ranks below the whole word.
const PREFIX_HIT = 0.8;
// Half of a hyphenated word ("shirt" in "T-Shirt", "kurta" in "Kurta-Pyjama")
// ranks below a word of its own, so "shirts" lists shirts before T-shirts.
const PART_HIT = 0.7;
// Synonyms of a word still being typed ("pan" → pants → trousers) rank lower still.
const TYPING_SYNONYM = 0.6;
// Relaxation tries every subset of at most this many query parts.
const MAX_RELAXED_PARTS = 6;

// Words that carry no product meaning in a shopping query. Price words are
// read first ("under 1k"), so only stray ones reach this list.
const STOP_WORDS = new Set(
  `a an and or the of for in on with to at by from my me i im show find search buy get online shop shopping
   best good nice great latest new trending cheap cheapest low budget affordable price prices priced cost
   rs inr rupee rupees wear wears clothes clothing item items product products collection style styles
   please want need looking some any all is are that this these those under below above over between
   less more than upto up within max min`
    .split(/\s+/)
    .filter(Boolean),
);

// Department words. The value is the department slug a product belongs to.
const GENDER_WORDS = {
  men: ["men", "mens", "man", "male", "gent", "gents", "boy", "boys", "guy", "guys", "him", "his"],
  women: ["women", "womens", "woman", "female", "lady", "ladies", "girl", "girls", "her"],
};
const GENDER_BY_DEPARTMENT = { men: "men", women: "women" };

// What shoppers type → words the catalogue uses, with how close each is
// (1 = the same thing). Keys and values are written as people type them and
// stemmed at load, so "pants" and "pant" share one entry.
const SYNONYM_TEXT = {
  // Bottoms
  pants: "trousers chinos jeans:0.7 jeggings:0.6 palazzos:0.6 culottes:0.6 leggings:0.5",
  bottoms: "bottomwear trousers:0.8 jeans:0.8",
  pajama: "pyjama",
  payjama: "pyjama",
  tights: "leggings:0.9",
  joggers: "trousers:0.5",
  trackpants: "trousers:0.5",
  capri: "culottes:0.8",
  // Tops
  tee: "tshirt",
  vest: "tank:0.9",
  sleeveless: "tank:0.9",
  camisole: "tank:0.8",
  cami: "tank:0.8",
  western: "tops:0.7 jeans:0.7 dresses:0.7 tshirt:0.6",
  // Indian wear
  kurti: "tunic:0.9 kurta:0.7",
  kurta: "kurti:0.8 tunic:0.6",
  ethnic: "indian",
  traditional: "indian",
  dhoti: "veshti:0.8 mundu:0.7",
  veshti: "dhoti:0.8 mundu:0.7",
  vesti: "veshti",
  mundu: "veshti:0.7 dhoti:0.6",
  // Outerwear and tailoring
  coat: "blazer:0.8 jacket:0.8",
  suit: "blazer:0.8",
  jacket: "blazer:0.5",
  jumper: "sweater",
  pullover: "sweater",
  cardigan: "sweater:0.8",
  sweatshirt: "sweater:0.7",
  hoodie: "sweater:0.5",
  woolen: "wool sweater:0.8",
  woollen: "wool sweater:0.8",
  winter: "sweater:0.8 knitwear:0.8 jacket:0.7",
  // Dresses
  frock: "dress",
  gown: "dress:0.9",
  onepiece: "dress",
  // Bags
  purse: "handbag:0.9 wallet:0.8 sling:0.7 tote:0.6",
  clutch: "handbag:0.7 wallet:0.6",
  rucksack: "backpack",
  bagpack: "backpack",
  schoolbag: "backpack:0.9",
  office: "formal:0.9 laptop:0.7 briefcase:0.7",
  // Eyewear
  specs: "eyewear glasses:0.9",
  spectacles: "eyewear glasses:0.9",
  eyeglasses: "glasses eyewear:0.9",
  shades: "sunglasses",
  goggles: "sunglasses",
  coolers: "sunglasses",
  sunnies: "sunglasses",
  computer: "bluelight",
  // Colours
  gray: "grey",
  golden: "gold",
  violet: "purple",
  lavender: "purple:0.9",
  red: "maroon:0.7",
  blue: "navy:0.7",
  khaki: "beige:0.8 olive:0.7",
  nude: "beige:0.8",
  // Fit
  skinny: "slim:0.8",
  baggy: "relaxed:0.8 wide:0.7",
  loose: "relaxed:0.8 wide:0.7",
};

// English plurals that the suffix rules below would split differently.
const STEM_EXCEPTIONS = { lens: "lens", lenses: "lens" };

/** "Shirts" → "shirt", "dresses" → "dress", "accessories" → "accessory". Both sides use it. */
function stem(word) {
  if (STEM_EXCEPTIONS[word]) return STEM_EXCEPTIONS[word];
  if (word.length <= 3 || /\d/.test(word)) return word;
  if (/(?:ss|sh|ch|x|z)es$/.test(word)) return word.slice(0, -2);
  if (word.endsWith("ies") && word.length > 4) return `${word.slice(0, -3)}y`;
  if (word.endsWith("ie")) return `${word.slice(0, -2)}y`;
  if (word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

const SYNONYMS = new Map(
  Object.entries(SYNONYM_TEXT).map(([word, text]) => [
    stem(word),
    text.split(/\s+/).map((entry) => {
      const [alt, weight] = entry.split(":");
      return { stem: stem(alt), weight: weight ? Number(weight) : 1 };
    }),
  ]),
);

const GENDER_BY_STEM = new Map(
  Object.entries(GENDER_WORDS).flatMap(([gender, words]) => words.map((w) => [stem(w), gender])),
);

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------

/** Lower case without accents or apostrophes: "Men's Piqué" → "mens pique". */
function normalise(text) {
  return String(text ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/(\d),(?=\d)/g, "$1") // 1,299 and 1,50,000
    .replace(/₹/g, " rs ");
}

/**
 * The words of a catalogue field as [word, weight]. A hyphenated word counts
 * whole and by its halves, so "Kurta-Pyjama" gives kurtapyjama (1), and kurta
 * and pyjama (PART_HIT). `chunks` keeps the hyphenated spelling for
 * highlighting; `count` is how many words the field has.
 */
function fieldWords(text) {
  const words = [];
  const chunks = [];
  const found = normalise(text).match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) ?? [];
  for (const chunk of found) {
    const parts = chunk.split("-");
    if (parts.length === 1) {
      words.push([chunk, 1]);
      continue;
    }
    for (const part of parts) words.push([part, PART_HIT]);
    words.push([parts.join(""), 1]);
    chunks.push([parts.join(""), chunk]);
  }
  return { words, chunks, count: found.length };
}

/** stem → weight for a field's words, keeping each stem's best weight. */
function weightedStems(text) {
  const stems = new Map();
  for (const [word, weight] of fieldWords(text).words) {
    const s = stem(word);
    stems.set(s, Math.max(stems.get(s) ?? 0, weight));
  }
  return stems;
}

// ---------------------------------------------------------------------------
// Product documents and the catalogue's vocabulary
// ---------------------------------------------------------------------------

function attributeText(attributes) {
  return Object.values(attributes ?? {})
    .flat()
    .filter((v) => typeof v === "string" || typeof v === "number")
    .join(" ");
}

function genderOfDepartment(slug) {
  return GENDER_BY_DEPARTMENT[String(slug ?? "").toLowerCase()] ?? null;
}

const documents = new WeakMap();

/** A product's searchable fields as sets of stemmed words, built once per product object. */
function documentFor(product) {
  let doc = documents.get(product);
  if (doc) return doc;

  const raw = {
    name: product.name,
    type: product.typeName,
    category: (product.categoryPath ?? []).join(" "),
    brand: product.brand,
    color: product.colorText,
    detail: [product.fabric, ...(product.patterns ?? []), ...(product.occasions ?? []), attributeText(product.attributes)]
      .filter(Boolean)
      .join(" "),
    description: product.description ?? product.searchText ?? "",
  };
  const fields = {};
  const surfaces = []; // [stem, spelling] from the fields a shopper would recognise
  for (const [field, text] of Object.entries(raw)) {
    fields[field] = weightedStems(text);
    if (field === "description") continue;
    const { words, chunks } = fieldWords(text);
    for (const [word] of words) surfaces.push([stem(word), word]);
    for (const [joined, hyphenated] of chunks) surfaces.push([stem(joined), hyphenated]);
  }

  // The department decides; a product without one (unisex accessories) is
  // for everyone. Older indexes without departments fall back to the name.
  let gender = null;
  if (product.department !== undefined) gender = genderOfDepartment(product.department);
  else for (const word of fields.name.keys()) gender ??= GENDER_BY_STEM.get(word) ?? null;

  doc = { fields, surfaces, gender };
  documents.set(product, doc);
  return doc;
}

const searchIndexes = new WeakMap();

/** The catalogue's own words, with how many products use each, built once per index array. */
function searchIndex(index) {
  let built = searchIndexes.get(index);
  if (built) return built;

  const words = new Map(); // stem → { surfaces: Set, df }
  const categoryStems = new Set();
  const nameStems = new Set();
  // One-word product types ("Jeans", "T-shirts"): such a word means that type,
  // not every style under a group that mentions it ("Jeans & Bottomwear").
  const typeKeys = new Set();
  for (const product of index) {
    const chunks = normalise(product.typeName).match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) ?? [];
    if (chunks.length === 1) typeKeys.add(stem(chunks[0].replace(/-/g, "")));
    const doc = documentFor(product);
    const counted = new Set();
    for (const [s, surface] of doc.surfaces) {
      const entry = words.get(s) ?? { surfaces: new Set(), df: 0 };
      entry.surfaces.add(surface);
      if (!counted.has(s)) {
        entry.df += 1;
        counted.add(s);
      }
      words.set(s, entry);
    }
    for (const s of doc.fields.type.keys()) categoryStems.add(s);
    for (const s of doc.fields.category.keys()) categoryStems.add(s);
    for (const s of doc.fields.name.keys()) nameStems.add(s);
  }

  // Spellings a typo is corrected to: the catalogue's words, the synonyms'
  // keys and the department words.
  const spellings = [];
  for (const [s, entry] of words) {
    // The singular too, though the catalogue may only write "Palazzos".
    for (const surface of new Set([...entry.surfaces, s])) {
      if (surface.length >= 3 && /^[a-z]+$/.test(surface)) spellings.push({ surface, stem: s, df: entry.df });
    }
  }
  for (const word of Object.keys(SYNONYM_TEXT)) spellings.push({ surface: word, stem: stem(word), df: 1 });
  for (const list of Object.values(GENDER_WORDS)) {
    for (const word of list) if (word.length >= 3) spellings.push({ surface: word, stem: stem(word), df: 1 });
  }

  const sortedStems = [...words.keys()].sort();
  built = { words, categoryStems, nameStems, typeKeys, spellings, sortedStems };
  searchIndexes.set(index, built);
  return built;
}

function startsAnyWord(sortedStems, prefix) {
  // Binary search for the first stem ≥ prefix, then check it.
  let lo = 0;
  let hi = sortedStems.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sortedStems[mid] < prefix) lo = mid + 1;
    else hi = mid;
  }
  return lo < sortedStems.length && sortedStems[lo].startsWith(prefix);
}

// ---------------------------------------------------------------------------
// Spelling
// ---------------------------------------------------------------------------

/** Edit distance with adjacent swaps counted as one edit ("tshrit" → "tshirt" = 1). */
function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows = [];
  for (let i = 0; i <= a.length; i += 1) {
    rows.push(new Array(b.length + 1).fill(0));
    rows[i][0] = i;
  }
  for (let j = 0; j <= b.length; j += 1) rows[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let d = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, rows[i - 2][j - 2] + 1);
      rows[i][j] = d;
      rowMin = Math.min(rowMin, d);
    }
    if (rowMin > max) return max + 1;
  }
  return rows[a.length][b.length];
}

/**
 * The catalogue word a typo most likely meant, or null. Short words are left
 * alone (too many near neighbours); two edits must keep the first letter,
 * which shoppers rarely get wrong; ties go to the word more products use.
 */
function correctSpelling(word, idx) {
  if (word.length < 4 || !/^[a-z]+$/.test(word)) return null;
  const max = word.length <= 4 ? 1 : 2;
  let best = null;
  for (const candidate of idx.spellings) {
    const distance = editDistance(word, candidate.surface, max);
    if (distance > max) continue;
    const sameStart = candidate.surface[0] === word[0];
    if (distance === 2 && !sameStart) continue;
    const rank = [distance, sameStart ? 0 : 1, -candidate.df, Math.abs(candidate.surface.length - word.length)];
    if (!best || rankBefore(rank, best.rank)) best = { ...candidate, rank };
  }
  return best;
}

/** Compares [distance, start, frequency, length] ranks, earliest difference first. */
function rankBefore(a, b) {
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
}

// ---------------------------------------------------------------------------
// Price phrases
// ---------------------------------------------------------------------------

const AMOUNT = String.raw`(?:rs\.?\s*|inr\s*)?(\d+(?:\.\d+)?)\s*(k)?(?:\s*(?:rs|inr|rupees?)(?![a-z]))?`;
const BEFORE = String.raw`(?<![a-z0-9])`;
const PRICE_PATTERNS = [
  { kind: "range", re: new RegExp(String.raw`${BEFORE}(?:between|from)\s+${AMOUNT}\s*(?:-|to|and)\s*${AMOUNT}`) },
  { kind: "range", re: new RegExp(String.raw`${BEFORE}${AMOUNT}\s*(?:-|to)\s*${AMOUNT}`), needsCurrency: true },
  {
    kind: "max",
    re: new RegExp(
      String.raw`${BEFORE}(?:under|below|less than|lesser than|lower than|cheaper than|within|upto|up to|not more than|max(?:imum)?|<=?)\s*${AMOUNT}`,
    ),
  },
  {
    kind: "min",
    re: new RegExp(String.raw`${BEFORE}(?:above|over|more than|greater than|min(?:imum)?|starting(?:\s+(?:at|from))?|from|>=?)\s*${AMOUNT}`),
  },
];

const toAmount = (digits, thousands) => {
  const value = Number(digits) * (thousands ? 1000 : 1);
  return Number.isFinite(value) ? value : null;
};

/** Reads "under 1k", "below ₹1,500", "between 500 and 1000", "above 2000". */
function extractPrice(text) {
  let rest = text;
  let min;
  let max;
  for (const { kind, re, needsCurrency } of PRICE_PATTERNS) {
    const m = rest.match(re);
    if (!m) continue;
    if (kind === "range") {
      if (min !== undefined || max !== undefined) continue;
      const a = toAmount(m[1], m[2]);
      const b = toAmount(m[3], m[4]);
      // "32-34" is more likely a size than a price.
      if (needsCurrency && !/rs|inr|rupee|k/.test(m[0]) && Math.min(a, b) < 100) continue;
      min = Math.min(a, b);
      max = Math.max(a, b);
    } else if (kind === "max" && max === undefined) {
      max = toAmount(m[1], m[2]);
    } else if (kind === "min" && min === undefined) {
      min = toAmount(m[1], m[2]);
    } else {
      continue;
    }
    rest = rest.replace(m[0], " ");
  }
  return { rest, price: min === undefined && max === undefined ? null : { min, max } };
}

const RUPEES = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
function describePrice({ min, max }) {
  const r = (n) => `₹${RUPEES.format(n)}`;
  if (min !== undefined && max !== undefined) return `${r(min)}–${r(max)}`;
  return max !== undefined ? `under ${r(max)}` : `above ${r(min)}`;
}

// ---------------------------------------------------------------------------
// Query → plan
// ---------------------------------------------------------------------------

function termFor(word, idx) {
  const s = stem(word);
  const alternatives = new Map();
  const add = (alt) => {
    const existing = alternatives.get(alt.stem);
    if (!existing || existing.weight < alt.weight) alternatives.set(alt.stem, { ...alt, typeKey: idx.typeKeys.has(alt.stem) });
  };
  const known = idx.words.has(s);
  // A word the catalogue uses matches whole; anything else matches from the
  // start of a word, as it may still be being typed. Only the shopper's own
  // word is looked for in descriptions: a wallet that "fits a trouser pocket"
  // is not a pair of pants.
  add({ stem: s, weight: 1, prefix: !known, own: true });
  for (const alt of SYNONYMS.get(s) ?? []) add({ ...alt, prefix: false });
  if (!known && !SYNONYMS.has(s) && s.length >= 3) {
    for (const [key, alts] of SYNONYMS) {
      if (key.startsWith(s)) for (const alt of alts) add({ stem: alt.stem, weight: alt.weight * TYPING_SYNONYM, prefix: false });
    }
  }

  const list = [...alternatives.values()];
  const names = (set) => list.some((alt) => (alt.prefix ? [...set].some((w) => w.startsWith(alt.stem)) : set.has(alt.stem)));
  // Words naming a kind of product matter most when something has to be dropped.
  const importance = names(idx.categoryStems) ? 3 : names(idx.nameStems) ? 2 : 1;
  return { kind: "term", surface: word, alternatives: list, importance };
}

/**
 * Reads a search box entry into a plan: the terms to match (each with its
 * synonyms), the department and price it implies, and any spelling fixes.
 */
function parseSearch(text, idx) {
  const { rest, price } = extractPrice(normalise(text));
  const raw = rest.match(/[a-z0-9]+/g) ?? [];

  // Join neighbours the catalogue writes as one word: "t shirt", "sun glasses", "back pack".
  const known = (s) => idx.words.has(s) || SYNONYMS.has(s);
  const words = [];
  for (let i = 0; i < raw.length; i += 1) {
    if (i + 1 < raw.length && known(stem(raw[i] + raw[i + 1]))) {
      words.push(raw[i] + raw[i + 1]);
      i += 1;
    } else {
      words.push(raw[i]);
    }
  }

  const parts = [];
  const corrections = [];
  let gender = null;
  for (let word of words) {
    if (STOP_WORDS.has(word)) continue;
    let s = stem(word);
    const recognised = idx.words.has(s) || SYNONYMS.has(s) || GENDER_BY_STEM.has(s) || startsAnyWord(idx.sortedStems, s);
    if (!recognised) {
      const fix = correctSpelling(word, idx);
      if (fix) {
        corrections.push({ from: word, to: fix.surface });
        word = fix.surface;
        s = fix.stem;
      }
    }
    if (GENDER_BY_STEM.has(s)) {
      // The first department word wins; "men women" is not two departments at once.
      if (!gender) {
        gender = GENDER_BY_STEM.get(s);
        parts.push({ kind: "gender", surface: `for ${gender}`, importance: 2 });
      }
      continue;
    }
    if (word.length === 1) continue; // a stray letter, such as the "t" of "t - shirt"
    parts.push(termFor(word, idx));
  }
  if (price) parts.push({ kind: "price", surface: describePrice(price), price, importance: 1.5 });

  return { text: String(text ?? "").trim(), parts, gender, price, corrections, nothing: parts.length === 0 };
}

// ---------------------------------------------------------------------------
// Matching and ranking
// ---------------------------------------------------------------------------

/** How well one alternative matches a field's stem → weight map: 0 for not at all. */
function wordHit(words, alt) {
  const whole = words.get(alt.stem);
  if (whole) return whole;
  let best = 0;
  if (alt.prefix) for (const [w, weight] of words) if (w.startsWith(alt.stem)) best = Math.max(best, weight * PREFIX_HIT);
  return best;
}

/** How well one term matches a set of words: 0 for not at all. */
function termScoreOnWords(words, term) {
  let best = 0;
  for (const alt of term.alternatives) best = Math.max(best, wordHit(words, alt) * alt.weight);
  return best;
}

function termScore(doc, term, fields) {
  let best = 0;
  for (const alt of term.alternatives) {
    for (const field of fields) {
      // "jeans" is the Jeans type, not everything under "Jeans & Bottomwear".
      if (field === "category" && alt.typeKey) continue;
      if (field === "description" && !alt.own) continue;
      const hit = wordHit(doc.fields[field], alt);
      if (hit) best = Math.max(best, hit * alt.weight * FIELD_WEIGHTS[field]);
    }
  }
  return best;
}

/**
 * The ways to run a plan, best first: every part in the strong fields, then
 * with descriptions too, then with fewer parts — keeping the most important
 * ones, and always at least one word when the shopper typed any.
 */
function* searchAttempts(plan) {
  if (plan.nothing) {
    yield { nothing: true, terms: [], kept: [], dropped: [] };
    return;
  }
  const parts = plan.parts.slice(0, MAX_RELAXED_PARTS);
  const hasTerms = parts.some((p) => p.kind === "term");
  const subsets = [];
  for (let mask = (1 << parts.length) - 1; mask > 0; mask -= 1) {
    const kept = parts.filter((_, bit) => mask & (1 << bit));
    if (hasTerms && !kept.some((p) => p.kind === "term")) continue;
    subsets.push({ kept, importance: kept.reduce((sum, p) => sum + p.importance, 0) });
  }
  subsets.sort((a, b) => {
    const fullA = a.kept.length === parts.length;
    const fullB = b.kept.length === parts.length;
    if (fullA !== fullB) return fullA ? -1 : 1;
    return b.importance - a.importance || b.kept.length - a.kept.length;
  });
  for (const { kept } of subsets) {
    const attempt = {
      terms: kept.filter((p) => p.kind === "term"),
      gender: kept.find((p) => p.kind === "gender") ? plan.gender : null,
      price: kept.find((p) => p.kind === "price")?.price ?? null,
      kept,
      dropped: plan.parts.filter((p) => !kept.includes(p)),
    };
    yield { ...attempt, fields: STRONG_FIELDS };
    yield { ...attempt, fields: ALL_FIELDS };
  }
}

/** Whether a product satisfies an attempt's words and department. Price is a variant filter. */
function matchesAttempt(product, attempt) {
  if (attempt.nothing) return false;
  const doc = documentFor(product);
  if (attempt.gender) {
    // "men" alone means the Men department; "men wallet" also allows unisex.
    const ok = attempt.terms.length ? !doc.gender || doc.gender === attempt.gender : doc.gender === attempt.gender;
    if (!ok) return false;
  }
  return attempt.terms.every((term) => termScore(doc, term, attempt.fields) > 0);
}

function attemptScore(product, attempt) {
  const doc = documentFor(product);
  return attempt.terms.reduce((sum, term) => sum + termScore(doc, term, attempt.fields), 0);
}

/** Spellings to bold in results: the matched words as the catalogue writes them. */
function highlightWords(attempt, idx) {
  const out = new Set();
  for (const term of attempt.terms) {
    for (const alt of term.alternatives) {
      if (alt.prefix) out.add(alt.stem);
      else for (const surface of [...(idx.words.get(alt.stem)?.surfaces ?? [])].slice(0, 4)) out.add(surface);
    }
  }
  return [...out].slice(0, 24);
}

/** What the shopper is shown about how their words were read. */
function describeSearch(plan, attempt, idx) {
  // Words first, then "for women", then the price: "jeans for women under ₹1,000".
  const order = { term: 0, gender: 1, price: 2 };
  const show = (parts) =>
    [...parts]
      .sort((a, b) => order[a.kind] - order[b.kind])
      .map((p) => p.surface)
      .join(" ");
  return {
    query: plan.text,
    correctedQuery: plan.corrections.length ? show(plan.parts) : null,
    relaxedQuery: attempt.dropped.length ? show(attempt.kept) : null,
    dropped: attempt.dropped.map((p) => p.surface),
    gender: attempt.gender ?? null,
    minPrice: attempt.price?.min ?? null,
    maxPrice: attempt.price?.max ?? null,
    highlight: attempt.nothing ? [] : highlightWords(attempt, idx),
  };
}

// ---------------------------------------------------------------------------
// Categories for the search box
// ---------------------------------------------------------------------------

/**
 * Categories worth suggesting for an attempt: every word that names a kind of
 * product must appear in the category or its path, and one in its name.
 * Words such as colours do not name a category and are skipped; the
 * department must fit. `categories` is [{ slug, name, path, productCount }].
 */
function matchCategories(categories, attempt, limit) {
  if (!attempt || attempt.nothing) return [];
  const rootGender = (c) => genderOfDepartment(c.path[0] ?? c.name);
  const stocked = categories.filter((c) => c.productCount > 0);

  if (!attempt.terms.length) {
    return attempt.gender ? stocked.filter((c) => !c.path.length && rootGender(c) === attempt.gender).slice(0, limit) : [];
  }
  const terms = attempt.terms.filter((t) => t.importance === 3);
  if (!terms.length) return [];

  return stocked
    .filter((c) => !attempt.gender || [attempt.gender, null].includes(rootGender(c)))
    .map((c) => {
      const name = weightedStems(c.name);
      const context = weightedStems([...c.path, c.name].join(" "));
      if (!terms.every((t) => termScoreOnWords(context, t) > 0)) return null;
      // A name that is only the word ("Jeans") beats one that also lists others ("Jeans & Bottomwear").
      const brevity = (1 + 1 / Math.max(1, fieldWords(c.name).count)) / 2;
      const score = Math.max(...terms.map((t) => termScoreOnWords(name, t))) * brevity;
      // The shopper's own word ("Kurta-Pyjama Sets" for kurta) before a synonym ("Tunics").
      const own = terms.some((t) => t.alternatives.some((alt) => alt.own && wordHit(name, alt) > 0));
      return score > 0 ? { category: c, score, own } : null;
    })
    .filter(Boolean)
    .sort(
      (a, b) =>
        Number(b.own) - Number(a.own) ||
        b.score - a.score ||
        b.category.productCount - a.category.productCount ||
        a.category.path.length - b.category.path.length ||
        a.category.name.localeCompare(b.category.name),
    )
    .slice(0, limit)
    .map(({ category }) => category);
}

module.exports = {
  stem,
  normalise,
  extractPrice,
  editDistance,
  searchIndex,
  parseSearch,
  searchAttempts,
  matchesAttempt,
  attemptScore,
  describeSearch,
  matchCategories,
  genderOfDepartment,
};
