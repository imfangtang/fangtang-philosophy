(function () {
  const header = document.getElementById('site-header');
  const navLinks = Array.from(document.querySelectorAll('.nav-link'));
  const sections = navLinks
    .map((link) => document.querySelector(link.getAttribute('href')))
    .filter(Boolean);

  let activeChapterId = 'creed';

  // 1. Scrolled Header Surface Separation
  function syncHeaderSurface() {
    if (!header) return;
    if (window.scrollY > 18) {
      header.classList.add('is-scrolled');
    } else {
      header.classList.remove('is-scrolled');
    }
  }
  syncHeaderSurface();
  window.addEventListener('scroll', syncHeaderSurface, { passive: true });

  // 2. Scroll-Spy Chapter Highlighting
  if ('IntersectionObserver' in window && sections.length > 0) {
    const spy = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            activeChapterId = entry.target.id || 'creed';
            const activeId = '#' + activeChapterId;
            navLinks.forEach((link) => {
              link.classList.toggle('is-active', link.getAttribute('href') === activeId);
            });
          }
        });
      },
      {
        rootMargin: '-22% 0px -62% 0px',
        threshold: 0
      }
    );
    sections.forEach((sec) => spy.observe(sec));
  }

  // 3. Connected Segmented Reading Mode Switch (含思考手记 / 纯粹宣言)
  const modeButtons = Array.from(document.querySelectorAll('.mode-option'));
  modeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-mode');
      document.body.setAttribute('data-reading-mode', mode);
      modeButtons.forEach((item) => {
        const active = item === btn;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-checked', active ? 'true' : 'false');
      });
    });
  });

  // 4. Connected Segmented Viewpoint Filter (Section 3)
  const filterButtons = Array.from(document.querySelectorAll('.filter-option[data-filter]'));
  const thesisItems = Array.from(document.querySelectorAll('.thesis-item'));

  filterButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-filter');
      filterButtons.forEach((item) => {
        const active = item === btn;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-checked', active ? 'true' : 'false');
      });

      thesisItems.forEach((article) => {
        if (target === 'all' || article.getAttribute('data-thesis') === target) {
          article.hidden = false;
        } else {
          article.hidden = true;
        }
      });
    });
  });

  // 5. One-Click Topic Prompt Copy for Daily Content Creation
  const topicItems = Array.from(document.querySelectorAll('.topic-item'));

  function copyTopic(item) {
    const textEl = item.querySelector('.topic-text');
    const feedbackEl = item.querySelector('.copy-feedback');
    if (!textEl || !feedbackEl) return;

    const text = textEl.textContent.trim();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }

    item.classList.add('is-copied');
    feedbackEl.textContent = '已复制';

    clearTimeout(item._copyTimer);
    item._copyTimer = setTimeout(() => {
      item.classList.remove('is-copied');
      feedbackEl.textContent = '复制选题';
    }, 1600);
  }

  topicItems.forEach((item) => {
    item.addEventListener('click', () => copyTopic(item));
    item.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        copyTopic(item);
      }
    });
  });

  // 6. Quiet Bi-Directional Chapter Evolution Links & Quick-Note Drawer
  const store = window.FangtangNotesStore;
  if (!store) return;

  const evolutionSlots = Array.from(document.querySelectorAll('[data-evolution-chapter]'));
  const triggerBtn = document.getElementById('quick-note-trigger');
  const backdrop = document.getElementById('note-drawer-backdrop');
  const drawer = document.getElementById('quick-note-drawer');
  const closeBtn = document.getElementById('drawer-close-btn');
  const drawerForm = document.getElementById('drawer-note-form');
  const drawerChapter = document.getElementById('drawer-chapter');
  const drawerContent = document.getElementById('drawer-content');
  const drawerMilestone = document.getElementById('drawer-milestone');
  const drawerSubmitBtn = document.getElementById('drawer-submit-btn');
  const drawerFeedback = document.getElementById('drawer-feedback');
  const drawerTypeButtons = Array.from(document.querySelectorAll('#drawer-type-group .filter-option'));

  let drawerType = 'insight';
  let drawerOpen = false;

  function renderChapterEvolutionLinks(notes) {
    const counts = {};
    notes.forEach((note) => {
      if (note.chapter) {
        counts[note.chapter] = (counts[note.chapter] || 0) + 1;
      }
    });

    evolutionSlots.forEach((slot) => {
      const chapterId = slot.getAttribute('data-evolution-chapter');
      const count = counts[chapterId] || 0;
      if (count > 0) {
        slot.hidden = false;
        slot.textContent = '';
        const link = document.createElement('a');
        link.className = 'chapter-evolution-link';
        link.href = `./notes.html?chapter=${encodeURIComponent(chapterId)}`;
        link.textContent = `↗ 此章节已有 ${count} 条后续演化思考`;
        slot.appendChild(link);
      } else {
        slot.hidden = true;
        slot.textContent = '';
      }
    });
  }

  function detectVisibleChapter() {
    if (sections.length === 0) return activeChapterId;
    const viewportOffset = 140;
    let current = activeChapterId;
    sections.forEach((sec) => {
      const rect = sec.getBoundingClientRect();
      if (rect.top <= viewportOffset) {
        current = sec.id || current;
      }
    });
    return current;
  }

  function openDrawer() {
    if (!drawer || !backdrop) return;
    drawerOpen = true;
    const detected = detectVisibleChapter();
    if (drawerChapter && detected && Object.prototype.hasOwnProperty.call(store.CHAPTER_LABELS, detected)) {
      drawerChapter.value = detected;
    }
    if (drawerFeedback) {
      drawerFeedback.hidden = true;
      drawerFeedback.textContent = '';
    }
    backdrop.hidden = false;
    drawer.hidden = false;
    requestAnimationFrame(() => {
      backdrop.classList.add('is-open');
      drawer.classList.add('is-open');
    });
    if (triggerBtn) triggerBtn.setAttribute('aria-expanded', 'true');
    setTimeout(() => {
      if (drawerContent) drawerContent.focus();
    }, 60);
  }

  function closeDrawer() {
    if (!drawer || !backdrop || !drawerOpen) return;
    drawerOpen = false;
    backdrop.classList.remove('is-open');
    drawer.classList.remove('is-open');
    if (triggerBtn) triggerBtn.setAttribute('aria-expanded', 'false');
    setTimeout(() => {
      if (!drawerOpen) {
        backdrop.hidden = true;
        drawer.hidden = true;
      }
    }, 220);
    if (triggerBtn) triggerBtn.focus();
  }

  if (triggerBtn) {
    triggerBtn.addEventListener('click', openDrawer);
  }
  if (closeBtn) {
    closeBtn.addEventListener('click', closeDrawer);
  }
  if (backdrop) {
    backdrop.addEventListener('click', closeDrawer);
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawerOpen) {
      e.preventDefault();
      closeDrawer();
    }
  });

  drawerTypeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      drawerType = btn.getAttribute('data-type') || 'insight';
      drawerTypeButtons.forEach((item) => {
        const active = item === btn;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-checked', active ? 'true' : 'false');
      });
    });
  });

  async function handleDrawerSubmit(event) {
    if (event) event.preventDefault();
    if (!drawerContent) return;
    const content = drawerContent.value.trim();
    if (!content) {
      if (drawerFeedback) {
        drawerFeedback.hidden = false;
        drawerFeedback.classList.add('is-error');
        drawerFeedback.textContent = '请先写下一句思考再提交';
      }
      drawerContent.focus();
      return;
    }

    const chosenChapter = drawerChapter ? drawerChapter.value : '';
    if (drawerSubmitBtn) drawerSubmitBtn.disabled = true;

    try {
      const res = await store.createNote({
        content,
        type: drawerType,
        chapter: chosenChapter,
        isMilestone: drawerMilestone ? drawerMilestone.checked : false
      });
      drawerContent.value = '';
      if (drawerMilestone) drawerMilestone.checked = false;
      store.updateNavCounts(res.notes);
      renderChapterEvolutionLinks(res.notes);

      if (drawerFeedback) {
        drawerFeedback.hidden = false;
        drawerFeedback.classList.remove('is-error');
        drawerFeedback.textContent = '';

        const msg = document.createElement('span');
        msg.textContent =
          res.mode === 'server'
            ? '已保存并同步到本地记录。'
            : '已保存在浏览器本地存储。';

        const link = document.createElement('a');
        link.className = 'drawer-feedback-link';
        link.href = chosenChapter
          ? `./notes.html?chapter=${encodeURIComponent(chosenChapter)}`
          : './notes.html';
        link.textContent = '前往演化留言板查看 →';

        drawerFeedback.append(msg, ' ', link);
      }
    } catch (err) {
      if (drawerFeedback) {
        drawerFeedback.hidden = false;
        drawerFeedback.classList.add('is-error');
        drawerFeedback.textContent = err && err.message ? err.message : '保存失败，请重试';
      }
    } finally {
      if (drawerSubmitBtn) drawerSubmitBtn.disabled = false;
    }
  }

  if (drawerForm) {
    drawerForm.addEventListener('submit', handleDrawerSubmit);
  }

  if (drawerContent) {
    drawerContent.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        handleDrawerSubmit();
      }
    });
  }

  // Initial sync of notes count and chapter links
  store.listNotes().then((res) => {
    store.updateNavCounts(res.notes);
    renderChapterEvolutionLinks(res.notes);
  });
})();
