import {
	Notice,
	Plugin,
	PluginSettingTab,
	Setting,
	TextAreaComponent,
	type SettingDefinitionItem,
} from "obsidian";
import { formatCategoryLines } from "../grocery/aisle-layout";
import { InventoryManager } from "../grocery/inventory-manager";
import { GroceryListManager } from "../grocery/manager";
import {
	formatStatusValuesInput,
	parseStatusValuesInput,
} from "../grocery/meal-plan-fill";
import { RECIPE_TEMPLATE_TOKEN_HINT } from "../importer/default-template";
import {
	DEFAULT_GI_DICTIONARY,
	validateGiDictionary,
} from "../parser/glycemic";
import {
	DEFAULT_AISLE_LAYOUT_PATH,
	DEFAULT_AISLE_SHOP,
	DEFAULT_AUTO_FILL_STATUS_VALUES,
	DEFAULT_CATEGORY_ORDER,
	DEFAULT_INVENTORY_STATE_PATH,
	DEFAULT_SHOPPING_STATE_PATH,
	MEAL_PLAN_SLOTS,
	normalizeMealPlanSlots,
	PantrySettings,
} from "../settings";
import { CategoryOverride } from "../types";

export interface SettingsHost {
	settings: PantrySettings;
	saveSettings(): Promise<void>;
	manager: GroceryListManager;
	inventoryManager: InventoryManager;
	/** Reload shopping list state from the vault (after the path setting changes). */
	reloadShoppingState(): Promise<void>;
	/** Reload inventory state from the vault (after the path setting changes). */
	reloadInventoryState(): Promise<void>;
	/** Switch which shop's shared aisle order this device uses. */
	setActiveShop(name: string): Promise<void>;
	/** Replace the active shop's shared aisles from textarea lines. */
	setSharedCategoriesFromLines(text: string): Promise<void>;
	/** Replace the active shop's shared name overrides. */
	setSharedOverrides(overrides: CategoryOverride[]): Promise<void>;
	/** Replace this device's extra aisles for the active shop. */
	setLocalCategoriesFromLines(text: string): Promise<void>;
	/** Replace this device's name overrides for the active shop. */
	setLocalOverrides(overrides: CategoryOverride[]): Promise<void>;
	/** Restore the active shop's shared aisle order to the built-in list. */
	resetSharedCategories(): Promise<void>;
	/** Reload the shared layout after its vault path changes. */
	reloadAisleLayout(): Promise<void>;
}

/**
 * Declarative settings tab (Obsidian 1.13+).
 * `getSettingDefinitions()` drives UI and settings search.
 */
