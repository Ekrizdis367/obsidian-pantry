import assert from "node:assert/strict";
import { test } from "node:test";
import { buildGroceryList } from "../src/grocery/aggregator";
import { ingredientKey, parseIngredientLine } from "../src/parser/ingredient";
import { parseInventoryItemLine } from "../src/parser/inventory";
import { unitAliasConflicts } from "../src/parser/units";
import { RecipeIngredient } from "../src/types";
import { testSettings } from "./fake-vault";

function parsed(line: string, aliases = "") {
	const result = parseIngredientLine(line, aliases);
	assert.ok(result, line);
	return result;
}

function ingredient(line: string, aliases = ""): RecipeIngredient {
	return { ...parsed(line, aliases), sourcePath: "Recipes/R.md", sourceName: "R" };
}

function grocery(lines: string[], aliases = "", checked: Record<string, boolean> = {}) {
	return buildGroceryList({
		recipeIngredients: lines.map((line) => ingredient(line, aliases)),
		oneOffs: [],
		settings: testSettings({ unitAliases: aliases }),
		checkedKeys: checked,
	});
}

test("built-in unit words do not disagree with each other", () => {
	assert.deepEqual(unitAliasConflicts(), []);
});

test("english measures keep their canonical names", () => {
	assert.equal(parsed("2 cups flour").unit, "cup");
	assert.equal(parsed("2 cups flour").quantity, 2);
	assert.equal(parsed("1 c flour").unit, "cup");
	assert.equal(parsed("1 fl oz milk").unit, "fl oz");
	assert.equal(parsed("1 fluid ounce milk").name, "milk");
	assert.equal(parsed("a pinch of salt").unit, "pinch");
	assert.equal(parsed("1 whole onion").unit, "");
	assert.equal(parsed("1 whole onion").name, "onion");
	assert.equal(parsed("1 large onion").unit, "");
	assert.equal(parsed("1 large onion").name, "large onion");
	assert.equal(parsed("1 t salt").name, "t salt");
	assert.equal(parsed("2 blorb sugar").name, "blorb sugar");
});

test("spoon and cup words from other languages share a unit", () => {
	assert.deepEqual(
		[parsed("2 tl suiker").unit, parsed("2 tl suiker").name],
		["tsp", "suiker"],
	);
	assert.equal(parsed("1 EL Zucker").unit, "tbsp");
	assert.equal(parsed("1 Teelöffel Zucker").unit, "tsp");
	assert.equal(parsed("1 tasse de farine").unit, "cup");
	assert.equal(parsed("1 tasse de farine").name, "farine");
	assert.equal(parsed("1 tasse d'huile").name, "huile");
	assert.equal(parsed("1 cuillère à café de sucre").unit, "tsp");
	assert.equal(parsed("1 cuillère à café de sucre").name, "sucre");
	assert.equal(parsed("1 c. à s. farine").unit, "tbsp");
	assert.equal(parsed("1 colher de chá de sal").unit, "tsp");
	assert.equal(parsed("1 colher de chá de sal").name, "sal");
	assert.equal(parsed("1 łyżeczka cukru").unit, "tsp");
	assert.equal(parsed("1 cucharada azúcar").unit, "tbsp");
	assert.equal(parsed("1 cucchiaino di sale").name, "sale");
	assert.equal(parsed("1 ч. л. сахара").unit, "tsp");
	assert.equal(parsed("1 ч. л. сахара").name, "сахара");
	assert.equal(parsed("1 ст. л. сахара").unit, "tbsp");
	assert.equal(parsed("1 小さじ 醤油").unit, "tsp");
	assert.equal(parsed("2茶匙糖").unit, "tsp");
	assert.equal(parsed("2茶匙糖").name, "糖");
	assert.equal(parsed("1 큰술 간장").unit, "tbsp");
	assert.equal(parsed("1 κουταλάκι του γλυκού ζάχαρη").unit, "tsp");
	assert.equal(parsed("1 su bardağı süt").unit, "cup");
	assert.equal(parsed("1 gousse d'ail").unit, "clove");
	assert.equal(parsed("1 Messerspitze Salz").unit, "pinch");
	assert.equal(parsed("1 krm salt").unit, "ml");
	assert.equal(parsed("1 cc water").unit, "ml");
	assert.equal(parsed("1 pfund mehl").unit, "pfund");
	assert.equal(parsed("1 etto farina").unit, "etto");
	assert.equal(parsed("1 ons bloem").unit, "ons");
});

