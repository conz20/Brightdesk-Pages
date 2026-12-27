"use strict";

// Keeps the ribbon inside the window, the way a desktop word processor does: when the commands of
// the open tab are wider than the window, the ribbon gets smaller one step at a time instead of
// scrolling sideways. First the galleries show fewer samples, then small buttons keep only their
// icons (their names stay as tooltips), then whole groups fold, from the right, into one button
// that opens the group below it. Widening the window undoes the steps.
(function attachPagesRibbonFit(root, factory) {
  const fit = factory();
  if (typeof module === "object" && module.exports) module.exports = fit;
  if (root) root.BrightdeskPagesRibbonFit = fit;
})(
  typeof globalThis === "object" ? globalThis : this,
  function createPagesRibbonFit() {
    const GALLERY_KEEPS = 3;

    /**
     * Applies steps in order until nothing overflows. Pure, so it is tested without a window.
     * @param {() => boolean} overflows
     * @param {Array<() => void>} steps
     * @returns {number} how many steps were applied
     */
    function applyUntilFits(overflows, steps) {
      let used = 0;
      while (used < steps.length && overflows()) {
        steps[used]();
        used += 1;
      }
      return used;
    }

    function groupsOf(toolbar) {
      return [...toolbar.children].filter((child) =>
        child.classList.contains("ribbon-group"),
      );
    }

    function labelOf(group) {
      return (
        group
          .querySelector(":scope > .ribbon-group-label, .ribbon-group-label")
          ?.textContent.trim() || ""
      );
    }

    function closeOpen(toolbar) {
      for (const group of toolbar.querySelectorAll(".ribbon-group.is-open")) {
        group.classList.remove("is-open");
        group
          .querySelector(".pages-ribbon-fold")
          ?.setAttribute("aria-expanded", "false");
        const row = group.querySelector(".pages-ribbon-folded-row");
        if (row)
          (row.style.removeProperty("left"), row.style.removeProperty("top"));
      }
    }

    function reset(toolbar) {
      closeOpen(toolbar);
      toolbar.classList.remove("ribbon-fit-icons");
      for (const item of toolbar.querySelectorAll(".is-squeezed"))
        item.classList.remove("is-squeezed");
      for (const button of toolbar.querySelectorAll(".pages-ribbon-fold"))
        button.remove();
      for (const group of toolbar.querySelectorAll(".ribbon-group.is-folded")) {
        group.classList.remove("is-folded");
        group
          .querySelector(".pages-ribbon-folded-row")
          ?.classList.remove("pages-ribbon-folded-row");
      }
    }

    function fold(group) {
      const row =
        group.querySelector(":scope > .ribbon-command-row") ||
        group.firstElementChild;
      if (!row) return;
      const doc = group.ownerDocument;
      const button = doc.createElement("button");
      button.type = "button";
      button.className = "tool pages-tool-large pages-ribbon-fold";
      button.setAttribute("aria-haspopup", "true");
      button.setAttribute("aria-expanded", "false");
      const name = labelOf(group);
      button.title = name;
      const caption = doc.createElement("span");
      caption.className = "tool-caption";
      caption.textContent = name;
      const mark = doc.createElement("span");
      mark.className = "pages-ribbon-fold-mark";
      mark.setAttribute("aria-hidden", "true");
      button.append(caption, mark);
      button.addEventListener("click", () => {
        const opening = !group.classList.contains("is-open");
        closeOpen(group.parentElement);
        if (!opening) return;
        const place = button.getBoundingClientRect();
        row.style.left = `${Math.round(place.left)}px`;
        row.style.top = `${Math.round(place.bottom + 2)}px`;
        group.classList.add("is-open");
        button.setAttribute("aria-expanded", "true");
        // Keep the opened group inside the window when its button is near the right edge.
        const roomRight = (doc.defaultView?.innerWidth || 0) - 8;
        const right = row.getBoundingClientRect().right;
        if (roomRight > 0 && right > roomRight)
          row.style.left = `${Math.max(8, Math.round(place.left - (right - roomRight)))}px`;
      });
      row.classList.add("pages-ribbon-folded-row");
      group.classList.add("is-folded");
      group.insertBefore(button, row);
    }

  function unfold(group) {
    group.querySelector(":scope > .pages-ribbon-fold")?.remove();
    group.classList.remove("is-folded");
    group.querySelector(".pages-ribbon-folded-row")?.classList.remove("pages-ribbon-folded-row");
  }

  // After folding until it fits, open again any folded group that now fits, from the left.
  function refill(toolbar, overflows) {
    for (const group of [...toolbar.querySelectorAll(".ribbon-group.is-folded")]) {
      unfold(group);
      if (overflows()) fold(group);
    }
  }


    function stepsFor(toolbar) {
      const steps = [];
      for (const gallery of toolbar.querySelectorAll(
        ".pages-style-gallery, .pages-design-gallery",
      )) {
        const samples = [
          ...gallery.querySelectorAll(
            ".pages-style-preview, .pages-design-card",
          ),
        ];
        for (let index = samples.length - 1; index >= GALLERY_KEEPS; index -= 1)
          steps.push(() => samples[index].classList.add("is-squeezed"));
      }
      if (toolbar.querySelector(".pages-tool-small"))
        steps.push(() => toolbar.classList.add("ribbon-fit-icons"));
      const groups = groupsOf(toolbar);
      for (let index = groups.length - 1; index >= 1; index -= 1)
        steps.push(() => fold(groups[index]));
      return steps;
    }

    /** Fits the ribbon to its current width. Returns how many steps it took. */
    function fitToWidth(toolbar) {
      if (!toolbar) return 0;
      reset(toolbar);
      const overflows = () => toolbar.scrollWidth > toolbar.clientWidth + 1;
    const used = applyUntilFits(overflows, stepsFor(toolbar));
    refill(toolbar, overflows);
    return used;
    }

    /** Fits now and again whenever the ribbon changes size; closes an open folded group on outside clicks or Escape. */
    function watch(toolbar) {
      if (!toolbar || toolbar.dataset.ribbonFitWatched) return;
      toolbar.dataset.ribbonFitWatched = "true";
      const view = toolbar.ownerDocument.defaultView;
      let lastWidth = -1;
      if (view && view.ResizeObserver) {
        new view.ResizeObserver(() => {
          if (toolbar.clientWidth === lastWidth) return;
          lastWidth = toolbar.clientWidth;
          fitToWidth(toolbar);
        }).observe(toolbar);
      }
      toolbar.ownerDocument.addEventListener(
        "pointerdown",
        (event) => {
          if (!event.target.closest?.(".ribbon-group.is-open"))
            closeOpen(toolbar);
        },
        true,
      );
      toolbar.ownerDocument.addEventListener("keydown", (event) => {
        if (event.key === "Escape") closeOpen(toolbar);
      });
      toolbar.addEventListener("click", (event) => {
        if (event.target.closest?.(".pages-ribbon-folded-row button"))
          closeOpen(toolbar);
      });
    }

    return Object.freeze({ applyUntilFits, fitToWidth, watch, GALLERY_KEEPS });
  },
);
