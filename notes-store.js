(function (global) {
  const STORAGE_KEY = 'fangtang_evolution_notes_v1';

  const NOTE_TYPES = [
    { id: 'insight', label: '新体悟' },
    { id: 'experiment', label: '真实实验' },
    { id: 'upgrade', label: '理念升级' }
  ];

  const TYPE_LABELS = NOTE_TYPES.reduce((acc, item) => {
    acc[item.id] = item.label;
    return acc;
  }, {});

  const CHAPTERS = [
    { id: '', label: '不限章节' },
    { id: 'creed', label: '一、核心信仰' },
    { id: 'layers', label: '二、六个层次' },
    { id: 'theses', label: '三、核心观点' },
    { id: 'brand', label: '四、个人品牌' },
    { id: 'slogans', label: '五、品牌口号' },
    { id: 'boundary', label: '六、创作边界' },
    { id: 'manifesto', label: '浓缩自白' }
  ];

  const CHAPTER_LABELS = CHAPTERS.reduce((acc, item) => {
    acc[item.id] = item.label;
    return acc;
  }, {});

  const SEED_NOTES = [
    {
      id: 'note-20261224-seed',
      content: 'V1.0 创作宪章正式确立。从今天起，所有在真实创作中对「简单」更深入的体悟、实验与修正都记录在这里，作为未来演化升级的活水。',
      type: 'upgrade',
      chapter: 'creed',
      isMilestone: true,
      date: '2026.12.24',
      createdAt: '2026-12-24T00:00:00+08:00',
      updatedAt: '2026-12-24T00:00:00+08:00'
    }
  ];

  function canUseApi() {
    return global.location && (global.location.protocol === 'http:' || global.location.protocol === 'https:');
  }

  function formatDateDot(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}.${m}.${d}`;
  }

  function formatTimestampLocal(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    const hh = String(dateObj.getHours()).padStart(2, '0');
    const mm = String(dateObj.getMinutes()).padStart(2, '0');
    const ss = String(dateObj.getSeconds()).padStart(2, '0');
    return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
  }

  function readLocalNotes() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (raw === null) {
        const seeded = SEED_NOTES.map((item) => ({ ...item }));
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
        return seeded;
      }
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_err) {
      return SEED_NOTES.map((item) => ({ ...item }));
    }
  }

  function writeLocalNotes(notes) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
    } catch (_err) {
      // Ignore storage quota or private mode restrictions
    }
  }

  async function apiRequest(url, options) {
    if (!canUseApi()) {
      throw new Error('offline');
    }
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 4000) : null;
    try {
      const response = await fetch(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...(options && options.headers ? options.headers : {})
        },
        signal: controller ? controller.signal : undefined
      });
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error('non-json');
      }
      const data = await response.json();
      if (!response.ok) {
        const err = new Error(data.error || '请求失败');
        err.isApiValidation = response.status >= 400 && response.status < 500;
        throw err;
      }
      return data;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function listNotes() {
    try {
      const data = await apiRequest('./api/notes', { method: 'GET' });
      const notes = Array.isArray(data.notes) ? data.notes : [];
      writeLocalNotes(notes);
      return { notes, mode: 'server' };
    } catch (_err) {
      try {
        if (canUseApi()) {
          const staticData = await apiRequest('./data/notes.json', { method: 'GET' });
          const remoteArr = Array.isArray(staticData)
            ? staticData
            : (staticData && Array.isArray(staticData.notes) ? staticData.notes : null);
          if (remoteArr) {
            const hasLocal = global.localStorage && global.localStorage.getItem(STORAGE_KEY) !== null;
            if (!hasLocal) {
              writeLocalNotes(remoteArr);
              return { notes: remoteArr, mode: 'local' };
            }
            const localArr = readLocalNotes();
            const existingIds = new Set(localArr.map((n) => n.id));
            let merged = false;
            remoteArr.forEach((item) => {
              if (item && item.id && !existingIds.has(item.id)) {
                localArr.push(item);
                merged = true;
              }
            });
            if (merged) writeLocalNotes(localArr);
            return { notes: localArr, mode: 'local' };
          }
        }
      } catch (_staticErr) {
        // Fallback to localStorage seed
      }
      return { notes: readLocalNotes(), mode: 'local' };
    }
  }

  async function createNote(input) {
    const content = String(input.content || '').trim();
    if (!content) {
      throw new Error('留言内容不能为空');
    }
    const payload = {
      content,
      type: TYPE_LABELS[input.type] ? input.type : 'insight',
      chapter: Object.prototype.hasOwnProperty.call(CHAPTER_LABELS, input.chapter || '') ? (input.chapter || '') : '',
      isMilestone: Boolean(input.isMilestone)
    };

    try {
      const data = await apiRequest('./api/notes', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      const notes = Array.isArray(data.notes) ? data.notes : [];
      writeLocalNotes(notes);
      return { note: data.note, notes, mode: 'server' };
    } catch (err) {
      if (err && err.isApiValidation) throw err;
      const now = new Date();
      const note = {
        id: `note-${now.getTime()}-${Math.random().toString(16).slice(2, 8)}`,
        content: payload.content,
        type: payload.type,
        chapter: payload.chapter,
        isMilestone: payload.isMilestone,
        date: formatDateDot(now),
        createdAt: now.toISOString(),
        updatedAt: now.toISOString()
      };
      const notes = readLocalNotes();
      notes.unshift(note);
      writeLocalNotes(notes);
      return { note, notes, mode: 'local' };
    }
  }

  async function updateNote(id, patch) {
    const body = {};
    if (Object.prototype.hasOwnProperty.call(patch, 'content')) {
      const trimmed = String(patch.content || '').trim();
      if (!trimmed) throw new Error('留言内容不能为空');
      body.content = trimmed;
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'type') && TYPE_LABELS[patch.type]) {
      body.type = patch.type;
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'chapter') && Object.prototype.hasOwnProperty.call(CHAPTER_LABELS, patch.chapter || '')) {
      body.chapter = patch.chapter || '';
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'isMilestone')) {
      body.isMilestone = Boolean(patch.isMilestone);
    }

    try {
      const data = await apiRequest(`./api/notes/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(body)
      });
      const notes = Array.isArray(data.notes) ? data.notes : [];
      writeLocalNotes(notes);
      return { note: data.note, notes, mode: 'server' };
    } catch (err) {
      if (err && err.isApiValidation) throw err;
      const notes = readLocalNotes();
      const target = notes.find((item) => item.id === id);
      if (!target) throw new Error('未找到对应记录');
      Object.assign(target, body, { updatedAt: new Date().toISOString() });
      writeLocalNotes(notes);
      return { note: target, notes, mode: 'local' };
    }
  }

  async function deleteNote(id) {
    try {
      const data = await apiRequest(`./api/notes/${encodeURIComponent(id)}`, {
        method: 'DELETE'
      });
      const notes = Array.isArray(data.notes) ? data.notes : [];
      writeLocalNotes(notes);
      return { notes, mode: 'server' };
    } catch (err) {
      if (err && err.isApiValidation) throw err;
      const notes = readLocalNotes().filter((item) => item.id !== id);
      writeLocalNotes(notes);
      return { notes, mode: 'local' };
    }
  }

  function buildMarkdown(notes) {
    const nowStr = formatTimestampLocal(new Date());
    const sortedAsc = [...notes].sort((a, b) => {
      const cmp = String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
      return cmp !== 0 ? cmp : String(a.id || '').localeCompare(String(b.id || ''));
    });
    const milestones = sortedAsc.filter((item) => item.isMilestone);

    const lines = [
      '# 方糖的理念演化录',
      '',
      '- 基准版本：方糖的核心创作哲学 V1.0',
      `- 最后更新：${nowStr}`,
      `- 累计记录：${sortedAsc.length} 条（重要升级 ${milestones.length} 条）`,
      '',
      '## 重要升级汇总（下一版宪章骨架）',
      ''
    ];

    if (milestones.length === 0) {
      lines.push('暂无标记为重要升级的记录。', '');
    } else {
      milestones.forEach((item) => {
        const typeLabel = TYPE_LABELS[item.type] || '新体悟';
        const parts = [`**${item.date || ''}**`, typeLabel];
        if (item.chapter && CHAPTER_LABELS[item.chapter]) {
          parts.push(`关联章节：${CHAPTER_LABELS[item.chapter]}`);
        }
        lines.push(`- ${parts.join(' ｜ ')}`);
        String(item.content || '').split('\n').forEach((para) => {
          lines.push(para.trim() ? `  ${para}` : '');
        });
        lines.push('');
      });
    }

    lines.push('## 全部演化手记（按时间顺读）', '');

    if (sortedAsc.length === 0) {
      lines.push('暂无记录。', '');
    } else {
      sortedAsc.forEach((item) => {
        const typeLabel = TYPE_LABELS[item.type] || '新体悟';
        const parts = [item.date || '', typeLabel];
        if (item.chapter && CHAPTER_LABELS[item.chapter]) {
          parts.push(`关联章节：${CHAPTER_LABELS[item.chapter]}`);
        }
        if (item.isMilestone) {
          parts.push('重要升级');
        }
        lines.push(`### ${parts.join(' ｜ ')}`, '', String(item.content || ''), '');
      });
    }

    return lines.join('\n').trimEnd() + '\n';
  }

  function downloadMarkdown(notes) {
    const md = buildMarkdown(notes);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = '理念演化录.md';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function updateNavCounts(notes) {
    const count = Array.isArray(notes) ? notes.length : 0;
    const links = document.querySelectorAll('[data-notes-nav-link]');
    links.forEach((link) => {
      link.textContent = count > 0 ? `演化留言板 (${count})` : '演化留言板';
    });
  }

  global.FangtangNotesStore = {
    NOTE_TYPES,
    TYPE_LABELS,
    CHAPTERS,
    CHAPTER_LABELS,
    listNotes,
    createNote,
    updateNote,
    deleteNote,
    buildMarkdown,
    downloadMarkdown,
    updateNavCounts
  };
})(window);
