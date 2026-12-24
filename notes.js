(function () {
  const store = window.FangtangNotesStore;
  if (!store) return;

  const header = document.getElementById('site-header');
  const form = document.getElementById('note-composer-form');
  const textarea = document.getElementById('note-content');
  const chapterSelect = document.getElementById('note-chapter');
  const milestoneInput = document.getElementById('note-milestone');
  const submitBtn = document.getElementById('composer-submit-btn');
  const statusEl = document.getElementById('composer-status');

  const composerTypeButtons = Array.from(document.querySelectorAll('#composer-type-group .filter-option'));
  const filterButtons = Array.from(document.querySelectorAll('#stream-type-filter .filter-option'));
  const sortButtons = Array.from(document.querySelectorAll('#stream-sort-group .filter-option'));
  const filterChapterSelect = document.getElementById('filter-chapter');
  const exportBtn = document.getElementById('export-markdown-btn');
  const summaryEl = document.getElementById('chronicle-summary');
  const listEl = document.getElementById('chronicle-list');

  const state = {
    notes: [],
    mode: 'server',
    composerType: 'insight',
    filterType: 'all',
    filterChapter: '',
    sortOrder: 'desc',
    editingId: null,
    confirmDeleteId: null
  };

  // Scrolled header surface separation
  function syncHeaderSurface() {
    if (!header) return;
    header.classList.toggle('is-scrolled', window.scrollY > 18);
  }
  syncHeaderSurface();
  window.addEventListener('scroll', syncHeaderSurface, { passive: true });

  // Read initial ?chapter= query param
  const urlParams = new URLSearchParams(window.location.search);
  const initialChapter = urlParams.get('chapter') || '';
  if (initialChapter && Object.prototype.hasOwnProperty.call(store.CHAPTER_LABELS, initialChapter)) {
    state.filterChapter = initialChapter;
    if (filterChapterSelect) filterChapterSelect.value = initialChapter;
    if (chapterSelect) chapterSelect.value = initialChapter;
  }

  let statusTimer = null;
  function showStatus(message, isError) {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.hidden = false;
    statusEl.classList.toggle('is-error', Boolean(isError));
    clearTimeout(statusTimer);
    if (!isError) {
      statusTimer = setTimeout(() => {
        statusEl.hidden = true;
      }, 3600);
    }
  }

  function syncUrlChapter(chapterId) {
    if (!window.history || !window.history.replaceState) return;
    const url = new URL(window.location.href);
    if (chapterId) {
      url.searchParams.set('chapter', chapterId);
    } else {
      url.searchParams.delete('chapter');
    }
    window.history.replaceState({}, '', url.pathname + url.search + url.hash);
  }

  // Composer type segmented control
  composerTypeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.composerType = btn.getAttribute('data-type') || 'insight';
      composerTypeButtons.forEach((item) => {
        const active = item === btn;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-checked', active ? 'true' : 'false');
      });
    });
  });

  // Stream filter segmented control
  filterButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.filterType = btn.getAttribute('data-filter') || 'all';
      filterButtons.forEach((item) => {
        const active = item === btn;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-checked', active ? 'true' : 'false');
      });
      renderStream();
    });
  });

  // Stream sort segmented control
  sortButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.sortOrder = btn.getAttribute('data-sort') || 'desc';
      sortButtons.forEach((item) => {
        const active = item === btn;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-checked', active ? 'true' : 'false');
      });
      renderStream();
    });
  });

  // Chapter filter select
  if (filterChapterSelect) {
    filterChapterSelect.addEventListener('change', () => {
      state.filterChapter = filterChapterSelect.value;
      syncUrlChapter(state.filterChapter);
      renderStream();
    });
  }

  // Export Markdown
  if (exportBtn) {
    exportBtn.addEventListener('click', () => {
      store.downloadMarkdown(state.notes);
      showStatus('已导出理念演化录.md 文件', false);
    });
  }

  // Submit new note
  async function handleCreateSubmit(event) {
    if (event) event.preventDefault();
    const content = textarea.value.trim();
    if (!content) {
      showStatus('请先写下一句思考再提交', true);
      textarea.focus();
      return;
    }

    submitBtn.disabled = true;
    try {
      const result = await store.createNote({
        content,
        type: state.composerType,
        chapter: chapterSelect ? chapterSelect.value : '',
        isMilestone: milestoneInput ? milestoneInput.checked : false
      });
      state.notes = result.notes;
      state.mode = result.mode;
      textarea.value = '';
      if (milestoneInput) milestoneInput.checked = false;
      store.updateNavCounts(state.notes);
      renderStream();
      showStatus(
        result.mode === 'server'
          ? '已记录，并同步写入本地 JSON 与 Markdown 文件'
          : '已保存在浏览器本地存储（可随时导出 Markdown）',
        false
      );
    } catch (err) {
      showStatus(err && err.message ? err.message : '保存失败，请重试', true);
    } finally {
      submitBtn.disabled = false;
    }
  }

  if (form) {
    form.addEventListener('submit', handleCreateSubmit);
  }

  if (textarea) {
    textarea.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        handleCreateSubmit();
      }
    });
  }

  function getFilteredNotes() {
    const filtered = state.notes.filter((note) => {
      if (state.filterType === 'milestone' && !note.isMilestone) return false;
      if (
        state.filterType !== 'all' &&
        state.filterType !== 'milestone' &&
        note.type !== state.filterType
      ) {
        return false;
      }
      if (state.filterChapter && note.chapter !== state.filterChapter) {
        return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      const cmp = String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
      const tie = cmp !== 0 ? cmp : String(a.id || '').localeCompare(String(b.id || ''));
      return state.sortOrder === 'asc' ? tie : -tie;
    });

    return filtered;
  }

  function createChapterSelectElement(selectedValue) {
    const select = document.createElement('select');
    select.className = 'clean-select';
    select.setAttribute('aria-label', '选择关联章节');
    store.CHAPTERS.forEach((ch) => {
      const opt = document.createElement('option');
      opt.value = ch.id;
      opt.textContent = ch.label;
      if (ch.id === selectedValue) opt.selected = true;
      select.appendChild(opt);
    });
    return select;
  }

  function createTypeSelectElement(selectedValue) {
    const select = document.createElement('select');
    select.className = 'clean-select';
    select.setAttribute('aria-label', '选择演化类型');
    store.NOTE_TYPES.forEach((t) => {
      const opt = document.createElement('option');
      opt.value = t.id;
      opt.textContent = t.label;
      if (t.id === selectedValue) opt.selected = true;
      select.appendChild(opt);
    });
    return select;
  }

  function buildEditForm(note) {
    const editor = document.createElement('form');
    editor.className = 'inline-editor';

    const editArea = document.createElement('textarea');
    editArea.className = 'composer-textarea inline-editor-textarea';
    editArea.rows = 4;
    editArea.value = note.content;
    editArea.setAttribute('aria-label', '编辑记录内容');

    const metaRow = document.createElement('div');
    metaRow.className = 'inline-editor-row';

    const typeSelect = createTypeSelectElement(note.type);
    const chSelect = createChapterSelectElement(note.chapter || '');

    const milestoneLabel = document.createElement('label');
    milestoneLabel.className = 'milestone-checkbox';
    const milestoneBox = document.createElement('input');
    milestoneBox.type = 'checkbox';
    milestoneBox.checked = Boolean(note.isMilestone);
    const milestoneText = document.createElement('span');
    milestoneText.textContent = '重要升级';
    milestoneLabel.append(milestoneBox, milestoneText);

    metaRow.append(typeSelect, chSelect, milestoneLabel);

    const actions = document.createElement('div');
    actions.className = 'inline-editor-actions';

    const saveBtn = document.createElement('button');
    saveBtn.type = 'submit';
    saveBtn.className = 'text-action text-action--accent';
    saveBtn.textContent = '保存修改';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'text-action';
    cancelBtn.textContent = '取消';
    cancelBtn.addEventListener('click', () => {
      state.editingId = null;
      renderStream();
    });

    actions.append(saveBtn, cancelBtn);
    editor.append(editArea, metaRow, actions);

    async function saveEdit(ev) {
      if (ev) ev.preventDefault();
      const updatedText = editArea.value.trim();
      if (!updatedText) {
        showStatus('留言内容不能为空', true);
        editArea.focus();
        return;
      }
      saveBtn.disabled = true;
      try {
        const res = await store.updateNote(note.id, {
          content: updatedText,
          type: typeSelect.value,
          chapter: chSelect.value,
          isMilestone: milestoneBox.checked
        });
        state.notes = res.notes;
        state.editingId = null;
        store.updateNavCounts(state.notes);
        renderStream();
        showStatus('已更新记录', false);
      } catch (err) {
        showStatus(err && err.message ? err.message : '更新失败', true);
        saveBtn.disabled = false;
      }
    }

    editor.addEventListener('submit', saveEdit);
    editArea.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        saveEdit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        state.editingId = null;
        renderStream();
      }
    });

    setTimeout(() => {
      editArea.focus();
      editArea.setSelectionRange(editArea.value.length, editArea.value.length);
    }, 0);

    return editor;
  }

  function renderStream() {
    if (!listEl) return;

    const total = state.notes.length;
    const milestoneCount = state.notes.filter((n) => n.isMilestone).length;
    const filtered = getFilteredNotes();

    if (summaryEl) {
      const storageLabel = state.mode === 'server' ? '已自动同步至本地文件' : '浏览器本地存储模式';
      summaryEl.textContent = `共 ${total} 条记录，重要升级 ${milestoneCount} 条 · ${storageLabel}`;
    }

    listEl.textContent = '';

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'chronicle-empty';

      const msg = document.createElement('p');
      if (total === 0) {
        msg.textContent = '还没有记录。在上方写下第一笔关于「简单」的新体悟、真实实验或理念修正。';
      } else {
        msg.textContent = '当前筛选条件下暂无记录。';
      }
      empty.appendChild(msg);

      if (total > 0) {
        const resetBtn = document.createElement('button');
        resetBtn.type = 'button';
        resetBtn.className = 'text-action text-action--accent';
        resetBtn.textContent = '查看全部记录';
        resetBtn.addEventListener('click', () => {
          state.filterType = 'all';
          state.filterChapter = '';
          if (filterChapterSelect) filterChapterSelect.value = '';
          syncUrlChapter('');
          filterButtons.forEach((item) => {
            const active = item.getAttribute('data-filter') === 'all';
            item.classList.toggle('is-active', active);
            item.setAttribute('aria-checked', active ? 'true' : 'false');
          });
          renderStream();
        });
        empty.appendChild(resetBtn);
      }

      listEl.appendChild(empty);
      return;
    }

    filtered.forEach((note) => {
      const article = document.createElement('article');
      article.className = note.isMilestone
        ? 'chronicle-entry chronicle-entry--milestone'
        : 'chronicle-entry';
      article.setAttribute('data-note-id', note.id);

      // Left column: Date, type, milestone indicator, chapter jump link
      const metaCol = document.createElement('div');
      metaCol.className = 'entry-meta';

      const dateEl = document.createElement('time');
      dateEl.className = 'entry-date';
      dateEl.dateTime = note.createdAt || '';
      dateEl.textContent = note.date || '';

      const typeLine = document.createElement('p');
      typeLine.className = 'entry-type-line';
      const typeLabel = store.TYPE_LABELS[note.type] || '新体悟';
      if (note.isMilestone) {
        const milestoneSpan = document.createElement('span');
        milestoneSpan.className = 'entry-milestone-text';
        milestoneSpan.textContent = '重要升级';
        typeLine.append(typeLabel, ' · ', milestoneSpan);
      } else {
        typeLine.textContent = typeLabel;
      }

      metaCol.append(dateEl, typeLine);

      if (note.chapter && store.CHAPTER_LABELS[note.chapter]) {
        const chLink = document.createElement('a');
        chLink.className = 'entry-chapter-link';
        chLink.href = `./index.html#${note.chapter}`;
        chLink.textContent = `↗ ${store.CHAPTER_LABELS[note.chapter]}`;
        metaCol.appendChild(chLink);
      }

      // Right column: Verbatim body or inline editor + quiet actions
      const bodyCol = document.createElement('div');
      bodyCol.className = 'entry-body-col';

      if (state.editingId === note.id) {
        bodyCol.appendChild(buildEditForm(note));
      } else {
        const contentEl = document.createElement('p');
        contentEl.className = 'entry-content';
        contentEl.textContent = note.content;
        bodyCol.appendChild(contentEl);

        const actionsEl = document.createElement('div');
        actionsEl.className = 'entry-actions';

        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = note.isMilestone ? 'text-action text-action--accent' : 'text-action';
        toggleBtn.textContent = note.isMilestone ? '取消重要标记' : '设为重要升级';
        toggleBtn.addEventListener('click', async () => {
          toggleBtn.disabled = true;
          try {
            const res = await store.updateNote(note.id, { isMilestone: !note.isMilestone });
            state.notes = res.notes;
            renderStream();
          } catch (err) {
            showStatus(err && err.message ? err.message : '操作失败', true);
            toggleBtn.disabled = false;
          }
        });

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'text-action';
        editBtn.textContent = '编辑';
        editBtn.addEventListener('click', () => {
          state.editingId = note.id;
          state.confirmDeleteId = null;
          renderStream();
        });

        actionsEl.append(toggleBtn, editBtn);

        if (state.confirmDeleteId === note.id) {
          const confirmBtn = document.createElement('button');
          confirmBtn.type = 'button';
          confirmBtn.className = 'text-action text-action--danger';
          confirmBtn.textContent = '确认删除';
          confirmBtn.addEventListener('click', async () => {
            confirmBtn.disabled = true;
            try {
              const res = await store.deleteNote(note.id);
              state.notes = res.notes;
              state.confirmDeleteId = null;
              store.updateNavCounts(state.notes);
              renderStream();
              showStatus('已删除该条记录', false);
            } catch (err) {
              showStatus(err && err.message ? err.message : '删除失败', true);
              confirmBtn.disabled = false;
            }
          });

          const cancelDelBtn = document.createElement('button');
          cancelDelBtn.type = 'button';
          cancelDelBtn.className = 'text-action';
          cancelDelBtn.textContent = '取消';
          cancelDelBtn.addEventListener('click', () => {
            state.confirmDeleteId = null;
            renderStream();
          });

          actionsEl.append(confirmBtn, cancelDelBtn);
        } else {
          const deleteBtn = document.createElement('button');
          deleteBtn.type = 'button';
          deleteBtn.className = 'text-action';
          deleteBtn.textContent = '删除';
          deleteBtn.addEventListener('click', () => {
            state.confirmDeleteId = note.id;
            renderStream();
          });
          actionsEl.appendChild(deleteBtn);
        }

        bodyCol.appendChild(actionsEl);
      }

      article.append(metaCol, bodyCol);
      listEl.appendChild(article);
    });
  }

  async function init() {
    const result = await store.listNotes();
    state.notes = result.notes;
    state.mode = result.mode;
    store.updateNavCounts(state.notes);
    renderStream();
  }

  init();
})();
