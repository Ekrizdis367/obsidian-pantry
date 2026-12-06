import { DEFAULT_GI_DICTIONARY } from "./parser/glycemic";
import {
	CategoryOverride,
	CategorySource,
	GroupingMode,
	OneOffItem,
} from "./types";

/** Default vault-relative path for cross-device shopping list state. */
export const DEFAULT_SHOPPING_STATE_PATH = "Pantry/shopping-state.json";

/** Default vault-relative path for cross-device inventory state. */
export const DEFAULT_INVENTORY_STATE_PATH = "Pantry/inventory-state.json";

/** Default vault-relative path for the shared per-shop aisle layout. */
export const DEFAULT_AISLE_LAYOUT_PATH = "Pantry/aisle-layout.json";

/** Shop name used when the device has not chosen one. */
export const DEFAULT_AISLE_SHOP = "Default";

/** One aisle in a shop layout. `parent` nests it under another aisle. */
export interface AisleCategory {
	name: string;
	parent?: string;
}

/** Shared or device-local aisles and name overrides for a single shop. */
export interface AisleShop {
	categories: AisleCategory[];
	overrides: CategoryOverride[];
}

/** Shared layout file: one entry per shop. The active shop is device-local. */
export interface AisleLayout {
	shops: Record<string, AisleShop>;
}

/** Device-local additions, keyed by shop name. */
export interface AisleLocalState {
	shops: Record<string, AisleShop>;
}

