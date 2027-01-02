const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const ribbon = require("../src/pages-own-ribbon.js");

// The usual Pages tabs, as app.js lists them.
const usual = [
  "home",
  "insert",
  "design",
  "layout",
  "references",
  "mailings",
  "review",
  "view",
  "help",
];

test("with nothing saved the ribbon is the usual one", () => {
  const model = ribbon.read(null, usual);
  assert.deepEqual(ribbon.shown(model, usual), usual);
  assert.deepEqual(model.tabs, []);
});

test("a tab of your own comes with a first group, and commands go into a group", () => {
  const model = ribbon.read(null, usual);
  const key = ribbon.addTab(model, "  My   tools ", usual);
  assert.equal(key, "own-t1");
  assert.equal(ribbon.tabOf(model, key).name, "My tools");
  assert.deepEqual(ribbon.shown(model, usual), [...usual, "own-t1"]);
  assert.equal(ribbon.addCommand(model, key, "g1", "Bold"), null);
  assert.equal(
    ribbon.addCommand(model, key, "g1", "Bold"),
    "Bold is already in this group",
  );
  assert.equal(
    ribbon.addCommand(model, "home", "g1", "Bold"),
    "Choose one of your own groups first",
  );
  const second = ribbon.addGroup(model, key, "More");
  assert.equal(second, "g2");
  assert.equal(
    ribbon.addGroup(model, "insert", "No"),
    "Choose one of your own tabs first",
  );
  assert.deepEqual(
    ribbon
      .tabOf(model, key)
      .groups.map((group) => [group.name, group.commands]),
    [
      ["New group", ["Bold"]],
      ["More", []],
    ],
  );
});

test("every tab stays in its place: the usual ones first, then your own, whatever was saved before", () => {
  const moved = { version: 1, order: ["own-t1", "help", "insert", "home"], hidden: [], tabs: [{ id: "t1", name: "Mine", groups: [] }] };
  const model = ribbon.read(JSON.stringify(moved), usual);
  assert.deepEqual(ribbon.shown(model, usual), [...usual, "own-t1"]);
  assert.equal(ribbon.move, undefined);
});

test("a tab of your own has a tick too", () => {
  const model = ribbon.read(null, usual);
  const key = ribbon.addTab(model, "Mine");
  assert.equal(ribbon.setShown(model, key, false), null);
  assert.deepEqual(ribbon.shown(model, usual), usual);
  const again = ribbon.read(JSON.stringify(model), usual);
  assert.deepEqual(again.hidden, [key]);
  assert.equal(ribbon.setShown(again, key, true), null);
  assert.deepEqual(ribbon.shown(again, usual), [...usual, key]);
  ribbon.setShown(again, key, false);
  ribbon.remove(again, { tab: key });
  assert.deepEqual(again.hidden, [], "nothing is left of a tab that was removed");
});

test("the usual tabs can be hidden and shown again, but Home always stays", () => {
  const model = ribbon.read(null, usual);
  assert.equal(ribbon.setShown(model, "mailings", false), null);
  assert.equal(ribbon.shown(model, usual).includes("mailings"), false);
  assert.equal(
    ribbon.setShown(model, "home", false),
    "Home always stays on the ribbon",
  );
  assert.equal(ribbon.shown(model, usual)[0], "home");
  assert.equal(ribbon.setShown(model, "mailings", true), null);
  assert.deepEqual(ribbon.shown(model, usual), usual);
});

test("only your own tabs and groups can be renamed or removed", () => {
  const model = ribbon.read(null, usual);
  const key = ribbon.addTab(model, "Mine");
  assert.equal(ribbon.rename(model, { tab: key }, "Writing"), null);
  assert.equal(ribbon.rename(model, { tab: key, group: "g1" }, "Words"), null);
  assert.equal(ribbon.rename(model, { tab: key }, "   "), "Write a name");
  assert.equal(
    ribbon.rename(model, { tab: "home" }, "Start"),
    "Only your own tabs and groups can be renamed",
  );
  assert.equal(
    ribbon.remove(model, { tab: "insert" }),
    "Only your own tabs and groups can be removed",
  );
  assert.equal(ribbon.tabOf(model, key).name, "Writing");
  assert.equal(ribbon.remove(model, { tab: key }), null);
  assert.deepEqual(ribbon.shown(model, usual), usual);
});

test("there are limits on how many tabs, groups and commands you can make", () => {
  const model = ribbon.read(null, usual);
  for (let i = 0; i < ribbon.LIMITS.tabs; i++)
    assert.match(ribbon.addTab(model, `Tab ${i}`, usual), /^own-t\d+$/);
  assert.equal(
    ribbon.addTab(model, "One too many", usual),
    "You can have up to 10 tabs of your own",
  );
  for (let i = 1; i < ribbon.LIMITS.groups; i++)
    ribbon.addGroup(model, "own-t1", `Group ${i}`);
  assert.equal(
    ribbon.addGroup(model, "own-t1", "Too many"),
    "A tab can hold up to 12 groups",
  );
  for (let i = 0; i < ribbon.LIMITS.commands; i++)
    ribbon.addCommand(model, "own-t1", "g1", `Command ${i}`);
  assert.equal(
    ribbon.addCommand(model, "own-t1", "g1", "Another"),
    "A group can hold up to 24 commands",
  );
});

