import { App, CachedMetadata, TFile, TFolder } from "obsidian";
import { PantrySettings, RECIPE_FRONTMATTER } from "../settings";
import { fileInFolders, listMarkdownFilesInRecipeFolders } from "../utils/vault-files";
import { RecipeIngredient } from "../types";
import { regexCapture, stripWikiLink, trimEndText, trimText } from "../utils/text";
import { hasIgnoreTag, parseIngredientLine } from "./ingredient";

/**
 * Does a frontmatter value match the configured target?
 *
 * Matching is case-insensitive and tolerant of how Obsidian stores the value:
 * a plain string, a wikilink (`[[Recipes]]`), or a list mixing either. Each
 * candidate is unwrapped via {@link stripWikiLink} before comparison so a note
 * with `type: [[Recipes]]` matches a configured value of `Recipes`. Shared by
 * the recipe-type check and the inventory-page-type check.
 */
export function frontmatterValueMatches(
	fmValue: unknown,
	target: string,
): boolean {
	const wanted = target.trim().toLowerCase();
	if (!wanted) return false;

	const candidates: string[] = [];
	if (typeof fmValue === "string") {
		candidates.push(fmValue);
	} else if (Array.isArray(fmValue)) {
		for (const entry of fmValue) {
			if (typeof entry === "string") candidates.push(entry);
		}
	}

	return candidates.some(
		(candidate) => stripWikiLink(candidate).toLowerCase() === wanted,
	);
}

/**
 * Does a note's recipe-type frontmatter value match the configured target?
 * See {@link frontmatterValueMatches} for the matching rules.
 */
export function recipeTypeMatches(fmValue: unknown, target: string): boolean {
	return frontmatterValueMatches(fmValue, target);
}

/** Returns true if the file lives inside one of the configured folders (or all are empty). */
export function fileInRecipeFolders(file: TFile, folders: string[]): boolean {
	return fileInFolders(file, folders);
}

/**
 * Reads the boolean selection flag from a recipe's frontmatter.
 * Accepts true/"true"/"yes"/1 as truthy.
 */
export function isRecipeSelected(
	cache: CachedMetadata | null,
	property: string,
): boolean {
	const fm = cache?.frontmatter;
	if (!fm) return false;
	const value: unknown = fm[property];
	if (value === undefined || value === null) return false;
	if (typeof value === "boolean") return value;
	if (typeof value === "number") return value !== 0;
	if (typeof value === "string") {
		const v = value.trim().toLowerCase();
		return v === "true" || v === "yes" || v === "1";
	}
	return false;
}

/**
 * Result of reading the selection property across the recipe folders.
 * `files` omits anything whose cache is missing. The flags say whether that
 * omission is a real "not selected" or just the cache not being ready yet.
 */
export interface SelectedRecipeScan {
	files: TFile[];
	/** A configured recipe folder is not in the vault yet. */
	missingFolder: boolean;
	/** A file in scope has no metadata cache yet. */
	uncachedFile: boolean;
	/** At least one markdown file was in scope. */
	sawFile: boolean;
	/** No recipe folders are configured, so the scan covered the whole vault. */
	wholeVault: boolean;
}

/** Find all markdown files in the configured recipe folders that are flagged for the week. */
export function findSelectedRecipes(
	app: App,
	settings: PantrySettings,
): TFile[] {
	return scanSelectedRecipes(app, settings).files;
}

/**
 * Read the selection property, and report whether a missing selection is
 * trustworthy. A null file cache means the file is not indexed yet, which is
 * not the same as the recipe being unselected.
 */
export function scanSelectedRecipes(
	app: App,
	settings: PantrySettings,
): SelectedRecipeScan {
	const cleaned = settings.recipeFolders
		.map((folder) => folder.replace(/\/+$/, "").trim())
		.filter(Boolean);
	if (cleaned.length > 0) {
		for (const folderPath of cleaned) {
			const folder = app.vault.getAbstractFileByPath(folderPath);
			if (!(folder instanceof TFolder)) {
				return {
					files: [],
					missingFolder: true,
					uncachedFile: false,
					sawFile: false,
					wholeVault: false,
				};
			}
		}
	}

	const files: TFile[] = [];
	let uncachedFile = false;
	let sawFile = false;
	for (const file of listMarkdownFilesInRecipeFolders(app, settings)) {
		if (!fileInRecipeFolders(file, settings.recipeFolders)) continue;
		sawFile = true;
		const cache = app.metadataCache.getFileCache(file);
		if (!cache) {
			uncachedFile = true;
			continue;
		}
		if (isRecipeSelected(cache, settings.selectionProperty)) {
			files.push(file);
		}
	}
	return {
		files,
		missingFolder: false,
		uncachedFile,
		sawFile,
		wholeVault: cleaned.length === 0,
	};
}

