(function(){
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const cfg = window.CH_CONFIG || {};
  const STORAGE_KEY = cfg.storageKey || 'kinetics_sprint26_ch1_v1';
  const THEME_KEY = 'kinetics_sprint26_theme';
  const PAGE_MAP = cfg.pages || {};
  const CAPTIONS = cfg.captions || { p: '课件', a: '官方答案', t: '习题', g: '复习大纲', r: '复习大纲', q: '作业' };

  /* ==================== 1. THEME SYNC ==================== */
  const themeBtn = $('#themeBtn');
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t === 'dark' ? 'dark' : 'light');
    if (themeBtn) themeBtn.textContent = t === 'dark' ? '☀️ 日间' : '🌙 夜间';
    try { localStorage.setItem(THEME_KEY, t === 'dark' ? 'dark' : 'light'); } catch(e) {}
  }
  applyTheme((() => {
    try {
      return localStorage.getItem(THEME_KEY) || localStorage.getItem('kinetics_theme') || 'light';
    } catch(e) { return 'light'; }
  })());
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme');
      applyTheme(cur === 'dark' ? 'light' : 'dark');
    });
  }

  /* ==================== 2. TAB SWITCHING ==================== */
  const tabs = $$('.tab-btn');
  const panels = $$('.panel');
  const panelMap = new Map(panels.map(p => [p.dataset.panel, p]));

  function getActivePanel() {
    return panels.find(p => p.classList.contains('active')) || panels[0];
  }

  function goTab(panelId, opts = {}) {
    if (!panelMap.has(panelId)) return false;
    tabs.forEach(b => b.classList.toggle('active', b.dataset.tab === panelId));
    panels.forEach(p => p.classList.toggle('active', p.dataset.panel === panelId));
    const activeTab = tabs.find(b => b.dataset.tab === panelId);
    if (activeTab && activeTab.scrollIntoView) {
      activeTab.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
    if (opts.scrollTop !== false) {
      window.scrollTo({ top: 0, behavior: opts.instant ? 'auto' : 'smooth' });
    }
    requestAnimationFrame(() => {
      markWide();
      trackNextQ();
    });
    return true;
  }
  window.goTab = goTab;

  tabs.forEach(btn => {
    btn.addEventListener('click', () => {
      goTab(btn.dataset.tab);
      if (history.replaceState) {
        try { history.replaceState(null, '', '#' + btn.dataset.tab); } catch(e) {}
      }
    });
  });

  /* ==================== 3. CROSS-TAB ANCHOR NAVIGATION ==================== */
  function openAllAncestorDetails(el) {
    if (!el) return;
    if (el.tagName === 'DETAILS') el.open = true;
    let cur = el.parentElement;
    while (cur) {
      if (cur.tagName === 'DETAILS') cur.open = true;
      cur = cur.parentElement;
    }
  }

  function jumpToAnchor(rawHash, opts = {}) {
    if (!rawHash) return false;
    const id = decodeURIComponent(rawHash.replace(/^#/, ''));
    if (!id) return false;

    let el = document.getElementById(id);
    if (!el && panelMap.has(id)) {
      goTab(id, { scrollTop: true, instant: opts.instant });
      return true;
    }
    if (!el) return false;

    const ownerPanel = el.closest('.panel');
    if (ownerPanel) {
      const targetTab = ownerPanel.dataset.panel;
      const switched = !ownerPanel.classList.contains('active');
      if (switched) {
        goTab(targetTab, { scrollTop: false, instant: true });
      }
      // Automatically expand EVERY ancestor <details> (including .collapse-deriv / .collapse-skip)
      openAllAncestorDetails(el);
      if (opts.updateHash !== false && history.pushState) {
        try { history.pushState(null, '', '#' + id); } catch(e) {}
      }
      requestAnimationFrame(() => {
        if (el.tagName === 'H2' && el.id === targetTab) {
          window.scrollTo({ top: 0, behavior: opts.instant ? 'auto' : 'smooth' });
        } else {
          el.scrollIntoView({ behavior: opts.instant ? 'auto' : 'smooth', block: 'start' });
        }
        el.classList.remove('anchor-flash');
        void el.offsetWidth;
        el.classList.add('anchor-flash');
        markWide();
        trackNextQ();
      });
      return true;
    }
    return false;
  }
  window.jumpToAnchor = jumpToAnchor;

  // Intercept all same-page #anchor links (works across tabs and inside folded details!)
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href]');
    if (!a) return;
    const href = a.getAttribute('href');
    if (href && href.startsWith('#') && href.length > 1) {
      e.preventDefault();
      jumpToAnchor(href);
    }
  });

  window.addEventListener('hashchange', () => {
    if (location.hash) jumpToAnchor(location.hash, { updateHash: false });
  });

  /* ==================== 4. PROGRESS CHECKBOXES (EXCLUDING SKIPPED SECTIONS) ==================== */
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch(e) { saved = {}; }
  const checkboxes = $$('input[data-check]');

  function updateProgress() {
    let done = 0;
    checkboxes.forEach(cb => {
      const k = cb.dataset.check;
      saved[k] = cb.checked;
      if (cb.checked) done++;
      const tab = $(`.tab-btn[data-sec="${k}"]`);
      if (tab) tab.classList.toggle('done-tab', cb.checked);
    });
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(saved)); } catch(e) {}
    const pill = $('#progressPill');
    if (pill) pill.textContent = `冲刺进度：${done} / ${checkboxes.length} 节`;
  }

  checkboxes.forEach(cb => {
    if (saved[cb.dataset.check]) cb.checked = true;
    cb.addEventListener('change', updateProgress);
  });
  updateProgress();

  /* ==================== 5. TOGGLE DETAILS (QUIZ + COLLAPSE-DERIV/SKIP) ==================== */
  let quizOpen = false;
  const toggleBtn = $('#toggleDetailsBtn');
  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      quizOpen = !quizOpen;
      const activeP = getActivePanel();
      if (activeP) {
        activeP.querySelectorAll('details:not(.collapse-deriv):not(.collapse-skip)').forEach(d => d.open = quizOpen);
      }
      toggleBtn.textContent = quizOpen ? '折叠本节解析' : '展开本节解析';
      markWide();
      trackNextQ();
    });
  }

  let sprintFoldsOpen = false;
  const sprintToggleBtn = $('#toggleAllSprintBtn');
  if (sprintToggleBtn) {
    sprintToggleBtn.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      sprintFoldsOpen = !sprintFoldsOpen;
      $$('details.collapse-deriv, details.collapse-skip').forEach(d => d.open = sprintFoldsOpen);
      sprintToggleBtn.textContent = sprintFoldsOpen
        ? '📁 一键收起全部折叠推导与跳过内容'
        : '📂 一键展开全部折叠推导与跳过内容';
      markWide();
      trackNextQ();
    });
  }

  /* ==================== 6. LIGHTBOX PAGE VIEWER (LAZY LOAD) ==================== */
  const dlg = $('#scanDlg');
  const viewer = dlg ? dlg.querySelector('.viewer') : null;
  const img = dlg ? dlg.querySelector('.viewer img') : null;
  const cap = $('#caption');
  const prevBtn = $('#scanPrev');
  const nextBtn = $('#scanNext');
  const zoomBtn = $('#scanZoom');
  const closeBtn = $('#scanClose');

  let curDoc = null;
  let curKeys = [];
  let curIdx = 0;

  function showScan(doc, pageKey) {
    const docObj = PAGE_MAP[doc];
    if (!docObj) return;
    const keys = Object.keys(docObj).sort((a, b) => Number(a) - Number(b));
    let idx = keys.indexOf(String(pageKey));
    if (idx < 0) idx = 0;
    curDoc = doc;
    curKeys = keys;
    curIdx = idx;
    const pKey = keys[idx];
    const src = docObj[pKey];

    img.classList.remove('zoom');
    zoomBtn.textContent = '放大';
    img.src = src;
    viewer.scrollTo(0, 0);

    const label = CAPTIONS[doc] || '原页';
    const maxP = cfg.docTotals && cfg.docTotals[doc] ? cfg.docTotals[doc] : keys[keys.length - 1];
    cap.textContent = (doc === 'g' || doc === 'r') ? `${label} 第 ${pKey} 页` : `${label} ${pKey} / ${maxP}`;
    prevBtn.disabled = (idx <= 0);
    nextBtn.disabled = (idx >= keys.length - 1);
    if (!dlg.open) dlg.showModal();
  }

  function stepScan(delta) {
    if (!curDoc || !curKeys.length) return;
    const ni = curIdx + delta;
    if (ni >= 0 && ni < curKeys.length) {
      showScan(curDoc, curKeys[ni]);
    }
  }

  if (dlg) {
    prevBtn.addEventListener('click', () => stepScan(-1));
    nextBtn.addEventListener('click', () => stepScan(1));
    closeBtn.addEventListener('click', () => dlg.close());
    const toggleZoom = () => {
      const z = img.classList.toggle('zoom');
      zoomBtn.textContent = z ? '适宽' : '放大';
    };
    zoomBtn.addEventListener('click', toggleZoom);
    img.addEventListener('click', toggleZoom);
    dlg.addEventListener('click', e => {
      if (e.target === dlg) dlg.close();
    });
    dlg.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); stepScan(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); stepScan(1); }
    });
  }

  document.addEventListener('click', e => {
    const btn = e.target.closest('button.scan');
    if (!btn) return;
    if (btn.dataset.doc && btn.dataset.p) {
      showScan(btn.dataset.doc, btn.dataset.p);
    } else if (btn.dataset.img) {
      const parts = btn.dataset.img.split('_');
      showScan(parts[0], parts[1]);
    }
  });

  const originBtn = $('#originBtn');
  if (originBtn) {
    originBtn.addEventListener('click', () => {
      const activeP = getActivePanel();
      const firstScan = activeP ? activeP.querySelector('button.scan') : null;
      if (firstScan) {
        firstScan.click();
      } else {
        const docs = Object.keys(PAGE_MAP);
        if (docs.length) {
          const d = PAGE_MAP.p ? 'p' : docs[0];
          const ks = Object.keys(PAGE_MAP[d]).sort((a,b) => Number(a)-Number(b));
          if (ks.length) showScan(d, ks[0]);
        }
      }
    });
  }

  /* ==================== 7. FLOATING "下一题 ↓" BUTTON ==================== */
  const nextqBtn = $('#nextq');
  let recentDetails = null;
  let nextAction = null;

  function isAnswerDetails(d) {
    if (!d || d.tagName !== 'DETAILS') return false;
    if (d.classList.contains('collapse-deriv') || d.classList.contains('collapse-skip') || d.classList.contains('tier-overview')) {
      return false;
    }
    if (d.dataset.ans === '1') return true;
    const sum = d.querySelector(':scope > summary');
    if (!sum) return false;
    const txt = sum.textContent.trim();
    return txt.includes('答案') || txt.includes('核对') || txt.includes('解题');
  }

  function findQuestionOwner(d) {
    if (d.dataset.start) {
      const s = document.getElementById(d.dataset.start);
      if (s) return s;
    }
    let prev = d.previousElementSibling;
    while (prev) {
      if (prev.classList.contains('quiz') || /^H3$/i.test(prev.tagName)) return prev;
      if (prev.tagName === 'H2') break;
      prev = prev.previousElementSibling;
    }
    return d;
  }

  function trackNextQ() {
    if (!nextqBtn) return;
    const activeP = getActivePanel();
    if (!activeP) { nextqBtn.hidden = true; return; }

    const ansList = [...activeP.querySelectorAll('details')].filter(isAnswerDetails);
    const visibleOpen = ansList.filter(d => {
      if (!d.open) return false;
      const r = d.getBoundingClientRect();
      return r.bottom > 45 && r.top < window.innerHeight;
    });

    if (!visibleOpen.length) {
      nextqBtn.hidden = true;
      nextAction = null;
      return;
    }

    const current = visibleOpen.includes(recentDetails) ? recentDetails : visibleOpen[visibleOpen.length - 1];
    const idx = ansList.indexOf(current);

    if (idx >= 0 && idx < ansList.length - 1) {
      const nextDet = ansList[idx + 1];
      const nextOwner = findQuestionOwner(nextDet);
      nextqBtn.textContent = '下一题 ↓';
      nextqBtn.hidden = false;
      nextAction = () => {
        recentDetails = null;
        nextqBtn.hidden = true;
        openAllAncestorDetails(nextOwner);
        nextOwner.scrollIntoView({ behavior: 'smooth', block: 'start' });
        nextOwner.classList.remove('anchor-flash');
        void nextOwner.offsetWidth;
        nextOwner.classList.add('anchor-flash');
      };
    } else {
      const curPanelIdx = panels.indexOf(activeP);
      if (curPanelIdx >= 0 && curPanelIdx < panels.length - 1) {
        const nextP = panels[curPanelIdx + 1];
        const nextTabBtn = tabs.find(b => b.dataset.tab === nextP.dataset.panel);
        const lbl = nextTabBtn ? nextTabBtn.textContent.replace(' ✓', '').trim() : '下一节';
        nextqBtn.textContent = (lbl.includes('习题') || lbl.includes('作业')) ? '核对作业 →' : '下一节 →';
        nextqBtn.hidden = false;
        nextAction = () => {
          recentDetails = null;
          nextqBtn.hidden = true;
          goTab(nextP.dataset.panel);
        };
      } else {
        nextqBtn.textContent = '返回目录 ↑';
        nextqBtn.hidden = false;
        nextAction = () => {
          recentDetails = null;
          nextqBtn.hidden = true;
          goTab('top');
        };
      }
    }
  }

  document.addEventListener('toggle', e => {
    if (e.target && e.target.tagName === 'DETAILS') {
      if (e.target.open && isAnswerDetails(e.target)) recentDetails = e.target;
      requestAnimationFrame(() => {
        markWide();
        trackNextQ();
      });
    }
  }, true);

  window.addEventListener('scroll', trackNextQ, { passive: true });
  window.addEventListener('resize', () => { markWide(); trackNextQ(); });

  if (nextqBtn) {
    nextqBtn.addEventListener('click', () => {
      if (nextAction) nextAction();
    });
  }

  /* ==================== 8. WIDE FORMULA/TABLE SCROLL HINT ==================== */
  function markWide() {
    const activeP = getActivePanel();
    if (!activeP) return;
    activeP.querySelectorAll('.katex-display, .scroll').forEach(el => {
      const isWide = el.scrollWidth > el.clientWidth + 3;
      const prev = el.previousElementSibling;
      const hasNote = prev && prev.classList.contains('mathnote');
      if (isWide && !hasNote) {
        el.insertAdjacentHTML('beforebegin', '<span class="mathnote">↔ 左右滑动查看完整公式/表格</span>');
      } else if (!isWide && hasNote) {
        prev.remove();
      }
    });
  }

  /* ==================== 9. INITIAL LOAD & PRINT ==================== */
  if (location.hash) {
    jumpToAnchor(location.hash, { instant: true, updateHash: false });
  } else {
    goTab('top', { instant: true, scrollTop: false });
  }
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      markWide();
      if (location.hash) jumpToAnchor(location.hash, { instant: true, updateHash: false });
    });
  } else {
    markWide();
  }

  let closedForPrint = [];
  window.addEventListener('beforeprint', () => {
    closedForPrint = $$('details:not([open])');
    closedForPrint.forEach(d => d.open = true);
  });
  window.addEventListener('afterprint', () => {
    closedForPrint.forEach(d => d.open = false);
  });
})();