test("saved choices are read back exactly, and anything damaged is left out", () => {
  const model = ribbon.read(null, usual);
  const key = ribbon.addTab(model, "Mine");
  ribbon.addCommand(model, key, "g1", "Bold");
  ribbon.setShown(model, "help", false);
  assert.deepEqual(ribbon.read(JSON.stringify(model), usual), model);

  const damaged = {
    version: 1,
    order: ["own-t1", "nowhere", "home", "home"],
    hidden: ["home", "mailings", "own-t1", "nowhere"],
    tabs: [
      {
        id: "t1",
        name: "Good",
        groups: [
          {
            id: "g1",
            name: "Words",
            commands: ["Bold", "Bold", " padded", 7, "x".repeat(81)],
          },
        ],
      },
      { id: "t1", name: "Same id", groups: [] },
      { id: "BAD ID", name: "Bad", groups: [] },
      { id: "t3", name: "   ", groups: [] },
      {
        id: "t4",
        name: "Groups go wrong",
        groups: [
          { id: "g1", name: "" },
          null,
          { id: "g2", name: "Kept", commands: "Bold" },
        ],
      },
    ],
  };
  const back = ribbon.read(JSON.stringify(damaged), usual);
  assert.deepEqual(
    back.tabs.map((tab) => tab.id),
    ["t1", "t4"],
  );
  assert.deepEqual(back.tabs[0].groups[0].commands, ["Bold"]);
  assert.deepEqual(back.tabs[1].groups, [
    { id: "g2", name: "Kept", commands: [] },
  ]);
  assert.deepEqual(back.hidden, ["mailings", "own-t1"]);
  for (const raw of [
    "not json",
    "[]",
    "null",
    JSON.stringify({ version: 2, tabs: [] }),
  ]) {
    assert.deepEqual(
      ribbon.read(raw, usual),
      { version: 1, hidden: [], tabs: [] },
      raw,
    );
  }
});

test("a tab name that is too long is cut short", () => {
  const model = ribbon.read(null, usual);
  const key = ribbon.addTab(model, "n".repeat(90), usual);
  assert.equal(ribbon.tabOf(model, key).name.length, ribbon.LIMITS.name);
});

test("the ribbon is kept on this computer, and a computer that cannot keep it does not break anything", () => {
  const kept = new Map();
  const storage = {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => kept.set(key, value),
  };
  const model = ribbon.load(storage, usual);
  ribbon.addTab(model, "Mine");
  assert.equal(ribbon.save(storage, model), true);
  assert.deepEqual(ribbon.load(storage, usual), model);
  const full = {
    getItem: () => {
      throw new Error("no");
    },
    setItem: () => {
      throw new Error("full");
    },
  };
  assert.equal(ribbon.save(full, model), false);
  assert.deepEqual(ribbon.load(full, usual).tabs, []);
});

test("an empty tab of your own says how to fill it, and a full one draws each group", () => {
  const model = ribbon.read(null, usual);
  const key = ribbon.addTab(model, "Mine");
  const drawn = [];
  const parts = {
    group: (name) => drawn.push(["group", name]) && name,
    button: (place, caption) => drawn.push(["button", place, caption]),
    note: (words) => drawn.push(["note", words]),
  };
  assert.equal(ribbon.draw(model, key, parts), true);
  assert.deepEqual(drawn, [
    [
      "note",
      "Add commands to this tab under File, Options, Customise the ribbon.",
    ],
  ]);
  drawn.length = 0;
  ribbon.addCommand(model, key, "g1", "Bold");
  ribbon.draw(model, key, parts);
  assert.deepEqual(drawn, [
    ["group", "New group"],
    ["button", "New group", "Bold"],
  ]);
  assert.equal(ribbon.draw(model, "home", parts), false);
});

test("the window loads the ribbon code before app.js", () => {
  const page = fs.readFileSync(
    path.join(__dirname, "..", "src", "index.html"),
    "utf8",
  );
  const own = page.indexOf('<script src="pages-own-ribbon.js"></script>');
  assert.ok(own > 0, "pages-own-ribbon.js is not loaded");
  assert.ok(own < page.indexOf('<script src="app.js"></script>'));
});

test("the Developer tab is hidden until somebody shows it, and then stays", () => {
  const tabs = [...usual.slice(0, -1), "developer", "help"];
  const shelf = new Map();
  const storage = {
    getItem: (key) => shelf.get(key) ?? null,
    setItem: (key, value) => void shelf.set(key, value),
  };
  // Nothing saved, and choices that were saved before there was a Developer tab.
  assert.deepEqual(ribbon.shown(ribbon.load(storage, tabs), tabs), usual);
  const old = { version: 1, order: ["insert", "home", "view", "help"], hidden: ["design"], tabs: [] };
  const model = ribbon.read(JSON.stringify(old), tabs);
  assert.equal(ribbon.shown(model, tabs).includes("developer"), false);
  assert.equal(ribbon.setShown(model, "developer", true), null);
  ribbon.save(storage, model);
  assert.equal(JSON.parse(shelf.get(ribbon.STORE)).shown[0], "developer");
  const again = ribbon.load(storage, tabs);
  assert.deepEqual(ribbon.shown(again, tabs).slice(-3), ["view", "developer", "help"]);
  assert.deepEqual(again.hidden, ["design"]);
  assert.equal(ribbon.setShown(again, "developer", false), null);
  ribbon.save(storage, again);
  assert.equal(ribbon.shown(ribbon.load(storage, tabs), tabs).includes("developer"), false);
});