/**
 * Extract ingredient lines from a recipe file's body.
 *
 * Looks for the first heading whose plain text matches `ingredientsHeading`
 * (case-insensitive). Ingredients are list items appearing between that
 * heading and the next heading of equal or higher level.
 *
 * If no matching heading is found, every list item in the document is
 * treated as an ingredient (useful for very short recipes).
 */
export function extractIngredientLines(
	body: string,
	headingName: string,
): string[] {
	const lines = body.split(/\r?\n/);
	const headingPattern = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
	const target = headingName.trim().toLowerCase();

	let startIndex = -1;
	let startLevel = 0;
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i] ?? "";
		const match = line.match(headingPattern);
		if (!match) continue;
		const level = (match[1] ?? "").length;
		const title = (match[2] ?? "").trim().toLowerCase();
		if (title === target) {
			startIndex = i + 1;
			startLevel = level;
			break;
		}
	}

	const collected: string[] = [];
	if (startIndex === -1) {
		// Fallback: collect every list item in the file.
		for (const line of lines) {
			if (/^\s*[-*+]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
				collected.push(line);
			}
		}
		return collected;
	}

	for (let i = startIndex; i < lines.length; i++) {
		const line = lines[i] ?? "";
		const heading = line.match(headingPattern);
		if (heading && (heading[1] ?? "").length <= startLevel) break;
		if (/^\s*[-*+]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
			collected.push(line);
		}
	}
	return collected;
}

/**
 * Read a recipe file from disk, extract its ingredients section, and
 * parse each entry into a RecipeIngredient.
 *
 * Quantities are scaled by the recipe's `multiplier` frontmatter value
 * (default 1) so the grocery list reflects the desired portion size.
 */
export async function parseRecipeFile(
	app: App,
	file: TFile,
	settings: PantrySettings,
): Promise<RecipeIngredient[]> {
	const contents = await app.vault.cachedRead(file);
	const body = stripFrontmatter(contents);
	const rawLines = extractIngredientLines(body, settings.ingredientsHeading);

	const cache = app.metadataCache.getFileCache(file);
	const multiplier = readRecipeMultiplier(cache);

	const result: RecipeIngredient[] = [];
	for (const raw of rawLines) {
		const parsed = parseIngredientLine(raw, settings.unitAliases);
		if (!parsed) continue;
		if (hasIgnoreTag(parsed.tags)) continue;
		result.push({
			...parsed,
			quantity:
				parsed.quantity === null ? null : parsed.quantity * multiplier,
			sourcePath: file.path,
			sourceName: file.basename,
		});
	}
	return result;
}

/**
 * Read the `multiplier` frontmatter value as a positive number.
 * Returns 1 when missing, zero, negative, or unparseable.
 */
export function readRecipeMultiplier(cache: CachedMetadata | null): number {
	const fm = cache?.frontmatter;
	if (!fm) return 1;
	const raw: unknown = fm[RECIPE_FRONTMATTER.multiplier];
	if (raw === undefined || raw === null) return 1;
	const num = typeof raw === "number" ? raw : Number(raw);
	if (!Number.isFinite(num) || num <= 0) return 1;
	return num;
}

/** Strip a leading YAML frontmatter block, if present. */
export function stripFrontmatter(contents: string): string {
	if (!contents.startsWith("---")) return contents;
	const end = contents.indexOf("\n---", 3);
	if (end === -1) return contents;
	const after = contents.indexOf("\n", end + 4);
	if (after === -1) return "";
	return contents.slice(after + 1);
}