export interface PantrySettings {
	/** Folder paths (vault-relative) to scan for recipes. Empty array = entire vault. */
	recipeFolders: string[];
	/** Folder paths (vault-relative) to scan for inventory pages. Empty array = entire vault. */
	inventoryFolders: string[];
	/** Frontmatter property name read to identify an inventory page note (default: "type"). */
	inventoryTypeProperty: string;
	/** The frontmatter value (under `inventoryTypeProperty`) that marks an inventory page (default: "inventory"). */
	inventoryTypeValue: string;
	/** Auto-open notes whose inventory-type frontmatter matches `inventoryTypeValue` in the inventory page view. */
	autoOpenInventoryView: boolean;
	/** Frontmatter property name that marks a recipe as selected for the week. */
	selectionProperty: string;
	/** Heading whose bullet list contains the recipe's ingredients. */
	ingredientsHeading: string;
	/** Heading whose ordered list contains the recipe's cooking steps. */
	instructionsHeading: string;
	/** How items should be grouped in the grocery list view. */
	grouping: GroupingMode;
	/**
	 * How checked grocery items are arranged inside each section:
	 * keep their sort position, move to the bottom, or hide them.
	 */
	checkedItemDisplay: CheckedItemDisplay;
	/** Where each item's category comes from. */
	categorySource: CategorySource;
	/**
	 * Effective aisle order for the active shop: shared layout, then this
	 * device's local additions. Unknown categories appear after these.
	 */
	categoryOrder: string[];
	/** Effective overrides: this device's local matches, then the shared layout. */
	categoryOverrides: CategoryOverride[];
	/** Vault-relative JSON file for shared per-shop aisle orders. */
	aisleLayoutPath: string;
	/** Shop whose aisle order this device uses. Not written to the layout file. */
	activeShop: string;
	/** Shared per-shop aisle orders. Persisted to {@link aisleLayoutPath}, not data.json. */
	aisleLayout: AisleLayout;
	/** Device-local aisles and overrides, keyed by shop. Never written to the layout file. */
	aisleLocal: AisleLocalState;
	/** Effective categories for the active shop, including parent links for nesting. */
	aisleCategories: AisleCategory[];
	/** Auto-collapse a section when its last unchecked item gets checked. */
	autoCollapseCompleted: boolean;
	/** Auto-open notes whose recipe-type frontmatter matches `recipeTypeValue` in the recipe view. */
	autoOpenRecipeView: boolean;
	/** Frontmatter property name read to identify a recipe note (default: "type"). */
	recipeTypeProperty: string;
	/** The frontmatter value (under `recipeTypeProperty`) that marks a recipe (default: "recipe"). */
	recipeTypeValue: string;
	/** Hide the first matching inline body image when the recipe has image frontmatter. */
	suppressInlineRecipeImage: boolean;
	/** How nutrition values are displayed in the recipe view. */
	nutritionDisplay: NutritionDisplay;
	/** When true, writes today's date to a recipe's frontmatter when it's added to the grocery list. */
	trackLastMade: boolean;
	/** Frontmatter property name used to record the last time a recipe was added to the grocery list. */
	lastMadeProperty: string;
	/** When true, increments `cookedCount` whenever `lastMade` is stamped to a new day. */
	trackCookedCount: boolean;
	/** Allergen tags the user wants to be warned about (lowercase). */
	myAllergens: string[];
	/** Recipes cooked within this many days are excluded from the meal recommender. */
	suggestionDayWindow: number;
	/** Default number of suggestions the recommender surfaces. */
	suggestionCount: number;
	/** Master toggle for diabetes-aware features (currently the high-GI ingredient badges). */
	diabeticMode: boolean;
	/** User-editable high-GI dictionary as raw text. One regex per line, `#` comments. */
	giDictionary: string;
	/** When true, the meal-plan note contributes its linked recipes to the grocery list. */
	mealPlanEnabled: boolean;
	/** Vault-relative path of the meal-plan note Pantry reads from and the planner writes to. */
	mealPlanNotePath: string;
	/** Which meal slots appear in the planner grid (subset of Breakfast/Lunch/Dinner/Snacks). */
	mealPlanSlots: string[];
	/** Whether the planner includes Saturday and Sunday in addition to the weekdays. */
	mealPlanIncludeWeekend: boolean;
	/** Frontmatter property read when auto-filling empty planner slots (default: status). */
	autoFillStatusProperty: string;
	/** Allowed numeric status values for auto-fill, lower numbers weighted more heavily. */
	autoFillStatusValues: number[];
	/** Frontmatter property listing which meals a recipe suits (default: meal). */
	autoFillMealProperty: string;
	/**
	 * Optional per-slot aliases for the meal property during auto-fill.
	 * Keys are canonical slot names (Breakfast, Lunch, Dinner, Snacks).
	 * Values are comma-separated match strings (e.g. `"main, dinner"`).
	 * Empty / missing → default slot-name matching (Snacks also matches `snack`).
	 */
	autoFillMealAliases: Record<string, string>;
	/** Default vault-relative folder for recipes imported from a URL. Empty = first recipe folder. */
	importFolder: string;
	/** When true, URL imports download the recipe image into the vault and reference the local copy. */
	downloadImportedImages: boolean;
	/** Vault-relative folder for downloaded recipe images. */
	downloadImportedImagePath: string;
	/** Optional vault note used as the import template. Empty = built-in Pantry template. */
	importTemplatePath: string;
	/**
	 * Extra unit words, one per line as `word: unit`.
	 * The unit is a name Pantry already knows (`tsp`, `cup`, `g`, `ml`).
	 * Empty uses only the built-in spellings, which already cover other languages.
	 */
	unitAliases: string;
	/**
	 * Vault-relative JSON file for one-offs, checks, and collapsed sections.
	 * Lives in the vault (not plugin data.json) so Obsidian Sync / folder sync
	 * keeps shopping list state in sync across devices.
	 */
	shoppingStatePath: string;
	/**
	 * In-memory shopping list runtime state. Persisted to {@link shoppingStatePath}
	 * in the vault — not to plugin data.json.
	 */
	state: PantrySavedState;
	/**
	 * Vault-relative JSON file for the inventory tab's view state (grouping,
	 * filters, collapsed groups, zoom). Item data lives in inventory page
	 * notes themselves, not here. Stored in the vault so Obsidian Sync /
	 * folder sync keeps this in sync across devices.
	 */
	inventoryStatePath: string;
	/**
	 * When true, grocery list lines whose name matches an inventory item with
	 * a have quantity above zero are omitted (name-only match, units ignored).
	 * Items at zero still appear on the list.
	 */
	excludeInStockFromGrocery: boolean;
	/**
	 * In-memory inventory *view* state (grouping/filtering/collapsed sections).
	 * Persisted to {@link inventoryStatePath} in the vault — not to plugin
	 * data.json. Item data itself now lives in inventory page notes, not here.
	 */
	inventoryState: PantrySavedInventoryState;
}

export type NutritionDisplay = "per-serving" | "total";

/** How checked items appear inside each grocery list section. */
export type CheckedItemDisplay = "inline" | "bottom" | "hidden";

export interface PantrySavedState {
	/** One-off shopping items the user has added manually. */
	oneOffs: OneOffItem[];
	/**
	 * Map from item key to checked status. Survives refreshes so that recomputing
	 * the list from recipes doesn't lose the user's progress while shopping.
	 */
	checkedKeys: Record<string, boolean>;
	/**
	 * Map from grouping section name to whether the user has it collapsed.
	 * Missing entries default to expanded.
	 */
	collapsedGroups: Record<string, boolean>;
}

