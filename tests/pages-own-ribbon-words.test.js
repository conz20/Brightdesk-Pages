const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

// Every word of the ribbon window and of a tab of your own is in every language Pages has.
const words = [
  "Customise the ribbon",
  "Ribbon",
  "Change the tabs and make your own",
  "Commands",
  "Find a command",
  "Your ribbon",
  "New tab",
  "New group",
  "Rename",
  "Move up",
  "Move down",
  "Hide",
  "Show",
  "Add",
  "Remove",
  "Name",
  "Close",
  "Cancel",
  "Reset the ribbon",
  "{name} (hidden)",
  "You can have up to {count} tabs of your own",
  "A tab can hold up to {count} groups",
  "A group can hold up to {count} commands",
  "{name} is already in this group",
  "Add commands to this tab under File, Options, Customise the ribbon.",
  "The ribbon could not be saved on this computer",
  "Write a name",
];

test("every word of your own ribbon is in every language", () => {
  const folder = path.join(__dirname, "..", "src", "window-words");
  const files = fs.readdirSync(folder).filter((name) => name.endsWith(".json") && !name.startsWith("en-"));
  assert.ok(files.length >= 51);
  for (const file of files) {
    const shown = JSON.parse(fs.readFileSync(path.join(folder, file), "utf8"));
    for (const phrase of words) {
      assert.ok(shown[phrase], `${file} has no words for ${phrase}`);
      for (const blank of ["{name}", "{count}"]) {
        assert.equal(
          shown[phrase].includes(blank),
          phrase.includes(blank),
          `${file}: ${phrase} keeps ${blank}`,
        );
      }
    }
  }
});

test("the words the ribbon code shows are the words that are translated", () => {
  const source = ["pages-own-ribbon.js", "pages-file.js"]
    .map((name) =>
      fs.readFileSync(path.join(__dirname, "..", "src", name), "utf8"),
    )
    .join("\n");
  for (const phrase of words.filter(
    (one) =>
      !one.includes("{") &&
      !["Show", "Add", "Remove", "Name", "Close", "Cancel"].includes(one),
  )) {
    assert.ok(source.includes(phrase), `${phrase} is not used`);
  }
});