export class PantrySettingsTab extends PluginSettingTab {
	constructor(
		plugin: Plugin,
		private readonly host: SettingsHost,
	) {
		super(plugin.app, plugin);
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			{
				type: "group",
				items: [
					{
						name: "Recipe folders",
						desc: "Vault-relative folder paths to scan for recipes, one per line. Leave blank to scan the entire vault.",
						render: (setting) => this.wireRecipeFolders(setting),
					},
					{
						name: "Selection property",
						desc: "Frontmatter property that marks a recipe as part of this week's grocery list (boolean).",
						render: (setting) => this.wireSelectionProperty(setting),
					},
					{
						name: "Ingredients heading",
						desc: "Heading that introduces the bullet list of ingredients in each recipe (case-insensitive).",
						render: (setting) => this.wireIngredientsHeading(setting),
					},
					{
						name: "Instructions heading",
						desc: "Heading that introduces the numbered cooking steps in each recipe (case-insensitive).",
						render: (setting) => this.wireInstructionsHeading(setting),
					},
					{
						name: "Default grouping",
						desc: "How items are grouped in the grocery list view.",
						render: (setting) => this.wireGrouping(setting),
					},
					{
						name: "Checked items",
						desc: "How checked-off items appear inside each grocery list section. Also available from the list-checks button on the grocery list.",
						render: (setting) =>
							this.wireCheckedItemDisplay(setting),
					},
					{
						name: "Auto-collapse completed sections",
						desc: "Collapse a section automatically once every item in it is checked off.",
						render: (setting) =>
							this.wireAutoCollapseCompleted(setting),
					},
					{
						name: "Shopping state file",
						desc: "Vault-relative JSON file for one-off items, checks, and collapsed sections. Stored in the vault so it syncs across devices with your notes.",
						render: (setting) =>
							this.wireShoppingStatePath(setting),
					},
					{
						name: "Exclude in-stock from grocery list",
						desc: "Omit grocery lines that match an inventory item with a have quantity above zero (name-only match). When the quantity drops to zero, the item comes back onto the list. Complements #IgnoreIngredient for permanent per-recipe skips.",
						render: (setting) =>
							this.wireExcludeInStockFromGrocery(setting),
					},
					{
						name: "Unit aliases",
						desc: "Extra unit words, one per line as 'word: unit'. The word is what a recipe says. The unit is one Pantry already knows, such as tsp, tbsp, cup, g, or ml. Common spellings in other languages are already recognized.",
						render: (setting) => this.wireUnitAliases(setting),
					},
				],
			},
			{
				type: "group",
				heading: "Inventory",
				items: [
					{
						name: "Inventory folders",
						desc: "Vault-relative folder paths to scan for inventory pages, one per line. Leave blank to scan the entire vault.",
						render: (setting) => this.wireInventoryFolders(setting),
					},
					{
						name: "Inventory type property",
						desc: "The frontmatter property name checked to identify an inventory page note (e.g. `type`, `category`, `kind`).",
						render: (setting) => this.wireInventoryTypeProperty(setting),
					},
					{
						name: "Inventory type value",
						desc: "A note opens as an inventory page when the property above matches this value (case-insensitive).",
						render: (setting) => this.wireInventoryTypeValue(setting),
					},
					{
						name: "Auto-open inventory page view",
						desc: "Open notes whose inventory-type frontmatter matches the property/value above in the inventory page view automatically. Only applies when a note is freshly opened — switching tabs keeps the current view.",
						render: (setting) => this.wireAutoOpenInventoryView(setting),
					},
					{
						name: "Inventory view state file",
						desc: "Vault-relative JSON file for the inventory tab's grouping/filter/zoom preferences. Item data itself lives in your inventory page notes, not here. Stored in the vault so it syncs across devices.",
						render: (setting) =>
							this.wireInventoryStatePath(setting),
					},
				],
			},
			{
				type: "group",
				heading: "Recipe view",
				items: [
					{
						name: "Auto-open recipe view",
						desc: "Open notes whose recipe type matches the property and value below in the recipe view automatically. Only applies when a note is freshly opened — switching tabs keeps the current view.",
						render: (setting) => this.wireAutoOpenRecipeView(setting),
					},
					{
						name: "Recipe type property",
						desc: "The frontmatter property name checked to identify a recipe note (e.g. `type`, `category`, `kind`).",
						render: (setting) => this.wireRecipeTypeProperty(setting),
					},
					{
						name: "Recipe type value",
						desc: "A note opens in the recipe view when the property above matches this value (case-insensitive). Wikilink values like `[[Recipes]]` are matched against their note name.",
						render: (setting) => this.wireRecipeTypeValue(setting),
					},
					{
						name: "Suppress duplicate inline image",
						desc: "When image frontmatter is set, hide the first matching image embedded in the recipe body.",
						render: (setting) =>
							this.wireSuppressInlineRecipeImage(setting),
					},
					{
						name: "Nutrition display",
						desc: "Show nutrition values per serving or as recipe totals. By default frontmatter values are recipe totals (divide by servings). Set `perServing: true` on a recipe when values are already per serving — shared with Coach.",
						render: (setting) => this.wireNutritionDisplay(setting),
					},
					{
						name: "Track last made date",
						desc: "When a recipe is added to the grocery list, write today's date to its frontmatter so you can see the last time you cooked it.",
						render: (setting) => this.wireTrackLastMade(setting),
					},
					{
						name: "Last made property",
						desc: "Frontmatter property used to store the last made date.",
						render: (setting) => this.wireLastMadeProperty(setting),
					},
					{
						name: "Track cooked count",
						desc: "Increment the recipe's `cookedCount` frontmatter when it's added to the grocery list on a new day. Powers the cooking stats leaderboard.",
						render: (setting) => this.wireTrackCookedCount(setting),
					},
				],
			},
			{
				type: "group",
				heading: "Recipe import",
				items: [
					{
						name: "Import folder",
						desc: "Default vault-relative folder for recipes imported from a URL. Leave blank to use the first recipe folder above.",
						render: (setting) => this.wireImportFolder(setting),
					},
					{
						name: "Import template note",
						desc: `Optional vault note used as the import template. Leave blank for the built-in Pantry template. Tokens: ${RECIPE_TEMPLATE_TOKEN_HINT}.`,
						render: (setting) => this.wireImportTemplatePath(setting),
					},
					{
						name: "Download imported images",
						desc: "When importing a recipe from a URL, download its image into the vault and reference the local copy instead of the remote URL.",
						render: (setting) => this.wireDownloadImportedImages(setting),
					},
					{
						name: "Image save location",
						desc: "Vault-relative folder for downloaded recipe images. Leave blank to use the import folder.",
						visible: () => this.host.settings.downloadImportedImages,
						render: (setting) => this.wireImportImageFolder(setting),
					},
				],
			},
			{
				type: "group",
				heading: "Recipe library",
				items: [
					{
						name: "My allergens",
						desc: "Comma-separated allergens to warn about. Recipes with a matching `allergens` frontmatter entry show a red warning.",
						render: (setting) => this.wireMyAllergens(setting),
					},
					{
						name: "Suggestion day window",
						desc: "Recipes cooked within this many days are excluded from the meal recommender. Set to 0 to never exclude.",
						render: (setting) =>
							this.wireSuggestionDayWindow(setting),
					},
					{
						name: "Suggestion count",
						desc: "How many recipes the meal recommender surfaces at once.",
						render: (setting) => this.wireSuggestionCount(setting),
					},
				],
			},
			{
				type: "group",
				heading: "Meal planning",
				items: [
					{
						name: "Auto-sync meal plan to the shopping list",
						desc: "When on, the meal-plan note continuously contributes its linked recipes to the grocery list as you edit the planner. A recipe listed multiple times is counted once per appearance. Off by default — use the add-to-grocery-list button in the planner for a one-time add instead. Clearing the list turns this back off.",
						render: (setting) => this.wireMealPlanEnabled(setting),
					},
					{
						name: "Meal plan note",
						desc: "Vault-relative path of the note the planner reads and writes. The planner creates it if it doesn't exist.",
						render: (setting) => this.wireMealPlanNotePath(setting),
					},
					{
						name: "Planner meal slots",
						desc: "Choose which meals appear in each day. Select dinner only for a dinners-only plan, or enable all four for full weekly meal planning.",
					},
					...MEAL_PLAN_SLOTS.map((slot) => ({
						name: slot,
						render: (setting: Setting) =>
							this.wireMealPlanSlot(setting, slot),
					})),
					{
						name: "Include weekend days",
						desc: "Show weekend days in the planner. Off by default, so the planner covers weekdays only.",
						render: (setting) =>
							this.wireMealPlanIncludeWeekend(setting),
					},
					{
						name: "Auto-fill status property",
						desc: "Optional frontmatter field used when auto-filling empty planner slots. Recipes without this property are still eligible. When present, lower numeric values are weighted more heavily.",
						render: (setting) =>
							this.wireAutoFillStatusProperty(setting),
					},
					{
						name: "Auto-fill status values",
						desc: "Comma-separated numbers eligible for auto-fill when a recipe has a status (e.g. 1, 2, 3, 4, 5). Lower values are weighted more heavily. Recipes with no status are always eligible. Only empty slots are filled; existing picks are never replaced.",
						render: (setting) =>
							this.wireAutoFillStatusValues(setting),
					},
					{
						name: "Auto-fill meal property",
						desc: "Frontmatter list matched against each planner slot. Recipes with no value are eligible for any slot. Optional per-slot aliases below can map tags like main to lunch and dinner.",
						render: (setting) =>
							this.wireAutoFillMealProperty(setting),
					},
					{
						name: "Auto-fill meal aliases",
						desc: "Optional comma-separated meal tags that match each planner slot. Leave blank to use the slot name (Snacks also matches snack).",
					},
					...MEAL_PLAN_SLOTS.map((slot) => ({
						name: `${slot} matches`,
						desc: `Tags that make a recipe eligible for ${slot} (e.g. main, ${slot.toLowerCase()}).`,
						render: (setting: Setting) =>
							this.wireAutoFillMealAlias(setting, slot),
					})),
				],
			},
			{
				type: "group",
				heading: "Diabetic mode",
				items: [
					{
						name: "Enable diabetic mode",
						desc: "Show high glycemic index warnings on ingredients in the recipe view. When off, no diabetic-related UI appears.",
						render: (setting) => this.wireDiabeticMode(setting),
					},
					{
						name: "High glycemic index dictionary",
						desc: "One regex per line, case-insensitive. Lines starting with # are comments. Patterns are matched against ingredient names; matches earn an up-arrow badge in the recipe view. Glycemic index values vary by source - this list is informational, not medical advice.",
						visible: () => this.host.settings.diabeticMode,
						render: (setting) => this.wireGiDictionary(setting),
					},
					{
						name: "Reset glycemic index dictionary",
						desc: "Restore the shipped list of widely-cited high glycemic index foods.",
						visible: () => this.host.settings.diabeticMode,
						render: (setting) => this.wireResetGiDictionary(setting),
					},
				],
			},
			{
				type: "group",
				heading: "Categories",
				items: [
					{
						name: "Category source",
						desc: "Where each item's category comes from. Tag modes use the trailing tag on each ingredient line as the category name.",
						render: (setting) => this.wireCategorySource(setting),
					},
					{
						name: "Active shop",
						desc: "Which shop's aisle order this device uses. Other devices can pick a different shop. A new name starts as a copy of the shop you were just editing.",
						render: (setting) => this.wireActiveShop(setting),
					},
					{
						name: "Aisle layout file",
						desc: "Vault-relative JSON file for shared shop aisle orders and category overrides. Stored in the vault so it syncs across devices with your notes.",
						render: (setting) => this.wireAisleLayoutPath(setting),
					},
					{
						name: "Category order",
						desc: "Shared aisle order for the active shop, one per line. Write a subcategory as 'Parent / Child'. Saved to the aisle layout file. Unknown categories appear after these, alphabetically.",
						render: (setting) => this.wireCategoryOrder(setting),
					},
					{
						name: "Category overrides",
						desc: "Shared rules for the active shop, one per line as 'match: category'. Matches are lowercase substrings of the ingredient name. Saved to the aisle layout file.",
						render: (setting) => this.wireCategoryOverrides(setting),
					},
					{
						name: "Local categories",
						desc: "Extra aisles for this device only, one per line, including 'Parent / Child'. Appended after the shared order and kept out of the synced layout file.",
						render: (setting) => this.wireLocalCategories(setting),
					},
					{
						name: "Local category overrides",
						desc: "Device-only 'match: category' lines for the active shop. A local match wins over the same match in the shared layout.",
						render: (setting) => this.wireLocalOverrides(setting),
					},
					{
						name: "Reset categories",
						desc: "Restore the active shop's shared category order to the built-in list. Local additions on this device are kept.",
						render: (setting) => this.wireResetCategories(setting),
					},
				],
			},
		];
	}

	/** Re-render after structural setting changes. */
	private reloadSettings(): void {
		this.update();
	}

	private wireRecipeFolders(setting: Setting): void {
		setting.addTextArea((ta) => configureFoldersTextarea(ta, this.host));
	}

	private wireSelectionProperty(setting: Setting): void {
		setting.addText((text) =>
			text
				.setPlaceholder("Property name")
				.setValue(this.host.settings.selectionProperty)
				.onChange(async (value) => {
					this.host.settings.selectionProperty =
						value.trim() || "groceryList";
					await this.host.saveSettings();
				}),
		);
	}

	private wireIngredientsHeading(setting: Setting): void {
		setting.addText((text) =>
			text
				.setPlaceholder("Ingredients")
				.setValue(this.host.settings.ingredientsHeading)
				.onChange(async (value) => {
					this.host.settings.ingredientsHeading =
						value.trim() || "Ingredients";
					await this.host.saveSettings();
				}),
		);
	}

	private wireInstructionsHeading(setting: Setting): void {
		setting.addText((text) =>
			text
				.setPlaceholder("Instructions")
				.setValue(this.host.settings.instructionsHeading)
				.onChange(async (value) => {
					this.host.settings.instructionsHeading =
						value.trim() || "Instructions";
					await this.host.saveSettings();
				}),
		);
	}

	private wireGrouping(setting: Setting): void {
		setting.addDropdown((dd) =>
			dd
				.addOptions({
					category: "By category",
					recipe: "By recipe",
					none: "Flat list",
				})
				.setValue(this.host.settings.grouping)
				.onChange(async (value) => {
					this.host.settings.grouping =
						value as PantrySettings["grouping"];
					await this.host.saveSettings();
					this.host.manager.trigger("changed");
				}),
		);
	}

	private wireCheckedItemDisplay(setting: Setting): void {
		setting.addDropdown((dd) =>
			dd
				.addOptions({
					inline: "Keep in place",
					bottom: "Move to bottom",
					hidden: "Hide checked",
				})
				.setValue(this.host.settings.checkedItemDisplay)
				.onChange(async (value) => {
					this.host.settings.checkedItemDisplay =
						value as PantrySettings["checkedItemDisplay"];
					await this.host.saveSettings();
					this.host.manager.trigger("changed");
				}),
		);
	}

	private wireAutoCollapseCompleted(setting: Setting): void {
		setting.addToggle((toggle) =>
			toggle
				.setValue(this.host.settings.autoCollapseCompleted)
				.onChange(async (value) => {
					this.host.settings.autoCollapseCompleted = value;
					await this.host.saveSettings();
				}),
		);
	}

	private wireShoppingStatePath(setting: Setting): void {
		setting.addText((text) =>
			text
				.setPlaceholder(DEFAULT_SHOPPING_STATE_PATH)
				.setValue(this.host.settings.shoppingStatePath)
				.onChange(async (value) => {
					const next = value.trim() || DEFAULT_SHOPPING_STATE_PATH;
					if (next === this.host.settings.shoppingStatePath) return;
					this.host.settings.shoppingStatePath = next;
					await this.host.saveSettings();
					await this.host.reloadShoppingState();
					await this.host.manager.refresh();
				}),
		);
	}

	private wireInventoryStatePath(setting: Setting): void {
		setting.addText((text) =>
			text
				.setPlaceholder(DEFAULT_INVENTORY_STATE_PATH)
				.setValue(this.host.settings.inventoryStatePath)
				.onChange(async (value) => {
					const next = value.trim() || DEFAULT_INVENTORY_STATE_PATH;
					if (next === this.host.settings.inventoryStatePath) return;
					this.host.settings.inventoryStatePath = next;
					await this.host.saveSettings();
					await this.host.reloadInventoryState();
					await this.host.inventoryManager.refresh();
					this.host.manager.reapplyInventoryFilter();
				}),
		);
	}

	private wireInventoryFolders(setting: Setting): void {
		setting.addTextArea((ta) => {
			ta.setPlaceholder("One folder path per line");
			ta.setValue(this.host.settings.inventoryFolders.join("\n"));
			ta.onChange(async (value) => {
				this.host.settings.inventoryFolders = value
					.split(/\r?\n/)
					.map((line) => line.trim())
					.filter(Boolean);
				await this.host.saveSettings();
				await this.host.inventoryManager.refresh();
			});
			ta.inputEl.rows = 4;
		});
	}

	private wireInventoryTypeProperty(setting: Setting): void {
		setting.addText((text) =>
			text
				.setPlaceholder("Type")
				.setValue(this.host.settings.inventoryTypeProperty)
				.onChange(async (value) => {
					this.host.settings.inventoryTypeProperty = value.trim() || "type";
					await this.host.saveSettings();
					await this.host.inventoryManager.refresh();
				}),
		);
	}

	private wireInventoryTypeValue(setting: Setting): void {
		setting.addText((text) =>
			text
				.setPlaceholder("Inventory")
				.setValue(this.host.settings.inventoryTypeValue)
				.onChange(async (value) => {
					this.host.settings.inventoryTypeValue = value.trim() || "inventory";
					await this.host.saveSettings();
					await this.host.inventoryManager.refresh();
				}),
		);
	}

	private wireAutoOpenInventoryView(setting: Setting): void {
		setting.addToggle((toggle) =>
			toggle
				.setValue(this.host.settings.autoOpenInventoryView)
				.onChange(async (value) => {
					this.host.settings.autoOpenInventoryView = value;
					await this.host.saveSettings();
				}),
		);
	}

	private wireUnitAliases(setting: Setting): void {
		setting.addTextArea((ta) => {
			ta.setPlaceholder("Tl: tsp");
			ta.setValue(this.host.settings.unitAliases);
			ta.onChange(async (value) => {
				this.host.settings.unitAliases = value;
				await this.host.saveSettings();
				await this.host.manager.refresh();
			});
			ta.inputEl.rows = 4;
		});
	}

	private wireExcludeInStockFromGrocery(setting: Setting): void {
		setting.addToggle((toggle) =>
			toggle
				.setValue(this.host.settings.excludeInStockFromGrocery)
				.onChange(async (value) => {
					this.host.settings.excludeInStockFromGrocery = value;
					await this.host.saveSettings();
					this.host.manager.reapplyInventoryFilter();
				}),
		);
	}

	private wireAutoOpenRecipeView(setting: Setting): void {
		setting.addToggle((toggle) =>
			toggle
				.setValue(this.host.settings.autoOpenRecipeView)
				.onChange(async (value) => {
					this.host.settings.autoOpenRecipeView = value;
					await this.host.saveSettings();
				}),
		);
	}

	private wireRecipeTypeProperty(setting: Setting): void {
		setting.addText((text) =>
			text
				.setPlaceholder("Type")
				.setValue(this.host.settings.recipeTypeProperty)
				.onChange(async (value) => {
					this.host.settings.recipeTypeProperty =
						value.trim() || "type";
					await this.host.saveSettings();
				}),
		);
	}

	private wireRecipeTypeValue(setting: Setting): void {
		setting.addText((text) =>
			text
				.setPlaceholder("Recipe")
				.setValue(this.host.settings.recipeTypeValue)
				.onChange(async (value) => {
					this.host.settings.recipeTypeValue =
						value.trim() || "recipe";
					await this.host.saveSettings();
				}),
		);
	}

	private wireSuppressInlineRecipeImage(setting: Setting): void {
		setting.addToggle((toggle) =>
			toggle
				.setValue(this.host.settings.suppressInlineRecipeImage)
				.onChange(async (value) => {
					this.host.settings.suppressInlineRecipeImage = value;
					await this.host.saveSettings();
				}),
		);
	}

	private wireNutritionDisplay(setting: Setting): void {
		setting.addDropdown((dd) =>
			dd
				.addOptions({
					"per-serving": "Per serving",
					total: "Total",
				})
				.setValue(this.host.settings.nutritionDisplay)
				.onChange(async (value) => {
					this.host.settings.nutritionDisplay =
						value as PantrySettings["nutritionDisplay"];
					await this.host.saveSettings();
				}),
		);
	}

	private wireTrackLastMade(setting: Setting): void {
		setting.addToggle((toggle) =>
			toggle
				.setValue(this.host.settings.trackLastMade)
				.onChange(async (value) => {
					this.host.settings.trackLastMade = value;
					await this.host.saveSettings();
				}),
		);
	}

	private wireLastMadeProperty(setting: Setting): void {
		setting.addText((text) =>
			text
				.setPlaceholder("Property name")
				.setValue(this.host.settings.lastMadeProperty)
				.onChange(async (value) => {
					this.host.settings.lastMadeProperty =
						value.trim() || "lastMade";
					await this.host.saveSettings();
				}),
		);
	}

	private wireTrackCookedCount(setting: Setting): void {
		setting.addToggle((toggle) =>
			toggle
				.setValue(this.host.settings.trackCookedCount)
				.onChange(async (value) => {
					this.host.settings.trackCookedCount = value;
					await this.host.saveSettings();
				}),
		);
	}

	private wireImportFolder(setting: Setting): void {
		setting.addText((text) =>
			text
				.setPlaceholder("Recipes")
				.setValue(this.host.settings.importFolder)
				.onChange(async (value) => {
					this.host.settings.importFolder = value.trim();
					await this.host.saveSettings();
				}),
		);
	}

	private wireImportTemplatePath(setting: Setting): void {
		setting.addText((text) =>
			text
				.setPlaceholder("Templates/Pantry recipe.md")
				.setValue(this.host.settings.importTemplatePath)
				.onChange(async (value) => {
					this.host.settings.importTemplatePath = value.trim();
					await this.host.saveSettings();
				}),
		);
	}

	private wireDownloadImportedImages(setting: Setting): void {
		setting.addToggle((toggle) =>
			toggle
				.setValue(this.host.settings.downloadImportedImages)
				.onChange(async (value) => {
					this.host.settings.downloadImportedImages = value;
					await this.host.saveSettings();
					this.reloadSettings();
				}),
		);
	}

	private wireImportImageFolder(setting: Setting): void {
		setting.addText((text) =>
			text
				.setPlaceholder("Attachments/recipe-images")
				.setValue(this.host.settings.downloadImportedImagePath)
				.onChange(async (value) => {
					this.host.settings.downloadImportedImagePath = value.trim();
					await this.host.saveSettings();
				}),
		);
	}

	private wireMyAllergens(setting: Setting): void {
		setting.addText((text) =>
			text
				.setPlaceholder("Comma-separated list")
				.setValue(this.host.settings.myAllergens.join(", "))
				.onChange(async (value) => {
					this.host.settings.myAllergens = value
						.split(",")
						.map((s) => s.trim().toLowerCase())
						.filter(Boolean);
					await this.host.saveSettings();
					this.host.manager.trigger("changed");
				}),
		);
	}

	private wireSuggestionDayWindow(setting: Setting): void {
		setting.addText((text) =>
			text
				.setPlaceholder("14")
				.setValue(String(this.host.settings.suggestionDayWindow))
				.onChange(async (value) => {
					const n = Number(value);
					if (Number.isFinite(n) && n >= 0) {
						this.host.settings.suggestionDayWindow = Math.round(n);
						await this.host.saveSettings();
					}
				}),
		);
	}

	private wireSuggestionCount(setting: Setting): void {
		setting.addText((text) =>
			text
				.setPlaceholder("5")
				.setValue(String(this.host.settings.suggestionCount))
				.onChange(async (value) => {
					const n = Number(value);
					if (Number.isFinite(n) && n >= 1) {
						this.host.settings.suggestionCount = Math.round(n);
						await this.host.saveSettings();
					}
				}),
		);
	}

	private wireMealPlanEnabled(setting: Setting): void {
		setting.addToggle((toggle) =>
			toggle
				.setValue(this.host.settings.mealPlanEnabled)
				.onChange(async (value) => {
					this.host.settings.mealPlanEnabled = value;
					await this.host.saveSettings();
					await this.host.manager.refresh();
				}),
		);
	}

	private wireMealPlanNotePath(setting: Setting): void {
		setting.addText((text) =>
			text
				.setPlaceholder("Meal-plan.md")
				.setValue(this.host.settings.mealPlanNotePath)
				.onChange(async (value) => {
					this.host.settings.mealPlanNotePath = value.trim();
					await this.host.saveSettings();
					await this.host.manager.refresh();
				}),
		);
	}

	private wireMealPlanSlot(setting: Setting, slot: string): void {
		setting.addToggle((toggle) => {
			toggle.setValue(
				this.host.settings.mealPlanSlots.some(
					(s) => s.toLowerCase() === slot.toLowerCase(),
				),
			);
			toggle.onChange(async (enabled) => {
				const current = new Set(
					this.host.settings.mealPlanSlots.map((s) =>
						s.toLowerCase(),
					),
				);
				const key = slot.toLowerCase();
				if (enabled) {
					current.add(key);
				} else {
					if (current.size <= 1) {
						new Notice("Keep at least one meal slot enabled.");
						toggle.setValue(true);
						return;
					}
					current.delete(key);
				}
				this.host.settings.mealPlanSlots = normalizeMealPlanSlots(
					[...MEAL_PLAN_SLOTS].filter((s) =>
						current.has(s.toLowerCase()),
					),
				);
				await this.host.saveSettings();
			});
		});
	}

	private wireMealPlanIncludeWeekend(setting: Setting): void {
		setting.addToggle((toggle) =>
			toggle
				.setValue(this.host.settings.mealPlanIncludeWeekend)
				.onChange(async (value) => {
					this.host.settings.mealPlanIncludeWeekend = value;
					await this.host.saveSettings();
				}),
		);
	}

	private wireAutoFillStatusProperty(setting: Setting): void {
		setting.addText((text) =>
			text
				.setPlaceholder("Property name")
				.setValue(this.host.settings.autoFillStatusProperty)
				.onChange(async (value) => {
					this.host.settings.autoFillStatusProperty =
						value.trim() || "status";
					await this.host.saveSettings();
				}),
		);
	}

	private wireAutoFillStatusValues(setting: Setting): void {
		setting.addText((text) =>
			text
				.setPlaceholder("1, 2, 3, 4, 5")
				.setValue(
					formatStatusValuesInput(
						this.host.settings.autoFillStatusValues,
					),
				)
				.onChange(async (value) => {
					const parsed = parseStatusValuesInput(value);
					this.host.settings.autoFillStatusValues =
						parsed.length > 0
							? parsed
							: [...DEFAULT_AUTO_FILL_STATUS_VALUES];
					await this.host.saveSettings();
				}),
		);
	}

	private wireAutoFillMealProperty(setting: Setting): void {
		setting.addText((text) =>
			text
				.setPlaceholder("Property name")
				.setValue(this.host.settings.autoFillMealProperty)
				.onChange(async (value) => {
					this.host.settings.autoFillMealProperty =
						value.trim() || "meal";
					await this.host.saveSettings();
				}),
		);
	}

	private wireAutoFillMealAlias(setting: Setting, slot: string): void {
		const placeholder =
			slot.toLowerCase() === "snacks"
				? "snack, snacks"
				: slot.toLowerCase();
		setting.addText((text) =>
			text
				.setPlaceholder(placeholder)
				.setValue(this.host.settings.autoFillMealAliases[slot] ?? "")
				.onChange(async (value) => {
					const trimmed = value.trim();
					if (trimmed) {
						this.host.settings.autoFillMealAliases[slot] = trimmed;
					} else {
						delete this.host.settings.autoFillMealAliases[slot];
					}
					await this.host.saveSettings();
				}),
		);
	}

	private wireDiabeticMode(setting: Setting): void {
		setting.addToggle((toggle) =>
			toggle
				.setValue(this.host.settings.diabeticMode)
				.onChange(async (value) => {
					this.host.settings.diabeticMode = value;
					await this.host.saveSettings();
					this.reloadSettings();
				}),
		);
	}

	private wireGiDictionary(setting: Setting): void {
		const errorEl = setting.settingEl.createDiv({
			cls: "pantry-settings-gi-errors",
		});

		setting.addTextArea((ta) => {
			ta.setValue(this.host.settings.giDictionary);
			ta.inputEl.rows = 12;
			ta.inputEl.addClass("pantry-settings-gi-textarea");
			ta.onChange(async (value) => {
				this.host.settings.giDictionary = value;
				await this.host.saveSettings();
				renderErrors(errorEl, validateGiDictionary(value));
			});
		});

		renderErrors(
			errorEl,
			validateGiDictionary(this.host.settings.giDictionary),
		);
	}

	private wireResetGiDictionary(setting: Setting): void {
		setting.addButton((btn) =>
			btn.setButtonText("Reset").onClick(async () => {
				this.host.settings.giDictionary = DEFAULT_GI_DICTIONARY;
				await this.host.saveSettings();
				this.reloadSettings();
			}),
		);
	}

	private wireCategorySource(setting: Setting): void {
		setting.addDropdown((dd) =>
			dd
				.addOptions({
					dictionary: "Built-in dictionary",
					tag: "Recipe tags",
					"tag-then-dictionary": "Recipe tags, then dictionary",
				})
				.setValue(this.host.settings.categorySource)
				.onChange(async (value) => {
					this.host.settings.categorySource =
						value as PantrySettings["categorySource"];
					await this.host.saveSettings();
					this.host.manager.trigger("changed");
				}),
		);
	}

	private wireActiveShop(setting: Setting): void {
		setting.addText((text) => {
			text
				.setPlaceholder(DEFAULT_AISLE_SHOP)
				.setValue(this.host.settings.activeShop);
			const commit = (): void => {
				const next = text.getValue().trim() || DEFAULT_AISLE_SHOP;
				if (next === this.host.settings.activeShop) return;
				void this.host.setActiveShop(next).then(() => this.reloadSettings());
			};
			text.inputEl.addEventListener("blur", commit);
			text.inputEl.addEventListener("keydown", (evt) => {
				if (evt.key !== "Enter") return;
				evt.preventDefault();
				commit();
			});
		});
	}

	private wireAisleLayoutPath(setting: Setting): void {
		setting.addText((text) => {
			text
				.setPlaceholder(DEFAULT_AISLE_LAYOUT_PATH)
				.setValue(this.host.settings.aisleLayoutPath);
			const commit = (): void => {
				const next = text.getValue().trim() || DEFAULT_AISLE_LAYOUT_PATH;
				if (next === this.host.settings.aisleLayoutPath) return;
				this.host.settings.aisleLayoutPath = next;
				void this.host.saveSettings().then(async () => {
					await this.host.reloadAisleLayout();
					this.reloadSettings();
				});
			};
			text.inputEl.addEventListener("blur", commit);
			text.inputEl.addEventListener("keydown", (evt) => {
				if (evt.key !== "Enter") return;
				evt.preventDefault();
				commit();
			});
		});
	}

	private wireCategoryOrder(setting: Setting): void {
		setting.addTextArea((ta) => {
			ta.setPlaceholder(DEFAULT_CATEGORY_ORDER.join("\n"));
			ta.setValue(formatCategoryLines(this.sharedShopCategories()));
			ta.onChange(async (value) => {
				await this.host.setSharedCategoriesFromLines(value);
			});
			ta.inputEl.rows = 6;
		});
	}

	private wireCategoryOverrides(setting: Setting): void {
		setting.addTextArea((ta) => {
			ta.setPlaceholder("Match: category, one per line");
			ta.setValue(formatOverrideLines(this.sharedShopOverrides()));
			ta.onChange(async (value) => {
				await this.host.setSharedOverrides(parseOverrideLines(value));
			});
			ta.inputEl.rows = 6;
		});
	}

	private wireLocalCategories(setting: Setting): void {
		setting.addTextArea((ta) => {
			ta.setPlaceholder("One aisle per line");
			const local = this.host.settings.aisleLocal.shops[this.host.settings.activeShop];
			ta.setValue(formatCategoryLines(local?.categories ?? []));
			ta.onChange(async (value) => {
				await this.host.setLocalCategoriesFromLines(value);
			});
			ta.inputEl.rows = 4;
		});
	}

	private wireLocalOverrides(setting: Setting): void {
		setting.addTextArea((ta) => {
			ta.setPlaceholder("Match: category, one per line");
			const local = this.host.settings.aisleLocal.shops[this.host.settings.activeShop];
			ta.setValue(formatOverrideLines(local?.overrides ?? []));
			ta.onChange(async (value) => {
				await this.host.setLocalOverrides(parseOverrideLines(value));
			});
			ta.inputEl.rows = 4;
		});
	}

	private wireResetCategories(setting: Setting): void {
		setting.addButton((btn) =>
			btn.setButtonText("Reset").onClick(async () => {
				await this.host.resetSharedCategories();
				this.reloadSettings();
			}),
		);
	}

	private sharedShopCategories(): { name: string; parent?: string }[] {
		return this.host.settings.aisleLayout.shops[this.host.settings.activeShop]?.categories ?? [];
	}

	private sharedShopOverrides(): CategoryOverride[] {
		return this.host.settings.aisleLayout.shops[this.host.settings.activeShop]?.overrides ?? [];
	}
}

