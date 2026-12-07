(() => {
  const SPLIT_ATTR = 'data-ghux-split';
  const WRAP_ATTR = 'data-ghux-wrap';
  const RATIO_VAR = '--ghux-split';
  const DONE_ATTR = 'data-ghux-split-done';
  const CODE_INNER = '.diff-text-inner, [data-diff-text-inner], .blob-code-inner';
  const MIN_RATIO = 0.15;
  const MAX_RATIO = 0.85;
  let defaultRatio = 0.5;

  const splitOn = () => document.documentElement.getAttribute(SPLIT_ATTR) === 'on';
  const wrapOff = () => document.documentElement.getAttribute(WRAP_ATTR) === 'off';

  const clamp = (v) => Math.min(MAX_RATIO, Math.max(MIN_RATIO, v));

  function setRatio(v, el = document.documentElement) {
    el.style.setProperty(RATIO_VAR, clamp(v));
  }

  const isClassicTable = (t) => t.classList.contains('diff-table');

  function isSplitTable(t) {
    if (t.classList.contains('file-diff-split')) return true;
    if (t.hasAttribute('data-diff-anchor')) {
      return Boolean(t.querySelector(':scope > colgroup > col:nth-child(4):last-child'));
    }
    return Boolean(t.tBodies[0]?.querySelector('td.right-side-diff-cell'));
  }

  function scan(root = document) {
    if (!splitOn()) return;
    const candidates = root.querySelectorAll('table.diff-table.file-diff-split, table');
    for (const table of candidates) {
      if (isSplitTable(table)) {
        enhance(table);
      }
    }
  }

  function enhance(table) {
    if (table.hasAttribute(DONE_ATTR)) return;
    const wrapper = table.parentElement;
    if (!wrapper) return;
    table.setAttribute(DONE_ATTR, '1');
    table.classList.add('ghux-split-table');
    wrapper.classList.add('ghux-diff-wrapper');
    setRatio(defaultRatio, wrapper);
    ensureColumns(table);
    addScrollbars(table);
    addDivider(table, wrapper);
    const resizeObserver = new ResizeObserver(() => {
      layoutTable(table);
    });
    table.__ghuxResizeObserver = resizeObserver;
    resizeObserver.observe(table);
  }

  function ensureColumns(table) {
    const group = table.querySelector(':scope > colgroup');
    const sides = ['numL', 'left', 'numR', 'right'];
    if (group && group.children.length >= 4) {
      group.classList.add('ghux-cols');
      [...group.children].slice(0, 4).forEach((col, i) => {
        col.dataset.ghuxOrigWidth = col.style.width || '';
        col.dataset.side = sides[i];
      });
    } else {
      const injected = document.createElement('colgroup');
      injected.className = 'ghux-cols ghux-cols-own';
      for (let i = 0; i < 4; i++) {
        const col = document.createElement('col');
        col.dataset.side = sides[i];
        injected.appendChild(col);
      }
      table.prepend(injected);
    }
    layoutTable(table);
  }

  function currentRatio(el = document.documentElement) {
    const v = parseFloat(getComputedStyle(el).getPropertyValue(RATIO_VAR));
    return Number.isFinite(v) ? v : 0.5;
  }

  function codeRow(table) {
    return [...(table.tBodies[0]?.rows || [])].find(
      (r) => r.cells.length === 4 && (
        r.cells[1].matches('.diff-text-cell, .blob-code, [data-diff-side]') ||
        r.cells[3].matches('.diff-text-cell, [data-diff-side]')
      )
    );
  }

  function numberColumnsWidth(table) {
    if (table.dataset.ghuxNumW) return parseFloat(table.dataset.ghuxNumW);
    const row = codeRow(table);
    if (!row) return 0;
    const w = row.children[0].getBoundingClientRect().width +
      row.children[2].getBoundingClientRect().width;
    if (w > 0) table.dataset.ghuxNumW = String(w);
    return w;
  }

  const pendingLayout = new Set();

  function layoutTable(table) {
    const group = table.querySelector(':scope > colgroup.ghux-cols');
    const wrapper = table.parentElement;
    if (!group || !wrapper) return;
    const numW = numberColumnsWidth(table);
    const usable = wrapper.clientWidth - numW;
    if (numW <= 0 || usable <= 0) {
      pendingLayout.add(table);
      return;
    }
    pendingLayout.delete(table);
    const ratio = currentRatio(wrapper);
    const left = Math.round(usable * ratio);
    if (group.dataset.w === `${numW}:${left}`) return;
    group.dataset.w = `${numW}:${left}`;
    const widths = { numL: numW / 2, left, numR: numW / 2, right: usable - left };
    group.querySelectorAll('col[data-side]').forEach((col) => {
      col.style.width = widths[col.dataset.side] + 'px';
    });
    wrapper.style.setProperty('--ghux-numw', numW / 2 + 'px');
    wrapper.style.setProperty('--ghux-leftw', left + numW / 2 + 'px');
    wrapper.style.setProperty('--ghux-rightw', usable - left + numW / 2 + 'px');
  }

  const SIDES = ['left', 'right'];

  function sideBar(wrapper, side) {
    return wrapper.querySelector(`:scope > .ghux-hscroll-row > .ghux-hscroll[data-side="${side}"]`);
  }

  function sideInners(table, side) {
    if (isClassicTable(table)) {
      // classic split tbody rows: [numL, codeL, numR, codeR]; empty sides lack .blob-code-inner
      const idx = side === 'left' ? 1 : 3;
      const out = [];
      for (const r of table.tBodies[0]?.rows || []) {
        if (r.cells.length === 4) {
          const inner = r.cells[idx].querySelector('.blob-code-inner');
          if (inner) out.push(inner);
        }
      }
      return out;
    }
    return table.querySelectorAll(
      `td.${side}-side-diff-cell .diff-text-inner, td[data-diff-side="${side}"] [data-diff-text-inner]`
    );
  }

  function syncBars(table) {
    SIDES.forEach((side) => {
      const bar = sideBar(table.parentElement, side);
      if (bar && bar.scrollLeft > 0) {
        sideInners(table, side).forEach((i) => {
          if (i.scrollLeft !== bar.scrollLeft) i.scrollLeft = bar.scrollLeft;
        });
      }
    });
  }

  function layoutTables(tables) {
    tables.forEach((t) => {
      if (!t.isConnected) return;
      layoutTable(t);
      refreshSpacers(t);
      syncBars(t);
    });
  }

  function layoutAll() {
    layoutTables(document.querySelectorAll(`table[${DONE_ATTR}]`));
  }

  function addScrollbars(table) {
    const row = document.createElement('div');
    row.className = 'ghux-hscroll-row';
    SIDES.forEach((side) => {
      const bar = document.createElement('div');
      bar.className = 'ghux-hscroll';
      bar.dataset.side = side;
      bar.appendChild(document.createElement('div'));
      row.appendChild(bar);
    });
    table.after(row);
    refreshSpacers(table);
  }

  // Give lines of a side the same scroll range as the longest line
  // (via a --ghux-pad ::after spacer), so the side scrolls as one block.
  // maxExtra is a high-water mark: it never shrinks while scrolling, which
  // keeps the range stable while GitHub virtualizes rows in and out.
  // Note: On huge files (e.g. > 1500 rows), iterating thousands of lines with
  // scrollWidth/clientWidth triggers catastrophic forced reflow / layout thrashing.
  // We sample lines on massive tables to determine the max range quickly without locking the browser.
  function refreshSpacers(table) {
    const wrapper = table.parentElement;
    if (!wrapper) return;
    const MAX_FULL_MEASURE = 800;
    SIDES.forEach((side) => {
      const bar = sideBar(wrapper, side);
      if (!bar || !bar.clientWidth) return;
      const hwKey = side === 'left' ? 'ghuxHwL' : 'ghuxHwR';
      const items = [];
      let max = parseFloat(table.dataset[hwKey] || '0');
      const inners = Array.from(sideInners(table, side));
      if (!inners.length) return;

      const stride = inners.length > MAX_FULL_MEASURE ? Math.ceil(inners.length / MAX_FULL_MEASURE) : 1;
      for (let idx = 0; idx < inners.length; idx += stride) {
        const i = inners[idx];
        i.classList.toggle('ghux-blank', i.textContent.trim() === '');
        const extra = i.scrollWidth - i.clientWidth - (i.__ghuxPad || 0);
        items.push([i, extra]);
        if (extra > max) max = extra;
      }

      if (bar.scrollLeft > max) max = bar.scrollLeft;
      table.dataset[hwKey] = String(max);
      bar.firstElementChild.style.width = bar.clientWidth + Math.max(0, max) + 'px';

      // Batch style writes
      items.forEach(([i, extra]) => {
        const pad = Math.max(0, Math.round(max - extra));
        if (pad !== (i.__ghuxPad || 0)) {
          i.__ghuxPad = pad;
          i.style.setProperty('--ghux-pad', pad + 'px');
        }
      });
    });
  }

  function refreshAllSpacers() {
    document.querySelectorAll(`table[${DONE_ATTR}]`).forEach(refreshSpacers);
  }

  function addDivider(table, wrapper) {
    const handle = document.createElement('div');
    handle.className = 'ghux-divider';
    handle.title = 'Drag to resize split';
    wrapper.appendChild(handle);

    handle.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      const usable = wrapper.clientWidth - numberColumnsWidth(table);
      if (usable <= 0) return;
      e.preventDefault();
      handle.classList.add('ghux-dragging');
      const startX = e.clientX;
      const startRatio = currentRatio(wrapper);
      let targetRatio;
      let frame = 0;

      const applyDrag = (settled) => {
        if (!handle.isConnected) return;
        setRatio(targetRatio, wrapper);
        if (settled) {
          defaultRatio = targetRatio;
          resetScrolls(wrapper);
          layoutTables([table]);
        } else {
          layoutTable(table);
        }
        wrapper.dispatchEvent(new CustomEvent('ghux:split-resize', { bubbles: true }));
      };
      const onMove = (ev) => {
        targetRatio = clamp(startRatio + (ev.clientX - startX) / usable);
        if (frame) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          applyDrag(false);
        });
      };
      const onUp = () => {
        handle.classList.remove('ghux-dragging');
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        if (frame) cancelAnimationFrame(frame);
        if (targetRatio !== undefined) applyDrag(true);
      };
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });
  }

  function resetScrolls(scope = document) {
    scope
      .querySelectorAll(`${CODE_INNER}, .ghux-hscroll`)
      .forEach((i) => (i.scrollLeft = 0));
    (scope.classList?.contains('ghux-diff-wrapper')
      ? [scope]
      : scope.querySelectorAll('.ghux-diff-wrapper')
    ).forEach((w) => (w.__ghuxLastV = 0));
  }

  // Scrolling one bar (or any line) scrolls BOTH sides, like Azure DevOps.
  // Echo filtering: our own broadcasts fire scroll events too; pure echoes
  // (v === last) are ignored, and so are clamp echoes from the shorter side
  // (an element reporting a value at its own max while last broadcast was
  // higher) — otherwise the shorter side would yank the longer bar back.
  document.addEventListener(
    'scroll',
    (e) => {
      if (!splitOn() || !wrapOff()) return;
      const el = e.target;
      if (!(el instanceof Element)) return;
      const isBar = el.classList.contains('ghux-hscroll');
      const isInner = el.matches(CODE_INNER);
      if (!isBar && !isInner) return;
      const wrapper = el.closest('.ghux-diff-wrapper');
      if (!wrapper) return;
      const v = el.scrollLeft;
      const last = wrapper.__ghuxLastV ?? -1;
      if (v === last) return;
      const elMax = el.scrollWidth - el.clientWidth;
      if (v < last && elMax < last && v >= elMax - 1) return;
      wrapper.__ghuxLastV = v;
      const table = wrapper.querySelector(`table[${DONE_ATTR}]`);
      if (!table) return;
      table.querySelectorAll(CODE_INNER).forEach((i) => {
        if (i !== el && i.scrollLeft !== v) i.scrollLeft = v;
      });
      wrapper
        .querySelectorAll(':scope > .ghux-hscroll-row > .ghux-hscroll')
        .forEach((bar) => {
          if (bar !== el && bar.scrollLeft !== v) bar.scrollLeft = v;
        });
    },
    true
  );

  function teardown() {
    document.querySelectorAll('.ghux-hscroll-row, .ghux-divider').forEach((n) => n.remove());
    document.querySelectorAll('colgroup.ghux-cols.ghux-cols-own').forEach((n) => n.remove());
    document.querySelectorAll('colgroup.ghux-cols col[data-ghux-orig-width]').forEach((col) => {
      col.style.width = col.dataset.ghuxOrigWidth;
      delete col.dataset.ghuxOrigWidth;
      delete col.dataset.side;
    });
    document.querySelectorAll('colgroup.ghux-cols').forEach((n) => {
      n.classList.remove('ghux-cols');
      delete n.dataset.w;
    });
    document.querySelectorAll('.ghux-diff-wrapper').forEach((n) => {
      n.classList.remove('ghux-diff-wrapper');
      n.style.removeProperty(RATIO_VAR);
      n.style.removeProperty('--ghux-numw');
      n.style.removeProperty('--ghux-leftw');
      n.style.removeProperty('--ghux-rightw');
    });
    document.querySelectorAll(`table[${DONE_ATTR}]`).forEach((t) => {
      t.__ghuxResizeObserver?.disconnect();
      delete t.__ghuxResizeObserver;
      t.removeAttribute(DONE_ATTR);
      t.classList.remove('ghux-split-table');
      delete t.dataset.ghuxNumW;
      delete t.dataset.ghuxHwL;
      delete t.dataset.ghuxHwR;
    });
    document.querySelectorAll(CODE_INNER).forEach((i) => {
      i.classList.remove('ghux-blank');
      i.__ghuxPad = 0;
      i.style.removeProperty('--ghux-pad');
    });
    pendingLayout.clear();
    resetScrolls();
  }

  document.addEventListener('ghux:navigation', () => {
    teardown();
    if (!splitOn()) return;
    scan();
    requestAnimationFrame(() => {
      scan();
      layoutAll();
    });
  });

  new MutationObserver(() => {
    if (splitOn()) {
      scan();
      if (!wrapOff()) resetScrolls();
      requestAnimationFrame(layoutAll);
    } else {
      teardown();
    }
  }).observe(document.documentElement, {
    attributes: true,
    attributeFilter: [SPLIT_ATTR, WRAP_ATTR],
  });

  let scanScheduled = false;
  const dirtyTables = new Set();
  const bodyObserver = new MutationObserver((mutations) => {
    if (!splitOn() || scanScheduled) return;
    let relevant = false;
    for (const m of mutations) {
      // Only care about newly added elements, ignore characterData / style changes
      for (const n of m.addedNodes) {
        if (n.nodeType === 1) {
          if (n.tagName === 'TABLE' || n.querySelector?.('table')) {
            relevant = true;
          } else if (n.tagName === 'TR') {
            const t = n.closest?.(`table[${DONE_ATTR}]`);
            if (t) dirtyTables.add(t);
          }
        }
      }
    }
    if (!relevant && dirtyTables.size === 0) return;
    scanScheduled = true;
    requestAnimationFrame(() => {
      scanScheduled = false;
      if (relevant) scan();
      layoutTables(pendingLayout);
      if (dirtyTables.size > 0) {
        layoutTables(dirtyTables);
        dirtyTables.clear();
      }
    });
  });
  if (document.body) observeBody();
  else document.addEventListener('DOMContentLoaded', observeBody, { once: true });

  function observeBody() {
    bodyObserver.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  // Safety net: initial scan at document_start can run before any diff table exists
  document.addEventListener('DOMContentLoaded', () => {
    scan();
    layoutAll();
  }, { once: true });

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(layoutAll, 150);
  });

  document.fonts?.ready.then(refreshAllSpacers);

  scan();
})();