/** Heading pattern shared by body-section splitters. */
const HEADING_PATTERN = /^(#{1,6})\s+(.*?)\s*#*\s*$/;

/** A subheader or list line inside an Ingredients section. */
export type IngredientSegment =
	| { kind: "subheading"; title: string; level: number }
	| { kind: "item"; line: string };

/** A subheader or cooking step inside an Instructions section. */
export type InstructionBlock =
	| { kind: "subheading"; title: string; level: number }
	| { kind: "step"; text: string };

/**
 * Split a recipe body into the markdown that comes before the
 * ingredients section, structured ingredient segments, and the
 * markdown that comes after. Used by the recipe view to render the
 * surrounding markdown verbatim while replacing the ingredients
 * section with an interactive, multiplier-aware display.
 *
 * Deeper headings under the ingredients heading (e.g. `### Marinade`)
 * become subheading segments; only list lines become items.
 * `ingredientLines` is the flat item list for callers that don't need
 * grouping (grocery extraction still uses {@link extractIngredientLines}).
 *
 * If no ingredients heading is found, the entire body is returned in
 * `before` so the recipe view can render it as-is and the multiplier
 * controls still appear (just without scaled quantities).
 */
export function splitBodyAroundIngredients(
	body: string,
	headingName: string,
): {
	before: string;
	segments: IngredientSegment[];
	ingredientLines: string[];
	after: string;
} {
	const lines = body.split(/\r?\n/);
	const target = headingName.trim().toLowerCase();

	let headingIndex = -1;
	let headingLevel = 0;
	for (let i = 0; i < lines.length; i++) {
		const match = (lines[i] ?? "").match(HEADING_PATTERN);
		if (!match) continue;
		const level = regexCapture(match, 1).length;
		const title = regexCapture(match, 2).trim().toLowerCase();
		if (title === target) {
			headingIndex = i;
			headingLevel = level;
			break;
		}
	}

	if (headingIndex === -1) {
		return { before: body, segments: [], ingredientLines: [], after: "" };
	}

	const segments: IngredientSegment[] = [];
	let endIndex = lines.length;
	for (let i = headingIndex + 1; i < lines.length; i++) {
		const line = lines[i] ?? "";
		const heading = line.match(HEADING_PATTERN);
		if (heading) {
			const level = regexCapture(heading, 1).length;
			if (level <= headingLevel) {
				endIndex = i;
				break;
			}
			const title = regexCapture(heading, 2).trim();
			if (title) {
				segments.push({ kind: "subheading", title, level });
			}
			continue;
		}
		if (/^\s*[-*+]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
			segments.push({ kind: "item", line });
		}
	}

	const ingredientLines = segments
		.filter((s): s is Extract<IngredientSegment, { kind: "item" }> => s.kind === "item")
		.map((s) => s.line);

	const before = trimEndText(lines.slice(0, headingIndex).join("\n"));
	const after = trimText(lines.slice(endIndex).join("\n"));
	return { before, segments, ingredientLines, after };
}

/**
 * Split an arbitrary block of markdown into the part before the
 * instructions heading, structured instruction blocks (subheaders +
 * steps), and the part after the instructions section. Returns
 * `blocks: []` / `steps: []` when no heading or no list items are
 * found, and the original input in `before`.
 *
 * Each step string is the raw markdown of that step's body, with any
 * leading list marker removed. Continuation lines (everything between
 * one list marker and the next, excluding deeper subheaders) are kept
 * so that multi-line steps and sub-bullets render correctly.
 */
export function splitBodyAroundInstructions(
	body: string,
	headingName: string,
): {
	before: string;
	blocks: InstructionBlock[];
	steps: string[];
	after: string;
} {
	const lines = body.split(/\r?\n/);
	const target = headingName.trim().toLowerCase();

	let headingIndex = -1;
	let headingLevel = 0;
	for (let i = 0; i < lines.length; i++) {
		const match = (lines[i] ?? "").match(HEADING_PATTERN);
		if (!match) continue;
		const level = regexCapture(match, 1).length;
		const title = regexCapture(match, 2).trim().toLowerCase();
		if (title === target) {
			headingIndex = i;
			headingLevel = level;
			break;
		}
	}

	if (headingIndex === -1) {
		return { before: body, blocks: [], steps: [], after: "" };
	}

	let endIndex = lines.length;
	for (let i = headingIndex + 1; i < lines.length; i++) {
		const heading = (lines[i] ?? "").match(HEADING_PATTERN);
		if (heading && regexCapture(heading, 1).length <= headingLevel) {
			endIndex = i;
			break;
		}
	}

	const sectionLines = lines.slice(headingIndex + 1, endIndex);
	const blocks = parseInstructionBlocks(sectionLines, headingLevel);
	const steps = blocks
		.filter((b): b is Extract<InstructionBlock, { kind: "step" }> => b.kind === "step")
		.map((b) => b.text);

	const before = trimEndText(lines.slice(0, headingIndex).join("\n"));
	const after = trimText(lines.slice(endIndex).join("\n"));
	return { before, blocks, steps, after };
}

/**
 * Parse an instructions section into subheaders and steps.
 * Deeper headings than the section heading become visual group titles;
 * ordered list items are preferred when any exist, otherwise unordered.
 */
function parseInstructionBlocks(
	sectionLines: string[],
	sectionLevel: number,
): InstructionBlock[] {
	const orderedRe = /^\s*\d+\.\s+(.*)$/;
	const unorderedRe = /^\s*[-*+]\s+(.*)$/;
	const hasOrdered = sectionLines.some((line) => orderedRe.test(line));
	const itemRe = hasOrdered ? orderedRe : unorderedRe;

	const blocks: InstructionBlock[] = [];
	let currentStep: string[] | null = null;

	const flushStep = (): void => {
		if (!currentStep) return;
		const text = currentStep.join("\n").trim();
		if (text) blocks.push({ kind: "step", text });
		currentStep = null;
	};

	for (const line of sectionLines) {
		const heading = line.match(HEADING_PATTERN);
		if (heading) {
			const level = regexCapture(heading, 1).length;
			if (level > sectionLevel) {
				flushStep();
				const title = regexCapture(heading, 2).trim();
				if (title) {
					blocks.push({ kind: "subheading", title, level });
				}
				continue;
			}
		}

		const item = line.match(itemRe);
		if (item) {
			flushStep();
			currentStep = [regexCapture(item, 1)];
			continue;
		}

		if (currentStep) {
			currentStep.push(line);
		}
	}
	flushStep();
	return blocks;
}
