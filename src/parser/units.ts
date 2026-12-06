/**
 * Unit words and how they combine.
 *
 * A line keeps the unit it was written in when every contribution uses that
 * same unit (`2 cups` stays `2 cups`). Mixed volumes add in milliliters and
 * show ml, or l at 1000 ml and above. Mixed weights add in milligrams and
 * show mg, g, or kg. Spoons and cups use kitchen sizes: tsp 5 ml, tbsp 15 ml,
 * fl oz 30 ml, cup 240 ml. Deciliters and centiliters stay exact (100 ml, 10 ml).
 * Count words such as clove and pinch share a name but do not become milliliters.
 */

export type UnitFamily = "volume" | "weight" | "discrete" | "filler";

export interface ResolvedUnit {
	unit: string;
	family: UnitFamily;
	/** Milliliters or milligrams in one of this unit. 0 for counts and filler words. */
	perOne: number;
}

const EXTRA_FOLDS: Record<string, string> = {
	ł: "l",
	ø: "o",
	æ: "ae",
	œ: "oe",
	ß: "ss",
	ð: "d",
	þ: "th",
	đ: "d",
	ı: "i",
	ŋ: "n",
};

/** Lowercase, strip accents, and collapse dots and spaces so aliases can share a key. */
function foldUnitText(text: string): string {
	let expanded = "";
	for (const ch of text.toLowerCase()) {
		expanded += EXTRA_FOLDS[ch] ?? ch;
	}
	return expanded
		.normalize("NFKD")
		.replace(/\p{M}/gu, "")
		.replace(/['’`]/g, "")
		.replace(/[.\s]+/g, " ")
		.trim();
}

const BUILTIN = new Map<string, ResolvedUnit>();
const CONFLICTS: string[] = [];

function defineUnit(
	family: UnitFamily,
	unit: string,
	perOne: number,
	aliases: readonly string[],
): void {
	const resolved: ResolvedUnit = { unit, family, perOne };
	const names = unit ? [unit, ...aliases] : aliases;
	for (const alias of names) {
		const key = foldUnitText(alias);
		if (!key) continue;
		const existing = BUILTIN.get(key);
		if (existing && existing.unit !== unit) {
			CONFLICTS.push(`${alias} → ${existing.unit || "filler"} and ${unit || "filler"}`);
			continue;
		}
		BUILTIN.set(key, resolved);
	}
}

defineUnit("volume", "tsp", 5, [
	"tsps", "teaspoon", "teaspoons", "tea spoon", "tea spoons",
	"tl", "theelepel", "theelepels", "theel",
	"teelöffel", "teeloffel",
	"tsk", "tesked", "teskedar", "teskje", "teskjeer", "ts",
	"teskefuld", "teskefulde",
	"teelusikka", "teelusikat",
	"tk", "teáskanál", "kk", "kávéskanál",
	"cac", "cuillère à café", "cuillère à thé", "cuiller à café", "cuiller à thé",
	"c. à c.", "c. à thé", "c. à café",
	"cdta", "cdita", "cucharadita", "cucharaditas", "cucharita",
	"cucchiaino", "cucchiaini", "cucchiaino da caffè",
	"colher de chá", "colher de café",
	"łyżeczka", "łyżeczki",
	"lžička",
	"linguriță",
	"tatlı kaşığı", "çay kaşığı",
	"κουταλάκι", "κουταλάκι του γλυκού", "κγ",
	"ч. л.", "чл", "чайная ложка", "чайна ложка",
	"小さじ", "茶匙", "小匙", "작은술",
]);

defineUnit("volume", "tbsp", 15, [
	"tbsps", "tablespoon", "tablespoons", "table spoon", "table spoons",
	"tbs", "tb", "tbl",
	"el", "eetlepel", "eetlepels", "eetl",
	"esslöffel", "ss",
	"msk", "matsked", "matskedar", "matskje", "spiseskje", "spiseskjeer",
	"spsk", "spiseskefuld", "spiseskefulde",
	"rkl", "ruokalusikka", "ruokalusikat",
	"ek", "evőkanál",
	"cas", "cuillère à soupe", "cuiller à soupe", "c. à s.", "c. à soupe",
	"cda", "cucharada", "cucharadas",
	"cucchiaio", "cucchiai", "cucchiaio da tavola",
	"colher de sopa",
	"łyżka", "łyżki",
	"lžíce",
	"lingură",
	"yemek kaşığı", "yk",
	"κουταλιά", "κουταλιά της σούπας", "κσ",
	"ст. л.", "стл", "столовая ложка", "столова ложка",
	"大さじ", "汤匙", "大匙", "큰술",
]);

defineUnit("volume", "fl oz", 30, [
	"floz", "fl ounce", "fl ounces", "fluid ounce", "fluid ounces", "fluid oz",
]);

defineUnit("volume", "cup", 240, [
	"cups", "c",
	"tasse", "tassen",
	"kop", "kopje", "kopjes",
	"kopp", "koppar", "kopper",
	"taza", "tazas",
	"tazza", "tazze",
	"xícara", "xícaras",
	"szklanka", "szklanki",
	"hrnek", "hrnky",
	"ceașcă",
	"csésze",
	"φλιτζάνι",
	"стакан", "склянка",
	"カップ", "杯", "컵",
	"su bardağı",
]);

defineUnit("volume", "pt", 480, ["pint", "pints"]);
defineUnit("volume", "qt", 960, ["quart", "quarts"]);
defineUnit("volume", "gal", 3840, ["gallon", "gallons"]);

defineUnit("volume", "ml", 1, [
	"mls", "milliliter", "milliliters", "millilitre", "millilitres",
	"mililitro", "mililitros", "millilitro", "millilitri",
	"cc", "ccm",
	"krm", "kryddmått", "kryddermål",
	"毫升", "ミリリットル", "밀리리터",
]);

defineUnit("volume", "cl", 10, [
	"centiliter", "centiliters", "centilitre", "centilitres",
	"zentiliter", "centilitro",
]);

defineUnit("volume", "dl", 100, [
	"deciliter", "deciliters", "decilitre", "decilitres",
	"deziliter", "decilitro",
]);

defineUnit("volume", "l", 1000, [
	"liter", "liters", "litre", "litres",
	"litro", "litros", "litri",
	"литр", "升", "公升", "リットル", "리터",
]);

defineUnit("weight", "mg", 1, [
	"milligram", "milligrams", "milligramme", "milligrammes",
]);

defineUnit("weight", "g", 1000, [
	"gram", "grams", "gramme", "grammes", "gr",
	"gramm", "grammo", "grammi", "gramo", "gramos", "grama", "gramas",
	"грамм", "грам",
	"克", "公克", "グラム", "그램",
]);

defineUnit("weight", "dag", 10_000, ["dekagram"]);
defineUnit("weight", "hg", 100_000, ["hekto", "hektogram"]);
defineUnit("weight", "etto", 100_000, ["etti"]);
defineUnit("weight", "ons", 100_000, []);
defineUnit("weight", "pfund", 500_000, []);

defineUnit("weight", "kg", 1_000_000, [
	"kilo", "kilos", "kilogram", "kilograms", "kilogramme", "kilogrammes",
	"kilogramm", "килограмм",
	"千克", "公斤", "キログラム", "킬로그램",
]);

defineUnit("weight", "oz", 28350, [
	"ounce", "ounces", "onza", "onzas", "once", "onces",
]);

defineUnit("weight", "lb", 453592, [
	"lbs", "pound", "pounds", "libra", "libras", "livre", "livres",
]);

defineUnit("discrete", "piece", 0, [
	"pieces", "pc", "pcs",
	"stuk", "stuks", "st", "stk", "styck", "stycken",
	"stück", "stücke",
	"kpl", "db", "darab", "szt", "sztuka", "sztuki",
	"pieza", "piezas", "pezzo", "pezzi", "morceau", "morceaux",
	"штука", "шт",
	"個", "个",
]);

defineUnit("discrete", "can", 0, ["cans"]);
defineUnit("discrete", "jar", 0, ["jars"]);
defineUnit("discrete", "bag", 0, ["bags"]);
defineUnit("discrete", "box", 0, ["boxes"]);
defineUnit("discrete", "bottle", 0, ["bottles"]);
defineUnit("discrete", "pack", 0, ["packs", "package", "packages", "pkt"]);
defineUnit("discrete", "bunch", 0, ["bunches"]);
defineUnit("discrete", "head", 0, ["heads"]);
defineUnit("discrete", "clove", 0, [
	"cloves",
	"teen", "teentje", "teentjes",
	"zehe", "zehen",
	"gousse", "gousses",
	"diente", "dientes", "dente", "dentes",
	"spicchio", "spicchi",
	"ząbek", "ząbki",
	"stroužek",
	"klyfta", "klyftor",
	"gerezd", "fed",
	"cățel",
	"diş",
	"зубчик", "зубок",
	"쪽",
]);
defineUnit("discrete", "slice", 0, ["slices"]);
defineUnit("discrete", "stick", 0, ["sticks"]);
defineUnit("discrete", "pinch", 0, [
	"pinches",
	"snuf", "snufje",
	"prise", "prisen", "messerspitze", "msp",
	"pincée", "pizca", "pizzico", "pitada",
	"szczypta", "špetka", "nypa", "ripaus", "csipet", "tutam",
	"щепотка", "щіпка",
	"ひとつまみ", "撮", "꼬집",
]);
defineUnit("discrete", "dash", 0, ["dashes"]);
defineUnit("discrete", "sprig", 0, ["sprigs"]);
defineUnit("discrete", "stalk", 0, ["stalks"]);
defineUnit("discrete", "loaf", 0, ["loaves"]);
defineUnit("discrete", "dozen", 0, ["dozens"]);

defineUnit("filler", "", 0, [
	"unit", "units", "whole", "each",
	"hele", "ganz", "ganze", "ganzer", "ganzes",
	"entier", "entière", "entero", "entera", "intero", "intera",
	"hel", "hela", "helt",
]);

const CONNECTORS = new Set([
	"of", "de", "di", "du", "des", "del", "della", "dello", "dei", "degli",
	"da", "do", "dos", "van", "von", "av", "af", "la", "le", "les", "het",
]);

/** Folded spellings that map to two different units. Empty when the tables agree. */
export function unitAliasConflicts(): readonly string[] {
	return CONFLICTS;
}

/**
 * Settings lines shaped like `word: unit`. The word is what a recipe says.
 * The unit must already be a built-in name (`tsp`, `teaspoon`, `cup`, `g`).
 * Unknown targets are skipped. Built-in spellings stay unless a line overrides them.
 */
export function parseUserUnitAliases(text: string): Map<string, ResolvedUnit> {
	const map = new Map<string, ResolvedUnit>();
	for (const rawLine of text.split(/\r?\n/)) {
		const line = rawLine.trim();
		if (!line || line.startsWith("#")) continue;
		const idx = line.indexOf(":");
		if (idx === -1) continue;
		const word = foldUnitText(line.slice(0, idx));
		const target = foldUnitText(line.slice(idx + 1));
		if (!word || !target) continue;
		const resolved = BUILTIN.get(target);
		if (!resolved || resolved.family === "filler" || !resolved.unit) continue;
		map.set(word, resolved);
	}
	return map;
}

function lookup(key: string, user: Map<string, ResolvedUnit>): ResolvedUnit | null {
	return user.get(key) ?? BUILTIN.get(key) ?? null;
}

function isGap(ch: string): boolean {
	return ch === " " || ch === "\t" || ch === "." || ch === "·";
}

function readLeadingTokens(rest: string, max: number): { words: string[]; end: number } {
	let i = 0;
	const words: string[] = [];
	while (words.length < max && i < rest.length) {
		while (i < rest.length && isGap(rest[i] ?? "")) i += 1;
		if (i >= rest.length) break;
		const match = /^[\p{L}\p{M}]+/u.exec(rest.slice(i));
		if (!match) break;
		const word = match[0];
		words.push(foldUnitText(word));
		i += word.length;
		if (rest[i] === ".") i += 1;
	}
	return { words, end: i };
}

function originalPrefixLength(text: string, foldedKey: string): number {
	for (let i = 0; i < text.length; i++) {
		const acc = foldUnitText(text.slice(0, i + 1));
		if (acc === foldedKey) return i + 1;
		if (!foldedKey.startsWith(acc)) return -1;
	}
	return -1;
}

function matchScriptPrefix(
	rest: string,
	user: Map<string, ResolvedUnit>,
): { unit: string; rest: string } | null {
	const trimmed = rest.trimStart();
	const folded = foldUnitText(trimmed);
	let bestLen = 0;
	let best: ResolvedUnit | null = null;
	const consider = (key: string, resolved: ResolvedUnit): void => {
		if (!key || /[a-z]/u.test(key) || !folded.startsWith(key)) return;
		const len = originalPrefixLength(trimmed, key);
		if (len > bestLen) {
			bestLen = len;
			best = resolved;
		}
	};
	for (const [key, resolved] of user) consider(key, resolved);
	for (const [key, resolved] of BUILTIN) consider(key, resolved);
	if (!best || bestLen <= 0) return null;
	const chosen: ResolvedUnit = best;
	return {
		unit: chosen.family === "filler" ? "" : chosen.unit,
		rest: trimmed.slice(bestLen).trim(),
	};
}

export interface ConsumedUnit {
	unit: string;
	rest: string;
	consumed: boolean;
}

/**
 * Peel a unit off the front of `rest`. Filler words (`whole`, `each`) are
 * consumed and contribute an empty unit. Unknown words stay in the name.
 */
export function consumeUnit(rest: string, unitAliases = ""): ConsumedUnit {
	const user = parseUserUnitAliases(unitAliases);
	const { words } = readLeadingTokens(rest, 4);
	for (let n = words.length; n >= 1; n--) {
		const hit = lookup(words.slice(0, n).join(" "), user);
		if (!hit) continue;
		const consumed = readLeadingTokens(rest, n);
		return {
			unit: hit.family === "filler" ? "" : hit.unit,
			rest: rest.slice(consumed.end).trim(),
			consumed: true,
		};
	}
	const prefix = matchScriptPrefix(rest, user);
	if (prefix) return { unit: prefix.unit, rest: prefix.rest, consumed: true };
	return { unit: "", rest, consumed: false };
}

/** Resolve a unit token or phrase. Null when Pantry does not know the word. */
export function resolveUnit(raw: string, unitAliases = ""): ResolvedUnit | null {
	const trimmed = raw.trim();
	if (!trimmed) return null;
	const user = parseUserUnitAliases(unitAliases);
	const direct = lookup(foldUnitText(trimmed), user);
	if (direct) return direct;
	const { words, end } = readLeadingTokens(trimmed, 4);
	if (words.length === 0 || trimmed.slice(end).trim()) return null;
	return lookup(words.join(" "), user);
}

/**
 * Drop a short connector after a unit: "cup of flour", "tasse de farine",
 * "tasse d'huile". The ingredient itself is left in place.
 */
export function stripUnitConnectors(text: string): string {
	let rest = text.trim().replace(/^d['’]/iu, "");
	for (let n = 0; n < 3; n++) {
		const match = /^([\p{L}\p{M}]+)\s+(.*)$/u.exec(rest);
		if (!match) break;
		const word = foldUnitText(match[1] ?? "");
		if (!CONNECTORS.has(word)) break;
		rest = (match[2] ?? "").trim().replace(/^d['’]/iu, "");
	}
	return rest.trim();
}

/**
 * Sum quantities that already use canonical units.
 * One unit stays in that unit. Mixed volume becomes ml or l. Mixed weight becomes mg, g, or kg.
 */
export function combineUnitQuantities(
	parts: readonly { unit: string; quantity: number }[],
): { unit: string; quantity: number } {
	const first = parts[0];
	if (!first) return { unit: "", quantity: 0 };
	let same = true;
	for (const part of parts) {
		if (part.unit !== first.unit) same = false;
	}
	if (same) {
		let quantity = 0;
		for (const part of parts) quantity += part.quantity;
		return { unit: first.unit, quantity };
	}
	const family = BUILTIN.get(foldUnitText(first.unit))?.family;
	let total = 0;
	for (const part of parts) {
		total += part.quantity * (BUILTIN.get(foldUnitText(part.unit))?.perOne ?? 0);
	}
	if (family === "volume") {
		if (total >= 1000) return { unit: "l", quantity: total / 1000 };
		return { unit: "ml", quantity: total };
	}
	if (family === "weight") {
		if (total >= 1_000_000) return { unit: "kg", quantity: total / 1_000_000 };
		if (total >= 1000) return { unit: "g", quantity: total / 1000 };
		return { unit: "mg", quantity: total };
	}
	let quantity = 0;
	for (const part of parts) quantity += part.quantity;
	return { unit: first.unit, quantity };
}