function formatOverrideLines(overrides: readonly CategoryOverride[]): string {
	return overrides.map((override) => `${override.match}: ${override.category}`).join("\n");
}

function parseOverrideLines(value: string): CategoryOverride[] {
	return value
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter(Boolean)
		.map((line) => {
			const idx = line.indexOf(":");
			if (idx === -1) return null;
			const match = line.slice(0, idx).trim();
			const category = line.slice(idx + 1).trim();
			if (!match || !category) return null;
			return { match, category };
		})
		.filter((override): override is CategoryOverride => override !== null);
}

function renderErrors(container: HTMLElement, errors: readonly string[]): void {
	container.empty();
	if (errors.length === 0) return;
	container.createDiv({
		cls: "pantry-settings-gi-errors-title",
		text: `${errors.length} invalid pattern${errors.length === 1 ? "" : "s"} (skipped):`,
	});
	const list = container.createEl("ul", {
		cls: "pantry-settings-gi-errors-list",
	});
	for (const err of errors) {
		list.createEl("li", { text: err });
	}
}

function configureFoldersTextarea(
	ta: TextAreaComponent,
	host: SettingsHost,
): void {
	ta.setPlaceholder("One folder path per line");
	ta.setValue(host.settings.recipeFolders.join("\n"));
	ta.onChange(async (value) => {
		host.settings.recipeFolders = value
			.split(/\r?\n/)
			.map((line) => line.trim())
			.filter(Boolean);
		await host.saveSettings();
	});
	ta.inputEl.rows = 4;
}