export interface PantrySavedInventoryState {
	/**
	 * Map from group name (section or tag, depending on {@link groupBy}) to
	 * whether the user has it collapsed. Missing entries default to expanded.
	 */
	collapsedGroups: Record<string, boolean>;
	/**
	 * How the overview list is laid out: one combined master list ("flat"),
	 * broken down by the section each item lives in ("section"), or grouped
	 * by tag/indicator ("tag").
	 */
	groupBy: "flat" | "section" | "tag";
	/** Row density multiplier for the inventory view (1 = default size). */
	rowScale: number;
	/** Tags currently selected to filter the overview list. Empty = show all. */
	filterTags: string[];
	/**
	 * Sections (keyed `filePath::sectionName`) currently selected to filter
	 * the overview list, same OR-match/empty-means-all semantics as
	 * {@link filterTags} — a scope filter for "just show me a subset of my
	 * inventory right now".
	 */
	sectionFilter: string[];
	/** Last inventory page selected in "Manage pages" mode (vault path). */
	lastManagedPage: string;
}

export const DEFAULT_CATEGORY_ORDER = [
	"Produce",
	"Herb",
	"Bread",
	"Meat",
	"Seafood",
	"Dairy",
	"Cheese",
	"Egg",
	"Pasta",
	"Grain",
	"Canned",
	"Broth",
	"Sauce",
	"Condiment",
	"Oil",
	"Seasoning",
	"Baking",
	"Pantry",
	"Snack",
	"Frozen",
	"Beverage",
	"Drinks",
	"Alcohol",
	"Foreign",
	"Household",
	"Other",
];

/** Default status values eligible for meal-planner auto-fill (1 = highest priority). */
export const DEFAULT_AUTO_FILL_STATUS_VALUES = [1, 2, 3, 4, 5] as const;

/** Canonical weekday order used by the planner grid and note serializer. */
export const MEAL_PLAN_DAYS = [
	"Monday",
	"Tuesday",
	"Wednesday",
	"Thursday",
	"Friday",
	"Saturday",
	"Sunday",
] as const;

/** All meal slots Pantry understands (display order). */
export const MEAL_PLAN_SLOTS = [
	"Breakfast",
	"Lunch",
	"Dinner",
	"Snacks",
] as const;

/** Default slot selection for new installs (breakfast, lunch, dinner). */
export const DEFAULT_MEAL_PLAN_SLOT_SELECTION = [
	"Breakfast",
	"Lunch",
	"Dinner",
] as const;

/** Marker comment written at the top of planner-managed meal-plan notes. */
export const MEAL_PLAN_MARKER = "<!-- pantry:meal-plan -->";

/**
 * Normalize a user-provided slot list to canonical names in display order.
 * Falls back to {@link DEFAULT_MEAL_PLAN_SLOT_SELECTION} when nothing valid remains.
 */
export function normalizeMealPlanSlots(input: readonly string[]): string[] {
	if (input.length === 0) return [...DEFAULT_MEAL_PLAN_SLOT_SELECTION];
	const wanted = new Set(
		input.map((s) => s.trim().toLowerCase()).filter(Boolean),
	);
	const out = MEAL_PLAN_SLOTS.filter((slot) =>
		wanted.has(slot.toLowerCase()),
	);
	return out.length > 0 ? [...out] : [...DEFAULT_MEAL_PLAN_SLOT_SELECTION];
}

/** Slots active in the planner, in canonical order. */
export function activeMealSlots(settings: PantrySettings): string[] {
	return normalizeMealPlanSlots(settings.mealPlanSlots);
}

/** Default meal-tag matches for a planner slot when no alias override is set. */
export function defaultMealAliasesForSlot(slot: string): string[] {
	const lower = slot.trim().toLowerCase();
	if (lower === "snacks") return ["snack", "snacks"];
	return lower ? [lower] : [];
}

/**
 * Meal-tag strings that make a recipe eligible for `slot` during auto-fill.
 * Uses {@link PantrySettings.autoFillMealAliases} when set; otherwise the
 * default slot-name matches.
 */
