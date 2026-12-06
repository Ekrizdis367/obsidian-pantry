import { ingredientKey, normaliseName } from "../parser/ingredient";
import { combineUnitQuantities, resolveUnit } from "../parser/units";
import { CheckedItemDisplay, PantrySettings } from "../settings";
import {
	GroceryItem,
	GroceryItemSource,
	OneOffItem,
	RecipeIngredient,
} from "../types";
import { categorize } from "./categorizer";

interface BuildOptions {
	recipeIngredients: RecipeIngredient[];
	oneOffs: OneOffItem[];
	settings: PantrySettings;
	checkedKeys: Record<string, boolean>;
}

interface Bucket {
	name: string;
	family: "volume" | "weight" | "other";
	amounts: Map<string, number>;
	nullUnits: string[];
	tags: string[];
	sources: GroceryItemSource[];
	category: string;
	sourceKeys: Set<string>;
}

function classifyUnit(
	unit: string,
	aliases: string,
): { unit: string; family: "volume" | "weight" | "other" } {
	const resolved = resolveUnit(unit, aliases);
	if (!resolved || resolved.family === "discrete" || resolved.family === "filler") {
		return {
			unit: resolved?.unit ?? unit.toLowerCase().trim(),
			family: "other",
		};
	}
	return { unit: resolved.unit, family: resolved.family };
}

function bucketDisplay(bucket: Bucket): { unit: string; quantity: number | null } {
	if (bucket.amounts.size === 0) {
		return { unit: bucket.nullUnits[0] ?? "", quantity: null };
	}
	const parts: { unit: string; quantity: number }[] = [];
	for (const [unit, quantity] of bucket.amounts) {
		parts.push({ unit, quantity });
	}
	return combineUnitQuantities(parts);
}

/**
 * Combine recipe ingredients and one-off items into a deduplicated grocery list.
 *
 * The same canonical unit adds exactly (`1 cup` + `1 cup` is `2 cups`) and
 * keeps the grocery key `name|cup`, so an existing check stays put. Mixed
 * volumes become milliliters (or liters). Mixed weights become grams (or
 * kilograms). A line with no unit stays separate from a line that has one.
 * A check on any contributing unit still counts as checked.
 */
export function buildGroceryList(opts: BuildOptions): GroceryItem[] {
	const map = new Map<string, Bucket>();
	const aliases = opts.settings.unitAliases ?? "";

	const add = (payload: MergePayload): void => {
		const classified = classifyUnit(payload.unit, aliases);
		const bucketKey =
			classified.family === "other"
				? ingredientKey(payload.name, classified.unit)
				: `${normaliseName(payload.name)}|${classified.family}`;
		let bucket = map.get(bucketKey);
		if (!bucket) {
			bucket = {
				name: payload.name,
				family: classified.family,
				amounts: new Map(),
				nullUnits: [],
				tags: [],
				sources: [],
				category: payload.categoryOverride ?? "",
				sourceKeys: new Set(),
			};
			map.set(bucketKey, bucket);
		}
		bucket.sourceKeys.add(ingredientKey(payload.name, payload.unit));
		bucket.sourceKeys.add(ingredientKey(payload.name, classified.unit));
		if (payload.quantity === null) {
			if (!bucket.nullUnits.includes(classified.unit)) {
				bucket.nullUnits.push(classified.unit);
			}
		} else {
			bucket.amounts.set(
				classified.unit,
				(bucket.amounts.get(classified.unit) ?? 0) + payload.quantity,
			);
		}
		if (payload.categoryOverride && !bucket.category) {
			bucket.category = payload.categoryOverride;
		}
		if (
			!bucket.sources.some(
				(source) =>
					source.type === payload.source.type &&
					source.label === payload.source.label,
			)
		) {
			bucket.sources.push(payload.source);
		}
		for (const tag of payload.tags) bucket.tags.push(tag);
	};

	for (const ing of opts.recipeIngredients) {
		add({
			name: ing.name,
			unit: ing.unit,
			quantity: ing.quantity,
			tags: ing.tags,
			source: {
				type: "recipe",
				label: ing.sourceName,
				path: ing.sourcePath,
			},
		});
	}

	for (const item of opts.oneOffs) {
		add({
			name: item.name,
			unit: item.unit,
			quantity: item.quantity,
			tags: [],
			source: {
				type: "one-off",
				label: "Added manually",
			},
			categoryOverride: item.category ?? null,
		});
	}

	const result: GroceryItem[] = [];
	for (const bucket of map.values()) {
		const display = bucketDisplay(bucket);
		const key = ingredientKey(bucket.name, display.unit);
		let checked = opts.checkedKeys[key] === true;
		if (!checked) {
			for (const sourceKey of bucket.sourceKeys) {
				if (opts.checkedKeys[sourceKey] === true) {
					checked = true;
					break;
				}
			}
		}
		const category =
			bucket.category ||
			categorize(
				bucket.name,
				bucket.tags,
				opts.settings.categoryOverrides,
				opts.settings.categorySource,
			);
		result.push({
			key,
			name: bucket.name,
			unit: display.unit,
			quantity: display.quantity,
			sources: bucket.sources,
			category,
			checked,
		});
	}

	return result;
}

interface MergePayload {
	name: string;
	unit: string;
	quantity: number | null;
	tags: string[];
	source: GroceryItemSource;
	categoryOverride?: string | null;
}

/**
 * Group items for display.
 *
 * Returns an ordered list of [groupName, items] pairs. Items inside each group
 * are sorted alphabetically by name.
 */
export function groupForDisplay(
	items: GroceryItem[],
	settings: PantrySettings,
): Array<[string, GroceryItem[]]> {
	const grouping = settings.grouping;
	const sortedItems = [...items].sort((a, b) =>
		a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
	);

	if (grouping === "none") {
		return [["All items", sortedItems]];
	}

	if (grouping === "recipe") {
		const groups = new Map<string, GroceryItem[]>();
		for (const item of sortedItems) {
			const labels = item.sources.map((s) =>
				s.type === "recipe" ? s.label : "One-off items",
			);
			const seen = new Set<string>();
			for (const label of labels) {
				if (seen.has(label)) continue;
				seen.add(label);
				pushTo(groups, label, item);
			}
		}
		return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
	}

	// Default: category grouping.
	const groups = new Map<string, GroceryItem[]>();
	for (const item of sortedItems) {
		pushTo(groups, item.category || "Other", item);
	}

	const order = settings.categoryOrder.length
		? settings.categoryOrder
		: [];
	const orderedKeys: string[] = [];
	for (const key of order) {
		if (groups.has(key)) orderedKeys.push(key);
	}
	const remaining = [...groups.keys()]
		.filter((k) => !orderedKeys.includes(k))
		.sort();
	const finalKeys = [...orderedKeys, ...remaining];
	return finalKeys.map((k) => [k, groups.get(k) ?? []]);
}

function pushTo(map: Map<string, GroceryItem[]>, key: string, item: GroceryItem) {
	const arr = map.get(key);
	if (arr) arr.push(item);
	else map.set(key, [item]);
}

/**
 * Arrange items within a grocery section according to the checked-item
 * display setting. Applied at render time (not in {@link groupForDisplay})
 * so auto-collapse and export still see every item.
 */
export function arrangeCheckedItems(
	items: GroceryItem[],
	mode: CheckedItemDisplay,
): GroceryItem[] {
	if (mode === "inline") return items;
	if (mode === "hidden") return items.filter((item) => !item.checked);
	const unchecked = items.filter((item) => !item.checked);
	const checked = items.filter((item) => item.checked);
	return [...unchecked, ...checked];
}
