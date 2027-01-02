// Your own ribbon in Brightdesk Pages: hide or reorder the usual tabs, and make tabs and groups of your own from the
// buttons Pages already has. A button on your own tab presses the real button, so it always does the same thing.
// The choices are kept on this computer and are checked every time they are read back.
((root, factory) => {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.BrightdeskPagesOwnRibbon = api;
})(typeof window === "undefined" ? globalThis : window, () => {
  "use strict";

  const STORE = "brightdesk-pages-ribbon";
  const LIMITS = Object.freeze({
    tabs: 10,
    groups: 12,
    commands: 24,
    name: 40,
    caption: 80,
  });
  const OWN = "own-";
  const ALWAYS = "home";
  // Tabs that are not on the ribbon until somebody shows them. Saved choices name the ones that are shown.
  const OPTIONAL = ["developer"];

  const cleanName = (value) =>
    typeof value === "string"
      ? value.replace(/\s+/g, " ").trim().slice(0, LIMITS.name)
      : "";
  const isId = (value) =>
    typeof value === "string" && /^[a-z0-9]{1,12}$/.test(value);
  const isCaption = (value) =>
    typeof value === "string" &&
    value.trim() === value &&
    value.length > 0 &&
    value.length <= LIMITS.caption;
  const empty = (builtIns) => ({
    version: 1,
    order: [],
    hidden: OPTIONAL.filter((key) => builtIns.includes(key)),
    tabs: [],
  });
  const ownKey = (tab) => OWN + tab.id;
  const isOwnKey = (key) => typeof key === "string" && key.startsWith(OWN);

  // Reads saved choices. Anything that is not a real choice is left out, so a damaged file never breaks the ribbon.
  function read(raw, builtIns) {
    let saved;
    try {
      saved = typeof raw === "string" ? JSON.parse(raw) : raw;
    } catch {
      return empty(builtIns);
    }
    if (
      !saved ||
      typeof saved !== "object" ||
      Array.isArray(saved) ||
      saved.version !== 1
    )
      return empty(builtIns);
    const model = empty(builtIns);
    const tabIds = new Set();
    for (const tab of Array.isArray(saved.tabs) ? saved.tabs : []) {
      if (model.tabs.length >= LIMITS.tabs) break;
      if (!tab || !isId(tab.id) || tabIds.has(tab.id) || !cleanName(tab.name))
        continue;
      tabIds.add(tab.id);
      const groupIds = new Set();
      const groups = [];
      for (const group of Array.isArray(tab.groups) ? tab.groups : []) {
        if (groups.length >= LIMITS.groups) break;
        if (
          !group ||
          !isId(group.id) ||
          groupIds.has(group.id) ||
          !cleanName(group.name)
        )
          continue;
        groupIds.add(group.id);
        const commands = [
          ...new Set(
            (Array.isArray(group.commands) ? group.commands : []).filter(
              isCaption,
            ),
          ),
        ].slice(0, LIMITS.commands);
        groups.push({ id: group.id, name: cleanName(group.name), commands });
      }
      model.tabs.push({ id: tab.id, name: cleanName(tab.name), groups });
    }
    const known = new Set([...builtIns, ...model.tabs.map(ownKey)]);
    model.order = [
      ...new Set(
        (Array.isArray(saved.order) ? saved.order : []).filter((key) =>
          known.has(key),
        ),
      ),
    ];
    model.hidden = [
      ...new Set(
        (Array.isArray(saved.hidden) ? saved.hidden : []).filter(
          (key) => builtIns.includes(key) && key !== ALWAYS,
        ),
      ),
    ];
    const wanted = Array.isArray(saved.shown) ? saved.shown : [];
    for (const key of OPTIONAL) {
      if (!builtIns.includes(key)) continue;
      model.hidden = model.hidden.filter((one) => one !== key);
      if (!wanted.includes(key)) model.hidden.push(key);
      // An order that was saved before this tab was made gets it in its usual place, before Help.
      const help = model.order.indexOf("help");
      if (help >= 0 && !model.order.includes(key))
        model.order.splice(help, 0, key);
    }
    return model;
  }

  // Every tab in its place: the saved order first, then any tab the order does not name yet.
  function arranged(model, builtIns) {
    const all = [...builtIns, ...model.tabs.map(ownKey)];
    return [
      ...model.order.filter((key) => all.includes(key)),
      ...all.filter((key) => !model.order.includes(key)),
    ];
  }
  const shown = (model, builtIns) =>
    arranged(model, builtIns).filter((key) => !model.hidden.includes(key));
  const tabOf = (model, key) =>
    isOwnKey(key)
      ? model.tabs.find((tab) => ownKey(tab) === key) || null
      : null;
  const groupOf = (model, key, groupId) =>
    tabOf(model, key)?.groups.find((group) => group.id === groupId) || null;
  const newId = (taken, letter) => {
    for (let number = 1; ; number += 1)
      if (!taken.some((item) => item.id === `${letter}${number}`))
        return `${letter}${number}`;
  };

  // Changes. Each one changes the model and returns nothing, or returns the words that say why it cannot.
  function addTab(model, name, builtIns) {
    if (model.tabs.length >= LIMITS.tabs)
      return `You can have up to ${LIMITS.tabs} tabs of your own`;
    const tab = {
      id: newId(model.tabs, "t"),
      name: cleanName(name) || "New tab",
      groups: [],
    };
    tab.groups.push({ id: "g1", name: "New group", commands: [] });
    model.tabs.push(tab);
    model.order = arranged(model, builtIns);
    return ownKey(tab);
  }
  function addGroup(model, key, name) {
    const tab = tabOf(model, key);
    if (!tab) return "Choose one of your own tabs first";
    if (tab.groups.length >= LIMITS.groups)
      return `A tab can hold up to ${LIMITS.groups} groups`;
    const group = {
      id: newId(tab.groups, "g"),
      name: cleanName(name) || "New group",
      commands: [],
    };
    tab.groups.push(group);
    return group.id;
  }
  function addCommand(model, key, groupId, caption) {
    const group = groupOf(model, key, groupId);
    if (!group) return "Choose one of your own groups first";
    if (!isCaption(caption)) return "Choose a command first";
    if (group.commands.includes(caption))
      return `${caption} is already in this group`;
    if (group.commands.length >= LIMITS.commands)
      return `A group can hold up to ${LIMITS.commands} commands`;
    group.commands.push(caption);
    return null;
  }
  function rename(model, place, name) {
    const named = cleanName(name);
    if (!named) return "Write a name";
    const target = place.group
      ? groupOf(model, place.tab, place.group)
      : tabOf(model, place.tab);
    if (!target) return "Only your own tabs and groups can be renamed";
    target.name = named;
    return null;
  }
  function remove(model, place) {
    const tab = tabOf(model, place.tab);
    if (!tab) return "Only your own tabs and groups can be removed";
    if (place.command) {
      const group = groupOf(model, place.tab, place.group);
      if (group)
        group.commands = group.commands.filter(
          (caption) => caption !== place.command,
        );
    } else if (place.group)
      tab.groups = tab.groups.filter((group) => group.id !== place.group);
    else {
      model.tabs = model.tabs.filter((one) => one !== tab);
      model.order = model.order.filter((key) => key !== place.tab);
    }
    return null;
  }
  // Moves a tab, group or command one place up (-1) or down (+1).
  function move(model, place, step, builtIns) {
    const swap = (list, index) => {
      const other = index + step;
      if (index < 0 || other < 0 || other >= list.length) return false;
      [list[index], list[other]] = [list[other], list[index]];
      return true;
    };
    if (place.command) {
      const group = groupOf(model, place.tab, place.group);
      return Boolean(
        group && swap(group.commands, group.commands.indexOf(place.command)),
      );
    }
    if (place.group) {
      const tab = tabOf(model, place.tab);
      return Boolean(
        tab &&
        swap(
          tab.groups,
          tab.groups.findIndex((group) => group.id === place.group),
        ),
      );
    }
    const order = arranged(model, builtIns);
    const moved = swap(order, order.indexOf(place.tab));
    if (moved) model.order = order;
    return moved;
  }
  function setShown(model, key, on, builtIns) {
    if (!builtIns.includes(key)) return "Only the usual tabs can be hidden";
    if (key === ALWAYS && !on) return "Home always stays on the ribbon";
    model.hidden = on
      ? model.hidden.filter((one) => one !== key)
      : [...new Set([...model.hidden, key])];
    return null;
  }

  function load(storage, builtIns) {
    try {
      return read(storage.getItem(STORE), builtIns);
    } catch {
      return empty(builtIns);
    }
  }
  function save(storage, model) {
    try {
      const chosen = OPTIONAL.filter((key) => !model.hidden.includes(key));
      const hidden = model.hidden.filter((key) => !OPTIONAL.includes(key));
      storage.setItem(
        STORE,
        JSON.stringify({
          ...model,
          hidden,
          ...(chosen.length ? { shown: chosen } : {}),
        }),
      );
      return true;
    } catch {
      return false;
    }
  }

  // The window that changes the ribbon. env gives it what it needs from Pages:
  //   builtIns, nameOf(key), tabs() -> what frame/ribbon-tree.js reads from every usual tab, model(), changed(model)
  function edit(env) {
    const words = (text) =>
      window.BrightdeskWindowWords
        ? window.BrightdeskWindowWords.say(text)
        : text;
    const make = (tag, props = {}) =>
      Object.assign(document.createElement(tag), props);
    const model = env.model();
    const { create, drawing, groupLines, matching } = window.BrightdeskRibbonTree;
    // What is chosen on the right. `line` is a group or button of a usual tab, which stays as it is.
    let place = { tab: shown(model, env.builtIns)[0] || ALWAYS };
    const pane = make("div", { className: "pages-own-ribbon" });

    const said = make("p", { className: "pages-own-ribbon-said" });
    said.setAttribute("role", "status");
    const tell = (text) => {
      said.textContent = text || "";
    };

    // Left: every command the ribbon has, which can be found by its name.
    const find = make("input", {
      type: "search",
      placeholder: "Find a command",
    });
    find.setAttribute("aria-label", "Find a command");
    const usual = env.tabs();
    const pictures = new Map();
    const catalogue = usual
      .map(({ id, name, groups }) => {
        const offered = groups
          .map((group) => ({
            ...group,
            commands: group.commands.filter(
              ({ kind, caption }) => kind === "button" && isCaption(caption),
            ),
          }))
          .filter((group) => group.commands.length);
        for (const { caption, picture } of offered.flatMap(
          (group) => group.commands,
        ))
          if (!pictures.has(caption)) pictures.set(caption, picture);
        return {
          key: id,
          name,
          picture: drawing("tab"),
          items: groupLines(offered, id),
        };
      })
      .filter((tab) => tab.items.length);
    const commands = create({
      label: "Commands",
      choose: () => update(),
      press: () => add.click(),
    });
    const chosenCommand = () => commands.chosen()?.caption;
    const drawCommands = () => {
      const wanted = find.value.trim();
      commands.draw(matching(catalogue, wanted, words), {
        allOpen: Boolean(wanted),
      });
      update();
    };
    find.addEventListener("input", drawCommands);

    // Right: the ribbon as it will be, with your own tabs, groups and commands under them.
    const tree = create({
      label: "Your ribbon",
      choose: (line) => {
        place = line.place;
        tell("");
        update();
      },
    });
    const keyOf = ({ line, tab, group, command }) =>
      line || [tab, group, command].filter(Boolean).join("/");
    const fixed = (lines, tab) =>
      lines.map((line) => ({
        ...line,
        place: { tab, line: line.key },
        ...(line.items ? { items: fixed(line.items, tab) } : {}),
      }));
    const ownLine = (at, name, picture, items) => ({
      key: keyOf(at),
      name,
      picture,
      place: at,
      ...(items ? { items, isOwn: true } : {}),
    });
    const drawTree = () => {
      tree.draw(
        arranged(model, env.builtIns).map((key) => {
          const tab = tabOf(model, key);
          if (tab)
            return ownLine(
              { tab: key },
              tab.name,
              drawing("tab"),
              tab.groups.map((group) =>
                ownLine(
                  { tab: key, group: group.id },
                  group.name,
                  drawing("group"),
                  group.commands.map((command) =>
                    ownLine(
                      { tab: key, group: group.id, command },
                      command,
                      pictures.get(command) || drawing("button"),
                    ),
                  ),
                ),
              ),
            );
          const isHidden = model.hidden.includes(key);
          const name = env.nameOf(key);
          const groups = usual.find((one) => one.id === key)?.groups || [];
          return {
            key,
            name: isHidden ? `${name} (hidden)` : name,
            isHidden,
            picture: drawing("tab"),
            place: { tab: key },
            items: fixed(groupLines(groups, key), key),
          };
        }),
      );
      tree.choose(keyOf(place));
      if (!tree.chosen()) {
        place = { tab: ALWAYS };
        tree.choose(ALWAYS);
      }
      update();
    };

    const button = (text, act) => {
      const part = make("button", { type: "button", textContent: text });
      part.addEventListener("click", () => {
        const problem = act();
        if (typeof problem === "string") return tell(problem);
        tell("");
        keep();
      });
      return part;
    };
    const keep = () => {
      if (!env.changed(model))
        tell("The ribbon could not be saved on this computer");
      drawTree();
    };
    const add = button("Add", () => {
      const command = chosenCommand();
      const problem = addCommand(model, place.tab, place.group, command);
      if (problem) return problem;
      place = { tab: place.tab, group: place.group, command };
      return null;
    });
    const take = button("Remove", () => {
      const problem = remove(model, place);
      if (problem) return problem;
      place = place.command
        ? { tab: place.tab, group: place.group }
        : place.group
          ? { tab: place.tab }
          : { tab: ALWAYS };
      return null;
    });
    const newTab = button("New tab", () => {
      const key = addTab(model, words("New tab"), env.builtIns);
      if (!isOwnKey(key)) return key;
      tabOf(model, key).groups[0].name = cleanName(words("New group"));
      place = { tab: key, group: "g1" };
      return null;
    });
    const newGroup = button("New group", () => {
      const id = addGroup(model, place.tab, words("New group"));
      if (!isId(id)) return id;
      place = { tab: place.tab, group: id };
      return null;
    });
    const renameButton = make("button", {
      type: "button",
      textContent: "Rename",
    });
    renameButton.addEventListener("click", () => {
      const target = place.group
        ? groupOf(model, place.tab, place.group)
        : tabOf(model, place.tab);
      if (!target) return;
      const field = makePagesField("Name", target.name);
      field.input.maxLength = LIMITS.name;
      field.input.dataset.ownWords = "";
      openPagesDialog({
        title: "Rename",
        content: [field.label],
        action: "Rename",
        onAction: () => {
          const problem = rename(model, place, field.input.value);
          if (problem) return problem;
          return () => {
            keep();
            tree.element.querySelector('[tabindex="0"]')?.focus();
          };
        },
      });
      field.input.select();
    });
    const up = button("Move up", () =>
      move(model, place, -1, env.builtIns) ? null : "",
    );
    const down = button("Move down", () =>
      move(model, place, 1, env.builtIns) ? null : "",
    );
    const showHide = button("Hide", () =>
      setShown(
        model,
        place.tab,
        model.hidden.includes(place.tab),
        env.builtIns,
      ),
    );
    const reset = button("Reset the ribbon", () => {
      Object.assign(model, empty(env.builtIns));
      place = { tab: ALWAYS };
      return null;
    });

    // Buttons that cannot do anything for what is chosen are turned off, so nothing fails by surprise.
    function update() {
      const ownTab = Boolean(tabOf(model, place.tab));
      const builtIn = env.builtIns.includes(place.tab) && !place.line;
      add.disabled = !place.group || !chosenCommand();
      up.disabled = down.disabled = Boolean(place.line);
      take.disabled = !ownTab;
      newGroup.disabled = !ownTab;
      renameButton.disabled = !ownTab || Boolean(place.command);
      showHide.disabled = !builtIn || place.tab === ALWAYS;
      showHide.textContent =
        builtIn && model.hidden.includes(place.tab) ? "Show" : "Hide";
      reset.disabled =
        JSON.stringify(model) === JSON.stringify(empty(env.builtIns));
    }

    const left = make("div", { className: "pages-own-ribbon-column" });
    left.append(make("h3", { textContent: "Commands" }), find, commands.element);
    const middle = make("div", { className: "pages-own-ribbon-middle" });
    middle.append(add, take);
    const right = make("div", { className: "pages-own-ribbon-column" });
    const tools = make("div", { className: "pages-own-ribbon-tools" });
    tools.append(newTab, newGroup, renameButton, up, down, showHide);
    right.append(make("h3", { textContent: "Your ribbon" }), tree.element, tools);
    const foot = make("div", { className: "pages-own-ribbon-foot" });
    foot.append(said, reset);
    pane.append(left, middle, right, foot);

    addStyles();
    drawCommands();
    drawTree();
    const box = openPagesDialog({
      title: "Customise the ribbon",
      content: [pane],
    });
    box.classList.add("pages-own-ribbon-dialog");
    find.focus();
    return box;
  }

  const STYLES = `
html.pages-window .pages-dialog:has(.pages-own-ribbon) { width: min(880px, calc(100vw - 32px)); max-width: none; }
.pages-own-ribbon { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); gap: 12px 16px; margin: 4px 0 8px; }
.pages-own-ribbon h3 { margin: 0 0 6px; font-size: 13px; font-weight: 600; }
.pages-own-ribbon-column { display: grid; grid-template-rows: auto auto 1fr auto; gap: 6px; min-width: 0; }
.pages-own-ribbon input[type="search"] { box-sizing: border-box; width: 100%; height: 30px; padding: 0 9px; }
.pages-own-ribbon .bd-ribbon-tree { width: 100%; max-width: none; height: 340px; margin: 0; overflow: auto; }
.pages-own-ribbon-middle { display: flex; flex-direction: column; justify-content: center; gap: 8px; }
.pages-own-ribbon-tools { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
html.pages-window .pages-own-ribbon-tools button { min-width: 0; }
.pages-own-ribbon button:disabled { opacity: 0.45; cursor: default; }
.pages-own-ribbon-foot { grid-column: 1 / -1; display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 30px; }
.pages-own-ribbon-said { margin: 0; font-size: 13px; }
.pages-own-ribbon-note { margin: 0; padding: 10px 14px; max-width: 420px; font-size: 13px; opacity: 0.8; }
@media (max-width: 640px) { .pages-own-ribbon { grid-template-columns: 1fr; } .pages-own-ribbon-middle { flex-direction: row; } }`;

  function addStyles() {
    if (typeof document === "undefined" || document.getElementById("pages-own-ribbon-styles")) return;
    const style = document.createElement("style");
    style.id = "pages-own-ribbon-styles";
    style.textContent = STYLES;
    document.head.append(style);
  }

  // Draws one of your own tabs. group(name) makes a group and gives back the place for its buttons;
  // button(place, caption) adds a button that presses the real one.
  function draw(model, key, { group, button, note }) {
    const tab = tabOf(model, key);
    if (!tab) return false;
    addStyles();
    const filled = tab.groups.filter((one) => one.commands.length);
    if (!filled.length)
      note(
        "Add commands to this tab under File, Options, Customise the ribbon.",
      );
    for (const one of filled) {
      const place = group(one.name);
      one.commands.forEach((caption) => button(place, caption));
    }
    return true;
  }

  return Object.freeze({
    STORE,
    LIMITS,
    read,
    arranged,
    shown,
    isOwnKey,
    tabOf,
    addTab,
    addGroup,
    addCommand,
    rename,
    remove,
    move,
    setShown,
    load,
    save,
    edit,
    draw,
  });
});