export function mealAliasesForSlot(
	settings: PantrySettings,
	slot: string,
): string[] {
	const canonical =
		MEAL_PLAN_SLOTS.find(
			(s) => s.toLowerCase() === slot.trim().toLowerCase(),
		) ?? slot;
	const raw =
		settings.autoFillMealAliases[canonical] ??
		settings.autoFillMealAliases[slot] ??
		"";
	if (typeof raw === "string" && raw.trim()) {
		return [
			...new Set(
				raw
					.split(",")
					.map((s) => s.trim().toLowerCase())
					.filter(Boolean),
			),
		];
	}
	return defaultMealAliasesForSlot(slot);
}

/** Whether a canonical slot name is enabled in the planner. */
export function isMealPlanSlotEnabled(
	settings: PantrySettings,
	slot: string,
): boolean {
	return activeMealSlots(settings).some(
		(s) => s.toLowerCase() === slot.toLowerCase(),
	);
}

/** Weekend day names, dropped from the planner grid unless enabled. */
const MEAL_PLAN_WEEKEND_DAYS = ["Saturday", "Sunday"];

/** Days active given the current settings (drops the weekend when disabled). */
export function activeMealDays(settings: PantrySettings): string[] {
	return settings.mealPlanIncludeWeekend
		? [...MEAL_PLAN_DAYS]
		: MEAL_PLAN_DAYS.filter(
				(d) => !MEAL_PLAN_WEEKEND_DAYS.includes(d),
			);
}

export const DEFAULT_SETTINGS: PantrySettings = {
	recipeFolders: [],
	inventoryFolders: [],
	inventoryTypeProperty: "type",
	inventoryTypeValue: "inventory",
	autoOpenInventoryView: true,
	selectionProperty: "groceryList",
	ingredientsHeading: "Ingredients",
	instructionsHeading: "Instructions",
	grouping: "category",
	checkedItemDisplay: "inline",
	categorySource: "dictionary",
	categoryOrder: [...DEFAULT_CATEGORY_ORDER],
	categoryOverrides: [],
	aisleLayoutPath: DEFAULT_AISLE_LAYOUT_PATH,
	activeShop: DEFAULT_AISLE_SHOP,
	aisleLayout: { shops: {} },
	aisleLocal: { shops: {} },
	aisleCategories: [],
	autoCollapseCompleted: true,
	autoOpenRecipeView: true,
	recipeTypeProperty: "type",
	recipeTypeValue: "recipe",
	suppressInlineRecipeImage: false,
	nutritionDisplay: "per-serving",
	trackLastMade: true,
	lastMadeProperty: "lastMade",
	trackCookedCount: true,
	myAllergens: [],
	suggestionDayWindow: 14,
	suggestionCount: 5,
	diabeticMode: false,
	giDictionary: DEFAULT_GI_DICTIONARY,
	mealPlanEnabled: false,
	mealPlanNotePath: "",
	mealPlanSlots: [...DEFAULT_MEAL_PLAN_SLOT_SELECTION],
	mealPlanIncludeWeekend: false,
	autoFillStatusProperty: "status",
	autoFillStatusValues: [...DEFAULT_AUTO_FILL_STATUS_VALUES],
	autoFillMealProperty: "meal",
	autoFillMealAliases: {},
	importFolder: "",
	importTemplatePath: "",
	unitAliases: "",
	downloadImportedImages: false,
	downloadImportedImagePath: "",
	shoppingStatePath: DEFAULT_SHOPPING_STATE_PATH,
	state: {
		oneOffs: [],
		checkedKeys: {},
		collapsedGroups: {},
	},
	inventoryStatePath: DEFAULT_INVENTORY_STATE_PATH,
	excludeInStockFromGrocery: true,
	inventoryState: {
		collapsedGroups: {},
		groupBy: "flat",
		rowScale: 1,
		filterTags: [],
		sectionFilter: [],
		lastManagedPage: "",
	},
};

/**
 * Frontmatter property names the recipe view reads and writes.
 * Kept as a constant so anywhere we touch frontmatter uses the same keys.
 */
export const RECIPE_FRONTMATTER = {
	type: "type",
	image: "image",
	multiplier: "multiplier",
	servings: "servings",
	calories: "calories",
	protein: "protein",
	fat: "fat",
	carbs: "carbs",
	fiber: "fiber",
	/**
	 * When true, calories/macros in frontmatter are already per serving
	 * (shared with Coach). Absent/false = recipe totals (default).
	 */
	perServing: "perServing",
	diet: "diet",
	allergens: "allergens",
	prepTime: "prepTime",
	cookTime: "cookTime",
	totalTime: "totalTime",
	favorite: "favorite",
	kidsApproved: "kidsApproved",
	cookedCount: "cookedCount",
} as const;
