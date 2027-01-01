"use strict";

// A small formatting bar that appears just above text selected with the mouse, as Word's does, so the
// most used formatting is at hand without going back to the ribbon. Its buttons are made by the same
// pagesTool as the ribbon's and run the same actions, so they keep the selection, track changes and undo
// exactly as the ribbon does. It goes away when the selection does, on typing, scrolling, Escape, or a
// click elsewhere.
(function attachPagesMiniToolbar(root, factory) {
  const mini = factory();
  if (typeof module === "object" && module.exports) module.exports = mini;
  if (root) root.BrightdeskPagesMiniToolbar = mini;
})(
  typeof globalThis === "object" ? globalThis : this,
  function createPagesMiniToolbar() {
    const GAP = 8;
    const MARGIN = 8;
    const LABEL = "Formatting for the selected text";

    /**
     * Where the bar goes: centred above the selection, or below it when there is no room above, and always
     * inside the window. Pure, so it is tested without a window.
     * selection, bar and window are { left, top, width, height } in window pixels; ceiling is the lowest
     * point the bar may not go above (the bottom of the ribbon).
     */
    function placeBar(selection, bar, window, ceiling = 0) {
      const centre = selection.left + selection.width / 2;
      const widest = Math.max(MARGIN, window.width - bar.width - MARGIN);
      const left = Math.round(
        Math.min(Math.max(centre - bar.width / 2, MARGIN), widest),
      );
      const above = selection.top - bar.height - GAP;
      if (above >= Math.max(ceiling, 0) + MARGIN)
        return { left, top: Math.round(above), below: false };
      const below = selection.top + selection.height + GAP;
      const lowest = window.height - bar.height - MARGIN;
      return {
        left,
        top: Math.round(Math.max(Math.min(below, lowest), MARGIN)),
        below: true,
      };
    }

    // The buttons, in Word's order: size, painter, then the text and the paragraph.
    function buttonsFor(word) {
      return [
        {
          text: { mark: "A+" },
          caption: "Larger text",
          run: () => stepPagesFontSize(1),
        },
        {
          text: { mark: "A−", className: "is-small" },
          caption: "Smaller text",
          run: () => stepPagesFontSize(-1),
        },
        {
          icon: "painter",
          caption: "Format painter",
          hint: "Copy how this text looks, then select the text to change",
          run: (button) => togglePagesPainter(button),
        },
        {
          text: { mark: "B", className: "is-bold" },
          caption: word("bold"),
          run: () => changePagesText("bold"),
        },
        {
          text: { mark: "I", className: "is-italic" },
          caption: word("italic"),
          run: () => changePagesText("italic"),
        },
        {
          text: { mark: "U", className: "is-underline" },
          caption: word("underline"),
          run: () => changePagesText("underline"),
        },
        {
          text: { mark: "ab", className: "is-highlight" },
          caption: "Highlight colour",
          menu: true,
          run: (button) =>
            paint(
              button,
              "Highlight colour",
              PAGES_HIGHLIGHTS,
              "background-color",
            ),
        },
        {
          text: { mark: "A", className: "is-coloured" },
          caption: "Text colour",
          menu: true,
          run: (button) =>
            paint(button, "Text colour", PAGES_TEXT_COLOURS, "color"),
        },
        {
          icon: "bullets",
          caption: word("bullets"),
          run: () => changePagesText("insertUnorderedList"),
        },
        {
          icon: "numbering",
          caption: word("numbering"),
          run: () => changePagesText("insertOrderedList"),
        },
        {
          icon: "eraser",
          caption: "Clear formatting",
          run: () => changePagesText("removeFormat"),
        },
      ];
    }

    // How many buttons share the top row with the font boxes, as in Word: Larger, Smaller, Format painter.
    const TOP_ROW = 3;

    // A size as Word shows it: halves such as 10.5 stay, anything else is rounded. Pure, so it is tested.
    function sizeLabel(points) {
      if (!Number.isFinite(points) || points <= 0) return "";
      return String(
        Math.abs((points % 1) - 0.5) < 0.01
          ? Math.round(points * 2) / 2
          : Math.round(points),
      );
    }

    // The Font and Font size boxes, the same choices as the ribbon's and applied the same way.
    function fontBoxes(row, say) {
      const now = currentPagesFont();
      const box = (label, className, shown, choices, property) => {
        const select = document.createElement("select");
        // The ribbon's class names, so Brightdesk's font menu gives these boxes the same list, previews
        // and More fonts as the ribbon's own boxes.
        select.className = `pages-format-select pages-mini-select ${className}`;
        select.dataset.fontReadout = "true";
        select.setAttribute("aria-label", say(label));
        select.title = say(label);
        const current = document.createElement("option");
        current.value = "";
        current.textContent = shown;
        select.append(current);
        for (const [value, caption] of choices) {
          const option = document.createElement("option");
          option.value = value;
          option.textContent = caption;
          select.append(option);
        }
        // Keep, never clear, the remembered selection: by the time Brightdesk's font menu is used the
        // selection has moved into its typing box, and the document's own blur has already saved it.
        select.addEventListener("pointerdown", () =>
          rememberPagesEditorSelection(),
        );
        select.addEventListener("change", () => {
          const value = select.value;
          select.value = "";
          if (!value || !applyPagesInlineFormat(property, value)) return;
          current.textContent =
            property === "font-size"
              ? sizeLabel(Number.parseFloat(value))
              : value;
        });
        row.append(select);
      };
      box(
        "Font family",
        "pages-font-family-select pages-mini-font-family",
        now.family,
        Object.keys(SAFE_PAGES_FONT_FAMILIES).map((name) => [name, name]),
        "font-family",
      );
      box(
        "Font size",
        "pages-font-size-select pages-mini-font-size",
        sizeLabel(now.size),
        [...SAFE_PAGES_FONT_SIZES].map((size) => [
          size,
          size.replace("pt", ""),
        ]),
        "font-size",
      );
    }

    function paint(button, label, choices, property) {
      openPagesMenu(
        button,
        label,
        choices.map(([caption, value]) => ({
          caption,
          swatch: value,
          pick: () => applyPagesInlineFormat(property, value),
        })),
        "pages-menu-colours",
      );
    }

    function start({ editor, word, ceiling, say }) {
      if (!editor) return null;
      let bar = null;
      const hide = () => {
        bar?.remove();
        bar = null;
      };
      const selectedRange = () => {
        const selection = window.getSelection();
        if (!selection || selection.isCollapsed || !selection.rangeCount)
          return null;
        const range = selection.getRangeAt(0);
        if (!editor.contains(range.commonAncestorContainer)) return null;
        if (!selection.toString().trim()) return null;
        return range;
      };
      const show = (range) => {
        hide();
        bar = document.createElement("div");
        bar.className = "pages-mini-toolbar";
        bar.setAttribute("role", "toolbar");
        bar.setAttribute("aria-label", say(LABEL));
        const top = document.createElement("div");
        const bottom = document.createElement("div");
        top.className = bottom.className = "pages-mini-row";
        bar.append(top, bottom);
        fontBoxes(top, say);
        for (const [index, entry] of buttonsFor(word).entries()) {
          pagesTool(index < TOP_ROW ? top : bottom, {
            icon: entry.icon,
            text: entry.text,
            caption: entry.caption,
            hint: entry.hint,
            menu: entry.menu,
            action: entry.run,
          });
        }
        document.body.append(bar);
        window.BrightdeskWindowWords?.show(bar);
        const box = range.getBoundingClientRect();
        const size = bar.getBoundingClientRect();
        const place = placeBar(
          {
            left: box.left,
            top: box.top,
            width: box.width,
            height: box.height,
          },
          { width: size.width, height: size.height },
          { width: window.innerWidth, height: window.innerHeight },
          ceiling(),
        );
        bar.style.left = `${place.left}px`;
        bar.style.top = `${place.top}px`;
        bar.classList.toggle("is-below", place.below);
      };

      editor.addEventListener("mouseup", (event) => {
        if (event.button !== 0) return;
        // The selection is final once the mouse button is up and the browser has finished with it.
        setTimeout(() => {
          const range = selectedRange();
          if (range) show(range);
          else hide();
        });
      });
      // A colour menu or the More fonts window opened from the bar, or typing in one of its font boxes,
      // moves the selection away from the document; the bar stays while the person is using it.
      const inUse = () =>
        Boolean(
          document.querySelector(".pages-menu, dialog.bd-dialog[open]"),
        ) || Boolean(bar?.contains(document.activeElement));
      document.addEventListener("selectionchange", () => {
        if (bar && !selectedRange() && !inUse()) hide();
      });
      document.addEventListener(
        "pointerdown",
        (event) => {
          if (
            !bar ||
            bar.contains(event.target) ||
            event.target.closest?.(".pages-menu, .bd-dialog")
          )
            return;
          hide();
        },
        true,
      );
      document.addEventListener("keydown", (event) => {
        if (!bar) return;
        if (["Shift", "Control", "Alt", "Meta"].includes(event.key)) return;
        // Keys used inside a colour menu opened from the bar belong to that menu.
        if (document.querySelector(".pages-menu, dialog.bd-dialog[open]"))
          return;
        // Keys used in the bar's own font boxes belong to them; Escape still closes the bar.
        if (bar.contains(event.target) && event.key !== "Escape") return;
        hide();
      });
      editor
        .closest(".pages-editor-column")
        ?.addEventListener("scroll", hide, { passive: true });
      window.addEventListener("resize", hide);
      window.addEventListener("blur", hide);
      // Above a point, for the right-click menu: Word shows the bar above it.
      const showAt = (point) =>
        show({
          getBoundingClientRect: () => ({
            left: point.x,
            top: point.y,
            width: 0,
            height: 0,
          }),
        });
      return { hide, showAt, isShowing: () => Boolean(bar) };
    }

    return Object.freeze({
      placeBar,
      buttonsFor,
      sizeLabel,
      start,
      LABEL,
      TOP_ROW,
    });
  },
);
