import { ParsedIngredient } from "../types";
import { parseLeadingQuantity } from "./quantity";
import { consumeUnit, stripUnitConnectors } from "./units";

/**
 * Strip leading list markers ("- ", "* ", "1. ") and inline checkbox syntax.
 *
 * Re-runs the bullet/checkbox passes so cases like "- [ ] - 3 lb beef" (where
 * the user double-bullets after the checkbox) collapse to "3 lb beef".
 */
function stripListMarkers(line: string): string {
	let prev = "";
	let out = line;
	while (out !== prev) {
		prev = out;
		out = out.replace(/^\s*[-*+]\s+/, "");
		out = out.replace(/^\s*\d+\.\s+/, "");
		out = out.replace(/^\[.\]\s+/, "");
		out = out.trim();
	}
	return out;
}

/** Pull a trailing parenthetical note like "(optional)" or "(diced)". */
function extractTrailingNotes(text: string): {
	text: string;
	note: string | null;
} {
	const match = text.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
	if (!match) return { text: text.trim(), note: null };
	const before = (match[1] ?? "").trim();
	const note = (match[2] ?? "").trim();
	// A line that is only a parenthetical has no ingredient name to keep.
	if (!before) return { text: text.trim(), note: null };
	return { text: before, note: note || null };
}

/**
 * Pull trailing Obsidian-style #tags (`... #Meat #Spicy`) off the line.
 *
 * Returns the cleaned text and the tags (in order, without the leading `#`).
 * Only tags that appear at the very end of the line are extracted, so an
 * inline `#1` in something like `pan #1` is left alone.
 */
export function extractTrailingTags(text: string): { text: string; tags: string[] } {
	const match = text.match(/((?:\s+#[\w/-]+)+)\s*$/);
	if (!match) return { text: text.trim(), tags: [] };
	const tagBlock = match[1] ?? "";
	const tags: string[] = [];
	for (const raw of tagBlock.split(/\s+/)) {
		const cleaned = raw.replace(/^#/, "").trim();
		if (cleaned) tags.push(cleaned);
	}
	return {
		text: text.slice(0, match.index ?? text.length).trim(),
		tags,
	};
}

/**
 * Strip markdown bold/italic markers (** *** __) without removing inline content.
 *
 * We deliberately leave single `*` / `_` alone so we don't accidentally chew
 * through legitimate punctuation in ingredient names (e.g. "all-purpose").
 */
function stripMarkdownEmphasis(text: string): string {
	return text
		.replace(/\*\*\*/g, "")
		.replace(/\*\*/g, "")
		.replace(/__/g, "")
		.replace(/\s+/g, " ")
		.trim();
}

/**
 * Parse a single ingredient line.
 *
 * `unitAliases` is the settings text of extra `word: unit` lines. Built-in
 * spellings, including other languages, apply even when that text is empty.
 *
 * Returns null when the line is empty or clearly not an ingredient
 * (e.g. a blank list bullet).
 */
export function parseIngredientLine(
	line: string,
	unitAliases = "",
): ParsedIngredient | null {
	const cleaned = stripListMarkers(line);
	if (!cleaned) return null;

	const deemphasised = stripMarkdownEmphasis(cleaned);
	const { text: withoutTags, tags } = extractTrailingTags(deemphasised);
	const { text: withoutNotes, note } = extractTrailingNotes(withoutTags);
	if (!withoutNotes) return null;

	const { quantity, rest: afterQty } = parseLeadingQuantity(withoutNotes);

	let unit = "";
	let name = stripUnitConnectors(afterQty.trim());

	if (quantity !== null && name) {
		const consumed = consumeUnit(name, unitAliases);
		if (consumed.consumed) {
			unit = consumed.unit;
			name = stripUnitConnectors(consumed.rest);
		}
	}

	name = name.replace(/[,;]+$/g, "").trim();
	if (!name) {
		// e.g. just a number with no name: skip.
		return null;
	}

	return {
		quantity,
		unit,
		name: normaliseName(name),
		note,
		tags,
		raw: cleaned,
	};
}

/**
 * Normalise an ingredient name so "Eggs", "eggs", and " eggs " consolidate.
 * Keeps internal punctuation that is meaningful (e.g. "all-purpose flour").
 */
export function normaliseName(name: string): string {
	return name
		.toLowerCase()
		.replace(/\s+/g, " ")
		.replace(/^[-–—\s]+|[-–—\s]+$/g, "")
		.trim();
}

/**
 * Build a stable consolidation key. Items consolidate when their
 * normalised name and canonical unit match.
 */
export function ingredientKey(name: string, unit: string): string {
	return `${normaliseName(name)}|${unit.toLowerCase().trim()}`;
}

/**
 * Returns true if `tags` contains the ignore-ingredient marker.
 *
 * Accepts case-insensitive variants like `#IgnoreIngredient`,
 * `#ignoreingredient`, `#ignore-ingredient`, `#ignore_ingredient`.
 */
export function hasIgnoreTag(tags: readonly string[]): boolean {
	return tags.some((tag) => normaliseTag(tag) === "ignoreingredient");
}

function normaliseTag(tag: string): string {
	return tag.toLowerCase().replace(/[-_]/g, "");
}