test("a settings alias overrides a built-in word and ignores an unknown target", () => {
	assert.equal(parsed("2 tl sugar", "tl: tbsp").unit, "tbsp");
	assert.equal(parsed("2 skv sugar", "skv: teaspoon").unit, "tsp");
	assert.equal(parsed("2 skv sugar", "skv: nope").name, "skv sugar");
	assert.equal(parsed("1 cuillère à café sucre", "cuillère à café: tbsp").unit, "tbsp");
});

test("the same unit adds exactly and mixed measures convert", () => {
	const cups = grocery(["1 cup flour", "1 cup flour"]);
	assert.equal(cups.length, 1);
	assert.equal(cups[0]?.quantity, 2);
	assert.equal(cups[0]?.unit, "cup");
	assert.equal(cups[0]?.key, ingredientKey("flour", "cup"));

	const spoons = grocery(["2 tl suiker", "1 tsp suiker"]);
	assert.equal(spoons[0]?.quantity, 3);
	assert.equal(spoons[0]?.unit, "tsp");

	const mixed = grocery(["1 cup milk", "1 tbsp milk"]);
	assert.equal(mixed[0]?.quantity, 255);
	assert.equal(mixed[0]?.unit, "ml");
	assert.equal(mixed[0]?.key, ingredientKey("milk", "ml"));

	const metric = grocery(["1 dl milk", "100 ml milk"]);
	assert.equal(metric[0]?.quantity, 200);
	assert.equal(metric[0]?.unit, "ml");

	const deciliters = grocery(["2 dl milk", "3 dl milk"]);
	assert.equal(deciliters[0]?.quantity, 5);
	assert.equal(deciliters[0]?.unit, "dl");

	const pounds = grocery(["1 lb butter", "1 lb butter"]);
	assert.equal(pounds[0]?.quantity, 2);
	assert.equal(pounds[0]?.unit, "lb");

	const weight = grocery(["1 lb butter", "1 oz butter"]);
	assert.equal(weight[0]?.unit, "g");
	assert.ok(Math.abs((weight[0]?.quantity ?? 0) - 481.942) < 0.001);

	const kilos = grocery(["1 kg flour", "200 g flour"]);
	assert.equal(kilos[0]?.unit, "kg");
	assert.equal(kilos[0]?.quantity, 1.2);

	const fluid = grocery(["2 fl oz milk", "2 fl oz milk"]);
	assert.equal(fluid[0]?.quantity, 4);
	assert.equal(fluid[0]?.unit, "fl oz");

	const cupAndOunces = grocery(["1 cup milk", "8 fl oz milk"]);
	assert.equal(cupAndOunces[0]?.quantity, 480);
	assert.equal(cupAndOunces[0]?.unit, "ml");

	const cloves = grocery(["2 cloves garlic", "1 zehe garlic"]);
	assert.equal(cloves[0]?.quantity, 3);
	assert.equal(cloves[0]?.unit, "clove");

	const separate = grocery(["2 cups flour", "flour"]);
	assert.equal(separate.length, 2);
});

test("a check on any contributing unit stays checked", () => {
	const items = grocery(
		["1 cup flour", "1 tbsp flour"],
		"",
		{ [ingredientKey("flour", "cup")]: true },
	);
	assert.equal(items[0]?.key, ingredientKey("flour", "ml"));
	assert.equal(items[0]?.checked, true);
});

test("inventory markers accept the same unit words", () => {
	assert.equal(parseInventoryItemLine("- Rice (2/5 lb)")?.unit, "lb");
	assert.equal(parseInventoryItemLine("- Sugar (2 tl)")?.unit, "tsp");
	assert.equal(parseInventoryItemLine("- Milk (1 fl oz)")?.unit, "fl oz");
	assert.equal(parseInventoryItemLine("- Sugar (2 茶匙)")?.unit, "tsp");
	assert.equal(parseInventoryItemLine("- Salt (3)")?.unit, "");
	assert.equal(
		parseInventoryItemLine("- Sugar (2 skv)", "skv: tsp")?.unit,
		"tsp",
	);
});
