const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const shortcuts = require("../src/frame/shortcuts.js");
const { groups } = require("../src/pages-shortcuts.js");

// Shortcuts a person changes in the list of shortcuts, kept on this computer.
const press = (key, more = {}) => ({
  key,
  code: "",
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  getModifierState: () => false,
  ...more,
});
const ids = groups.flatMap((group) =>
  group.entries
    .filter(shortcuts.canChange)
    .map((entry) => shortcuts.idOf(group.name, entry)),
);

test("the keys a person presses are written the way the lists write them", () => {
  assert.equal(
    shortcuts.keysFrom(
      press("K", { code: "KeyK", ctrlKey: true, shiftKey: true }),
      false,
    ),
    "Mod+Shift+K",
  );
  assert.equal(
    shortcuts.keysFrom(press("k", { code: "KeyK", metaKey: true }), true),
    "Mod+K",
  );
  assert.equal(
    shortcuts.keysFrom(press("k", { code: "KeyK", ctrlKey: true }), true),
    "Ctrl+K",
  );
  assert.equal(shortcuts.keysFrom(press("F9", { code: "F9" }), false), "F9");
  assert.equal(
    shortcuts.keysFrom(press("F9", { code: "F9", shiftKey: true }), false),
    "Shift+F9",
  );
  // Option on a Mac types a sign, so the place of the key is used.
  assert.equal(
    shortcuts.keysFrom(
      press("ª", { code: "Digit9", metaKey: true, altKey: true }),
      true,
    ),
    "Mod+Alt+9",
  );
  assert.equal(
    shortcuts.keysFrom(
      press(">", { code: "Period", ctrlKey: true, shiftKey: true }),
      false,
    ),
    "Mod+Shift+.",
  );
});

test("a chosen letter follows the keyboard language, the same way it is matched later", () => {
  // On a French keyboard the key in the Q place types A.
  const event = press("a", { code: "KeyQ", ctrlKey: true, altKey: true });
  const keys = shortcuts.keysFrom(event, false);
  assert.equal(keys, "Mod+Alt+A");
  assert.equal(shortcuts.matches(event, keys, false), true);
});

test("every chosen shortcut is pressed again by the same keys", () => {
  const presses = [
    press("K", { code: "KeyK", ctrlKey: true, shiftKey: true }),
    press("!", { code: "Digit1", ctrlKey: true, shiftKey: true }),
    press("F7", { code: "F7", altKey: true }),
    press(";", { code: "Semicolon", ctrlKey: true }),
  ];
  for (const event of presses) {
    const keys = shortcuts.keysFrom(event, false);
    assert.ok(keys, `${event.code} gave no keys`);
    assert.equal(shortcuts.matches(event, keys, false), true, keys);
  }
});

test("keys that would stop a person typing, or that only start a shortcut, are refused", () => {
  assert.equal(shortcuts.keysFrom(press("k", { code: "KeyK" }), false), null);
  assert.equal(
    shortcuts.keysFrom(press("K", { code: "KeyK", shiftKey: true }), false),
    null,
  );
  assert.equal(
    shortcuts.keysFrom(
      press("Control", { code: "ControlLeft", ctrlKey: true }),
      false,
    ),
    null,
  );
  assert.equal(
    shortcuts.keysFrom(
      press("Shift", { code: "ShiftLeft", shiftKey: true }),
      false,
    ),
    null,
  );
  const altGr = press("@", {
    code: "Digit2",
    ctrlKey: true,
    altKey: true,
    getModifierState: (name) => name === "AltGraph",
  });
  assert.equal(shortcuts.keysFrom(altGr, false), null);
});

test("only real shortcuts for commands in the list are read back from this computer", () => {
  const saved = JSON.stringify({
    "Text/Bold": "mod+shift+k",
    "Text/Italic": "Mod+Shift+K",
    "Nowhere/Not a command": "Mod+Alt+Q",
    "Text/Underline": "K",
    "Text/Strikethrough": "bad",
  });
  assert.deepEqual(shortcuts.readOwnKeys(saved, ids), {
    "Text/Bold": "Mod+Shift+K",
  });
  assert.deepEqual(shortcuts.readOwnKeys("not json", ids), {});
  assert.deepEqual(shortcuts.readOwnKeys("[1,2]", ids), {});
  assert.deepEqual(shortcuts.readOwnKeys(null, ids), {});
});

test("keys already used by another command are found, but a command may keep its own keys", () => {
  assert.equal(shortcuts.usedBy("Mod+S", "Text/Bold", groups)?.does, "Save");
  assert.equal(shortcuts.usedBy("Mod+B", "Text/Italic", groups)?.does, "Bold");
  assert.equal(shortcuts.usedBy("mod+b", "Text/Italic", groups)?.does, "Bold");
  assert.equal(shortcuts.usedBy("Mod+B", "Text/Bold", groups), null);
  // Shortcuts for every window, such as the list itself, count too.
  assert.equal(
    shortcuts.usedBy("F1", "Text/Bold", groups)?.does,
    "Show this list",
  );
});

test("commands that the browser or a whole window handles cannot be changed", () => {
  assert.ok(ids.includes("Text/Bold"));
  for (const entry of shortcuts.COMMON)
    assert.equal(shortcuts.canChange(entry), false, entry.does);
  assert.equal(
    shortcuts.canChange({ keys: "Mod+C", does: "Copy", builtIn: true }),
    false,
  );
  assert.equal(
    shortcuts.canChange({ keys: "Mod+K", does: "A link", when: () => true }),
    false,
  );
});

test("every new word in the list of shortcuts is in every language", () => {
  const folder = path.join(__dirname, "..", "src", "window-words");
  const wanted = [
    "Change",
    "Reset",
    "Reset all shortcuts",
    "Press the new keys, or Esc to stop",
    "Those keys already do {name}",
    "Hold Ctrl, Alt or Command with a key, or use a function key",
    "Shortcut changed",
    "The shortcut could not be saved on this computer",
  ];
  const code = fs.readFileSync(
    path.join(__dirname, "..", "src", "frame", "shortcuts.js"),
    "utf8",
  );
  for (const words of wanted)
    assert.ok(
      code.includes(words.replace("{name}", "${other.does}")),
      `${words} is not used`,
    );
  for (const file of fs
    .readdirSync(folder)
    .filter((name) => name.endsWith(".json") && !name.startsWith("en-"))) {
    const shown = JSON.parse(fs.readFileSync(path.join(folder, file), "utf8"));
    for (const words of wanted)
      assert.ok(shown[words], `${file} has no words for ${words}`);
    assert.ok(
      shown["Those keys already do {name}"].includes("{name}"),
      `${file} lost the command's name`,
    );
  }
});
