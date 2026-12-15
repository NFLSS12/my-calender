(() => {
  const STORAGE_KEY = 'mycal_pwa_state_v52';
  const HOUR_HEIGHT = 60;

  // ---------- 状態管理 ----------
  const defaultState = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const d = String(now.getDate()).padStart(2, '0');
    return {
      activeTab: 'all', // 'all' | 'personal' | 'sports'
      mainView: 'day', // 'day' (2) | 'multiday' (3) | 'month' (4)
      isListMode: false, // 1: リスト表示切替
      selectedSportCategory: null, // null or 'football' | 'motorsport' | 'cycling' | 'other'
      selectedSeriesFilter: 'すべて',
      selectedSeasonFilter: String(y),
      selectedCyclingClassFilter: 'すべて',
      selectedGroupFilter: 'auto',
      sportDetailStyle: 'date', // 'date' (日付順) | 'grouped' (大会・イベントカード別)
      selectedDateStr: `${y}-${String(m + 1).padStart(2, '0')}-${d}`, // YYYY-MM-DD (表示タイムゾーン基準)
      monthCursor: { year: y, month: m }, // 0-indexed
    timezoneMode: 'auto', // 'auto' | 'Asia/Tokyo' | 'America/New_York' | 'America/Los_Angeles' | 'Europe/London'
    overlapStyle: 'cascade', // 'cascade' (Googleカレンダー風重ね) | 'split' (均等分割)
    groupDenseFootball: true, // アメフト3試合以上の時間帯まとめ
    ncaaMainFilter: 'top25_bowl', // 'top25_bowl' | 'top25' | 'all' | 'none'
    cyclingMinClass: 'UWT', // 旧互換
    cyclingMinClassMen: 'uwt', // 'none' | 'uwt' | 'one_plus' | 'all'
    cyclingMinClassWomen: 'uwt', // 'none' | 'uwt' | 'one_plus' | 'all'
    motogpMainClasses: { MotoGP: true, Moto2: false, Moto3: false }, // MotoGPクラス別メイン表示
    motorsportMainFilters: {
      F1: 'all',
      F2: 'all',
      F3: 'all',
      'Super Formula': 'all',
      'SUPER GT': 'race_only',
      'Formula E': 'quali_race',
      IndyCar: 'race_except_indy500',
      IMSA: 'race_only',
      WEC: 'quali_race',
      NASCAR: 'all',
      WRC: 'all',
      'GT race': 'all'
    },
    mainVisibleCategories: {
      football: true,
      motorsport: true,
      cycling: true,
      other: true,
      personal: true
    },
    mainVisibleSeries: {},
    favoriteKeywords: [...(window.DEFAULT_FAVORITE_KEYWORDS || ['Chiefs', '49ers'])], // まとめ除外・単独表示キーワード
    customGroups: [], // { category, series, name, afterGroup }
    categoryColors: {
      football: window.APP_CATEGORIES.football.color,
      motorsport: window.APP_CATEGORIES.motorsport.color,
      cycling: window.APP_CATEGORIES.cycling.color,
      other: window.APP_CATEGORIES.other.color,
      personal: window.APP_CATEGORIES.personal.color
    },
    seriesColors: Object.fromEntries(
      Object.entries(window.DEFAULT_SERIES_COLORS || {}).map(([k, v]) => [k, v.color])
    ),
    durationRules: JSON.parse(JSON.stringify(window.DEFAULT_DURATION_RULES)),
    syncSettings: JSON.parse(JSON.stringify(window.DEFAULT_SYNC_SETTINGS)),
    deletedOfficialIds: [],
    events: JSON.parse(JSON.stringify(window.INITIAL_EVENTS))
    };
  };

  const INITIAL_EVENTS_MAP = new Map((window.INITIAL_EVENTS || []).map((ev) => [ev.id, ev]));
  const PATCHABLE_FIELDS = [
    'customStartUtc', 'customDurationMinutes', 'offsetMinutes', 'excludedDates',
    'pendingOfficialStartUtc', 'autoUpdatedFromUtc', 'isNewOfficial',
    'title', 'location', 'memo', 'url', 'repeat', 'repeatUntil', 'isAllDay',
    'allDayDate', 'allDayEndDate',
    'category', 'series', 'eventGroup', 'gender', 'raceClass'
  ];

  let state = loadState();

  function applyOfficialMerge(savedMap, startCache, customList, deletedIds) {
    const deletedSet = new Set(deletedIds || []);
    const hasStartCache = Boolean(startCache && Object.keys(startCache).length > 0);
    const mergedEvents = [];
    for (const initEv of window.INITIAL_EVENTS || []) {
      if (deletedSet.has(initEv.id)) continue;
      const next = JSON.parse(JSON.stringify(initEv));
      const patch = savedMap.get(initEv.id);
      if (patch) {
        for (const f of PATCHABLE_FIELDS) {
          if (patch[f] !== undefined) next[f] = patch[f];
        }
      } else if (hasStartCache && !(initEv.id in startCache)) {
        next.isNewOfficial = true;
      }
      const prevStart = (patch && patch.autoStartUtc) || (startCache && startCache[initEv.id]);
      const officialChanged = prevStart && initEv.autoStartUtc && prevStart !== initEv.autoStartUtc;
      if (officialChanged) {
        if (next.customStartUtc || next.offsetMinutes) {
          next.pendingOfficialStartUtc = initEv.autoStartUtc;
        } else {
          next.autoUpdatedFromUtc = prevStart;
        }
      }
      mergedEvents.push(next);
    }
    for (const ce of customList || []) {
      if (ce && ce.id && !INITIAL_EVENTS_MAP.has(ce.id)) {
        mergedEvents.push(ce);
      }
    }
    return mergedEvents;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const merged = { ...defaultState(), ...parsed };
        delete merged.customEvents;
        delete merged.officialPatches;
        delete merged.officialStartCache;

        const defs = window.DEFAULT_SYNC_SETTINGS || {};
        const curSync = { ...(merged.syncSettings || {}) };
        for (const [k, defS] of Object.entries(defs)) {
          if (!curSync[k]) {
            curSync[k] = JSON.parse(JSON.stringify(defS));
          } else {
            if (!curSync[k].sourceUrl && defS.sourceUrl) {
              curSync[k].enabled = defS.enabled;
              curSync[k].frequency = defS.frequency;
            }
            curSync[k].sourceUrl = defS.sourceUrl;
            curSync[k].sourceName = defS.sourceName;
          }
        }
        merged.syncSettings = curSync;

        if (Array.isArray(parsed.customEvents)) {
          // 省容量形式の読み込み
          const patchMap = new Map((parsed.officialPatches || []).map((p) => [p.id, p]));
          merged.events = applyOfficialMerge(patchMap, parsed.officialStartCache, parsed.customEvents, merged.deletedOfficialIds);
        } else if (Array.isArray(parsed.events)) {
          // 旧形式からの自動移行
          const savedMap = new Map();
          const customList = [];
          for (const se of parsed.events) {
            if (!se || !se.id) continue;
            if (INITIAL_EVENTS_MAP.has(se.id)) savedMap.set(se.id, se);
            else customList.push(se);
          }
          merged.events = applyOfficialMerge(savedMap, null, customList, merged.deletedOfficialIds);
        }

        return merged;
      }
    } catch (e) {}
    return defaultState();
  }

  let cachedEffectiveEvents = null;

  function invalidateEventsCache() {
    cachedEffectiveEvents = null;
  }

  const INITIAL_START_CACHE = {};
  for (const initEv of window.INITIAL_EVENTS || []) {
    if (initEv.autoStartUtc) INITIAL_START_CACHE[initEv.id] = initEv.autoStartUtc;
  }

  function saveState() {
    invalidateEventsCache();
    try {
      const customEvents = [];
      const officialPatches = [];
      for (const ev of state.events || []) {
        const initEv = INITIAL_EVENTS_MAP.get(ev.id);
        if (!initEv) {
          customEvents.push(ev);
          continue;
        }
        const patch = {};
        let hasDiff = false;
        for (const f of PATCHABLE_FIELDS) {
          const curVal = ev[f];
          if (curVal === undefined) continue;
          const initVal = initEv[f];
          if (curVal === initVal) continue;
          if (Array.isArray(curVal) && Array.isArray(initVal) && curVal.length === initVal.length && curVal.every((v, i) => v === initVal[i])) {
            continue;
          }
          patch[f] = curVal;
          hasDiff = true;
        }
        if (hasDiff) {
          patch.id = ev.id;
          officialPatches.push(patch);
        }
      }
      const toSave = { ...state, customEvents, officialPatches, officialStartCache: INITIAL_START_CACHE };
      delete toSave.events;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
    } catch (e) {}
  }

  // ---------- タイムゾーン＆日付ユーティリティ ----------
  const tzFormatterCache = {};
  function getTzFormatter(tz) {
    if (!tzFormatterCache[tz]) {
      tzFormatterCache[tz] = new Intl.DateTimeFormat('en-CA', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        weekday: 'short'
      });
    }
    return tzFormatterCache[tz];
  }

  function getActiveTimeZone() {
    if (state.timezoneMode === 'auto') {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Tokyo';
    }
    return state.timezoneMode;
  }

  function getTzShortLabel(tz) {
    if (tz === 'Asia/Tokyo') return 'JST';
    if (tz === 'America/New_York') return 'EST/EDT';
    if (tz === 'America/Los_Angeles') return 'PST/PDT';
    if (tz === 'Europe/London') return 'GMT/BST';
    return tz;
  }

  // UTC ISO文字列から、指定タイムゾーンでの { dateStr, year, month, day, hour, minute, timeStr, weekday } を取得
  function getZonedParts(utcIso, tz = getActiveTimeZone()) {
    const d = new Date(utcIso);
    const fmt = getTzFormatter(tz);
    const parts = {};
    for (const p of fmt.formatToParts(d)) {
      parts[p.type] = p.value;
    }
    const hour = parts.hour === '24' ? 0 : parseInt(parts.hour, 10);
    const minute = parseInt(parts.minute, 10);
    const dateStr = `${parts.year}-${parts.month}-${parts.day}`;
    const timeStr = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    return {
      dateStr,
      year: parseInt(parts.year, 10),
      month: parseInt(parts.month, 10) - 1,
      day: parseInt(parts.day, 10),
      hour,
      minute,
      totalMinutes: hour * 60 + minute,
      timeStr,
      weekday: parts.weekday
    };
  }

  // ローカル表示上の YYYY-MM-DD HH:mm を UTC ISO に変換（編集保存用）
  function zonedLocalToUtcIso(dateStr, timeStr, tz = getActiveTimeZone()) {
    // 簡易オフセット逆算（プロトタイプ用）
    const [y, m, d] = dateStr.split('-').map(Number);
    const [hh, mm] = timeStr.split(':').map(Number);
    const guessUtc = new Date(Date.UTC(y, m - 1, d, hh, mm, 0));
    const zoned = getZonedParts(guessUtc.toISOString(), tz);
    const diffMin =
      (Date.UTC(y, m - 1, d, hh, mm) -
        Date.UTC(zoned.year, zoned.month, zoned.day, zoned.hour, zoned.minute)) /
      60000;
    return new Date(guessUtc.getTime() + diffMin * 60000).toISOString();
  }

  function addDays(dateStr, offset) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + offset));
    return dt.toISOString().slice(0, 10);
  }

  function getWeekdayJp(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    return ['日', '月', '火', '水', '木', '金', '土'][dow];
  }

  function getTodayDateStr() {
    // 本デモでは現在日時(2026-12-09)またはシステム日付を使用
    return getZonedParts(new Date().toISOString()).dateStr;
  }

  // イベントの実効開始時刻・所要時間を取得
  function getEffectiveEvent(ev) {
    let startUtc = ev.customStartUtc || ev.autoStartUtc;
    if (!ev.customStartUtc && ev.offsetMinutes) {
      startUtc = new Date(new Date(ev.autoStartUtc).getTime() + ev.offsetMinutes * 60000).toISOString();
    }
    const durationMin =
      ev.customDurationMinutes != null
        ? ev.customDurationMinutes
        : ev.durationRule === 'custom' && ev.durationMinutes != null
        ? ev.durationMinutes
        : ev.durationRule && state.durationRules[ev.durationRule]
        ? state.durationRules[ev.durationRule].minutes
        : ev.durationMinutes || 90;
    const startParts = getZonedParts(startUtc);
    const endUtc = new Date(new Date(startUtc).getTime() + durationMin * 60000).toISOString();
    const endParts = getZonedParts(endUtc);
    const isAllDay = Boolean(ev.isAllDay);
    if (ev.isAllDay && ev.allDayDate) {
      startParts.dateStr = ev.allDayDate;
    }
    return {
      ...ev,
      isAllDay,
      startUtc,
      endUtc,
      durationMin,
      startParts,
      endParts,
      isManuallyEdited: Boolean(ev.customStartUtc || ev.customDurationMinutes != null || ev.offsetMinutes),
      hasOfficialUpdate: Boolean(ev.pendingOfficialStartUtc && ev.pendingOfficialStartUtc !== ev.customStartUtc)
    };
  }

  function getRepeatLabel(repeat, repeatUntil) {
    const map = {
      none: 'しない',
      daily: '毎日',
      weekdays: '平日（月〜金）',
      weekly: '毎週',
      monthly: '毎月'
    };
    if (!repeat || repeat === 'none') return 'しない';
    const base = map[repeat] || repeat;
    return repeatUntil ? `${base}（〜${repeatUntil}）` : base;
  }

  function addMonthsDateStr(dateStr, monthsToAdd) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const targetMonthIdx = (m - 1) + monthsToAdd;
    const ty = y + Math.floor(targetMonthIdx / 12);
    const tm = ((targetMonthIdx % 12) + 12) % 12;
    const lastDay = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
    const td = Math.min(d, lastDay);
    return `${ty}-${String(tm + 1).padStart(2, '0')}-${String(td).padStart(2, '0')}`;
  }

  function getAllEffectiveEvents() {
    if (cachedEffectiveEvents) return cachedEffectiveEvents;
    const expanded = [];
    for (const raw of state.events) {
      const base = getEffectiveEvent(raw);
      const repeat = raw.repeat || 'none';
      if (repeat === 'none') {
        const startDs = base.startParts.dateStr;
        const multiEndDs =
          base.isAllDay && raw.allDayEndDate && raw.allDayEndDate > startDs
            ? raw.allDayEndDate
            : base.isAllDay && base.durationMin > 1440
            ? addDays(startDs, Math.floor((base.durationMin - 1) / 1440))
            : null;
        if (multiEndDs && multiEndDs > startDs) {
          let curDs = startDs;
          let guard = 0;
          while (curDs <= multiEndDs && guard < 60) {
            expanded.push({
              ...base,
              occurrenceDate: curDs,
              isRecurring: false,
              startParts: { ...base.startParts, dateStr: curDs }
            });
            curDs = addDays(curDs, 1);
            guard++;
          }
        } else {
          expanded.push({ ...base, occurrenceDate: base.startParts.dateStr, isRecurring: false });
        }
        continue;
      }

      const startDs = base.startParts.dateStr;
      const limitDs = raw.repeatUntil || addDays(startDs, 180);
      const excluded = new Set(raw.excludedDates || []);
      let step = 0;
      let count = 0;

      while (count < 200) {
        let curDs = startDs;
        if (repeat === 'daily' || repeat === 'weekdays') {
          curDs = addDays(startDs, step);
        } else if (repeat === 'weekly') {
          curDs = addDays(startDs, step * 7);
        } else if (repeat === 'monthly') {
          curDs = addMonthsDateStr(startDs, step);
        }
        step++;
        if (curDs > limitDs) break;

        if (repeat === 'weekdays') {
          const [yy, mm, dd] = curDs.split('-').map(Number);
          const dow = new Date(Date.UTC(yy, mm - 1, dd)).getUTCDay();
          if (dow === 0 || dow === 6) continue;
        }
        count++;
        if (excluded.has(curDs)) continue;

        if (curDs === startDs) {
          expanded.push({ ...base, occurrenceDate: curDs, isRecurring: true });
        } else {
          const occStartUtc = base.isAllDay
            ? base.startUtc
            : zonedLocalToUtcIso(curDs, base.startParts.timeStr);
          const occEndUtc = new Date(new Date(occStartUtc).getTime() + base.durationMin * 60000).toISOString();
          const occStartParts = getZonedParts(occStartUtc);
          if (base.isAllDay) occStartParts.dateStr = curDs;
          const occEndParts = getZonedParts(occEndUtc);
          expanded.push({
            ...base,
            occurrenceDate: curDs,
            isRecurring: true,
            startUtc: occStartUtc,
            endUtc: occEndUtc,
            startParts: occStartParts,
            endParts: occEndParts
          });
        }
      }
    }
    cachedEffectiveEvents = expanded.sort((a, b) => new Date(a.startUtc) - new Date(b.startUtc));
    return cachedEffectiveEvents;
  }

  function getMainEvents() {
    const minCls = state.cyclingMinClass || 'UWT';
    const ncaaFilter = state.ncaaMainFilter || 'top25_bowl';
    const vis = state.mainVisibleCategories || {};
    const visSer = state.mainVisibleSeries || {};
    return getAllEffectiveEvents().filter((ev) => {
      if (vis[ev.category] === false) return false;
      if (ev.category !== 'cycling' && ev.series && visSer[ev.series] === false) return false;
      if (ev.category === 'football' && ev.series === 'NCAA') {
        if (ncaaFilter === 'none') return false;
        if (ncaaFilter === 'top25' && !ev.isTop25) return false;
        if (ncaaFilter === 'top25_bowl' && !ev.isTop25 && !ev.isBowl) return false;
      }
      if (ev.category === 'motorsport' && ev.series === 'MotoGP' && ev.motogpClass) {
        const mgp = state.motogpMainClasses || { MotoGP: true, Moto2: false, Moto3: false };
        if (mgp[ev.motogpClass] === false) return false;
      }
      if (ev.category === 'motorsport' && ev.series) {
        const msFilters = state.motorsportMainFilters || {};
        const fMode = msFilters[ev.series] || 'all';
        if (fMode !== 'all') {
          const isIndy500 =
            ev.series === 'IndyCar' &&
            fMode === 'race_except_indy500' &&
            ((ev.eventGroup || '').includes('Indianapolis 500') ||
              (ev.title || '').includes('Indianapolis 500') ||
              ev.durationRule === 'indy_500');
          if (!isIndy500) {
            const rule = ev.durationRule || '';
            const tLow = (ev.title || '').toLowerCase();
            const isRace =
              rule.endsWith('_race') ||
              rule.endsWith('_sprint') ||
              rule.endsWith('_feature') ||
              /^wec_race_|^imsa_(?:sprint|6h|10h|12h|24h)|^indy_(?:race|500)|^gt_24h$/.test(rule) ||
              tLow.includes('決勝') ||
              tLow.includes('race') ||
              tLow.includes('スプリント') ||
              tLow.includes('sprint');
            const isQuali =
              rule.endsWith('_quali') ||
              tLow.includes('予選') ||
              tLow.includes('qualif') ||
              tLow.includes('hyperpole');
            if ((fMode === 'race_only' || fMode === 'race_except_indy500') && !isRace) return false;
            if (fMode === 'quali_race' && !isRace && !isQuali) return false;
          }
        }
      }
      if (ev.category === 'cycling') {
        const g = ev.gender === 'women' ? 'women' : 'men';
        const mode = g === 'women' ? (state.cyclingMinClassWomen || 'uwt') : (state.cyclingMinClassMen || 'uwt');
        if (mode === 'none') return false;
        if (mode === 'uwt') return ev.raceClass === 'UWT';
        if (mode === 'one_plus') return ['UWT', 'Pro', '1', 'WC', 'CC', 'NC'].includes(ev.raceClass);
        return true;
      }
      return true;
    });
  }

  // 日跨ぎイベントを指定日(0:00〜24:00)のスライスに分割して取得
  function getTimelineSlicesForDate(events, targetDateStr) {
    const slices = [];
    for (const ev of events) {
      if (ev.isAllDay) continue;
      const startDs = ev.startParts.dateStr;
      const endDs = ev.endParts.dateStr;
      const endMin = ev.endParts.totalMinutes;

      if (startDs === targetDateStr) {
        const sMin = ev.startParts.totalMinutes;
        const eMin = endDs === targetDateStr ? Math.max(sMin + 20, endMin) : 1440;
        const label =
          endDs === targetDateStr
            ? `${ev.startParts.timeStr}〜${ev.endParts.timeStr}`
            : `${ev.startParts.timeStr}〜翌${ev.endParts.timeStr}`;
        slices.push({
          ...ev,
          startParts: { ...ev.startParts, totalMinutes: sMin },
          durationMin: Math.max(20, eMin - sMin),
          sliceTimeLabel: label
        });
      } else if (startDs < targetDateStr && endDs >= targetDateStr) {
        if (endDs === targetDateStr && endMin === 0) continue;
        const eMin = endDs === targetDateStr ? endMin : 1440;
        const label =
          endDs === targetDateStr
            ? `前日${ev.startParts.timeStr}〜${ev.endParts.timeStr}`
            : `継続 (${ev.startParts.timeStr}〜)`;
        slices.push({
          ...ev,
          startParts: { ...ev.startParts, dateStr: targetDateStr, totalMinutes: 0 },
          durationMin: Math.max(20, eMin),
          sliceTimeLabel: label
        });
      }
    }
    return slices;
  }

  function hexToSolidPastel(hex, ratio = 0.16) {
    const clean = (hex || '#007aff').replace('#', '');
    const r = parseInt(clean.slice(0, 2), 16) || 0;
    const g = parseInt(clean.slice(2, 4), 16) || 122;
    const b = parseInt(clean.slice(4, 6), 16) || 255;
    const mr = Math.round(255 * (1 - ratio) + r * ratio);
    const mg = Math.round(255 * (1 - ratio) + g * ratio);
    const mb = Math.round(255 * (1 - ratio) + b * ratio);
    return `rgb(${mr}, ${mg}, ${mb})`;
  }

  function getCategoryStyle(categoryKey, seriesName = null, gender = null) {
    const base = window.APP_CATEGORIES[categoryKey] || window.APP_CATEGORIES.other;
    let effectiveSeries = seriesName;
    if (categoryKey === 'cycling') {
      effectiveSeries = gender === 'women' ? 'UCI_women' : 'UCI_men';
    }
    const seriesCol = effectiveSeries && state.seriesColors ? state.seriesColors[effectiveSeries] : null;
    const catCol = (state.categoryColors && state.categoryColors[categoryKey]) || base.color;
    const color = seriesCol || catCol;
    return {
      ...base,
      color,
      bg: hexToSolidPastel(color, 0.16)
    };
  }

  // ---------- DOM要素 ----------
  const mainEl = document.getElementById('main-content');
  const headerTitleEl = document.getElementById('header-title');
  const backBtn = document.getElementById('header-back-btn');
  const backLabelEl = document.getElementById('header-back-label');
  const toggleListBtn = document.getElementById('toggle-list-btn');
  const notifBadgeEl = document.getElementById('notif-badge');
  const addEventBtn = document.getElementById('add-event-btn');
  const tzLabelEl = document.getElementById('tz-label');
  const viewBadgeEl = document.getElementById('view-badge');
  const settingsDrawer = document.getElementById('settings-drawer');
  const drawerBackdrop = document.getElementById('drawer-backdrop');
  const settingsBody = document.getElementById('settings-body');
  const eventModalBackdrop = document.getElementById('event-modal-backdrop');
  const eventModal = document.getElementById('event-modal');
  const icsModalBackdrop = document.getElementById('ics-modal-backdrop');
  const icsModal = document.getElementById('ics-modal');
  const toastEl = document.getElementById('ios-toast');

  let toastTimer = null;
  let toastHideTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    clearTimeout(toastTimer);
    clearTimeout(toastHideTimer);
    toastEl.classList.remove('hidden');
    requestAnimationFrame(() => {
      toastEl.classList.add('show');
    });
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('show');
      toastHideTimer = setTimeout(() => {
        if (!toastEl.classList.contains('show')) toastEl.classList.add('hidden');
      }, 240);
    }, 2600);
  }

  const modalCloseTimers = new WeakMap();
  function openModalBackdrop(backdrop) {
    if (!backdrop) return;
    const t = modalCloseTimers.get(backdrop);
    if (t) {
      clearTimeout(t);
      modalCloseTimers.delete(backdrop);
    }
    backdrop.classList.remove('hidden');
    requestAnimationFrame(() => {
      backdrop.classList.add('open');
    });
  }

  function closeModalBackdrop(backdrop) {
    if (!backdrop) return;
    const t = modalCloseTimers.get(backdrop);
    if (t) clearTimeout(t);
    backdrop.classList.remove('open');
    const timer = setTimeout(() => {
      if (!backdrop.classList.contains('open')) {
        backdrop.classList.add('hidden');
      }
      modalCloseTimers.delete(backdrop);
    }, 280);
    modalCloseTimers.set(backdrop, timer);
  }

  function getNotificationEvents() {
    return state.events.filter((e) => Boolean(e.pendingOfficialStartUtc || e.autoUpdatedFromUtc || e.isNewOfficial));
  }

  // ---------- ヘッダー＆タブ更新 ----------
  function updateChrome() {
    const tz = getActiveTimeZone();
    tzLabelEl.textContent = `${getTzShortLabel(tz)} (${tz})${state.timezoneMode === 'auto' ? ' · 自動' : ' · 手動'}`;

    const notifCount = getNotificationEvents().length;
    if (notifBadgeEl) {
      notifBadgeEl.textContent = notifCount > 99 ? '99+' : String(notifCount);
      notifBadgeEl.classList.toggle('hidden', notifCount === 0);
    }

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === state.activeTab);
    });

    if (state.activeTab === 'all') {
      toggleListBtn.classList.remove('hidden');
      toggleListBtn.classList.toggle('active', state.isListMode);
      addEventBtn.classList.remove('hidden');

      if (state.isListMode) {
        backBtn.classList.add('hidden');
        headerTitleEl.textContent = '予定リスト';
        viewBadgeEl.textContent = '1: リスト';
      } else if (state.mainView === 'day') {
        backBtn.classList.remove('hidden');
        backLabelEl.textContent = '複数日';
        const [y, m] = state.selectedDateStr.split('-').map(Number);
        headerTitleEl.textContent = `${y}年${m}月`;
        viewBadgeEl.textContent = '2: 1日表示';
      } else if (state.mainView === 'multiday') {
        backBtn.classList.remove('hidden');
        const [y, m] = state.selectedDateStr.split('-').map(Number);
        backLabelEl.textContent = `${m}月`;
        headerTitleEl.textContent = `${y}年${m}月`;
        viewBadgeEl.textContent = '3: 複数日';
      } else {
        backBtn.classList.add('hidden');
        headerTitleEl.textContent = `${state.monthCursor.year}年${state.monthCursor.month + 1}月`;
        viewBadgeEl.textContent = '4: 月カレンダー';
      }
    } else if (state.activeTab === 'personal') {
      toggleListBtn.classList.add('hidden');
      addEventBtn.classList.remove('hidden');
      backBtn.classList.add('hidden');
      headerTitleEl.textContent = '自分の予定';
      viewBadgeEl.textContent = '個人リスト';
    } else {
      toggleListBtn.classList.add('hidden');
      addEventBtn.classList.remove('hidden');
      if (state.selectedSportCategory) {
        const cat = window.APP_CATEGORIES[state.selectedSportCategory];
        const filterLabels = { 'gender:men': '男子', 'gender:women': '女子' };
        const subTitle =
          state.sportDetailStyle === 'grouped' && state.selectedSeriesFilter !== 'すべて'
            ? filterLabels[state.selectedSeriesFilter] || state.selectedSeriesFilter
            : cat.name;
        backBtn.classList.remove('hidden');
        backLabelEl.textContent = 'その他';
        headerTitleEl.textContent = `${cat.icon} ${subTitle}`;
        viewBadgeEl.textContent = state.sportDetailStyle === 'grouped' ? '専用ページ' : '日付順';
      } else {
        backBtn.classList.add('hidden');
        headerTitleEl.textContent = 'その他（競技別）';
        viewBadgeEl.textContent = 'カテゴリ選択';
      }
    }
  }

  // ---------- レンダリング分岐 ----------
  function render() {
    updateChrome();
    if (state.activeTab === 'all') {
      if (state.isListMode) renderMainListView();
      else if (state.mainView === 'day') renderDayView();
      else if (state.mainView === 'multiday') renderMultiDayView();
      else renderMonthView();
    } else if (state.activeTab === 'personal') {
      renderPersonalView();
    } else {
      if (state.selectedSportCategory) renderSportDetailView(state.selectedSportCategory);
      else renderSportsMenuView();
    }
  }

  // ---------- 1: メイン・リスト表示 ----------
  function renderMainListView() {
    const events = getMainEvents();
    renderGroupedByDateList(events, '予定はありません');
  }

  let listSearchQuery = '';

  function filterEventsByQuery(events, query) {
    const q = (query || '').trim().toLowerCase();
    if (!q) return events;
    return events.filter((ev) => {
      const title = (ev.title || '').toLowerCase();
      const loc = (ev.location || '').toLowerCase();
      return title.includes(q) || loc.includes(q);
    });
  }

  function renderSearchBarHtml(query) {
    return `
      <div class="list-search-wrap">
        <div class="list-search-box">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#8e8e93" stroke-width="2.2" stroke-linecap="round">
            <circle cx="11" cy="11" r="8"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>
          <input type="text" id="list-search-input" value="${escapeHtml(query)}" placeholder="イベント名・場所で検索" />
          ${query ? '<button class="list-search-clear" id="list-search-clear" aria-label="クリア">×</button>' : ''}
        </div>
      </div>
    `;
  }

  function scrollToTodayInList() {
    if (listSearchQuery) return;
    const todayStr = getTodayDateStr();
    const rows = mainEl.querySelectorAll('.list-event-row[data-date]');
    let targetEl = null;
    for (const r of rows) {
      if (r.dataset.date >= todayStr) {
        if (state.activeTab === 'sports' && state.selectedSportCategory && state.sportDetailStyle === 'grouped') {
          targetEl = r.closest('.event-group-card') || r;
        } else if (r.previousElementSibling && r.previousElementSibling.classList.contains('list-section-header')) {
          targetEl = r.previousElementSibling;
        } else {
          targetEl = r;
        }
        break;
      }
    }
    if (targetEl) {
      requestAnimationFrame(() => {
        const mainRect = mainEl.getBoundingClientRect();
        const targetRect = targetEl.getBoundingClientRect();
        const searchBar = mainEl.querySelector('.list-search-wrap');
        const offset = searchBar ? searchBar.offsetHeight + 6 : 8;
        mainEl.scrollTop += targetRect.top - mainRect.top - offset;
      });
    } else {
      mainEl.scrollTop = 0;
    }
  }

  function renderGroupedByDateList(events, emptyText) {
    const buildBody = (q) => {
      const matched = filterEventsByQuery(events, q);
      if (!matched.length) {
        return `<div style="padding:40px;text-align:center;color:#8e8e93;">${q ? '検索に一致する予定はありません' : emptyText}</div>`;
      }
      const grouped = {};
      for (const ev of matched) {
        const ds = ev.startParts.dateStr;
        if (!grouped[ds]) grouped[ds] = [];
        grouped[ds].push(ev);
      }
      const todayStr = getTodayDateStr();
      let html = '';
      for (const ds of Object.keys(grouped).sort()) {
        const [, m, d] = ds.split('-').map(Number);
        const isToday = ds === todayStr ? ' · 今日' : '';
        html += `<div class="list-section-header">${m}月${d}日 (${getWeekdayJp(ds)})${isToday}</div>`;
        for (const ev of grouped[ds]) {
          html += renderListEventRow(ev);
        }
      }
      return html;
    };

    mainEl.innerHTML = `${renderSearchBarHtml(listSearchQuery)}<div id="list-results-body">${buildBody(listSearchQuery)}</div>`;
    bindListRowClicks();
    scrollToTodayInList();
    bindListSearchEvents(() => {
      const bodyEl = document.getElementById('list-results-body');
      if (bodyEl) {
        bodyEl.innerHTML = buildBody(listSearchQuery);
        bindListRowClicks();
      }
    });
  }

  function bindListSearchEvents(onUpdateBody) {
    const inputEl = document.getElementById('list-search-input');
    const clearBtn = document.getElementById('list-search-clear');
    if (inputEl) {
      inputEl.addEventListener('input', (e) => {
        listSearchQuery = e.target.value;
        onUpdateBody();
        const wrap = inputEl.parentElement;
        let btn = document.getElementById('list-search-clear');
        if (listSearchQuery && !btn && wrap) {
          btn = document.createElement('button');
          btn.className = 'list-search-clear';
          btn.id = 'list-search-clear';
          btn.setAttribute('aria-label', 'クリア');
          btn.textContent = '×';
          wrap.appendChild(btn);
          btn.onclick = () => {
            listSearchQuery = '';
            inputEl.value = '';
            btn.remove();
            onUpdateBody();
            inputEl.focus();
          };
        } else if (!listSearchQuery && btn) {
          btn.remove();
        }
      });
    }
    if (clearBtn) {
      clearBtn.onclick = () => {
        listSearchQuery = '';
        if (inputEl) {
          inputEl.value = '';
          inputEl.focus();
        }
        clearBtn.remove();
        onUpdateBody();
      };
    }
  }

  function isFavoriteTitle(title) {
    const keywords = (state.favoriteKeywords || []).map((k) => k.trim().toLowerCase()).filter(Boolean);
    const t = (title || '').toLowerCase();
    return keywords.some((kw) => t.includes(kw));
  }

  function getBroadcastLabel(ev) {
    if (!ev || (ev.series !== 'NFL' && ev.series !== 'NCAA' && ev.series !== 'IndyCar')) return '';
    const m = String(ev.memo || '').match(/放送局:\s*([^\n]+)/);
    return m ? m[1].trim() : '';
  }

  function renderListEventRow(ev) {
    const cat = getCategoryStyle(ev.category, ev.series, ev.gender);
    const isFav = ev.isFavorite || isFavoriteTitle(ev.title);
    const badges = `
      ${ev.isTop25 ? '<span class="badge-edited" style="color:#ff9500;font-weight:700;">Top25</span>' : ''}
      ${ev.isManuallyEdited ? '<span class="badge-edited">✎</span>' : ''}
      ${ev.hasOfficialUpdate ? '<span class="badge-warn">⚠️公式変更</span>' : ''}
    `;
    const [, sm, sd] = ev.startParts.dateStr.split('-').map(Number);
    const datePrefix = `<span style="font-size:11px;font-weight:500;color:#8e8e93;margin-right:4px;">${sm}/${sd}(${getWeekdayJp(ev.startParts.dateStr)})</span>`;
    const timeCol = ev.isAllDay
      ? `<div class="list-event-time" style="color:${cat.color};">${datePrefix}終日<small>${escapeHtml(ev.series || cat.name)}</small></div>`
      : `<div class="list-event-time">${datePrefix}${ev.startParts.timeStr}<small>〜${ev.endParts.timeStr} (${formatDuration(ev.durationMin)})</small></div>`;
    const classTag = ev.raceClass ? ` [${ev.raceClass}]` : '';
    const broadcast = getBroadcastLabel(ev);
    const broadcastTag = broadcast ? ` <span class="broadcast-tag">📺 ${escapeHtml(broadcast)}</span>` : '';
    const locPart = ev.location ? ` · ${escapeHtml(ev.location)}` : '';
    return `
      <div class="list-event-row" data-event-id="${ev.id}" data-occ-date="${ev.occurrenceDate || ev.startParts.dateStr}" data-date="${ev.startParts.dateStr}">
        <div class="list-color-bar" style="background:${cat.color}"></div>
        <div class="list-event-info">
          <div class="list-event-title">${isFav ? '<span style="color:#ff9500;">★</span> ' : ''}${ev.isRecurring ? '🔁 ' : ''}${escapeHtml(ev.title)} ${badges}</div>
          <div class="list-event-sub">${cat.icon} ${ev.series || cat.name}${classTag}${locPart}${broadcastTag}</div>
        </div>
        ${timeCol}
      </div>
    `;
  }

  let preservedDayScrollTop = null;

  // ---------- 2: 1日タイムライン表示 ----------
  function renderDayView() {
    const events = getMainEvents();
    const todayStr = getTodayDateStr();
    const eventDates = new Set(events.map((e) => e.startParts.dateStr));

    // 選択日を含む7日間ストリップ（前週・今週・翌週の3ペインで横スワイプ対応）
    const [sy, sm, sd] = state.selectedDateStr.split('-').map(Number);
    const buildWeekStripPane = (anchorDs) => {
      const [ay, am, ad] = anchorDs.split('-').map(Number);
      const dow = new Date(Date.UTC(ay, am - 1, ad)).getUTCDay();
      let html = '<div class="day-strip">';
      for (let i = 0; i < 7; i++) {
        const ds = addDays(anchorDs, i - dow);
        const dayNum = parseInt(ds.split('-')[2], 10);
        const cls = [
          'day-strip-cell',
          ds === state.selectedDateStr ? 'selected' : '',
          ds === todayStr ? 'today' : '',
          eventDates.has(ds) ? 'has-events' : ''
        ].join(' ');
        html += `
          <div class="${cls}" data-pick-date="${ds}">
            <span class="day-strip-dow">${getWeekdayJp(ds)}</span>
            <span class="day-strip-num">${dayNum}</span>
            <span class="day-strip-dot"></span>
          </div>
        `;
      }
      html += '</div>';
      return html;
    };

    const prevWeekDateStr = addDays(state.selectedDateStr, -7);
    const nextWeekDateStr = addDays(state.selectedDateStr, 7);
    const stripHtml = `
      <div class="day-strip-viewport" id="day-strip-viewport">
        <div class="day-strip-track" id="day-strip-track">
          ${buildWeekStripPane(prevWeekDateStr)}
          ${buildWeekStripPane(state.selectedDateStr)}
          ${buildWeekStripPane(nextWeekDateStr)}
        </div>
      </div>
    `;

    const dayEvents = events.filter((e) => e.startParts.dateStr === state.selectedDateStr);
    const allDayEvents = dayEvents.filter((e) => e.isAllDay);
    const timedEvents = dayEvents.filter((e) => !e.isAllDay);

    const bannerHtml = `
      <div class="day-subbanner">
        <span>${sy}年${sm}月${sd}日 (${getWeekdayJp(state.selectedDateStr)}) · ${dayEvents.length}件</span>
        <button class="today-pill-btn" id="jump-today-btn">今日</button>
      </div>
    `;

    let allDayHtml = '';
    if (allDayEvents.length) {
      allDayHtml = `
        <div class="allday-bar">
          <div class="allday-label">終日</div>
          <div class="allday-pills">
            ${renderAllDayPillsHtml(allDayEvents, false)}
          </div>
        </div>
      `;
    }

    // 0〜23時グリッド生成ヘルパー（前日・当日・翌日の3枚パネル用）
    const buildTimelinePaneHtml = (ds) => {
      const targetTimed = getTimelineSlicesForDate(events, ds);
      let hrs = '';
      for (let h = 0; h < 24; h++) {
        hrs += `
          <div class="timeline-hour-row" style="top:${h * HOUR_HEIGHT}px;">
            <div class="timeline-hour-label">${String(h).padStart(2, '0')}:00</div>
            <div class="timeline-hour-line"></div>
          </div>
        `;
      }
      const prep = prepareTimelineEvents(targetTimed);
      const pos = layoutOverlappingEvents(prep, state.overlapStyle || 'cascade', 3);
      let blks = '';
      for (const item of pos) {
        const ev = item.ev;
        const cat = getCategoryStyle(ev.category, ev.series, ev.gender);
        const top = ev.startParts.totalMinutes * (HOUR_HEIGHT / 60);
        const height = Math.max(26, ev.durationMin * (HOUR_HEIGHT / 60));
        const warnIcon = ev.hasOfficialUpdate ? '⚠️ ' : ev.isFavorite ? '★ ' : '';
        const editedMark = ev.isManuallyEdited ? ' <span style="opacity:0.55;font-size:9px;">✎</span>' : '';
        const extraClass = ev.isGroup ? 'is-group-block' : ev.isFavorite ? 'is-favorite' : '';
        const dataAttrs = ev.isGroup
          ? `data-group-ids="${ev.groupedIds.join(',')}" data-group-title="${escapeHtml(ev.title)}"`
          : `data-event-id="${ev.id}" data-occ-date="${ev.occurrenceDate || ev.startParts.dateStr}"`;
        const timeDisp = ev.sliceTimeLabel || `${ev.startParts.timeStr}〜${ev.endParts.timeStr}`;
        const broadcast = getBroadcastLabel(ev);
        const broadcastSuffix = broadcast ? ` · 📺 ${escapeHtml(broadcast)}` : '';
        blks += `
          <div class="timeline-event-block ${extraClass}" ${dataAttrs}
            style="top:${top}px;height:${height}px;left:calc(${item.leftPct}% + 2px);width:calc(${item.widthPct}% - 4px);z-index:${item.zIndex};background:${cat.bg};color:${cat.color};">
            <div class="timeline-event-title">${warnIcon}${escapeHtml(ev.title)}</div>
            <div class="timeline-event-meta">${timeDisp} · ${escapeHtml(ev.location || cat.name)}${broadcastSuffix}${editedMark}</div>
          </div>
        `;
      }
      let nowLine = '';
      if (ds === todayStr) {
        const nowParts = getZonedParts(new Date().toISOString());
        nowLine = `<div class="now-line" style="top:${nowParts.totalMinutes}px;"></div>`;
      }
      return `
        <div class="day-timeline-pane">
          <div class="timeline-scroll">
            ${hrs}
            ${nowLine}
            <div class="timeline-events-layer">${blks}</div>
          </div>
        </div>
      `;
    };

    const prevDateStr = addDays(state.selectedDateStr, -1);
    const nextDateStr = addDays(state.selectedDateStr, 1);

    mainEl.innerHTML = `
      <div class="day-sticky-top">
        ${stripHtml}
        ${bannerHtml}
        ${allDayHtml}
      </div>
      <div class="day-timeline-viewport" id="day-timeline-viewport">
        <div class="day-timeline-track" id="day-timeline-track">
          ${buildTimelinePaneHtml(prevDateStr)}
          ${buildTimelinePaneHtml(state.selectedDateStr)}
          ${buildTimelinePaneHtml(nextDateStr)}
        </div>
      </div>
    `;

    let stripSwiping = false;
    // イベントクリック
    mainEl.querySelectorAll('[data-pick-date]').forEach((el) => {
      el.addEventListener('click', () => {
        if (stripSwiping) return;
        state.selectedDateStr = el.dataset.pickDate;
        const [yy, mm] = state.selectedDateStr.split('-').map(Number);
        state.monthCursor = { year: yy, month: mm - 1 };
        saveState();
        render();
      });
    });

    // 週間ストリップの左右スワイプ（前週・翌週へ移動）
    const stripVp = document.getElementById('day-strip-viewport');
    const stripTrack = document.getElementById('day-strip-track');
    if (stripVp && stripTrack) {
      let wsx = 0;
      let wsy = 0;
      let wDx = 0;
      let wAxis = null;
      let wDragging = false;
      let wAnimating = false;

      const onStripMove = (cx, cy, preventFn) => {
        if (wAnimating) return;
        const dx = cx - wsx;
        const dy = cy - wsy;
        if (!wAxis && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
          wAxis = Math.abs(dx) >= Math.abs(dy) ? 'h' : 'v';
        }
        if (wAxis === 'h') {
          if (preventFn) preventFn();
          wDx = dx;
          stripTrack.style.transition = 'none';
          stripTrack.style.transform = `translateX(calc(-33.333333% + ${dx}px))`;
        }
      };

      const onStripEnd = () => {
        if (wAxis !== 'h' || wAnimating) {
          wAxis = null;
          return;
        }
        stripSwiping = true;
        setTimeout(() => { stripSwiping = false; }, 120);
        const vw = stripVp.clientWidth || 360;
        const threshold = Math.min(60, vw * 0.16);
        stripTrack.style.transition = 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)';
        if (wDx < -threshold) {
          wAnimating = true;
          stripTrack.style.transform = 'translateX(-66.666667%)';
          setTimeout(() => {
            state.selectedDateStr = nextWeekDateStr;
            const [yy, mm] = nextWeekDateStr.split('-').map(Number);
            state.monthCursor = { year: yy, month: mm - 1 };
            saveState();
            render();
          }, 215);
        } else if (wDx > threshold) {
          wAnimating = true;
          stripTrack.style.transform = 'translateX(0%)';
          setTimeout(() => {
            state.selectedDateStr = prevWeekDateStr;
            const [yy, mm] = prevWeekDateStr.split('-').map(Number);
            state.monthCursor = { year: yy, month: mm - 1 };
            saveState();
            render();
          }, 215);
        } else {
          stripTrack.style.transform = 'translateX(-33.333333%)';
        }
        wAxis = null;
        wDx = 0;
      };

      stripVp.addEventListener('touchstart', (e) => {
        if (wAnimating) return;
        wsx = e.touches[0].clientX;
        wsy = e.touches[0].clientY;
        wDx = 0;
        wAxis = null;
      }, { passive: true });
      stripVp.addEventListener('touchmove', (e) => {
        onStripMove(e.touches[0].clientX, e.touches[0].clientY, () => {
          if (e.cancelable) e.preventDefault();
        });
      }, { passive: false });
      stripVp.addEventListener('touchend', onStripEnd);
      stripVp.addEventListener('touchcancel', onStripEnd);

      stripVp.addEventListener('mousedown', (e) => {
        if (wAnimating) return;
        wDragging = true;
        wsx = e.clientX;
        wsy = e.clientY;
        wDx = 0;
        wAxis = null;
      });
      window.addEventListener('mousemove', (e) => {
        if (!wDragging) return;
        onStripMove(e.clientX, e.clientY);
      });
      window.addEventListener('mouseup', () => {
        if (!wDragging) return;
        wDragging = false;
        onStripEnd();
      });
    }

    document.getElementById('jump-today-btn')?.addEventListener('click', () => {
      state.selectedDateStr = getTodayDateStr();
      const [yy, mm] = state.selectedDateStr.split('-').map(Number);
      state.monthCursor = { year: yy, month: mm - 1 };
      saveState();
      render();
    });

    bindEventBlockClicks();

    // 指追従の左右スワイプ（タッチ＆マウスドラッグ）で自然に前日・翌日へスライド
    const viewportEl = document.getElementById('day-timeline-viewport');
    const trackEl = document.getElementById('day-timeline-track');
    if (viewportEl && trackEl) {
      let sx = 0;
      let syStart = 0;
      let lastDx = 0;
      let axis = null; // 'h' | 'v' | null
      let dragging = false;
      let animating = false;

      const onMove = (cx, cy, preventFn) => {
        if (animating) return;
        const dx = cx - sx;
        const dy = cy - syStart;
        if (!axis) {
          if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
            axis = Math.abs(dx) > Math.abs(dy) * 1.15 ? 'h' : 'v';
          }
        }
        if (axis === 'h') {
          if (preventFn) preventFn();
          lastDx = dx;
          trackEl.style.transition = 'none';
          trackEl.style.transform = `translateX(calc(-33.333333% + ${dx}px))`;
        }
      };

      const onEnd = () => {
        if (axis !== 'h' || animating) {
          axis = null;
          return;
        }
        const vw = viewportEl.clientWidth || 360;
        const threshold = Math.min(75, vw * 0.22);
        trackEl.style.transition = 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1)';

        if (lastDx < -threshold) {
          animating = true;
          trackEl.style.transform = 'translateX(-66.666667%)';
          setTimeout(() => {
            preservedDayScrollTop = mainEl.scrollTop;
            state.selectedDateStr = nextDateStr;
            const [yy, mm] = nextDateStr.split('-').map(Number);
            state.monthCursor = { year: yy, month: mm - 1 };
            saveState();
            render();
          }, 235);
        } else if (lastDx > threshold) {
          animating = true;
          trackEl.style.transform = 'translateX(0%)';
          setTimeout(() => {
            preservedDayScrollTop = mainEl.scrollTop;
            state.selectedDateStr = prevDateStr;
            const [yy, mm] = prevDateStr.split('-').map(Number);
            state.monthCursor = { year: yy, month: mm - 1 };
            saveState();
            render();
          }, 235);
        } else {
          trackEl.style.transform = 'translateX(-33.333333%)';
        }
        axis = null;
        lastDx = 0;
      };

      viewportEl.addEventListener('touchstart', (e) => {
        if (animating) return;
        sx = e.touches[0].clientX;
        syStart = e.touches[0].clientY;
        lastDx = 0;
        axis = null;
      }, { passive: true });

      viewportEl.addEventListener('touchmove', (e) => {
        onMove(e.touches[0].clientX, e.touches[0].clientY, () => {
          if (e.cancelable) e.preventDefault();
        });
      }, { passive: false });

      viewportEl.addEventListener('touchend', onEnd, { passive: true });
      viewportEl.addEventListener('touchcancel', onEnd, { passive: true });

      viewportEl.addEventListener('mousedown', (e) => {
        if (animating || e.target.closest('.timeline-event-block')) return;
        sx = e.clientX;
        syStart = e.clientY;
        lastDx = 0;
        axis = null;
        dragging = true;
      });
      viewportEl.addEventListener('mousemove', (e) => {
        if (!dragging) return;
        onMove(e.clientX, e.clientY);
      });
      viewportEl.addEventListener('mouseup', () => {
        if (!dragging) return;
        dragging = false;
        onEnd();
      });
      viewportEl.addEventListener('mouseleave', () => {
        if (!dragging) return;
        dragging = false;
        onEnd();
      });
    }

    // スワイプ遷移時は現在の時間帯を維持、それ以外は最初の予定または8:00付近へ自動スクロール
    const targetScroll =
      preservedDayScrollTop !== null
        ? preservedDayScrollTop
        : Math.min(timedEvents.length ? Math.max(0, timedEvents[0].startParts.totalMinutes - 60) : 8 * 60, 16 * 60);
    preservedDayScrollTop = null;
    requestAnimationFrame(() => {
      mainEl.scrollTop = targetScroll;
    });
  }

  function renderAllDayPillsHtml(allDayEvents, isCompact = false) {
    if (!allDayEvents.length) return '';
    const maxDirect = allDayEvents.length > 3 ? 2 : 3;
    const visible = allDayEvents.slice(0, maxDirect);
    let html = visible
      .map((ev) => {
        const cat = getCategoryStyle(ev.category, ev.series);
        const styleExtra = isCompact ? 'font-size:10px;padding:2px 4px;' : '';
        const prefix = isCompact ? '' : `${cat.icon} `;
        return `<div class="allday-pill" data-event-id="${ev.id}" data-occ-date="${ev.occurrenceDate || ev.startParts.dateStr}" style="background:${cat.bg};color:${cat.color};${styleExtra}">${prefix}${escapeHtml(ev.title)}</div>`;
      })
      .join('');
    if (allDayEvents.length > 3) {
      const restCount = allDayEvents.length - 2;
      const idsAttr = allDayEvents.map((e) => e.id).join(',');
      const styleExtra = isCompact ? 'font-size:10px;padding:1px 4px;' : '';
      html += `<div class="allday-more-pill" data-group-ids="${idsAttr}" data-group-title="終日の予定 (${allDayEvents.length}件)" style="${styleExtra}">他${restCount}件</div>`;
    }
    return html;
  }

  // ---------- 3: 複数日タイムライン（横幅縮小・横スクロール） ----------
  function renderMultiDayView() {
    const events = getMainEvents();
    const todayStr = getTodayDateStr();

    // 選択日を中心に前後14日間（計29日）を横並び生成
    const days = [];
    for (let i = -10; i <= 18; i++) {
      days.push(addDays(state.selectedDateStr, i));
    }

    let gutterHours = '';
    for (let h = 0; h < 24; h++) {
      gutterHours += `
        <div style="position:absolute;top:${h * HOUR_HEIGHT}px;right:6px;font-size:10px;color:#8e8e93;transform:translateY(-6px);">
          ${String(h).padStart(2, '0')}:00
        </div>
      `;
    }

    let headersHtml = '';
    let allDayRowCellsHtml = '';
    let hasAnyAllDay = false;
    let colsHtml = '';
    for (const ds of days) {
      const [, m, d] = ds.split('-').map(Number);
      const cls = [
        'multiday-col-header',
        ds === todayStr ? 'today' : '',
        ds === state.selectedDateStr ? 'selected' : ''
      ].join(' ');
      headersHtml += `
        <div class="${cls}" data-goto-day="${ds}">
          <span class="dow">${m}/${d} (${getWeekdayJp(ds)})</span>
          <span class="date-num">${d}</span>
        </div>
      `;

      const dayEvents = events.filter((e) => e.startParts.dateStr === ds);
      const dayAllDay = dayEvents.filter((e) => e.isAllDay);
      const dayTimed = getTimelineSlicesForDate(events, ds);

      allDayRowCellsHtml += `
        <div class="multiday-allday-cell" data-goto-day="${ds}">
          ${renderAllDayPillsHtml(dayAllDay, true)}
        </div>
      `;

      const prepared = prepareTimelineEvents(dayTimed);
      const positioned = layoutOverlappingEvents(prepared, state.overlapStyle || 'cascade', 2);
      let linesHtml = '';
      for (let h = 0; h < 24; h++) {
        linesHtml += `<div class="multiday-hour-line" style="top:${h * HOUR_HEIGHT}px;"></div>`;
      }
      let evsHtml = '';
      for (const item of positioned) {
        const ev = item.ev;
        const cat = getCategoryStyle(ev.category, ev.series, ev.gender);
        const top = ev.startParts.totalMinutes * (HOUR_HEIGHT / 60);
        const height = Math.max(24, ev.durationMin * (HOUR_HEIGHT / 60));
        const warnIcon = ev.hasOfficialUpdate ? '⚠️' : ev.isFavorite ? '★' : '';
        const extraClass = ev.isGroup ? 'is-group-block' : ev.isFavorite ? 'is-favorite' : '';
        const dataAttrs = ev.isGroup
          ? `data-group-ids="${ev.groupedIds.join(',')}" data-group-title="${escapeHtml(ev.title)}"`
          : `data-event-id="${ev.id}" data-occ-date="${ev.occurrenceDate || ev.startParts.dateStr}"`;
        const timeDisp = ev.sliceTimeLabel || ev.startParts.timeStr;
        const broadcast = getBroadcastLabel(ev);
        const broadcastSuffix = broadcast ? ` · 📺 ${escapeHtml(broadcast)}` : '';
        evsHtml += `
          <div class="timeline-event-block ${extraClass}" ${dataAttrs}
            style="top:${top}px;height:${height}px;left:calc(${item.leftPct}% + 2px);width:calc(${item.widthPct}% - 4px);z-index:${item.zIndex};background:${cat.bg};color:${cat.color};padding:3px 4px;font-size:11px;">
            <div class="timeline-event-title">${warnIcon}${escapeHtml(ev.title)}</div>
            <div class="timeline-event-meta">${timeDisp}${broadcastSuffix}</div>
          </div>
        `;
      }
      colsHtml += `<div class="multiday-col" data-goto-day="${ds}">${linesHtml}${evsHtml}</div>`;
    }

    const allDayRowHtml = `<div class="multiday-allday-row">${allDayRowCellsHtml}</div>`;

    mainEl.innerHTML = `
      <div class="multiday-wrapper">
        <div class="multiday-scroll-container" id="multiday-scroll">
          <div class="multiday-time-gutter">
            <div class="multiday-gutter-sticky-top">
              <div class="multiday-gutter-spacer"></div>
              <div class="multiday-gutter-allday">終日</div>
            </div>
            <div class="multiday-gutter-hours">${gutterHours}</div>
          </div>
          <div class="multiday-columns-area">
            <div class="multiday-sticky-header-wrap">
              <div class="multiday-headers-row">${headersHtml}</div>
              ${allDayRowHtml}
            </div>
            <div class="multiday-grid-row">${colsHtml}</div>
          </div>
        </div>
      </div>
    `;

    // 日付ヘッダーまたは日付列タップで「2: 1日表示」へ
    mainEl.querySelectorAll('[data-goto-day]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('.timeline-event-block, .allday-pill, .allday-more-pill')) return;
        state.selectedDateStr = el.dataset.gotoDay;
        const [yy, mm] = state.selectedDateStr.split('-').map(Number);
        state.monthCursor = { year: yy, month: mm - 1 };
        state.mainView = 'day';
        saveState();
        render();
      });
    });

    bindEventBlockClicks();

    // 選択日が左端にくるよう横スクロール + 朝8:00付近へ縦スクロール
    requestAnimationFrame(() => {
      const scroller = document.getElementById('multiday-scroll');
      if (scroller) {
        scroller.scrollLeft = 10 * 130;
        scroller.scrollTop = 8 * HOUR_HEIGHT;
      }
    });
  }

  // ---------- 4: 月カレンダー表示（連続縦スクロール＋色バーのみ＋7列固定幅） ----------
  function renderMonthView() {
    const events = getMainEvents();
    const todayStr = getTodayDateStr();
    const [todayY, todayM] = todayStr.split('-').map(Number);
    const { year, month } = state.monthCursor;

    // 選択月を中心に前後4ヶ月（計9ヶ月）を縦に連続レンダリング
    let monthsHtml = '';
    for (let offset = -4; offset <= 4; offset++) {
      const mDate = new Date(Date.UTC(year, month + offset, 1));
      const mYear = mDate.getUTCFullYear();
      const mMonth = mDate.getUTCMonth();
      const daysInMonth = new Date(Date.UTC(mYear, mMonth + 1, 0)).getUTCDate();
      const startDow = mDate.getUTCDay();
      const isCurrentRealMonth = mYear === todayY && mMonth === todayM - 1;
      const isTargetCursor = offset === 0;

      let cellsHtml = '';
      // 月初の空きセル（7列位置合わせ用）
      for (let pad = 0; pad < startDow; pad++) {
        cellsHtml += `<div class="month-cell empty-pad"></div>`;
      }
      for (let d = 1; d <= daysInMonth; d++) {
        const ds = `${mYear}-${String(mMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const dayEvents = events.filter((e) => e.startParts.dateStr === ds);
        const cls = [
          'month-cell',
          ds === todayStr ? 'today' : '',
          ds === state.selectedDateStr ? 'selected' : ''
        ].join(' ');

        // 文字なし：色のバーのみ（最大4本）
        let barsHtml = '<div class="month-bars-wrap">';
        for (const ev of dayEvents.slice(0, 4)) {
          const cat = getCategoryStyle(ev.category, ev.series);
          barsHtml += `<div class="month-event-bar" style="background:${cat.color};"></div>`;
        }
        barsHtml += '</div>';

        cellsHtml += `
          <div class="${cls}" data-month-pick="${ds}">
            <span class="month-day-num">${d}</span>
            ${barsHtml}
          </div>
        `;
      }

      monthsHtml += `
        <section class="month-section" data-month-year="${mYear}" data-month-idx="${mMonth}" ${isTargetCursor ? 'id="month-scroll-target"' : ''}>
          <div class="month-section-header ${isCurrentRealMonth ? 'is-current-month' : ''}">
            ${mYear}年${mMonth + 1}月
          </div>
          <div class="month-grid">${cellsHtml}</div>
        </section>
      `;
    }

    mainEl.innerHTML = `
      <div class="month-continuous-wrap" id="month-continuous-wrap">
        <div class="month-weekdays">
          <span>日</span><span>月</span><span>火</span><span>水</span><span>木</span><span>金</span><span>土</span>
        </div>
        ${monthsHtml}
      </div>
    `;

    const wrap = document.getElementById('month-continuous-wrap');
    const targetEl = document.getElementById('month-scroll-target');
    if (wrap && targetEl) {
      requestAnimationFrame(() => {
        wrap.scrollTop = Math.max(0, targetEl.offsetTop - 28);
      });
    }

    // 縦スクロールに応じてヘッダー年月を自動更新
    if (wrap) {
      wrap.addEventListener('scroll', () => {
        const sections = wrap.querySelectorAll('.month-section');
        const scrollTop = wrap.scrollTop + 48;
        for (const sec of sections) {
          if (sec.offsetTop <= scrollTop && sec.offsetTop + sec.offsetHeight > scrollTop) {
            const y = parseInt(sec.dataset.monthYear, 10);
            const m = parseInt(sec.dataset.monthIdx, 10);
            if (state.monthCursor.year !== y || state.monthCursor.month !== m) {
              state.monthCursor = { year: y, month: m };
              headerTitleEl.textContent = `${y}年${m + 1}月`;
            }
            break;
          }
        }
      }, { passive: true });
    }

    // 日付タップで 2: 1日タイムラインへジャンプ
    mainEl.querySelectorAll('[data-month-pick]').forEach((el) => {
      el.addEventListener('click', () => {
        state.selectedDateStr = el.dataset.monthPick;
        const [yy, mm] = state.selectedDateStr.split('-').map(Number);
        state.monthCursor = { year: yy, month: mm - 1 };
        state.mainView = 'day';
        saveState();
        render();
      });
    });
  }

  // ---------- サブ: 「自分」タブ ----------
  function renderPersonalView() {
    const events = getAllEffectiveEvents().filter((e) => e.category === 'personal');
    renderGroupedByDateList(events, '自分の予定はまだありません（右上の＋または設定から取り込めます）');
  }

  // ---------- サブ: 「その他」メニュー＆詳細リスト ----------
  const expandedSportMenuKeys = new Set();

  function getSubCategoriesForSport(key, allEvents) {
    const catEvents = allEvents.filter((e) => e.category === key);
    if (key === 'cycling') {
      const items = [
        { label: 'すべて', filter: 'すべて', count: catEvents.length, color: getCategoryStyle('cycling').color },
        { label: '男子', filter: 'gender:men', count: catEvents.filter((e) => (e.gender || 'men') === 'men').length, color: '#2563eb' },
        { label: '女子', filter: 'gender:women', count: catEvents.filter((e) => e.gender === 'women').length, color: '#ec4899' }
      ];
      return items;
    }
    const defaults = {
      football: ['NFL', 'NCAA', '学生アメフト'],
      motorsport: ['F1', 'F2', 'F3', 'Super Formula', 'SUPER GT', 'Formula E', 'IndyCar', 'IMSA', 'NASCAR', 'WRC', 'GT race', 'MotoGP', 'WEC'],
      other: []
    };
    const seriesSet = new Set(defaults[key] || []);
    for (const ev of catEvents) {
      if (ev.series) seriesSet.add(ev.series);
    }
    const items = [
      { label: 'すべて', filter: 'すべて', count: catEvents.length, color: getCategoryStyle(key).color }
    ];
    for (const s of seriesSet) {
      const cnt = catEvents.filter((e) => e.series === s).length;
      items.push({
        label: s,
        filter: s,
        count: cnt,
        color: getCategoryStyle(key, s).color
      });
    }
    return items;
  }

  function renderSportsMenuView() {
    const events = getAllEffectiveEvents();
    const catKeys = ['football', 'motorsport', 'cycling', 'other'];
    let html = '<div class="category-menu-list anim-fade">';
    for (const key of catKeys) {
      const cat = getCategoryStyle(key);
      const count = events.filter((e) => e.category === key).length;
      const isOpen = expandedSportMenuKeys.has(key);
      const subs = getSubCategoriesForSport(key, events);
      const subHtml = subs
        .map(
          (sub) => `
          <div class="category-sub-item" data-open-sport="${key}" data-open-sub="${escapeHtml(sub.filter)}">
            <div style="display:flex;align-items:center;gap:10px;">
              <span class="category-sub-dot" style="background:${sub.color};"></span>
              <span>${escapeHtml(sub.label)}</span>
            </div>
            <div style="display:flex;align-items:center;gap:6px;color:#8e8e93;font-size:12px;">
              <span>${sub.count}件</span>
              <span>›</span>
            </div>
          </div>
        `
        )
        .join('');

      html += `
        <div class="category-group-wrap ${isOpen ? 'open' : ''}" data-cat-wrap="${key}">
          <div class="category-card" data-toggle-cat="${key}">
            <div class="category-card-left">
              <div class="category-icon-box" style="background:${cat.bg};">${cat.icon}</div>
              <div>
                <div class="category-name">${cat.name}</div>
                <div class="category-count">${cat.subLabel} · ${count}件</div>
              </div>
            </div>
            <svg class="category-chevron" width="9" height="16" viewBox="0 0 9 16" fill="none" stroke="#c7c7cc" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M1 1l7 7-7 7"/>
            </svg>
          </div>
          <div class="category-sublist-wrap">
            <div class="category-sublist-inner">${subHtml}</div>
          </div>
        </div>
      `;
    }
    html += '</div>';
    mainEl.innerHTML = html;

    mainEl.querySelectorAll('[data-toggle-cat]').forEach((el) => {
      el.addEventListener('click', () => {
        const key = el.dataset.toggleCat;
        const wrap = el.closest('.category-group-wrap');
        if (!wrap) return;
        const nowOpen = wrap.classList.toggle('open');
        if (nowOpen) expandedSportMenuKeys.add(key);
        else expandedSportMenuKeys.delete(key);
      });
    });

    mainEl.querySelectorAll('[data-open-sport]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const sub = el.dataset.openSub || 'すべて';
        state.selectedSportCategory = el.dataset.openSport;
        state.selectedSeriesFilter = sub;
        state.selectedSeasonFilter = String(getZonedParts(new Date().toISOString()).year);
        state.selectedGroupFilter = 'auto';
        state.sportDetailStyle = sub === 'すべて' ? 'date' : 'grouped';
        saveState();
        render();
      });
    });
  }

  function getOrderedGroupNames(categoryKey, seriesFilter, eventsList) {
    const names = [];
    const seen = new Set();
    for (const ev of eventsList) {
      const gn = ev.eventGroup || ev.title;
      if (!seen.has(gn)) {
        seen.add(gn);
        names.push(gn);
      }
    }
    const customs = (state.customGroups || []).filter(
      (cg) => cg.category === categoryKey && (seriesFilter === 'すべて' || !seriesFilter || cg.series === seriesFilter)
    );
    for (const cg of customs) {
      if (seen.has(cg.name)) continue;
      seen.add(cg.name);
      if (cg.afterGroup === '__first__') {
        names.unshift(cg.name);
      } else if (cg.afterGroup && cg.afterGroup !== '__last__') {
        const idx = names.indexOf(cg.afterGroup);
        if (idx >= 0) names.splice(idx + 1, 0, cg.name);
        else names.push(cg.name);
      } else {
        names.push(cg.name);
      }
    }
    return names;
  }

  function openCreateGroupModal(categoryKey, seriesName, existingGroupNames) {
    const cat = getCategoryStyle(categoryKey, seriesName);
    const activeSeries = seriesName === 'すべて' ? cat.name : seriesName;
    const posOptions = [
      `<option value="__first__">一番最初（先頭）</option>`,
      ...existingGroupNames.map(
        (gn) => `<option value="${escapeHtml(gn)}">${escapeHtml(gn.replace(/^(NFL|NCAA)\s+\d{4}\s+/i, ''))} の次</option>`
      ),
      `<option value="__last__" selected>一番最後</option>`
    ].join('');

    eventModal.innerHTML = `
      <div class="modal-header">
        <button class="text-btn" id="close-create-group-modal">閉じる</button>
        <h3 class="modal-title">＋ 大会・Weekを追加</h3>
        <span style="width:40px;"></span>
      </div>
      <div class="form-field">
        <label>対象</label>
        <div style="font-size:13px;font-weight:700;padding:4px 0;">${cat.icon} ${escapeHtml(activeSeries)}</div>
      </div>
      <div class="form-field">
        <label>大会名 / Week名</label>
        <input type="text" id="new-group-name-input" placeholder="例: NFL 2026 Week 19 / F1 日本GP" />
      </div>
      <div class="form-field">
        <label>追加する場所</label>
        <select id="new-group-pos-select">${posOptions}</select>
      </div>
      <button class="mini-btn primary" id="confirm-create-group-btn" style="width:100%;padding:12px;font-size:14px;margin-top:8px;">作成する</button>
    `;
    openModalBackdrop(eventModalBackdrop);
    document.getElementById('close-create-group-modal').onclick = () => closeModalBackdrop(eventModalBackdrop);
    document.getElementById('confirm-create-group-btn').onclick = () => {
      const name = document.getElementById('new-group-name-input').value.trim();
      const afterGroup = document.getElementById('new-group-pos-select').value;
      if (!name) {
        showToast('大会名・Week名を入力してください');
        return;
      }
      if (!state.customGroups) state.customGroups = [];
      state.customGroups.push({
        category: categoryKey,
        series: activeSeries,
        name,
        afterGroup
      });
      state.selectedGroupFilter = name;
      saveState();
      closeModalBackdrop(eventModalBackdrop);
      showToast(`「${name}」を追加しました`);
      render();
    };
  }

  function renderSportDetailView(categoryKey) {
    const allCatEvents = getAllEffectiveEvents().filter((e) => e.category === categoryKey);
    const isCycling = categoryKey === 'cycling';
    const filterList = isCycling
      ? ['すべて', 'gender:men', 'gender:women']
      : ['すべて', ...new Set(allCatEvents.map((e) => e.series).filter(Boolean))];
    const filterLabels = { 'gender:men': '男子', 'gender:women': '女子' };

    const seriesFiltered =
      state.selectedSeriesFilter === 'すべて'
        ? allCatEvents
        : state.selectedSeriesFilter.startsWith('gender:')
        ? allCatEvents.filter((e) => (e.gender || 'men') === state.selectedSeriesFilter.replace('gender:', ''))
        : allCatEvents.filter((e) => e.series === state.selectedSeriesFilter);

    const isGrouped = state.sportDetailStyle === 'grouped';
    const getSeason = (ev) => String(ev.season || ev.startParts.year);
    const seasonList = [
      'すべて',
      ...[...new Set(seriesFiltered.map(getSeason))].sort((a, b) => b.localeCompare(a))
    ];
    const defaultSeasonForCat = isCycling ? 'すべて' : state.selectedSeasonFilter;
    const activeSeason =
      isGrouped && seasonList.includes(state.selectedSeasonFilter)
        ? (isCycling && !window._cyclingSeasonExplicit ? 'すべて' : state.selectedSeasonFilter)
        : defaultSeasonForCat;

    const seasonFiltered = isGrouped && activeSeason !== 'すべて'
      ? seriesFiltered.filter((e) => getSeason(e) === activeSeason)
      : seriesFiltered;

    const cyclingClassOrder = ['すべて', 'UWT', 'Pro', '1', '2', 'WC', 'CC', 'NC', 'other'];
    const cyclingClassLabels = {
      'すべて': '全クラス',
      UWT: 'UWT',
      Pro: 'ProSeries',
      '1': 'Class 1',
      '2': 'Class 2',
      WC: 'WC (世界選)',
      CC: 'CC (大陸選)',
      NC: 'NC (国内選)',
      other: 'その他'
    };
    const activeCyclingCls =
      isCycling && isGrouped && cyclingClassOrder.includes(state.selectedCyclingClassFilter)
        ? state.selectedCyclingClassFilter
        : 'すべて';
    const finalFiltered =
      isCycling && isGrouped && activeCyclingCls !== 'すべて'
        ? seasonFiltered.filter((e) => e.raceClass === activeCyclingCls)
        : seasonFiltered;

    // グループ(Week/大会)一覧を抽出（カスタム作成＋位置指定反映）
    const groupNames = getOrderedGroupNames(categoryKey, state.selectedSeriesFilter, finalFiltered);
    const seenGroups = new Set(groupNames);

    let activeGroup = state.selectedGroupFilter || 'auto';
    if (isGrouped) {
      if (activeGroup === 'auto') {
        if (isCycling) {
          activeGroup = 'すべて';
        } else {
          const todayStr = getTodayDateStr();
          const upcoming = finalFiltered.find((e) => e.startParts.dateStr >= todayStr) || finalFiltered[0];
          activeGroup = upcoming ? (upcoming.eventGroup || upcoming.title) : 'すべて';
        }
      } else if (activeGroup !== 'すべて' && activeGroup !== '__fav__' && !seenGroups.has(activeGroup)) {
        activeGroup = isCycling ? 'すべて' : (groupNames[0] || 'すべて');
      }
    }

    const formatGroupChipLabel = (gn) => {
      return gn.replace(/^(NFL|NCAA|F1)\s+\d{4}\s+/i, '');
    };

    let chipsHtml = '<div class="filter-chips" style="flex:1;min-width:0;">';
    if (isGrouped) {
      for (const yr of seasonList) {
        const label = yr === 'すべて' ? '全年度' : `${yr}年`;
        chipsHtml += `<button class="filter-chip ${yr === activeSeason ? 'active' : ''}" data-season="${escapeHtml(yr)}">${escapeHtml(label)}</button>`;
      }
    } else {
      for (const s of filterList) {
        const label = filterLabels[s] || s;
        chipsHtml += `<button class="filter-chip ${s === state.selectedSeriesFilter ? 'active' : ''}" data-series="${escapeHtml(s)}">${escapeHtml(label)}</button>`;
      }
    }
    chipsHtml += '</div>';

    const topRowHtml = isGrouped
      ? `<div class="sport-top-row">
           ${chipsHtml}
           <div class="sport-top-actions">
             <button class="filter-chip" id="open-create-group-btn" style="color:#007aff;border:1px solid rgba(0,122,255,0.35);">＋ 大会/Week追加</button>
             <button class="filter-chip" id="open-fav-manage-btn" style="color:#ff9500;border:1px solid rgba(255,149,0,0.35);">★ お気に入り登録</button>
           </div>
         </div>`
      : chipsHtml;

    let cyclingClassChipsHtml = '';
    if (isCycling && isGrouped) {
      const availCls = new Set(seasonFiltered.map((e) => e.raceClass).filter(Boolean));
      cyclingClassChipsHtml = '<div class="filter-chips">';
      for (const c of cyclingClassOrder) {
        if (c !== 'すべて' && !availCls.has(c)) continue;
        cyclingClassChipsHtml += `<button class="filter-chip sub-chip ${c === activeCyclingCls ? 'active' : ''}" data-cycling-class="${c}">${escapeHtml(cyclingClassLabels[c] || c)}</button>`;
      }
      cyclingClassChipsHtml += '</div>';
    }

    let groupChipsHtml = '';
    if (isGrouped && groupNames.length > 0) {
      if (isCycling) {
        const raceKw = (window._cyclingRaceFilterKw || '').trim().toLowerCase();
        const matchingGroups = raceKw
          ? groupNames.filter((gn) => gn.toLowerCase().includes(raceKw))
          : groupNames;
        groupChipsHtml = `
          <div style="display:flex;gap:6px;align-items:center;padding:2px 0;">
            <input type="text" id="cycling-race-filter-input" class="settings-select" style="flex:1;min-width:110px;padding:6px 8px;font-size:12px;" value="${escapeHtml(window._cyclingRaceFilterKw || '')}" placeholder="🔍 レース名で絞り込み..." />
            <select id="cycling-group-select" class="settings-select" style="flex:1.4;min-width:140px;padding:6px 8px;font-size:12px;">
              <option value="すべて" ${activeGroup === 'すべて' ? 'selected' : ''}>すべて (${matchingGroups.length}大会・今日付近へ)</option>
              <option value="__fav__" ${activeGroup === '__fav__' ? 'selected' : ''}>★ お気に入り</option>
              ${matchingGroups
                .map((gn) => `<option value="${escapeHtml(gn)}" ${gn === activeGroup ? 'selected' : ''}>${escapeHtml(gn)}</option>`)
                .join('')}
            </select>
          </div>
        `;
      } else {
        groupChipsHtml = '<div class="filter-chips" id="group-chips-scroll">';
        groupChipsHtml += `<button class="filter-chip sub-chip ${activeGroup === 'すべて' ? 'active' : ''}" data-group-filter="すべて">すべて</button>`;
        groupChipsHtml += `<button class="filter-chip sub-chip ${activeGroup === '__fav__' ? 'active' : ''}" data-group-filter="__fav__">★ お気に入り</button>`;
        for (const gn of groupNames) {
          groupChipsHtml += `<button class="filter-chip sub-chip ${gn === activeGroup ? 'active' : ''}" data-group-filter="${escapeHtml(gn)}">${escapeHtml(formatGroupChipLabel(gn))}</button>`;
        }
        groupChipsHtml += '</div>';
      }
    }

    const buildSportCards = (q) => {
      let baseList = finalFiltered;
      if (isGrouped && !q) {
        if (activeGroup === '__fav__') {
          baseList = finalFiltered.filter((e) => isFavoriteTitle(e.title));
        } else if (activeGroup !== 'すべて') {
          baseList = finalFiltered.filter((e) => (e.eventGroup || e.title) === activeGroup);
        }
      }
      const matched = filterEventsByQuery(baseList, q);
      if (!matched.length) {
        return `<div style="padding:36px;text-align:center;color:#8e8e93;">${q ? '検索に一致するイベントはありません' : '該当するイベントはありません'}</div>`;
      }

      if (isGrouped) {
        const groups = {};
        for (const ev of matched) {
          const gName = ev.eventGroup || ev.title;
          if (!groups[gName]) groups[gName] = [];
          groups[gName].push(ev);
        }
        let cardsHtml = '';
        const todayStr = getTodayDateStr();
        for (const gName of Object.keys(groups)) {
          let innerRows = '';
          let lastDate = '';
          for (const ev of groups[gName]) {
            const ds = ev.startParts.dateStr;
            if (ds !== lastDate) {
              lastDate = ds;
              const [, gm, gd] = ds.split('-').map(Number);
              const isToday = ds === todayStr ? ' · 今日' : '';
              innerRows += `<div class="group-date-divider">${gm}月${gd}日 (${getWeekdayJp(ds)})${isToday}</div>`;
            }
            innerRows += renderListEventRow(ev);
          }
          cardsHtml += `
            <div class="event-group-card">
              <div class="event-group-header">
                <span>${escapeHtml(gName)}</span>
                <span style="font-size:11px;color:#8e8e93;">${groups[gName].length}セッション</span>
              </div>
              <div>${innerRows}</div>
            </div>
          `;
        }
        return cardsHtml;
      }

      const byDate = {};
      for (const ev of matched) {
        const ds = ev.startParts.dateStr;
        if (!byDate[ds]) byDate[ds] = [];
        byDate[ds].push(ev);
      }
      const todayStr = getTodayDateStr();
      let listHtml = '<div class="event-group-card">';
      for (const ds of Object.keys(byDate).sort()) {
        const [, m, d] = ds.split('-').map(Number);
        const isToday = ds === todayStr ? ' · 今日' : '';
        listHtml += `<div class="list-section-header">${m}月${d}日 (${getWeekdayJp(ds)})${isToday}</div>`;
        listHtml += byDate[ds].map(renderListEventRow).join('');
      }
      listHtml += '</div>';
      return listHtml;
    };

    mainEl.innerHTML = `
      <div class="anim-slide-right">
        <div class="sticky-sport-controls">
          ${renderSearchBarHtml(listSearchQuery)}
          <div class="sport-chips-bar">
            ${topRowHtml}
            ${cyclingClassChipsHtml}
            ${groupChipsHtml}
          </div>
        </div>
        <div class="sport-detail-container">
          <div id="sport-results-body">${buildSportCards(listSearchQuery)}</div>
        </div>
      </div>
    `;

    mainEl.querySelectorAll('[data-series]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedSeriesFilter = btn.dataset.series;
        saveState();
        render();
      });
    });

    mainEl.querySelectorAll('[data-season]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (isCycling) window._cyclingSeasonExplicit = true;
        state.selectedSeasonFilter = btn.dataset.season;
        state.selectedGroupFilter = 'auto';
        saveState();
        render();
      });
    });

    const cycGroupSel = document.getElementById('cycling-group-select');
    if (cycGroupSel) {
      cycGroupSel.onchange = (e) => {
        state.selectedGroupFilter = e.target.value;
        saveState();
        render();
      };
    }

    const cycRaceFilterInput = document.getElementById('cycling-race-filter-input');
    if (cycRaceFilterInput && cycGroupSel) {
      cycRaceFilterInput.addEventListener('input', (e) => {
        const kw = e.target.value || '';
        window._cyclingRaceFilterKw = kw;
        const low = kw.trim().toLowerCase();
        const filtered = low ? groupNames.filter((gn) => gn.toLowerCase().includes(low)) : groupNames;
        cycGroupSel.innerHTML = `
          <option value="すべて" ${state.selectedGroupFilter === 'すべて' || state.selectedGroupFilter === 'auto' ? 'selected' : ''}>すべて (${filtered.length}大会)</option>
          <option value="__fav__" ${state.selectedGroupFilter === '__fav__' ? 'selected' : ''}>★ お気に入り</option>
          ${filtered.map((gn) => `<option value="${escapeHtml(gn)}" ${gn === state.selectedGroupFilter ? 'selected' : ''}>${escapeHtml(gn)}</option>`).join('')}
        `;
      });
    }

    mainEl.querySelectorAll('[data-cycling-class]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedCyclingClassFilter = btn.dataset.cyclingClass;
        state.selectedGroupFilter = 'auto';
        saveState();
        render();
      });
    });

    mainEl.querySelectorAll('[data-group-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedGroupFilter = btn.dataset.groupFilter;
        saveState();
        render();
      });
    });

    document.getElementById('open-create-group-btn')?.addEventListener('click', () => {
      openCreateGroupModal(categoryKey, state.selectedSeriesFilter, groupNames);
    });

    document.getElementById('open-fav-manage-btn')?.addEventListener('click', () => {
      openFavoriteKeywordsModal();
    });

    // 選択中のWeek/大会チップが横スクロールの中央付近に見えるようにする
    const groupStrip = document.getElementById('group-chips-scroll');
    const activeChipEl = groupStrip?.querySelector('.filter-chip.active');
    if (groupStrip && activeChipEl) {
      requestAnimationFrame(() => {
        groupStrip.scrollLeft = Math.max(0, activeChipEl.offsetLeft - groupStrip.clientWidth / 2 + activeChipEl.clientWidth / 2);
      });
    }

    bindListRowClicks();
    if (!isGrouped || activeGroup === 'すべて') {
      scrollToTodayInList();
    } else {
      mainEl.scrollTop = 0;
    }
    bindListSearchEvents(() => {
      const bodyEl = document.getElementById('sport-results-body');
      if (bodyEl) {
        bodyEl.innerHTML = buildSportCards(listSearchQuery);
        bindListRowClicks();
      }
    });
  }

  // ---------- NFL・カレッジ等の同時間帯まとめ（それぞれ3つ以上ある時間帯だけまとめる）＆お気に入り単独表示 ----------
  function prepareTimelineEvents(timedEvents) {
    const keywords = (state.favoriteKeywords || [])
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);
    const isFav = (ev) => keywords.some((kw) => (ev.title || '').toLowerCase().includes(kw));

    const result = [];
    const footballBySeries = {};

    for (const ev of timedEvents) {
      if (isFav(ev)) {
        result.push({ ...ev, isFavorite: true });
      } else if (state.groupDenseFootball !== false && ev.category === 'football') {
        const sKey = ev.series || 'NFL';
        if (!footballBySeries[sKey]) footballBySeries[sKey] = [];
        footballBySeries[sKey].push(ev);
      } else {
        result.push(ev);
      }
    }

    for (const [sKey, list] of Object.entries(footballBySeries)) {
      if (list.length < 3) {
        result.push(...list);
        continue;
      }

      // 同時進行数が3試合以上ある区間を抽出・連結
      const times = [
        ...new Set(list.flatMap((ev) => [ev.startParts.totalMinutes, ev.startParts.totalMinutes + ev.durationMin]))
      ].sort((a, b) => a - b);

      const denseIntervals = [];
      for (let i = 0; i < times.length - 1; i++) {
        const a = times[i];
        const b = times[i + 1];
        const mid = (a + b) / 2;
        const activeCount = list.filter((ev) => {
          const s = ev.startParts.totalMinutes;
          return s <= mid && mid < s + ev.durationMin;
        }).length;
        if (activeCount >= 3) {
          if (denseIntervals.length && denseIntervals[denseIntervals.length - 1][1] === a) {
            denseIntervals[denseIntervals.length - 1][1] = b;
          } else {
            denseIntervals.push([a, b]);
          }
        }
      }

      const usedIds = new Set();
      for (const [dStart, dEnd] of denseIntervals) {
        const matched = list.filter((ev) => {
          const s = ev.startParts.totalMinutes;
          const e = s + ev.durationMin;
          return !usedIds.has(ev.id) && s < dEnd && e > dStart;
        });
        if (matched.length >= 3) {
          matched.forEach((ev) => usedIds.add(ev.id));
          matched.sort((a, b) => a.startParts.totalMinutes - b.startParts.totalMinutes);
          const first = matched[0];
          const minStartMin = Math.min(...matched.map((e) => e.startParts.totalMinutes));
          const maxEndMin = Math.max(...matched.map((e) => e.startParts.totalMinutes + e.durationMin));
          const durMin = Math.max(30, maxEndMin - minStartMin);
          const firstStartEv = matched.reduce((a, b) => (a.startParts.totalMinutes <= b.startParts.totalMinutes ? a : b));
          const lastEndEv = matched.reduce((a, b) =>
            a.startParts.totalMinutes + a.durationMin >= b.startParts.totalMinutes + b.durationMin ? a : b
          );
          result.push({
            ...first,
            id: `group-${sKey}-${first.id}`,
            isGroup: true,
            groupedIds: matched.map((e) => e.id),
            title: `${sKey}（${matched.length}試合まとめ）`,
            location: 'タップして一覧表示',
            startParts: firstStartEv.startParts,
            durationMin: durMin,
            endParts: lastEndEv.endParts,
            hasOfficialUpdate: matched.some((e) => e.hasOfficialUpdate),
            isManuallyEdited: false
          });
        }
      }

      for (const ev of list) {
        if (!usedIds.has(ev.id)) result.push(ev);
      }
    }

    return result.sort((a, b) => a.startParts.totalMinutes - b.startParts.totalMinutes);
  }

  // ---------- タイムライン重なりレイアウト計算 (上限列数 + Apple/Google風重ね) ----------
  function layoutOverlappingEvents(dayEvents, style = 'cascade', maxCols = 3) {
    const sorted = [...dayEvents].sort((a, b) => a.startParts.totalMinutes - b.startParts.totalMinutes);
    const items = [];
    let cluster = [];
    let clusterEnd = -1;

    const flushCluster = () => {
      if (!cluster.length) return;
      const cols = [];
      const colLayerCounts = [];
      for (const item of cluster) {
        let placed = false;
        for (let c = 0; c < Math.min(cols.length, maxCols); c++) {
          if (cols[c] <= item.start) {
            cols[c] = item.end;
            item.col = c;
            item.layer = 0;
            placed = true;
            break;
          }
        }
        if (!placed && cols.length < maxCols) {
          item.col = cols.length;
          item.layer = 0;
          cols.push(item.end);
          colLayerCounts.push(0);
          placed = true;
        }
        if (!placed) {
          // 上限(1日:3, 複数日:2)を超えた場合は最後の列に少しずらして重ねる
          const targetCol = maxCols - 1;
          colLayerCounts[targetCol] = (colLayerCounts[targetCol] || 0) + 1;
          item.col = targetCol;
          item.layer = colLayerCounts[targetCol];
        }
      }

      const totalCols = Math.min(cols.length, maxCols);
      for (const item of cluster) {
        item.cols = totalCols;
        if (totalCols === 1 && item.layer === 0) {
          item.leftPct = 0;
          item.widthPct = 100;
          item.zIndex = 2;
        } else if (style === 'cascade') {
          const baseStep = totalCols === 2 ? 42 : Math.min(28, Math.floor(62 / Math.max(1, totalCols - 1)));
          const layerOffset = item.layer * 6;
          item.leftPct = Math.min(72, item.col * baseStep + layerOffset);
          item.widthPct = Math.max(28, 100 - item.leftPct);
          item.zIndex = 2 + item.col + item.layer * 2;
        } else {
          const baseWidth = 100 / totalCols;
          const layerOffset = item.layer * 5;
          item.leftPct = Math.min(75, item.col * baseWidth + layerOffset);
          item.widthPct = Math.max(25, baseWidth - layerOffset * 0.4);
          item.zIndex = 2 + item.layer * 2;
        }
        items.push(item);
      }
      cluster = [];
    };

    for (const ev of sorted) {
      const start = ev.startParts.totalMinutes;
      const end = start + Math.max(25, ev.durationMin);
      if (cluster.length && start >= clusterEnd) {
        flushCluster();
      }
      cluster.push({ ev, start, end, col: 0, layer: 0, cols: 1, leftPct: 0, widthPct: 100, zIndex: 2 });
      clusterEnd = Math.max(clusterEnd, end);
    }
    flushCluster();
    return items;
  }

  // ---------- イベント詳細・編集モーダル & 長押しメニュー ----------
  let longPressSuppressClick = false;

  function attachLongPress(el, eventId, occDate) {
    if (!eventId || state.activeTab !== 'all') return;
    let timer = null;
    let sx = 0;
    let sy = 0;

    const clear = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };

    const start = (cx, cy) => {
      clear();
      sx = cx;
      sy = cy;
      timer = setTimeout(() => {
        timer = null;
        longPressSuppressClick = true;
        openContextMenu(eventId, occDate);
      }, 450);
    };

    const checkMove = (cx, cy) => {
      if (timer && (Math.abs(cx - sx) > 8 || Math.abs(cy - sy) > 8)) clear();
    };

    el.addEventListener('touchstart', (e) => start(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
    el.addEventListener('touchmove', (e) => checkMove(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
    el.addEventListener('touchend', clear, { passive: true });
    el.addEventListener('touchcancel', clear, { passive: true });

    el.addEventListener('mousedown', (e) => {
      if (e.button === 0) start(e.clientX, e.clientY);
    });
    el.addEventListener('mousemove', (e) => checkMove(e.clientX, e.clientY));
    el.addEventListener('mouseup', clear);
    el.addEventListener('mouseleave', clear);

    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      clear();
      openContextMenu(eventId, occDate);
    });
  }

  function openContextMenu(eventId, occDate) {
    const raw = state.events.find((e) => e.id === eventId);
    if (!raw) return;
    const shell = document.querySelector('.app-shell') || document.body;
    const backdrop = document.createElement('div');
    backdrop.className = 'context-backdrop';
    backdrop.innerHTML = `
      <div class="context-card">
        <div class="context-title">${escapeHtml(raw.title)}</div>
        <button class="context-item" id="ctx-dup-btn">
          <span>複製</span>
          <span>📋</span>
        </button>
        <button class="context-item danger" id="ctx-del-btn">
          <span>削除</span>
          <span>🗑️</span>
        </button>
        <button class="context-item" id="ctx-cancel-btn" style="justify-content:center;color:#8e8e93;font-size:14px;">
          キャンセル
        </button>
      </div>
    `;
    shell.appendChild(backdrop);

    const closeCtx = () => backdrop.remove();
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeCtx();
    });
    backdrop.querySelector('#ctx-cancel-btn').onclick = closeCtx;
    backdrop.querySelector('#ctx-dup-btn').onclick = () => {
      closeCtx();
      openDuplicateModal(eventId, occDate);
    };
    backdrop.querySelector('#ctx-del-btn').onclick = () => {
      closeCtx();
      openModalBackdrop(eventModalBackdrop);
      openDeleteConfirmModal(eventId, occDate || getEffectiveEvent(raw).startParts.dateStr);
    };
  }

  function openDuplicateModal(eventId, occDate = null) {
    const raw = state.events.find((e) => e.id === eventId);
    if (!raw) return;
    const baseEv = getEffectiveEvent(raw);
    const ev =
      raw.repeat && raw.repeat !== 'none' && occDate
        ? getAllEffectiveEvents().find((e) => e.id === eventId && e.occurrenceDate === occDate) || baseEv
        : baseEv;
    openNewPersonalModal({
      title: ev.title,
      category: raw.category,
      series: raw.series || '',
      eventGroup: raw.eventGroup || '',
      location: ev.location || '',
      isAllDay: Boolean(raw.isAllDay),
      dateStr: ev.startParts.dateStr,
      timeStr: ev.startParts.timeStr,
      endDateStr: ev.endParts.dateStr,
      endTimeStr: ev.endParts.timeStr,
      durationMin: ev.durationMin,
      repeat: raw.repeat || 'none',
      repeatUntil: raw.repeatUntil || '',
      url: raw.url || '',
      memo: raw.memo || ''
    });
  }

  function bindEventBlockClicks() {
    mainEl.querySelectorAll('.timeline-event-block, .allday-pill, .allday-more-pill').forEach((el) => {
      if (el.dataset.eventId) {
        attachLongPress(el, el.dataset.eventId, el.dataset.occDate);
      }
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (longPressSuppressClick) {
          longPressSuppressClick = false;
          return;
        }
        if (el.dataset.groupIds) {
          const ids = el.dataset.groupIds.split(',').filter(Boolean);
          openOverlapListModal(ids, el.dataset.groupTitle || 'まとめ試合一覧');
        } else if (el.dataset.eventId) {
          openEventModal(el.dataset.eventId, el.dataset.occDate);
        }
      });
    });
    mainEl.querySelectorAll('.overlap-more-block').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const ids = (el.dataset.overlapIds || '').split(',').filter(Boolean);
        openOverlapListModal(ids);
      });
    });
  }

  function openOverlapListModal(ids, customTitle = null) {
    const matched = getAllEffectiveEvents().filter((e) => ids.includes(e.id));
    eventModal.innerHTML = `
      <div class="modal-header">
        <h3 class="modal-title">${escapeHtml(customTitle || `重なっている予定 (${matched.length}件)`)}</h3>
        <button class="text-btn" id="close-overlap-modal">閉じる</button>
      </div>
      <div style="border:0.5px solid #e5e5ea;border-radius:12px;overflow:hidden;">
        ${matched.map(renderListEventRow).join('')}
      </div>
    `;
    openModalBackdrop(eventModalBackdrop);
    document.getElementById('close-overlap-modal').onclick = () => closeModalBackdrop(eventModalBackdrop);
    eventModal.querySelectorAll('.list-event-row').forEach((row) => {
      row.addEventListener('click', () => openEventModal(row.dataset.eventId, row.dataset.occDate));
    });
  }

  function bindListRowClicks() {
    mainEl.querySelectorAll('.list-event-row').forEach((el) => {
      if (el.dataset.eventId) {
        attachLongPress(el, el.dataset.eventId, el.dataset.occDate);
      }
      el.addEventListener('click', () => {
        if (longPressSuppressClick) {
          longPressSuppressClick = false;
          return;
        }
        openEventModal(el.dataset.eventId, el.dataset.occDate);
      });
    });
  }

  function bindDurationAndEndTimeSync(startDateId, startTimeId, endDateId, endTimeId, durationId, alldayId) {
    const sdEl = document.getElementById(startDateId);
    const stEl = document.getElementById(startTimeId);
    const edEl = document.getElementById(endDateId);
    const etEl = document.getElementById(endTimeId);
    const durEl = document.getElementById(durationId);
    const adEl = alldayId ? document.getElementById(alldayId) : null;
    if (!sdEl || !stEl || !edEl || !etEl || !durEl) return;

    const updateEndFromDuration = () => {
      if (adEl && adEl.checked) {
        if (sdEl.value && (!edEl.value || edEl.value < sdEl.value)) edEl.value = sdEl.value;
        return;
      }
      if (!sdEl.value || !stEl.value) return;
      const startMs = Date.parse(zonedLocalToUtcIso(sdEl.value, stEl.value));
      const dur = Math.max(15, parseInt(durEl.value, 10) || 60);
      const endParts = getZonedParts(new Date(startMs + dur * 60000).toISOString());
      edEl.value = endParts.dateStr;
      etEl.value = endParts.timeStr;
    };

    const updateDurationFromEnd = (autoWrapNextDay = false) => {
      if (adEl && adEl.checked) {
        if (sdEl.value && edEl.value && edEl.value < sdEl.value) edEl.value = sdEl.value;
        return;
      }
      if (!sdEl.value || !stEl.value || !edEl.value || !etEl.value) return;
      const startMs = Date.parse(zonedLocalToUtcIso(sdEl.value, stEl.value));
      let endMs = Date.parse(zonedLocalToUtcIso(edEl.value, etEl.value));
      if (autoWrapNextDay && edEl.value === sdEl.value && endMs <= startMs) {
        const nextDs = addDays(sdEl.value, 1);
        edEl.value = nextDs;
        endMs = Date.parse(zonedLocalToUtcIso(nextDs, etEl.value));
      }
      const diffMin = Math.max(15, Math.round((endMs - startMs) / 60000));
      durEl.value = diffMin;
    };

    sdEl.addEventListener('change', updateEndFromDuration);
    stEl.addEventListener('change', updateEndFromDuration);
    durEl.addEventListener('input', updateEndFromDuration);
    edEl.addEventListener('change', () => updateDurationFromEnd(false));
    etEl.addEventListener('change', () => updateDurationFromEnd(true));
  }

  function toggleFavoriteKeyword(kw) {
    const clean = (kw || '').trim();
    if (!clean) return false;
    if (!state.favoriteKeywords) state.favoriteKeywords = [];
    const idx = state.favoriteKeywords.findIndex((k) => k.toLowerCase() === clean.toLowerCase());
    if (idx >= 0) {
      state.favoriteKeywords.splice(idx, 1);
      saveState();
      return false;
    } else {
      state.favoriteKeywords.push(clean);
      saveState();
      return true;
    }
  }

  function openFavoriteKeywordsModal() {
    const renderFavBody = () => {
      const kws = state.favoriteKeywords || [];
      eventModal.innerHTML = `
        <div class="modal-header">
          <button class="text-btn" id="close-fav-modal">閉じる</button>
          <h3 class="modal-title">★ お気に入り登録</h3>
          <span style="width:40px;"></span>
        </div>
        <p style="font-size:12px;color:#8e8e93;margin-top:0;">
          登録したチーム名やワードを含む試合は、タイムラインでまとめずに★付きで単独表示されます。
        </p>
        <div style="display:flex;gap:8px;margin-bottom:12px;">
          <input type="text" id="fav-add-input" placeholder="チーム名やレース名を入力 (例: Bills)" style="flex:1;padding:9px 11px;border-radius:10px;border:1px solid #e5e5ea;font-size:14px;" />
          <button class="mini-btn primary" id="fav-add-btn" style="padding:0 14px;font-size:13px;">追加</button>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;min-height:40px;">
          ${
            kws.length
              ? kws
                  .map(
                    (k) => `
                  <button class="filter-chip" data-remove-fav="${escapeHtml(k)}" style="background:#fff7ed;color:#c2410c;border:1px solid #fdba74;">
                    ★ ${escapeHtml(k)} ×
                  </button>
                `
                  )
                  .join('')
              : '<span style="font-size:12px;color:#8e8e93;">まだ登録されていません</span>'
          }
        </div>
      `;
      document.getElementById('close-fav-modal').onclick = () => {
        closeModalBackdrop(eventModalBackdrop);
        render();
      };
      const addFn = () => {
        const val = document.getElementById('fav-add-input').value.trim();
        if (!val) return;
        if (!(state.favoriteKeywords || []).some((k) => k.toLowerCase() === val.toLowerCase())) {
          if (!state.favoriteKeywords) state.favoriteKeywords = [];
          state.favoriteKeywords.push(val);
          saveState();
          showToast(`「${val}」をお気に入りに追加しました`);
        }
        renderFavBody();
        render();
      };
      document.getElementById('fav-add-btn').onclick = addFn;
      document.getElementById('fav-add-input').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') addFn();
      });
      eventModal.querySelectorAll('[data-remove-fav]').forEach((btn) => {
        btn.onclick = () => {
          toggleFavoriteKeyword(btn.dataset.removeFav);
          showToast(`「${btn.dataset.removeFav}」を解除しました`);
          renderFavBody();
          render();
        };
      });
    };
    openModalBackdrop(eventModalBackdrop);
    renderFavBody();
  }

  function openQuickFavoritePicker(ev, displayDate) {
    const cleanTeam = (s) => s.replace(/^#\d+\s+/, '').trim();
    const parts = (ev.title || '').split(/\s+vs\.?\s+/i);
    const candidates = [];
    if (parts.length === 2) {
      candidates.push(cleanTeam(parts[0]), cleanTeam(parts[1]));
    }
    candidates.push(ev.title);
    const uniq = [...new Set(candidates.filter(Boolean))];

    eventModal.innerHTML = `
      <div class="modal-header">
        <button class="text-btn" id="back-to-detail-fav">戻る</button>
        <h3 class="modal-title">★ お気に入り登録</h3>
        <span style="width:40px;"></span>
      </div>
      <p style="font-size:12px;color:#8e8e93;margin-top:0;">お気に入りに登録・解除する項目をタップしてください。</p>
      <div class="confirm-actions">
        ${uniq
          .map((c) => {
            const active = (state.favoriteKeywords || []).some((k) => k.toLowerCase() === c.toLowerCase());
            return `<button class="confirm-btn" data-quick-fav="${escapeHtml(c)}" style="border:1px solid #e5e5ea;color:${active ? '#ff9500' : '#1c1c1e'};">${active ? '★ 登録済み（タップで解除）' : '☆ 登録する'}: ${escapeHtml(c)}</button>`;
          })
          .join('')}
      </div>
    `;
    document.getElementById('back-to-detail-fav').onclick = () => openEventModal(ev.id, displayDate);
    eventModal.querySelectorAll('[data-quick-fav]').forEach((btn) => {
      btn.onclick = () => {
        const kw = btn.dataset.quickFav;
        const added = toggleFavoriteKeyword(kw);
        showToast(added ? `「${kw}」をお気に入りに登録しました` : `「${kw}」を解除しました`);
        render();
        openEventModal(ev.id, displayDate);
      };
    });
  }

  // ステップ1: イベント詳細画面（閲覧専用 → 右上の ★ / 削除 / 編集ボタン）
  function openEventModal(eventId, occDate = null) {
    const raw = state.events.find((e) => e.id === eventId);
    if (!raw) return;
    const baseEv = getEffectiveEvent(raw);
    const displayDate = occDate || baseEv.startParts.dateStr;
    const ev =
      raw.repeat && raw.repeat !== 'none' && occDate
        ? getAllEffectiveEvents().find((e) => e.id === eventId && e.occurrenceDate === occDate) || baseEv
        : baseEv;
    const cat = getCategoryStyle(ev.category, ev.series, ev.gender);

    let officialAlertHtml = '';
    if (ev.hasOfficialUpdate) {
      const offParts = getZonedParts(ev.pendingOfficialStartUtc);
      officialAlertHtml = `
        <div class="alert-box">
          <strong>⚠️ 公式の開始時刻が変更されました</strong><br/>
          現在の手動設定: <b>${ev.startParts.dateStr} ${ev.startParts.timeStr}</b><br/>
          新しい公式時刻: <b>${offParts.dateStr} ${offParts.timeStr}</b>
          <div class="alert-actions">
            <button class="mini-btn primary" id="apply-official-btn">公式(${offParts.timeStr})に合わせる</button>
            <button class="mini-btn" id="keep-custom-btn">自分の時間を維持</button>
          </div>
        </div>
      `;
    } else if (raw.autoUpdatedFromUtc) {
      const oldParts = getZonedParts(raw.autoUpdatedFromUtc);
      officialAlertHtml = `
        <div class="alert-box" style="background:#eff6ff;border-color:#3b82f6;">
          <strong>🔄 定期更新で時間が変更されました</strong><br/>
          変更前: <b>${oldParts.dateStr} ${oldParts.timeStr}</b> → 変更後: <b>${ev.startParts.dateStr} ${ev.startParts.timeStr}</b>
          <div class="alert-actions">
            <button class="mini-btn primary" style="background:#007aff;" id="ack-auto-update-btn">確認OK（通知から消す）</button>
          </div>
        </div>
      `;
    } else if (raw.isNewOfficial) {
      officialAlertHtml = `
        <div class="alert-box" style="background:#f0fdf4;border-color:#34c759;">
          <strong>🆕 定期更新で新しい予定が追加されました</strong><br/>
          日時: <b>${ev.startParts.dateStr} ${ev.isAllDay ? '終日' : ev.startParts.timeStr}</b>
          <div class="alert-actions">
            <button class="mini-btn primary" style="background:#34c759;" id="ack-new-official-btn">確認OK（追加を許可）</button>
            <button class="mini-btn" style="color:#ff3b30;" id="reject-new-official-btn">削除して却下</button>
          </div>
        </div>
      `;
    }

    const timeText = ev.isAllDay
      ? `${displayDate} (${getWeekdayJp(displayDate)}) · 終日`
      : `${ev.startParts.dateStr} (${getWeekdayJp(ev.startParts.dateStr)}) ${ev.startParts.timeStr} 〜 ${
          ev.endParts.dateStr !== ev.startParts.dateStr ? `${ev.endParts.dateStr} ` : ''
        }${ev.endParts.timeStr} (${formatDuration(ev.durationMin)})`;

    const mapQuery = encodeURIComponent(ev.location || '');
    const safeUrl = raw.url && /^https?:\/\//i.test(raw.url) ? raw.url : raw.url ? `https://${raw.url}` : '';

    const isFavNow = isFavoriteTitle(ev.title);
    eventModal.innerHTML = `
      <div class="modal-header">
        <button class="text-btn" id="close-event-modal">閉じる</button>
        <div class="modal-header-actions">
          <button class="icon-danger-btn" id="detail-fav-btn" title="お気に入り" aria-label="お気に入り" style="color:${isFavNow ? '#ff9500' : '#8e8e93'};font-size:19px;">
            ${isFavNow ? '★' : '☆'}
          </button>
          <button class="icon-danger-btn" id="detail-delete-btn" title="削除" aria-label="削除">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
              <path d="M10 11v6"></path>
              <path d="M14 11v6"></path>
              <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path>
            </svg>
          </button>
          <button class="text-btn" id="detail-edit-btn">編集</button>
        </div>
      </div>

      ${officialAlertHtml}

      <div class="detail-hero">
        <div class="detail-cat-badge" style="background:${cat.bg};color:${cat.color};">${cat.icon} ${escapeHtml(ev.series || cat.name)}</div>
        <h3 class="detail-title">${escapeHtml(ev.title)}</h3>
        ${ev.isManuallyEdited ? '<div class="detail-sub">✏️ 手動調整済み</div>' : ''}
      </div>

      <div class="detail-card">
        <div class="detail-row">
          <div class="detail-row-label">🗓️ 日時 (${getTzShortLabel(getActiveTimeZone())})</div>
          <div style="font-weight:600;">${timeText}</div>
        </div>
        ${
          raw.repeat && raw.repeat !== 'none'
            ? `<div class="detail-row"><div class="detail-row-label">🔁 繰り返し</div><div>${escapeHtml(getRepeatLabel(raw.repeat, raw.repeatUntil))}</div></div>`
            : ''
        }
        ${
          ev.location
            ? `<div class="detail-row">
                <div class="detail-row-label">📍 場所</div>
                <div>${escapeHtml(ev.location)}</div>
                <a class="map-jump-btn" href="https://www.google.com/maps/search/?api=1&query=${mapQuery}" target="_blank" rel="noopener">Googleマップで開く ↗</a>
              </div>`
            : ''
        }
        ${
          safeUrl
            ? `<div class="detail-row">
                <div class="detail-row-label">🔗 リンク / URL</div>
                <a class="detail-link" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener">${escapeHtml(raw.url)}</a>
              </div>`
            : ''
        }
        ${
          raw.memo
            ? `<div class="detail-row">
                <div class="detail-row-label">📝 メモ</div>
                <div class="detail-memo">${escapeHtml(raw.memo)}</div>
              </div>`
            : ''
        }
      </div>
      <div style="text-align:right;font-size:10px;color:#8e8e93;margin-top:-4px;padding-right:2px;">
        取得: ${escapeHtml(ev.source || '不明')}
      </div>
      <div style="margin-top:14px;">
        <button class="mini-btn" id="jump-subpage-btn" style="width:100%;padding:11px;font-size:13px;border-radius:12px;background:#f2f2f7;color:#007aff;font-weight:700;">
          ${cat.icon} ${ev.category === 'personal' ? '「自分」の一覧ページへ' : `${escapeHtml(ev.series || cat.name)} のサブページへ`} →
        </button>
      </div>
    `;

    openModalBackdrop(eventModalBackdrop);

    document.getElementById('close-event-modal').onclick = () => closeModalBackdrop(eventModalBackdrop);
    document.getElementById('detail-fav-btn').onclick = () => openQuickFavoritePicker(ev, displayDate);
    document.getElementById('detail-edit-btn').onclick = () => openEventEditModal(eventId, displayDate);
    document.getElementById('detail-delete-btn').onclick = () => openDeleteConfirmModal(eventId, displayDate);
    document.getElementById('jump-subpage-btn').onclick = () => {
      closeModalBackdrop(eventModalBackdrop);
      if (ev.category === 'personal') {
        state.activeTab = 'personal';
      } else {
        state.activeTab = 'sports';
        state.selectedSportCategory = ev.category;
        state.selectedSeriesFilter = ev.series || 'すべて';
      }
      saveState();
      render();
    };

    document.getElementById('apply-official-btn')?.addEventListener('click', () => {
      raw.autoStartUtc = raw.pendingOfficialStartUtc;
      delete raw.pendingOfficialStartUtc;
      delete raw.customStartUtc;
      delete raw.editedFromAutoUtc;
      saveState();
      closeModalBackdrop(eventModalBackdrop);
      showToast('新しい公式時刻に更新しました');
      render();
    });

    document.getElementById('keep-custom-btn')?.addEventListener('click', () => {
      raw.autoStartUtc = raw.pendingOfficialStartUtc;
      raw.editedFromAutoUtc = raw.pendingOfficialStartUtc;
      delete raw.pendingOfficialStartUtc;
      saveState();
      closeModalBackdrop(eventModalBackdrop);
      showToast('手動設定の時間を維持しました');
      render();
    });

    document.getElementById('ack-auto-update-btn')?.addEventListener('click', () => {
      delete raw.autoUpdatedFromUtc;
      saveState();
      closeModalBackdrop(eventModalBackdrop);
      showToast('変更を確認しました');
      render();
    });

    document.getElementById('ack-new-official-btn')?.addEventListener('click', () => {
      delete raw.isNewOfficial;
      saveState();
      closeModalBackdrop(eventModalBackdrop);
      showToast('新しい予定を確認しました');
      render();
    });

    document.getElementById('reject-new-official-btn')?.addEventListener('click', () => {
      if ((window.INITIAL_EVENTS || []).some((e) => e.id === raw.id)) {
        if (!state.deletedOfficialIds) state.deletedOfficialIds = [];
        if (!state.deletedOfficialIds.includes(raw.id)) state.deletedOfficialIds.push(raw.id);
      }
      state.events = state.events.filter((e) => e.id !== raw.id);
      saveState();
      closeModalBackdrop(eventModalBackdrop);
      showToast('追加された予定を却下して削除しました');
      render();
    });
  }

  // 削除確認画面（単発 / 繰り返し分岐）
  function openDeleteConfirmModal(eventId, occDate) {
    const raw = state.events.find((e) => e.id === eventId);
    if (!raw) return;
    const isRecurring = Boolean(raw.repeat && raw.repeat !== 'none');

    eventModal.innerHTML = `
      <div class="modal-header">
        <h3 class="modal-title">予定を削除</h3>
        <button class="text-btn" id="cancel-delete-top">戻る</button>
      </div>
      <div class="confirm-box">
        <div style="font-size:15px;font-weight:700;">「${escapeHtml(raw.title)}」</div>
        <div style="font-size:12px;color:#8e8e93;margin-top:4px;">
          ${isRecurring ? `これは繰り返しの予定です（${occDate}）。どちらを削除しますか？` : 'この予定を削除してもよろしいですか？'}
        </div>
        <div class="confirm-actions">
          ${
            isRecurring
              ? `
                <button class="confirm-btn danger" id="del-single-occ-btn">この予定のみ削除（${occDate}）</button>
                <button class="confirm-btn danger" id="del-all-occ-btn">すべての繰り返しを削除</button>
              `
              : `<button class="confirm-btn danger" id="del-all-occ-btn">削除する</button>`
          }
          <button class="confirm-btn" id="cancel-delete-btn">キャンセル</button>
        </div>
      </div>
    `;

    document.getElementById('cancel-delete-top').onclick = () => openEventModal(eventId, occDate);
    document.getElementById('cancel-delete-btn').onclick = () => openEventModal(eventId, occDate);

    document.getElementById('del-single-occ-btn')?.addEventListener('click', () => {
      if (!raw.excludedDates) raw.excludedDates = [];
      if (!raw.excludedDates.includes(occDate)) raw.excludedDates.push(occDate);
      saveState();
      closeModalBackdrop(eventModalBackdrop);
      showToast(`${occDate} の予定のみ削除しました`);
      render();
    });

    document.getElementById('del-all-occ-btn').onclick = () => {
      if ((window.INITIAL_EVENTS || []).some((e) => e.id === raw.id)) {
        if (!state.deletedOfficialIds) state.deletedOfficialIds = [];
        if (!state.deletedOfficialIds.includes(raw.id)) state.deletedOfficialIds.push(raw.id);
      }
      state.events = state.events.filter((e) => e.id !== raw.id);
      saveState();
      closeModalBackdrop(eventModalBackdrop);
      showToast(isRecurring ? 'すべての繰り返し予定を削除しました' : '予定を削除しました');
      render();
    };
  }

  function getSeriesListForCategory(categoryKey) {
    const defaults = {
      personal: [],
      football: ['NFL', 'NCAA', '学生アメフト'],
      motorsport: ['F1', 'F2', 'F3', 'Super Formula', 'SUPER GT', 'Formula E', 'IndyCar', 'IMSA', 'NASCAR', 'WRC', 'GT race', 'MotoGP', 'WEC'],
      cycling: ['UCI'],
      other: []
    };
    const set = new Set(defaults[categoryKey] || []);
    for (const ev of state.events) {
      if (ev.category === categoryKey && ev.series) set.add(ev.series);
    }
    for (const cg of state.customGroups || []) {
      if (cg.category === categoryKey && cg.series) set.add(cg.series);
    }
    return [...set];
  }

  function bindThreeLevelSelectors(prefix, initSeries, initGroup, initGender = 'men', initRaceClass = 'UWT') {
    const catEl = document.getElementById(`${prefix}-category`);
    const serEl = document.getElementById(`${prefix}-series-select`);
    const serCustomEl = document.getElementById(`${prefix}-series-custom`);
    const cycClsWrap = document.getElementById(`${prefix}-cycling-class-wrap`);
    const cycClsEl = document.getElementById(`${prefix}-cycling-class-select`);
    const grpEl = document.getElementById(`${prefix}-group-select`);
    const grpCustomEl = document.getElementById(`${prefix}-group-custom`);
    if (!catEl || !serEl || !serCustomEl || !grpEl || !grpCustomEl) return;

    const refreshGroups = (preferredGroup = null) => {
      const cat = catEl.value;
      let matchingEvents = [];
      let filterKey = 'すべて';
      if (cat === 'cycling') {
        const g = serEl.value === 'women' ? 'women' : 'men';
        const rc = cycClsEl ? cycClsEl.value : 'UWT';
        matchingEvents = state.events.filter(
          (e) => e.category === 'cycling' && (e.gender || 'men') === g && (e.raceClass || 'other') === rc
        );
        filterKey = `gender:${g}`;
      } else {
        const ser = serEl.value === '__new__' ? serCustomEl.value.trim() : serEl.value;
        matchingEvents = state.events.filter((e) => e.category === cat && (!ser || e.series === ser));
        filterKey = ser || 'すべて';
      }
      const groups = getOrderedGroupNames(cat, filterKey, matchingEvents);
      if (preferredGroup && preferredGroup !== '__new__' && !groups.includes(preferredGroup)) {
        groups.unshift(preferredGroup);
      }
      grpEl.innerHTML = [
        ...groups.map((g) => `<option value="${escapeHtml(g)}">${escapeHtml(g)}</option>`),
        `<option value="__new__">＋ 新しい大会名・Weekを作成...</option>`
      ].join('');
      if (preferredGroup && groups.includes(preferredGroup)) {
        grpEl.value = preferredGroup;
        grpCustomEl.classList.add('hidden');
      } else if (groups.length > 0) {
        grpEl.value = groups[0];
        grpCustomEl.classList.add('hidden');
      } else {
        grpEl.value = '__new__';
        grpCustomEl.classList.remove('hidden');
      }
    };

    const refreshSeries = (preferredSeries = null, preferredGroup = null, preferredGender = 'men', preferredClass = 'UWT') => {
      const cat = catEl.value;
      if (cat === 'cycling') {
        serEl.innerHTML = `
          <option value="men">男子</option>
          <option value="women">女子</option>
        `;
        serEl.value = preferredGender === 'women' ? 'women' : 'men';
        serCustomEl.classList.add('hidden');
        if (cycClsWrap) cycClsWrap.classList.remove('hidden');
        if (cycClsEl) {
          const validCls = ['UWT', 'Pro', '1', '2', 'WC', 'CC', 'NC', 'other'];
          cycClsEl.value = validCls.includes(preferredClass) ? preferredClass : 'other';
        }
        refreshGroups(preferredGroup);
        return;
      }

      if (cycClsWrap) cycClsWrap.classList.add('hidden');
      const list = getSeriesListForCategory(cat);
      if (preferredSeries && preferredSeries !== '__new__' && !list.includes(preferredSeries)) {
        list.push(preferredSeries);
      }
      serEl.innerHTML = [
        ...list.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`),
        `<option value="__new__">＋ 新しく入力...</option>`
      ].join('');
      if (preferredSeries && list.includes(preferredSeries)) {
        serEl.value = preferredSeries;
        serCustomEl.classList.add('hidden');
      } else if (list.length > 0) {
        serEl.value = list[0];
        serCustomEl.classList.add('hidden');
      } else {
        serEl.value = '__new__';
        serCustomEl.classList.remove('hidden');
      }
      refreshGroups(preferredGroup);
    };

    catEl.addEventListener('change', () => refreshSeries());
    serEl.addEventListener('change', () => {
      serCustomEl.classList.toggle('hidden', catEl.value === 'cycling' || serEl.value !== '__new__');
      refreshGroups();
    });
    if (cycClsEl) {
      cycClsEl.addEventListener('change', () => refreshGroups());
    }
    grpEl.addEventListener('change', () => {
      grpCustomEl.classList.toggle('hidden', grpEl.value !== '__new__');
    });

    refreshSeries(initSeries, initGroup, initGender, initRaceClass);
  }

  function readThreeLevelValues(prefix) {
    const category = document.getElementById(`${prefix}-category`).value;
    const serSel = document.getElementById(`${prefix}-series-select`).value;
    const serCustom = document.getElementById(`${prefix}-series-custom`).value.trim();
    let series = '';
    let gender;
    let raceClass;
    if (category === 'cycling') {
      series = 'UCI';
      gender = serSel === 'women' ? 'women' : 'men';
      const clsEl = document.getElementById(`${prefix}-cycling-class-select`);
      raceClass = clsEl ? clsEl.value : 'other';
    } else {
      series =
        (serSel === '__new__' ? serCustom : serSel) ||
        (category === 'personal' ? 'プライベート' : window.APP_CATEGORIES[category]?.name || '');
    }
    const grpSel = document.getElementById(`${prefix}-group-select`).value;
    const grpCustom = document.getElementById(`${prefix}-group-custom`).value.trim();
    const eventGroup =
      (grpSel === '__new__' ? grpCustom : grpSel) ||
      (category === 'personal' ? '自分の予定' : series);
    return { category, series, eventGroup, gender, raceClass };
  }

  // ステップ2: イベント編集画面
  function openEventEditModal(eventId, occDate = null) {
    const raw = state.events.find((e) => e.id === eventId);
    if (!raw) return;
    const ev = getEffectiveEvent(raw);
    const cat = window.APP_CATEGORIES[ev.category];

    const durationRuleOptions = Object.entries(window.DEFAULT_DURATION_RULES)
      .map(([k, v]) => `<option value="${k}" ${ev.durationRule === k ? 'selected' : ''}>${v.label} (${state.durationRules[k]?.minutes || v.minutes}分)</option>`)
      .join('');

    const repeatVal = raw.repeat || 'none';
    const catKeysOrder = ['personal', 'football', 'motorsport', 'cycling', 'other'];
    const catOptions = catKeysOrder
      .map((k) => {
        const c = window.APP_CATEGORIES[k];
        return `<option value="${k}" ${raw.category === k ? 'selected' : ''}>${c.icon} ${c.name}</option>`;
      })
      .join('');

    eventModal.innerHTML = `
      <div class="modal-header">
        <button class="text-btn" id="cancel-edit-btn">キャンセル</button>
        <h3 class="modal-title">${cat.icon} 予定を編集</h3>
        <button class="text-btn" id="save-event-top-btn">保存</button>
      </div>
      <div class="form-field">
        <label>タイトル</label>
        <input type="text" id="edit-title" value="${escapeHtml(ev.title)}" />
      </div>
      <div class="form-field" style="display:flex;gap:8px;">
        <div style="flex:1;">
          <label>カテゴリー</label>
          <select id="edit-category">${catOptions}</select>
        </div>
        <div style="flex:1;">
          <label>細かいカテゴリー</label>
          <select id="edit-series-select"></select>
          <input type="text" id="edit-series-custom" class="hidden" style="margin-top:6px;" placeholder="新しい名称 (例: WEC)" />
        </div>
      </div>
      <div class="form-field hidden" id="edit-cycling-class-wrap">
        <label>クラス（サイクルロードレース）</label>
        <select id="edit-cycling-class-select">
          <option value="UWT">UWT</option>
          <option value="Pro">ProSeries</option>
          <option value="1">Class 1</option>
          <option value="2">Class 2</option>
          <option value="WC">WC (世界選)</option>
          <option value="CC">CC (大陸選)</option>
          <option value="NC">NC (国内選)</option>
          <option value="other">その他</option>
        </select>
      </div>
      <div class="form-field">
        <label>大会名 / Week</label>
        <select id="edit-group-select"></select>
        <input type="text" id="edit-group-custom" class="hidden" style="margin-top:6px;" placeholder="新しい大会名・Week名を入力" />
      </div>
      <div class="form-field">
        <label>場所</label>
        <input type="text" id="edit-location" value="${escapeHtml(ev.location || '')}" placeholder="例：鈴鹿サーキット / 渋谷" />
      </div>
      <div class="form-field" style="display:flex;align-items:center;justify-content:space-between;">
        <label style="margin:0;">終日</label>
        <label class="ios-switch">
          <input type="checkbox" id="edit-allday" ${raw.isAllDay ? 'checked' : ''} />
          <span class="ios-slider"></span>
        </label>
      </div>
      <div class="form-field" style="display:flex;gap:8px;">
        <div style="flex:1;">
          <label>開始日 (${getTzShortLabel(getActiveTimeZone())})</label>
          <input type="date" id="edit-date" value="${ev.startParts.dateStr}" />
        </div>
        <div style="flex:1;">
          <label>終了日</label>
          <input type="date" id="edit-end-date" value="${raw.isAllDay ? (raw.allDayEndDate && raw.allDayEndDate >= ev.startParts.dateStr ? raw.allDayEndDate : ev.startParts.dateStr) : ev.endParts.dateStr}" />
        </div>
      </div>
      <div id="edit-time-fields" class="${raw.isAllDay ? 'hidden' : ''}">
        <div class="form-field" style="display:flex;gap:8px;">
          <div style="flex:1;">
            <label>開始時刻 (${getTzShortLabel(getActiveTimeZone())}) ${ev.isManuallyEdited ? '· ✏️' : ''}</label>
            <input type="time" id="edit-time" value="${ev.startParts.timeStr}" />
          </div>
          <div style="flex:1;">
            <label>終了時刻</label>
            <input type="time" id="edit-end-time" value="${ev.endParts.timeStr}" />
          </div>
        </div>
        <div class="form-field">
          <label>公式時刻からのずらし（オフセット連動）</label>
          <select id="edit-offset">
            <option value="0" ${!raw.offsetMinutes ? 'selected' : ''}>なし（そのまま）</option>
            <option value="-15" ${raw.offsetMinutes === -15 ? 'selected' : ''}>-15分（早める）</option>
            <option value="15" ${raw.offsetMinutes === 15 ? 'selected' : ''}>+15分（公式変更にも自動追従）</option>
            <option value="30" ${raw.offsetMinutes === 30 ? 'selected' : ''}>+30分（公式変更にも自動追従）</option>
          </select>
        </div>
        <div class="form-field">
          <label>標準時間ルール</label>
          <select id="edit-rule">${durationRuleOptions}</select>
        </div>
        <div class="form-field">
          <label>所要時間（分）※終了時刻と連動</label>
          <input type="number" id="edit-duration" min="15" step="15" value="${ev.durationMin}" />
        </div>
      </div>
      <div class="form-field">
        <label>繰り返し</label>
        <select id="edit-repeat">
          <option value="none" ${repeatVal === 'none' ? 'selected' : ''}>しない</option>
          <option value="daily" ${repeatVal === 'daily' ? 'selected' : ''}>毎日</option>
          <option value="weekdays" ${repeatVal === 'weekdays' ? 'selected' : ''}>平日（月〜金）</option>
          <option value="weekly" ${repeatVal === 'weekly' ? 'selected' : ''}>毎週</option>
          <option value="monthly" ${repeatVal === 'monthly' ? 'selected' : ''}>毎月</option>
        </select>
      </div>
      <div class="form-field ${repeatVal === 'none' ? 'hidden' : ''}" id="edit-repeat-until-wrap">
        <label>繰り返しの終了日（空欄なら無期限）</label>
        <input type="date" id="edit-repeat-until" value="${raw.repeatUntil || ''}" />
      </div>
      <div class="form-field">
        <label>リンク / URL</label>
        <input type="url" id="edit-url" value="${escapeHtml(raw.url || '')}" placeholder="https://..." />
      </div>
      <div class="form-field">
        <label>メモ</label>
        <textarea id="edit-memo" rows="3" placeholder="視聴媒体やメモを自由に入力">${escapeHtml(raw.memo || '')}</textarea>
      </div>
      <div style="display:flex;gap:8px;margin-top:16px;">
        <button class="mini-btn primary" style="flex:1;padding:11px;font-size:14px;" id="save-event-btn">変更を保存</button>
        ${ev.isManuallyEdited ? '<button class="mini-btn" style="padding:11px;" id="reset-event-btn">公式時間に戻す</button>' : ''}
      </div>
    `;

    document.getElementById('cancel-edit-btn').onclick = () => openEventModal(eventId, occDate);

    document.getElementById('edit-allday').onchange = (e) => {
      document.getElementById('edit-time-fields').classList.toggle('hidden', e.target.checked);
    };
    document.getElementById('edit-repeat').onchange = (e) => {
      document.getElementById('edit-repeat-until-wrap').classList.toggle('hidden', e.target.value === 'none');
    };
    bindThreeLevelSelectors('edit', raw.series || '', raw.eventGroup || '', raw.gender || 'men', raw.raceClass || 'other');
    bindDurationAndEndTimeSync('edit-date', 'edit-time', 'edit-end-date', 'edit-end-time', 'edit-duration', 'edit-allday');

    const doSave = () => {
      const newTitle = document.getElementById('edit-title').value.trim();
      const { category: newCategory, series: newSeries, eventGroup: newEventGroup, gender: newGender, raceClass: newRaceClass } = readThreeLevelValues('edit');
      const newLocation = document.getElementById('edit-location').value.trim();
      const newUrl = document.getElementById('edit-url').value.trim();
      const newMemo = document.getElementById('edit-memo').value;
      const isAllDay = document.getElementById('edit-allday').checked;
      const newDate = document.getElementById('edit-date').value;
      const newEndDate = document.getElementById('edit-end-date').value;
      const newTime = document.getElementById('edit-time').value;
      const newRule = document.getElementById('edit-rule').value;
      const newOffset = parseInt(document.getElementById('edit-offset').value, 10) || 0;
      const newDur = parseInt(document.getElementById('edit-duration').value, 10) || 60;
      const newRepeat = document.getElementById('edit-repeat').value;
      const newRepeatUntil = document.getElementById('edit-repeat-until').value;

      if (newTitle) raw.title = newTitle;
      raw.category = newCategory;
      raw.series = newSeries;
      raw.eventGroup = newEventGroup;
      if (newCategory === 'cycling') {
        raw.gender = newGender || 'men';
        raw.raceClass = newRaceClass || 'other';
      } else {
        delete raw.gender;
        delete raw.raceClass;
      }
      raw.location = newLocation;
      raw.url = newUrl;
      raw.memo = newMemo;
      raw.repeat = newRepeat;
      raw.repeatUntil = newRepeat !== 'none' ? newRepeatUntil : '';
      raw.isAllDay = isAllDay;
      if (isAllDay) {
        raw.allDayDate = newDate;
        if (newEndDate && newEndDate > newDate) {
          raw.allDayEndDate = newEndDate;
        } else {
          delete raw.allDayEndDate;
        }
      } else {
        delete raw.allDayDate;
        delete raw.allDayEndDate;
        raw.offsetMinutes = newOffset;
        if (newOffset !== 0) {
          delete raw.customStartUtc;
        } else {
          const newUtc = zonedLocalToUtcIso(newDate, newTime);
          if (newUtc !== raw.autoStartUtc) {
            raw.customStartUtc = newUtc;
            raw.editedFromAutoUtc = raw.autoStartUtc;
          }
        }
        raw.durationRule = newRule;
        const ruleDur = state.durationRules[newRule]?.minutes;
        if (newDur !== ruleDur && newDur !== ev.durationMin) {
          raw.customDurationMinutes = newDur;
        } else if (newRule !== ev.durationRule) {
          delete raw.customDurationMinutes;
        }
      }
      saveState();
      closeModalBackdrop(eventModalBackdrop);
      showToast('予定を更新しました');
      render();
    };

    document.getElementById('save-event-btn').onclick = doSave;
    document.getElementById('save-event-top-btn').onclick = doSave;

    document.getElementById('reset-event-btn')?.addEventListener('click', () => {
      delete raw.customStartUtc;
      delete raw.customDurationMinutes;
      delete raw.editedFromAutoUtc;
      delete raw.offsetMinutes;
      saveState();
      closeModalBackdrop(eventModalBackdrop);
      showToast('公式の時間に戻しました');
      render();
    });
  }

  function openNewPersonalModal(prefill = null) {
    const p = prefill && typeof prefill === 'object' ? prefill : null;
    const defaultCat =
      (p && p.category) ||
      (state.activeTab === 'sports' && state.selectedSportCategory ? state.selectedSportCategory : 'personal');
    const catKeysOrder = ['personal', 'football', 'motorsport', 'cycling', 'other'];
    const catOptions = catKeysOrder
      .map((k) => {
        const c = window.APP_CATEGORIES[k];
        return `<option value="${k}" ${defaultCat === k ? 'selected' : ''}>${c.icon} ${c.name}</option>`;
      })
      .join('');

    const initTitle = p ? p.title || '' : '';
    const initSeries =
      (p && p.series) ||
      (state.activeTab === 'sports' && state.selectedSeriesFilter && state.selectedSeriesFilter !== 'すべて' && !state.selectedSeriesFilter.startsWith('class:') && !state.selectedSeriesFilter.startsWith('gender:')
        ? state.selectedSeriesFilter
        : '');
    const initGroup =
      (p && p.eventGroup) ||
      (state.activeTab === 'sports' && state.selectedGroupFilter && state.selectedGroupFilter !== 'auto' && state.selectedGroupFilter !== 'すべて' && state.selectedGroupFilter !== '__fav__'
        ? state.selectedGroupFilter
        : '');
    const initLocation = p ? p.location || '' : '';
    const initAllDay = p ? Boolean(p.isAllDay) : false;
    const initDate = p ? p.dateStr || state.selectedDateStr : state.selectedDateStr;
    const initTime = p ? p.timeStr || '12:00' : '12:00';
    const initEndDate = p ? p.endDateStr || initDate : state.selectedDateStr;
    const initEndTime = p ? p.endTimeStr || '13:00' : '13:00';
    const initDur = p ? p.durationMin || 60 : 60;
    const initRepeat = p ? p.repeat || 'none' : 'none';
    const initRepeatUntil = p ? p.repeatUntil || '' : '';
    const initUrl = p ? p.url || '' : '';
    const initMemo = p ? p.memo || '' : '';

    eventModal.innerHTML = `
      <div class="modal-header">
        <h3 class="modal-title">${p ? '📋 予定を複製（新規追加）' : '📅 予定を追加'}</h3>
        <button class="text-btn" id="close-new-modal">閉じる</button>
      </div>
      <div class="form-field">
        <label>タイトル</label>
        <input type="text" id="new-title" value="${escapeHtml(initTitle)}" placeholder="例：友達とランチ / 〇〇GP" />
      </div>
      <div class="form-field" style="display:flex;gap:8px;">
        <div style="flex:1;">
          <label>カテゴリー</label>
          <select id="new-category">${catOptions}</select>
        </div>
        <div style="flex:1;">
          <label>細かいカテゴリー</label>
          <select id="new-series-select"></select>
          <input type="text" id="new-series-custom" class="hidden" style="margin-top:6px;" placeholder="新しい名称 (例: WEC)" />
        </div>
      </div>
      <div class="form-field hidden" id="new-cycling-class-wrap">
        <label>クラス（サイクルロードレース）</label>
        <select id="new-cycling-class-select">
          <option value="UWT">UWT</option>
          <option value="Pro">ProSeries</option>
          <option value="1">Class 1</option>
          <option value="2">Class 2</option>
          <option value="WC">WC (世界選)</option>
          <option value="CC">CC (大陸選)</option>
          <option value="NC">NC (国内選)</option>
          <option value="other">その他</option>
        </select>
      </div>
      <div class="form-field">
        <label>大会名 / Week</label>
        <select id="new-group-select"></select>
        <input type="text" id="new-group-custom" class="hidden" style="margin-top:6px;" placeholder="新しい大会名・Week名を入力" />
      </div>
      <div class="form-field">
        <label>場所</label>
        <input type="text" id="new-location" value="${escapeHtml(initLocation)}" placeholder="任意（例：渋谷、Zoom）" />
      </div>
      <div class="form-field" style="display:flex;align-items:center;justify-content:space-between;">
        <label style="margin:0;">終日</label>
        <label class="ios-switch">
          <input type="checkbox" id="new-allday" ${initAllDay ? 'checked' : ''} />
          <span class="ios-slider"></span>
        </label>
      </div>
      <div class="form-field" style="display:flex;gap:8px;">
        <div style="flex:1;">
          <label>開始日</label>
          <input type="date" id="new-date" value="${initDate}" />
        </div>
        <div style="flex:1;">
          <label>終了日</label>
          <input type="date" id="new-end-date" value="${initEndDate}" />
        </div>
      </div>
      <div id="new-time-fields" class="${initAllDay ? 'hidden' : ''}">
        <div class="form-field" style="display:flex;gap:8px;">
          <div style="flex:1;">
            <label>開始時刻 (${getTzShortLabel(getActiveTimeZone())})</label>
            <input type="time" id="new-time" value="${initTime}" />
          </div>
          <div style="flex:1;">
            <label>終了時刻</label>
            <input type="time" id="new-end-time" value="${initEndTime}" />
          </div>
        </div>
        <div class="form-field">
          <label>所要時間（分）※終了時刻と連動</label>
          <input type="number" id="new-duration" value="${initDur}" min="15" step="15" />
        </div>
      </div>
      <div class="form-field">
        <label>繰り返し</label>
        <select id="new-repeat">
          <option value="none" ${initRepeat === 'none' ? 'selected' : ''}>しない</option>
          <option value="daily" ${initRepeat === 'daily' ? 'selected' : ''}>毎日</option>
          <option value="weekdays" ${initRepeat === 'weekdays' ? 'selected' : ''}>平日（月〜金）</option>
          <option value="weekly" ${initRepeat === 'weekly' ? 'selected' : ''}>毎週</option>
          <option value="monthly" ${initRepeat === 'monthly' ? 'selected' : ''}>毎月</option>
        </select>
      </div>
      <div class="form-field ${initRepeat === 'none' ? 'hidden' : ''}" id="new-repeat-until-wrap">
        <label>繰り返しの終了日（空欄なら無期限）</label>
        <input type="date" id="new-repeat-until" value="${initRepeatUntil}" />
      </div>
      <div class="form-field">
        <label>リンク / URL</label>
        <input type="url" id="new-url" value="${escapeHtml(initUrl)}" placeholder="https://..." />
      </div>
      <div class="form-field">
        <label>メモ</label>
        <textarea id="new-memo" rows="2" placeholder="メモ（任意）">${escapeHtml(initMemo)}</textarea>
      </div>
      <button class="mini-btn primary" style="width:100%;padding:12px;font-size:14px;margin-top:8px;" id="create-personal-btn">追加する</button>
    `;
    openModalBackdrop(eventModalBackdrop);
    document.getElementById('close-new-modal').onclick = () => closeModalBackdrop(eventModalBackdrop);
    document.getElementById('new-allday').onchange = (e) => {
      document.getElementById('new-time-fields').classList.toggle('hidden', e.target.checked);
    };
    document.getElementById('new-repeat').onchange = (e) => {
      document.getElementById('new-repeat-until-wrap').classList.toggle('hidden', e.target.value === 'none');
    };
    const initCycGender =
      (p && p.gender) ||
      (state.activeTab === 'sports' && state.selectedSeriesFilter === 'gender:women' ? 'women' : 'men');
    const initCycClass =
      (p && p.raceClass) ||
      (state.activeTab === 'sports' && state.selectedCyclingClassFilter && state.selectedCyclingClassFilter !== 'すべて'
        ? state.selectedCyclingClassFilter
        : 'UWT');
    bindThreeLevelSelectors('new', initSeries, initGroup, initCycGender, initCycClass);
    bindDurationAndEndTimeSync('new-date', 'new-time', 'new-end-date', 'new-end-time', 'new-duration', 'new-allday');
    document.getElementById('create-personal-btn').onclick = () => {
      const title = document.getElementById('new-title').value.trim() || '新しい予定';
      const { category, series, eventGroup, gender, raceClass } = readThreeLevelValues('new');
      const isAllDay = document.getElementById('new-allday').checked;
      const dateStr = document.getElementById('new-date').value;
      const endDateStr = document.getElementById('new-end-date').value;
      const timeStr = document.getElementById('new-time').value;
      const durationMinutes = parseInt(document.getElementById('new-duration').value, 10) || 60;
      const location = document.getElementById('new-location').value.trim();
      const url = document.getElementById('new-url').value.trim();
      const memo = document.getElementById('new-memo').value;
      const repeat = document.getElementById('new-repeat').value;
      const repeatUntil = document.getElementById('new-repeat-until').value;

      state.events.push({
        id: 'ev-p-' + Date.now(),
        category,
        series,
        ...(category === 'cycling' ? { gender: gender || 'men', raceClass: raceClass || 'other' } : {}),
        eventGroup,
        title,
        isAllDay,
        allDayDate: isAllDay ? dateStr : undefined,
        allDayEndDate: isAllDay && endDateStr && endDateStr > dateStr ? endDateStr : undefined,
        autoStartUtc: zonedLocalToUtcIso(dateStr, isAllDay ? '00:00' : timeStr),
        durationRule: 'custom',
        durationMinutes,
        location: location || (isAllDay ? '終日' : ''),
        url,
        memo,
        repeat,
        repeatUntil: repeat !== 'none' ? repeatUntil : '',
        source: 'アプリ内追加'
      });
      saveState();
      closeModalBackdrop(eventModalBackdrop);
      showToast('予定を追加しました');
      render();
    };
  }

  // ---------- サイド設定メニュー ----------
  let drawerHideTimer = null;
  function openSettingsDrawer() {
    renderSettingsBody();
    clearTimeout(drawerHideTimer);
    drawerBackdrop.classList.remove('hidden');
    requestAnimationFrame(() => {
      drawerBackdrop.classList.add('open');
      settingsDrawer.classList.add('open');
    });
  }

  function closeSettingsDrawer() {
    settingsDrawer.classList.remove('open');
    drawerBackdrop.classList.remove('open');
    clearTimeout(drawerHideTimer);
    drawerHideTimer = setTimeout(() => {
      if (!settingsDrawer.classList.contains('open')) {
        drawerBackdrop.classList.add('hidden');
      }
    }, 300);
  }

  function renderSettingsBody() {
    const catKeys = ['football', 'motorsport', 'cycling', 'other', 'personal'];
    const openSettingsAccs = window._openSettingsAccs || (window._openSettingsAccs = new Set());
    const wrapAcc = (id, title, bodyHtml) => {
      const isOpen = openSettingsAccs.has(id);
      return `
        <div class="settings-acc ${isOpen ? 'open' : ''}" data-acc-id="${id}">
          <button type="button" class="settings-acc-header">
            <span>${title}</span>
            <span class="settings-acc-chevron">›</span>
          </button>
          <div class="settings-acc-body"><div class="settings-acc-body-inner">${bodyHtml}</div></div>
        </div>
      `;
    };

    const seriesByCat = {};
    for (const ck of catKeys) seriesByCat[ck] = new Set();
    for (const [sName, info] of Object.entries(window.DEFAULT_SERIES_COLORS || {})) {
      if (seriesByCat[info.category]) seriesByCat[info.category].add(sName);
    }
    for (const ev of state.events) {
      if (ev.category === 'cycling') continue;
      if (ev.series && seriesByCat[ev.category]) seriesByCat[ev.category].add(ev.series);
    }

    // 1. 全体・基本設定
    const generalBody = `
      <div class="settings-row">
        <span>表示タイムゾーン</span>
        <select class="settings-select" id="tz-select">
          <option value="auto" ${state.timezoneMode === 'auto' ? 'selected' : ''}>自動（端末に合わせる）</option>
          <option value="Asia/Tokyo" ${state.timezoneMode === 'Asia/Tokyo' ? 'selected' : ''}>日本時間 (JST)</option>
          <option value="America/New_York" ${state.timezoneMode === 'America/New_York' ? 'selected' : ''}>アメリカ東部 (NY)</option>
          <option value="America/Los_Angeles" ${state.timezoneMode === 'America/Los_Angeles' ? 'selected' : ''}>アメリカ西部 (LA)</option>
          <option value="Europe/London" ${state.timezoneMode === 'Europe/London' ? 'selected' : ''}>イギリス (London)</option>
        </select>
      </div>
      <div class="settings-row">
        <span>重なり表示スタイル</span>
        <select class="settings-select" id="overlap-style-select">
          <option value="cascade" ${(state.overlapStyle || 'cascade') === 'cascade' ? 'selected' : ''}>Googleカレンダー風（重ね表示）</option>
          <option value="split" ${state.overlapStyle === 'split' ? 'selected' : ''}>均等分割（横並び）</option>
        </select>
      </div>
      <div class="settings-row" style="flex-direction:column;align-items:stretch;gap:6px;">
        <span style="font-size:12px;">★ お気に入り単独表示キーワード（カンマ区切り）</span>
        <input type="text" id="fav-keywords-input" class="settings-select" style="width:100%;padding:6px 8px;" value="${escapeHtml((state.favoriteKeywords || []).join(', '))}" placeholder="例: Chiefs, 49ers" />
      </div>
      <div class="settings-row">
        <span>iPhoneカレンダー初回取り込み</span>
        <button class="mini-btn primary" id="open-ics-import-btn">📅 取込画面へ</button>
      </div>
      <div class="settings-row">
        <span>二重に取り込んだ予定を整理</span>
        <button class="mini-btn" id="dedupe-personal-btn">🧹 重複を削除</button>
      </div>
      <div class="settings-row">
        <span>予定・設定のバックアップ</span>
        <div style="display:flex;gap:6px;">
          <button class="mini-btn" id="export-backup-btn">💾 書き出す</button>
          <button class="mini-btn" id="import-backup-btn">📂 復元</button>
          <input type="file" id="import-backup-file" accept=".json,application/json" class="hidden" />
        </div>
      </div>
    `;

    // 2. メイン表示・フィルター設定（全カテゴリー階層型：親OFFで子も一時OFF、親ONで元に戻る）
    const mgp = state.motogpMainClasses || { MotoGP: true, Moto2: false, Moto3: false };
    const menMode = state.cyclingMinClassMen || 'uwt';
    const womenMode = state.cyclingMinClassWomen || 'uwt';
    const visSer = state.mainVisibleSeries || {};
    const buildCyclingModeOpts = (cur) => `
      <option value="none" ${cur === 'none' ? 'selected' : ''}>表示なし</option>
      <option value="uwt" ${cur === 'uwt' ? 'selected' : ''}>UWTのみ</option>
      <option value="one_plus" ${cur === 'one_plus' ? 'selected' : ''}>1以上 (UWT/Pro/1/WC/CC/NC)</option>
      <option value="all" ${cur === 'all' ? 'selected' : ''}>すべて (Class 2含む)</option>
    `;

    let displayBody = '';
    for (const ck of catKeys) {
      const cat = getCategoryStyle(ck);
      const isParentOn = !state.mainVisibleCategories || state.mainVisibleCategories[ck] !== false;
      displayBody += `
        <div class="settings-row" style="background:#f9f9fb;">
          <span style="font-size:12px;font-weight:700;">${cat.icon} ${cat.name}</span>
          <label class="ios-switch">
            <input type="checkbox" data-main-vis="${ck}" ${isParentOn ? 'checked' : ''} />
            <span class="ios-slider"></span>
          </label>
        </div>
      `;

      const childStyle = isParentOn ? '' : 'opacity:0.42;pointer-events:none;';
      if (ck === 'cycling') {
        displayBody += `
          <div class="settings-row" style="padding-left:20px;${childStyle}">
            <span style="font-size:12px;">└ 男子</span>
            <select class="settings-select" id="cycling-men-class-select" ${isParentOn ? '' : 'disabled'}>${buildCyclingModeOpts(menMode)}</select>
          </div>
          <div class="settings-row" style="padding-left:20px;${childStyle}">
            <span style="font-size:12px;">└ 女子</span>
            <select class="settings-select" id="cycling-women-class-select" ${isParentOn ? '' : 'disabled'}>${buildCyclingModeOpts(womenMode)}</select>
          </div>
        `;
      } else {
        for (const sName of seriesByCat[ck]) {
          const isChildOn = isParentOn && visSer[sName] !== false;
          displayBody += `
            <div class="settings-row" style="padding-left:20px;${childStyle}">
              <span style="font-size:12px;color:#3a3a3c;">└ ${escapeHtml(sName)}</span>
              <label class="ios-switch">
                <input type="checkbox" data-main-series-vis="${escapeHtml(sName)}" ${isChildOn ? 'checked' : ''} ${isParentOn ? '' : 'disabled'} />
                <span class="ios-slider"></span>
              </label>
            </div>
          `;
          if (ck === 'football' && sName === 'NCAA') {
            const ncaaDisabled = !isParentOn || visSer['NCAA'] === false;
            displayBody += `
              <div class="settings-row" style="padding-left:34px;${ncaaDisabled ? 'opacity:0.42;pointer-events:none;' : ''}">
                <span style="font-size:11px;color:#636366;">├ 表示範囲</span>
                <select class="settings-select" id="ncaa-main-filter-select" ${ncaaDisabled ? 'disabled' : ''}>
                  <option value="top25_bowl" ${(state.ncaaMainFilter || 'top25_bowl') === 'top25_bowl' ? 'selected' : ''}>Top 25 ＋ ボウル</option>
                  <option value="top25" ${state.ncaaMainFilter === 'top25' ? 'selected' : ''}>Top 25のみ</option>
                  <option value="all" ${state.ncaaMainFilter === 'all' ? 'selected' : ''}>すべて表示</option>
                </select>
              </div>
            `;
          } else if (ck === 'motorsport' && sName === 'MotoGP') {
            const mgpDisabled = !isParentOn || visSer['MotoGP'] === false;
            displayBody += `
              <div class="settings-row" style="padding-left:34px;${mgpDisabled ? 'opacity:0.42;pointer-events:none;' : ''}">
                <span style="font-size:11px;color:#636366;">├ クラス</span>
                <div style="display:flex;gap:10px;flex-wrap:wrap;">
                  ${['MotoGP', 'Moto2', 'Moto3'].map((mc) => `
                    <label style="display:inline-flex;align-items:center;gap:3px;font-size:11px;cursor:pointer;">
                      <input type="checkbox" data-motogp-class="${mc}" ${!mgpDisabled && mgp[mc] !== false ? 'checked' : ''} ${mgpDisabled ? 'disabled' : ''} />
                      ${mc}
                    </label>
                  `).join('')}
                </div>
              </div>
            `;
          } else if (ck === 'motorsport' && ['F1', 'F2', 'F3', 'Super Formula', 'SUPER GT', 'Formula E', 'IndyCar', 'IMSA', 'WEC'].includes(sName)) {
            const msDisabled = !isParentOn || visSer[sName] === false;
            const msVal = (state.motorsportMainFilters && state.motorsportMainFilters[sName]) || 'all';
            displayBody += `
              <div class="settings-row" style="padding-left:34px;${msDisabled ? 'opacity:0.42;pointer-events:none;' : ''}">
                <span style="font-size:11px;color:#636366;">├ 表示セッション</span>
                <select class="settings-select" data-ms-filter="${escapeHtml(sName)}" ${msDisabled ? 'disabled' : ''}>
                  <option value="all" ${msVal === 'all' ? 'selected' : ''}>すべて (FP含む)</option>
                  <option value="quali_race" ${msVal === 'quali_race' ? 'selected' : ''}>予選・決勝のみ</option>
                  <option value="race_only" ${msVal === 'race_only' ? 'selected' : ''}>決勝のみ</option>
                  ${sName === 'IndyCar' ? `<option value="race_except_indy500" ${msVal === 'race_except_indy500' ? 'selected' : ''}>決勝のみ (Indy 500は全セッション)</option>` : ''}
                </select>
              </div>
            `;
          }
        }
        if (ck === 'other' && seriesByCat[ck].size === 0) {
          displayBody += `
            <div class="settings-row" style="padding-left:20px;${childStyle}">
              <span style="font-size:11px;color:#8e8e93;">└ 細かいカテゴリーを追加するとここに表示されます</span>
            </div>
          `;
        }
        if (ck === 'football') {
          displayBody += `
            <div class="settings-row" style="padding-left:20px;${childStyle}">
              <span style="font-size:12px;">└ 3試合以上を時間帯でまとめる</span>
              <label class="ios-switch">
                <input type="checkbox" id="group-football-toggle" ${isParentOn && state.groupDenseFootball !== false ? 'checked' : ''} ${isParentOn ? '' : 'disabled'} />
                <span class="ios-slider"></span>
              </label>
            </div>
          `;
        }
      }
    }

    // 3. 色（カラー設定）
    let colorBody = '';
    for (const ck of catKeys) {
      const cat = getCategoryStyle(ck);
      colorBody += `
        <div class="settings-row" style="background:#f9f9fb;">
          <span style="font-size:12px;font-weight:700;">${cat.icon} ${cat.name}（基本）</span>
          <input type="color" data-cat-color="${ck}" value="${cat.color}" style="width:34px;height:24px;border:none;background:none;cursor:pointer;padding:0;" />
        </div>
      `;
      for (const sName of seriesByCat[ck]) {
        const defInfo = (window.DEFAULT_SERIES_COLORS || {})[sName];
        const dispLabel = (defInfo && defInfo.label) || sName;
        const sColor = (state.seriesColors && state.seriesColors[sName]) || (defInfo && defInfo.color) || cat.color;
        colorBody += `
          <div class="settings-row" style="padding-left:20px;">
            <span style="font-size:12px;color:#3a3a3c;">└ ${escapeHtml(dispLabel)}</span>
            <input type="color" data-series-color="${escapeHtml(sName)}" value="${sColor}" style="width:32px;height:22px;border:none;background:none;cursor:pointer;padding:0;" />
          </div>
        `;
      }
    }

    // 4. 自動更新（カテゴリー別階層表示・ロードレース一括・未登録表記）
    const syncEntries = Object.entries(window.DEFAULT_SYNC_SETTINGS || {});
    let syncBody = '';
    for (const ck of ['football', 'motorsport', 'cycling', 'other']) {
      const cat = getCategoryStyle(ck);
      const items = syncEntries.filter(([, v]) => v.category === ck);
      if (ck === 'other') {
        for (const sName of seriesByCat['other']) {
          if (!items.some(([k]) => k === sName)) {
            items.push([sName, { label: sName, category: 'other', sourceUrl: '', sourceName: '' }]);
          }
        }
      }
      syncBody += `
        <div class="settings-row" style="background:#f9f9fb;">
          <span style="font-size:12px;font-weight:700;">${cat.icon} ${cat.name}</span>
        </div>
      `;
      if (!items.length) {
        syncBody += `
          <div class="settings-row" style="padding-left:20px;">
            <span style="font-size:11px;color:#8e8e93;">└ カテゴリーを追加するとここに表示されます</span>
          </div>
        `;
      }
      for (const [sk, defS] of items) {
        const s = (state.syncSettings && state.syncSettings[sk]) || defS;
        const hasSite = Boolean(defS.sourceUrl || s.sourceUrl);
        const dispName = defS.label || sk;
        if (!hasSite) {
          syncBody += `
            <div class="settings-row" style="padding-left:20px;">
              <span style="font-size:12px;color:#3a3a3c;">└ ${escapeHtml(dispName)}</span>
              <span style="font-size:11px;color:#8e8e93;background:#f2f2f7;padding:3px 8px;border-radius:6px;">登録なし</span>
            </div>
          `;
        } else {
          syncBody += `
            <div class="settings-row" style="padding-left:20px;flex-direction:column;align-items:stretch;gap:6px;">
              <div style="display:flex;align-items:center;justify-content:space-between;">
                <div>
                  <span style="font-size:12px;font-weight:600;">└ ${escapeHtml(dispName)}</span>
                  <span style="font-size:10px;color:#8e8e93;margin-left:6px;">(${escapeHtml(defS.sourceName || '登録済み')})</span>
                </div>
                <label class="ios-switch">
                  <input type="checkbox" data-sync-toggle="${escapeHtml(sk)}" ${s.enabled ? 'checked' : ''} />
                  <span class="ios-slider"></span>
                </label>
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding-left:14px;">
                <select class="settings-select" data-sync-freq="${escapeHtml(sk)}">
                  <option value="daily" ${s.frequency === 'daily' ? 'selected' : ''}>毎日チェック</option>
                  <option value="weekly" ${s.frequency === 'weekly' ? 'selected' : ''}>週1回チェック</option>
                  <option value="paused" ${s.frequency === 'paused' ? 'selected' : ''}>定期確認ストップ</option>
                </select>
                <button class="mini-btn" data-sync-now="${escapeHtml(sk)}">🔄 今すぐ更新</button>
              </div>
              <div style="font-size:10px;color:#8e8e93;padding-left:14px;">最終更新: ${escapeHtml(s.lastSynced || '未同期')}</div>
            </div>
          `;
        }
      }
    }

    // 5. 時間（カテゴリー別に分かりやすく分類）
    const buildRuleSelectRow = (rk) => {
      const r = state.durationRules[rk];
      if (!r) return '';
      const opts = Array.from(new Set([30, 45, 60, 90, 120, 150, 180, 195, 210, 240, 300, 360, 480, 600, 720, 1440, r.minutes])).sort((a, b) => a - b);
      return `
        <div class="settings-row" style="padding-left:20px;">
          <span style="font-size:12px;color:#3a3a3c;">└ ${escapeHtml(r.label)}</span>
          <select class="settings-select" data-rule-min="${rk}">
            ${opts
              .map((m) => `<option value="${m}" ${r.minutes === m ? 'selected' : ''}>${formatDuration(m)}</option>`)
              .join('')}
          </select>
        </div>
      `;
    };
    const ruleGroups = [
      { ck: 'football', keys: ['nfl_regular', 'jp_college'] },
      {
        ck: 'motorsport',
        keys: [
          'f1_fp', 'f1_quali', 'f1_race',
          'f2_f3_fp', 'f2_f3_quali', 'f2_f3_sprint', 'f2_f3_feature',
          'sf_fp', 'sf_quali', 'sf_race',
          'sgt_quali', 'sgt_race',
          'fe_fp', 'fe_quali', 'fe_race',
          'wec_fp12', 'wec_fp3', 'wec_quali', 'wec_lm_fp_long', 'wec_lm_fp_short', 'wec_race_6h', 'wec_race_8h', 'wec_race_10h', 'wec_race_24h',
          'indy_fp', 'indy_quali', 'indy_race', 'indy_500',
          'imsa_fp', 'imsa_quali', 'imsa_sprint', 'imsa_6h', 'imsa_10h', 'imsa_12h', 'imsa_24h',
          'nascar_race', 'gt_24h',
          'motogp_session', 'motogp_sprint', 'motogp_race'
        ]
      },
      { ck: 'cycling', keys: ['cycling_stage'] }
    ];
    let timeBody = '';
    for (const rg of ruleGroups) {
      const cat = getCategoryStyle(rg.ck);
      timeBody += `
        <div class="settings-row" style="background:#f9f9fb;">
          <span style="font-size:12px;font-weight:700;">${cat.icon} ${cat.name}</span>
        </div>
      `;
      for (const rk of rg.keys) {
        timeBody += buildRuleSelectRow(rk);
      }
    }

    // 6. 動作テスト用ツール
    const toolsBody = `
      <div class="settings-row">
        <span>公式時間変更をシミュレート</span>
        <button class="mini-btn" id="sim-official-change-btn">⚡ +30分変更テスト</button>
      </div>
      <div class="settings-row">
        <span>プロトタイプを初期状態に戻す</span>
        <button class="mini-btn" style="color:#ff3b30;" id="reset-demo-btn">初期化</button>
      </div>
    `;

    settingsBody.innerHTML = `
      ${wrapAcc('general', '🌍 全体・表示設定', generalBody)}
      ${wrapAcc('display', '👁️ メイン表示・フィルター', displayBody)}
      ${wrapAcc('colors', '🎨 色（カラー設定）', colorBody)}
      ${wrapAcc('sync', '🔄 自動更新', syncBody)}
      ${wrapAcc('time', '⏱️ 時間（標準時間ルール）', timeBody)}
      ${wrapAcc('tools', '🛠️ 動作テスト用ツール', toolsBody)}
    `;

    settingsBody.querySelectorAll('.settings-acc-header').forEach((btn) => {
      btn.addEventListener('click', () => {
        const acc = btn.closest('.settings-acc');
        const id = acc?.dataset.accId;
        if (!id) return;
        const nowOpen = acc.classList.toggle('open');
        if (nowOpen) openSettingsAccs.add(id);
        else openSettingsAccs.delete(id);
      });
    });

    settingsBody.querySelectorAll('[data-main-vis]').forEach((el) => {
      el.onchange = () => {
        const ck = el.dataset.mainVis;
        if (!state.mainVisibleCategories) state.mainVisibleCategories = {};
        state.mainVisibleCategories[ck] = el.checked;
        saveState();
        render();
        renderSettingsBody();
        showToast(
          el.checked
            ? `${window.APP_CATEGORIES[ck].name}をメインに表示します`
            : `${window.APP_CATEGORIES[ck].name}をメインから非表示にしました`
        );
      };
    });

    settingsBody.querySelectorAll('[data-main-series-vis]').forEach((el) => {
      el.onchange = () => {
        const sName = el.dataset.mainSeriesVis;
        if (!state.mainVisibleSeries) state.mainVisibleSeries = {};
        state.mainVisibleSeries[sName] = el.checked;
        saveState();
        render();
        renderSettingsBody();
        showToast(`${sName} のメイン表示を${el.checked ? 'オン' : 'オフ'}にしました`);
      };
    });

    const cycMenSel = document.getElementById('cycling-men-class-select');
    if (cycMenSel) {
      cycMenSel.onchange = (e) => {
        state.cyclingMinClassMen = e.target.value;
        saveState();
        render();
        showToast('サイクル男子のメイン表示設定を変更しました');
      };
    }

    const cycWomenSel = document.getElementById('cycling-women-class-select');
    if (cycWomenSel) {
      cycWomenSel.onchange = (e) => {
        state.cyclingMinClassWomen = e.target.value;
        saveState();
        render();
        showToast('サイクル女子のメイン表示設定を変更しました');
      };
    }

    document.getElementById('tz-select').onchange = (e) => {
      state.timezoneMode = e.target.value;
      saveState();
      render();
      showToast(`タイムゾーンを ${getTzShortLabel(getActiveTimeZone())} に切り替えました`);
    };

    document.getElementById('open-ics-import-btn').onclick = () => {
      closeSettingsDrawer();
      openIcsImportModal();
    };

    document.getElementById('dedupe-personal-btn').onclick = () => {
      const seenPersonalKeys = new Set();
      const keptReversed = [];
      let removedCount = 0;
      for (let i = state.events.length - 1; i >= 0; i--) {
        const ev = state.events[i];
        if (ev.category !== 'personal') {
          keptReversed.push(ev);
          continue;
        }
        const key = `${(ev.title || '').trim()}__${ev.autoStartUtc || ''}__${ev.allDayDate || ''}__${ev.isAllDay ? '1' : '0'}`;
        if (seenPersonalKeys.has(key)) {
          removedCount++;
          continue;
        }
        seenPersonalKeys.add(key);
        keptReversed.push(ev);
      }
      if (removedCount === 0) {
        showToast('重複している予定はありませんでした');
        return;
      }
      state.events = keptReversed.reverse();
      saveState();
      render();
      showToast(`${removedCount}件の重複した予定を削除しました`);
    };

    document.getElementById('export-backup-btn').onclick = () => {
      const officialIds = new Set((window.INITIAL_EVENTS || []).map((e) => e.id));
      const customEvents = state.events.filter((e) => e.category === 'personal' || !officialIds.has(e.id));
      const officialPatches = state.events
        .filter(
          (e) =>
            officialIds.has(e.id) &&
            (e.customStartUtc || e.customDurationMinutes != null || e.offsetMinutes || (e.excludedDates && e.excludedDates.length))
        )
        .map((e) => ({
          id: e.id,
          customStartUtc: e.customStartUtc,
          customDurationMinutes: e.customDurationMinutes,
          offsetMinutes: e.offsetMinutes,
          excludedDates: e.excludedDates
        }));
      const settingKeys = [
        'timezoneMode', 'overlapStyle', 'groupDenseFootball', 'ncaaMainFilter',
        'cyclingMinClassMen', 'cyclingMinClassWomen', 'motogpMainClasses',
        'motorsportMainFilters', 'mainVisibleCategories', 'mainVisibleSeries',
        'favoriteKeywords', 'customGroups', 'categoryColors', 'seriesColors',
        'durationRules', 'deletedOfficialIds'
      ];
      const settingsObj = {};
      for (const k of settingKeys) settingsObj[k] = state[k];
      const payload = {
        version: 1,
        exportedAt: new Date().toISOString(),
        settings: settingsObj,
        customEvents,
        officialPatches
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mycal-backup-${getTodayDateStr()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(`バックアップを書き出しました (${customEvents.length}件)`);
    };

    document.getElementById('import-backup-btn').onclick = () => {
      document.getElementById('import-backup-file').click();
    };

    document.getElementById('import-backup-file').onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        if (!data || !Array.isArray(data.customEvents)) {
          showToast('バックアップファイルの形式が正しくありません');
          return;
        }
        if (data.settings && typeof data.settings === 'object') {
          Object.assign(state, data.settings);
        }
        const officialIds = new Set((window.INITIAL_EVENTS || []).map((ev) => ev.id));
        const deletedSet = new Set(state.deletedOfficialIds || []);
        const patchMap = new Map((data.officialPatches || []).map((p) => [p.id, p]));
        const restored = [];
        for (const initEv of window.INITIAL_EVENTS || []) {
          if (deletedSet.has(initEv.id)) continue;
          const ev = JSON.parse(JSON.stringify(initEv));
          const p = patchMap.get(ev.id);
          if (p) {
            if (p.customStartUtc) ev.customStartUtc = p.customStartUtc;
            if (p.customDurationMinutes != null) ev.customDurationMinutes = p.customDurationMinutes;
            if (p.offsetMinutes) ev.offsetMinutes = p.offsetMinutes;
            if (p.excludedDates) ev.excludedDates = p.excludedDates;
          }
          restored.push(ev);
        }
        const addedIds = new Set();
        for (const ce of data.customEvents) {
          if (!ce || !ce.id || officialIds.has(ce.id) || addedIds.has(ce.id)) continue;
          addedIds.add(ce.id);
          restored.push(ce);
        }
        state.events = restored;
        saveState();
        renderSettingsBody();
        render();
        showToast(`バックアップから復元しました (${data.customEvents.length}件)`);
      } catch (err) {
        showToast('バックアップの読み込みに失敗しました');
      }
      e.target.value = '';
    };

    document.getElementById('overlap-style-select').onchange = (e) => {
      state.overlapStyle = e.target.value;
      saveState();
      render();
      showToast(e.target.value === 'cascade' ? 'Googleカレンダー風の重ね表示にしました' : '均等分割表示にしました');
    };

    const grpFbToggle = document.getElementById('group-football-toggle');
    if (grpFbToggle) {
      grpFbToggle.onchange = (e) => {
        state.groupDenseFootball = e.target.checked;
        saveState();
        render();
        showToast(e.target.checked ? '3試合以上の時間帯まとめをオンにしました' : 'すべて個別に表示します');
      };
    }

    const ncaaFilterSel = document.getElementById('ncaa-main-filter-select');
    if (ncaaFilterSel) {
      ncaaFilterSel.onchange = (e) => {
        state.ncaaMainFilter = e.target.value;
        saveState();
        render();
        showToast('NCAAのメイン表示設定を変更しました');
      };
    }

    settingsBody.querySelectorAll('[data-motogp-class]').forEach((cb) => {
      cb.onchange = () => {
        if (!state.motogpMainClasses) state.motogpMainClasses = { MotoGP: true, Moto2: false, Moto3: false };
        state.motogpMainClasses[cb.dataset.motogpClass] = cb.checked;
        saveState();
        render();
        showToast(`${cb.dataset.motogpClass} のメイン表示を${cb.checked ? 'オン' : 'オフ'}にしました`);
      };
    });

    settingsBody.querySelectorAll('[data-ms-filter]').forEach((sel) => {
      sel.onchange = () => {
        const sName = sel.dataset.msFilter;
        if (!state.motorsportMainFilters) state.motorsportMainFilters = {};
        state.motorsportMainFilters[sName] = sel.value;
        saveState();
        render();
        showToast(`${sName} のメイン表示設定を変更しました`);
      };
    });

    document.getElementById('fav-keywords-input').onchange = (e) => {
      state.favoriteKeywords = e.target.value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      saveState();
      render();
      showToast('お気に入り単独表示キーワードを更新しました');
    };

    settingsBody.querySelectorAll('[data-sync-toggle]').forEach((el) => {
      el.onchange = () => {
        const k = el.dataset.syncToggle;
        if (!state.syncSettings[k]) state.syncSettings[k] = { ...window.DEFAULT_SYNC_SETTINGS[k] };
        state.syncSettings[k].enabled = el.checked;
        if (!el.checked) state.syncSettings[k].frequency = 'paused';
        else if (state.syncSettings[k].frequency === 'paused') state.syncSettings[k].frequency = 'daily';
        saveState();
        renderSettingsBody();
        const nm = (window.DEFAULT_SYNC_SETTINGS[k] && window.DEFAULT_SYNC_SETTINGS[k].label) || k;
        showToast(el.checked ? `${nm}の定期確認を再開しました` : `${nm}の定期確認をストップしました`);
      };
    });

    settingsBody.querySelectorAll('[data-sync-freq]').forEach((el) => {
      el.onchange = () => {
        const k = el.dataset.syncFreq;
        if (!state.syncSettings[k]) state.syncSettings[k] = { ...window.DEFAULT_SYNC_SETTINGS[k] };
        state.syncSettings[k].frequency = el.value;
        state.syncSettings[k].enabled = el.value !== 'paused';
        saveState();
        renderSettingsBody();
      };
    });

    settingsBody.querySelectorAll('[data-sync-now]').forEach((btn) => {
      btn.onclick = () => {
        const k = btn.dataset.syncNow;
        if (!state.syncSettings[k]) state.syncSettings[k] = { ...window.DEFAULT_SYNC_SETTINGS[k] };
        const now = new Date();
        state.syncSettings[k].lastSynced = `${now.getMonth() + 1}/${now.getDate()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} (手動)`;
        saveState();
        renderSettingsBody();
        const nm = (window.DEFAULT_SYNC_SETTINGS[k] && window.DEFAULT_SYNC_SETTINGS[k].label) || k;
        showToast(`${nm}の最新データを取得しました`);
      };
    });

    settingsBody.querySelectorAll('[data-rule-min]').forEach((el) => {
      el.onchange = () => {
        const rk = el.dataset.ruleMin;
        state.durationRules[rk].minutes = parseInt(el.value, 10);
        saveState();
        render();
        showToast('標準時間を更新しました');
      };
    });

    let colorUpdateTimer = null;
    const commitColorChange = () => {
      clearTimeout(colorUpdateTimer);
      colorUpdateTimer = setTimeout(() => {
        saveState();
        render();
      }, 120);
    };

    settingsBody.querySelectorAll('[data-cat-color]').forEach((el) => {
      el.oninput = () => {
        const ck = el.dataset.catColor;
        if (!state.categoryColors) state.categoryColors = {};
        state.categoryColors[ck] = el.value;
      };
      el.onchange = () => {
        const ck = el.dataset.catColor;
        if (!state.categoryColors) state.categoryColors = {};
        state.categoryColors[ck] = el.value;
        commitColorChange();
      };
    });

    settingsBody.querySelectorAll('[data-series-color]').forEach((el) => {
      el.oninput = () => {
        const sName = el.dataset.seriesColor;
        if (!state.seriesColors) state.seriesColors = {};
        state.seriesColors[sName] = el.value;
      };
      el.onchange = () => {
        const sName = el.dataset.seriesColor;
        if (!state.seriesColors) state.seriesColors = {};
        state.seriesColors[sName] = el.value;
        commitColorChange();
      };
    });

    document.getElementById('sim-official-change-btn').onclick = () => {
      const target =
        state.events.find((e) => e.category !== 'personal' && !e.pendingOfficialStartUtc && !e.autoUpdatedFromUtc) ||
        state.events.find((e) => e.category !== 'personal');
      if (!target) return;
      const base = new Date(target.autoStartUtc);
      const shifted = new Date(base.getTime() + 30 * 60000).toISOString();
      if (target.customStartUtc) {
        target.pendingOfficialStartUtc = shifted;
        showToast(`「${target.title}」の公式変更を通知欄に追加しました`);
      } else {
        target.autoUpdatedFromUtc = target.autoStartUtc;
        target.autoStartUtc = shifted;
        showToast(`「${target.title}」が+30分変更されました（通知欄に追加）`);
      }
      saveState();
      render();
    };

    document.getElementById('reset-demo-btn').onclick = () => {
      localStorage.removeItem(STORAGE_KEY);
      state = defaultState();
      saveState();
      renderSettingsBody();
      render();
      showToast('初期データにリセットしました');
    };
  }

  // ---------- iPhoneカレンダー(.ics)初回取り込みモーダル ----------
  function openIcsImportModal() {
    let items = [...window.SAMPLE_ICS_ITEMS];
    let selectedCats = new Set(['プライベート']);
    let customSeriesOverride = '';

    const renderIcsContent = () => {
      const cats = [...new Set(items.map((i) => i.icsCategory))];
      const filtered = items.filter((i) => selectedCats.has(i.icsCategory));

      icsModal.innerHTML = `
        <div class="modal-header">
          <h3 class="modal-title">📅 iPhoneカレンダー取り込み</h3>
          <button class="text-btn" id="close-ics-modal">閉じる</button>
        </div>
        <p style="font-size:12px;color:#48484a;margin-top:0;">
          iCloudカレンダー等から書き出した <code>.ics</code> ファイルから、予定名・開始/終了時間・場所（名前）・繰り返しを取り込みます。
        </p>
        <div class="form-field">
          <label>実際の .ics ファイルを選択（または下のサンプルでテスト）</label>
          <input type="file" id="ics-file-input" accept=".ics,text/calendar" />
        </div>
        <div class="form-field">
          <label>取り込む分類名（空欄ならファイル内のカレンダー名を使用）</label>
          <input type="text" id="ics-series-override" value="${escapeHtml(customSeriesOverride)}" placeholder="例: 仕事 / プライベート / 学校" />
        </div>
        <div style="margin:10px 0;">
          <div style="font-size:12px;font-weight:700;margin-bottom:6px;">取り込むカテゴリーを選択：</div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            ${cats
              .map(
                (c) => `
              <label style="display:inline-flex;align-items:center;gap:4px;font-size:13px;background:#f2f2f7;padding:5px 10px;border-radius:10px;">
                <input type="checkbox" data-ics-cat="${escapeHtml(c)}" ${selectedCats.has(c) ? 'checked' : ''} />
                ${escapeHtml(c)}
              </label>
            `
              )
              .join('')}
          </div>
        </div>
        <div style="max-height:200px;overflow-y:auto;border:1px solid #e5e5ea;border-radius:10px;margin:10px 0;">
          ${
            filtered.length
              ? filtered
                  .map((it) => {
                    const p = getZonedParts(it.startUtc);
                    const endP = getZonedParts(new Date(new Date(it.startUtc).getTime() + (it.durationMinutes || 60) * 60000).toISOString());
                    const timeDisp = it.isAllDay ? `${p.dateStr} 終日` : `${p.dateStr} ${p.timeStr}〜${endP.timeStr}`;
                    const repDisp = it.repeat && it.repeat !== 'none' ? ` · 🔁${getRepeatLabel(it.repeat, it.repeatUntil)}` : '';
                    const locDisp = it.location ? ` · 📍${it.location}` : '';
                    return `
                    <div style="padding:8px 10px;border-bottom:0.5px solid #e5e5ea;font-size:12px;display:flex;flex-direction:column;gap:2px;">
                      <div style="display:flex;justify-content:space-between;gap:8px;">
                        <span><b>${escapeHtml(it.title)}</b> <span style="color:#8e8e93;">(${escapeHtml(customSeriesOverride.trim() || it.icsCategory)})</span></span>
                        <span style="color:#8e8e93;white-space:nowrap;">${escapeHtml(timeDisp)}</span>
                      </div>
                      ${locDisp || repDisp ? `<div style="font-size:11px;color:#636366;">${escapeHtml((locDisp + repDisp).replace(/^ · /, ''))}</div>` : ''}
                    </div>
                  `;
                  })
                  .join('')
              : '<div style="padding:16px;text-align:center;color:#8e8e93;font-size:12px;">カテゴリーを選択してください</div>'
          }
        </div>
        <button class="mini-btn primary" style="width:100%;padding:12px;font-size:14px;" id="confirm-ics-import" ${!filtered.length ? 'disabled' : ''}>
          選択した ${filtered.length} 件を「自分」に取り込む
        </button>
      `;

      document.getElementById('close-ics-modal').onclick = () => closeModalBackdrop(icsModalBackdrop);
      document.getElementById('ics-series-override').oninput = (e) => {
        customSeriesOverride = e.target.value;
      };
      icsModal.querySelectorAll('[data-ics-cat]').forEach((cb) => {
        cb.onchange = () => {
          if (cb.checked) selectedCats.add(cb.dataset.icsCat);
          else selectedCats.delete(cb.dataset.icsCat);
          renderIcsContent();
        };
      });

      document.getElementById('ics-file-input').onchange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const text = await file.text();
        const parsed = parseSimpleIcs(text);
        if (parsed.length) {
          items = parsed;
          selectedCats = new Set(parsed.map((p) => p.icsCategory));
          renderIcsContent();
          showToast(`${parsed.length}件の予定を読み込みました`);
        } else {
          showToast('予定が見つかりませんでした');
        }
      };

      document.getElementById('confirm-ics-import').onclick = () => {
        const overrideName = (document.getElementById('ics-series-override')?.value || '').trim();
        for (const it of filtered) {
          const seriesName = overrideName || it.icsCategory;
          const existing = state.events.find(
            (e) =>
              e.id === it.id ||
              (e.category === 'personal' && e.title === it.title && e.autoStartUtc === it.startUtc)
          );
          if (existing) {
            existing.series = seriesName;
            existing.durationRule = 'custom';
            existing.durationMinutes = it.durationMinutes || 60;
            existing.isAllDay = Boolean(it.isAllDay);
            existing.location = it.location || existing.location || '';
            existing.repeat = it.repeat || 'none';
            existing.repeatUntil = it.repeatUntil || '';
            continue;
          }
          state.events.push({
            id: it.id,
            category: 'personal',
            series: seriesName,
            eventGroup: '自分の予定',
            title: it.title,
            autoStartUtc: it.startUtc,
            durationRule: 'custom',
            durationMinutes: it.durationMinutes || 60,
            isAllDay: Boolean(it.isAllDay),
            location: it.location || '',
            repeat: it.repeat || 'none',
            repeatUntil: it.repeatUntil || '',
            source: 'iCloud取込'
          });
        }
        saveState();
        closeModalBackdrop(icsModalBackdrop);
        showToast(`${filtered.length}件を取り込みました`);
        render();
      };
    };

    openModalBackdrop(icsModalBackdrop);
    renderIcsContent();
  }

  function decodeIcsText(str) {
    return String(str || '')
      .replace(/\\n|\\N/g, '\n')
      .replace(/\\,/g, ',')
      .replace(/\\;/g, ';')
      .replace(/\\\\/g, '\\')
      .trim();
  }

  function extractIcsLocationName(rawLoc) {
    const decoded = decodeIcsText(rawLoc);
    if (!decoded) return '';
    // 1行目（施設名・スポット名）を優先し、郵便番号やカンマ以降の住所を落とす
    let line = decoded.split(/\r?\n/)[0].trim();
    line = line.replace(/\s*〒\d{3}-?\d{4}.*$/, '').trim();
    if (line.includes(',')) {
      const head = line.split(',')[0].trim();
      if (head.length >= 2) line = head;
    }
    return line;
  }

  function resolveSafeIcsTimeZone(tzid) {
    if (!tzid) return getActiveTimeZone();
    const clean = tzid.replace(/^"|"$/g, '').trim();
    try {
      new Intl.DateTimeFormat('en-CA', { timeZone: clean });
      return clean;
    } catch {
      if (/tokyo|japan/i.test(clean)) return 'Asia/Tokyo';
      return getActiveTimeZone();
    }
  }

  function parseIcsDateProp(propLine) {
    if (!propLine) return null;
    const colonIdx = propLine.indexOf(':');
    if (colonIdx === -1) return null;
    const meta = propLine.slice(0, colonIdx);
    const val = propLine.slice(colonIdx + 1).trim();
    const tzMatch = meta.match(/TZID=([^;]+)/i);
    const tz = resolveSafeIcsTimeZone(tzMatch ? tzMatch[1] : '');

    // 終日: YYYYMMDD
    if (/^\d{8}$/.test(val)) {
      const ds = `${val.slice(0, 4)}-${val.slice(4, 6)}-${val.slice(6, 8)}`;
      return { utcIso: zonedLocalToUtcIso(ds, '00:00', tz), isAllDay: true, dateStr: ds };
    }
    // UTC: YYYYMMDDTHHMMSSZ
    if (/^\d{8}T\d{6}Z$/.test(val)) {
      const iso = `${val.slice(0, 4)}-${val.slice(4, 6)}-${val.slice(6, 8)}T${val.slice(9, 11)}:${val.slice(11, 13)}:${val.slice(13, 15)}Z`;
      return { utcIso: iso, isAllDay: false, dateStr: iso.slice(0, 10) };
    }
    // ローカル / TZID: YYYYMMDDTHHMMSS
    if (/^\d{8}T\d{6}$/.test(val)) {
      const ds = `${val.slice(0, 4)}-${val.slice(4, 6)}-${val.slice(6, 8)}`;
      const ts = `${val.slice(9, 11)}:${val.slice(11, 13)}`;
      return { utcIso: zonedLocalToUtcIso(ds, ts, tz), isAllDay: false, dateStr: ds };
    }
    return null;
  }

  function parseIcsRrule(rruleLine, startDateStr) {
    if (!rruleLine) return { repeat: 'none', repeatUntil: '' };
    const raw = rruleLine.replace(/^RRULE:/i, '').trim();
    const parts = {};
    for (const seg of raw.split(';')) {
      const [k, v] = seg.split('=');
      if (k && v) parts[k.toUpperCase()] = v.toUpperCase();
    }
    let repeat = 'none';
    if (parts.FREQ === 'DAILY') repeat = 'daily';
    else if (parts.FREQ === 'WEEKLY') {
      const byday = (parts.BYDAY || '').split(',').sort().join(',');
      repeat = byday === 'FR,MO,TH,TU,WE' ? 'weekdays' : 'weekly';
    } else if (parts.FREQ === 'MONTHLY') repeat = 'monthly';

    let repeatUntil = '';
    if (parts.UNTIL && /^\d{8}/.test(parts.UNTIL)) {
      const u = parts.UNTIL;
      repeatUntil = `${u.slice(0, 4)}-${u.slice(4, 6)}-${u.slice(6, 8)}`;
    } else if (parts.COUNT && startDateStr && repeat !== 'none') {
      const cnt = Math.max(1, parseInt(parts.COUNT, 10) || 1);
      if (repeat === 'daily') repeatUntil = addDays(startDateStr, cnt - 1);
      else if (repeat === 'weekly') repeatUntil = addDays(startDateStr, (cnt - 1) * 7);
      else if (repeat === 'weekdays') repeatUntil = addDays(startDateStr, Math.ceil((cnt - 1) * 1.45));
      else if (repeat === 'monthly') {
        const dt = new Date(startDateStr + 'T00:00:00Z');
        dt.setUTCMonth(dt.getUTCMonth() + (cnt - 1));
        repeatUntil = dt.toISOString().slice(0, 10);
      }
    }
    return { repeat, repeatUntil };
  }

  function parseSimpleIcs(text) {
    // RFC 5545 折り返し行を結合
    const unfolded = String(text || '').replace(/\r?\n[ \t]/g, '');
    const headerPart = unfolded.split('BEGIN:VEVENT')[0] || '';
    const calNameMatch = headerPart.match(/^X-WR-CALNAME:(.*)$/m);
    const defaultCalName = calNameMatch ? decodeIcsText(calNameMatch[1]) : 'iPhone取込';

    const blocks = unfolded.split('BEGIN:VEVENT').slice(1);
    const results = [];
    blocks.forEach((b, idx) => {
      const lines = b.split(/\r?\n/);
      const findLine = (prefix) => lines.find((l) => l.toUpperCase().startsWith(prefix));
      const summaryLine = findLine('SUMMARY:');
      const dtstartLine = lines.find((l) => /^DTSTART([:;])/i.test(l));
      const dtendLine = lines.find((l) => /^DTEND([:;])/i.test(l));
      const durLine = findLine('DURATION:');
      const locLine = findLine('LOCATION:');
      const catLine = findLine('CATEGORIES:');
      const rruleLine = findLine('RRULE:');

      const startParsed = parseIcsDateProp(dtstartLine);
      if (!startParsed) return;

      const endParsed = parseIcsDateProp(dtendLine);
      let durationMinutes = startParsed.isAllDay ? 1440 : 60;
      if (endParsed) {
        const diffMin = Math.round((new Date(endParsed.utcIso).getTime() - new Date(startParsed.utcIso).getTime()) / 60000);
        if (diffMin > 0) durationMinutes = diffMin;
      } else if (durLine) {
        const dm = durLine.match(/P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/i);
        if (dm) {
          const days = parseInt(dm[1] || '0', 10);
          const hrs = parseInt(dm[2] || '0', 10);
          const mins = parseInt(dm[3] || '0', 10);
          const total = days * 1440 + hrs * 60 + mins;
          if (total > 0) durationMinutes = total;
        }
      }

      const title = summaryLine ? decodeIcsText(summaryLine.slice('SUMMARY:'.length)) : '予定';
      const location = locLine ? extractIcsLocationName(locLine.slice('LOCATION:'.length)) : '';
      const cat = catLine ? decodeIcsText(catLine.slice('CATEGORIES:'.length)).split(',')[0].trim() : defaultCalName;
      const rep = parseIcsRrule(rruleLine, startParsed.dateStr);

      results.push({
        id: `ics-file-${Date.now()}-${idx}`,
        icsCategory: cat || defaultCalName,
        title: title || '予定',
        startUtc: startParsed.utcIso,
        durationMinutes,
        isAllDay: startParsed.isAllDay,
        location,
        repeat: rep.repeat,
        repeatUntil: rep.repeatUntil
      });
    });
    return results;
  }

  // ---------- ヘルパー ----------
  function formatDuration(min) {
    const h = Math.floor(min / 60);
    const m = min % 60;
    return m === 0 ? `${h}時間` : `${h}時間${m}分`;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ---------- ナビゲーションイベント ----------
  backBtn.addEventListener('click', () => {
    if (state.activeTab === 'all') {
      if (state.mainView === 'day') state.mainView = 'multiday';
      else if (state.mainView === 'multiday') state.mainView = 'month';
    } else if (state.activeTab === 'sports') {
      state.selectedSportCategory = null;
    }
    saveState();
    render();
  });

  toggleListBtn.addEventListener('click', () => {
    state.isListMode = !state.isListMode;
    saveState();
    render();
  });

  function openNotificationsModal() {
    const selectedIds = new Set();

    const renderNotifModal = () => {
      const list = getNotificationEvents();
      // 存在しなくなったIDを除外
      const validIds = new Set(list.map((r) => r.id));
      for (const id of [...selectedIds]) {
        if (!validIds.has(id)) selectedIds.delete(id);
      }

      const allSelected = list.length > 0 && selectedIds.size === list.length;
      const rowsHtml = list.length
        ? list
            .map((raw) => {
              const ev = getEffectiveEvent(raw);
              const cat = getCategoryStyle(ev.category, ev.series);
              const isChecked = selectedIds.has(raw.id);
              let statusDesc = '';
              let badgeHtml = '';
              if (raw.pendingOfficialStartUtc) {
                const newP = getZonedParts(raw.pendingOfficialStartUtc);
                badgeHtml = '<span class="badge-warn">⚠️ 要選択</span>';
                statusDesc = `手動 ${ev.startParts.timeStr} / 新公式 ${newP.dateStr} ${newP.timeStr}`;
              } else if (raw.autoUpdatedFromUtc) {
                const oldP = getZonedParts(raw.autoUpdatedFromUtc);
                badgeHtml = '<span class="badge-edited" style="color:#007aff;font-weight:700;">🔄 時間変更</span>';
                statusDesc = `${oldP.timeStr} → ${ev.startParts.timeStr} (${ev.startParts.dateStr})`;
              } else if (raw.isNewOfficial) {
                badgeHtml = '<span class="badge-edited" style="color:#34c759;font-weight:700;">🆕 新規追加</span>';
                statusDesc = `${ev.startParts.dateStr} ${ev.isAllDay ? '終日' : ev.startParts.timeStr}`;
              }
              return `
                <div class="list-event-row" data-notif-id="${raw.id}" style="gap:8px;${isChecked ? 'background:#f0f7ff;' : ''}">
                  <label class="notif-check-wrap" style="display:flex;align-items:center;padding:6px 4px 6px 0;cursor:pointer;" onclick="event.stopPropagation()">
                    <input type="checkbox" data-notif-check="${raw.id}" ${isChecked ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--ios-red);cursor:pointer;" />
                  </label>
                  <div class="list-color-bar" style="background:${cat.color}"></div>
                  <div class="list-event-info">
                    <div class="list-event-title">${escapeHtml(ev.title)} ${badgeHtml}</div>
                    <div class="list-event-sub">${cat.icon} ${escapeHtml(statusDesc)}</div>
                  </div>
                  <div style="font-size:12px;color:#007aff;font-weight:600;flex-shrink:0;">確認 ›</div>
                </div>
              `;
            })
            .join('')
        : '<div style="padding:36px 16px;text-align:center;color:#8e8e93;font-size:13px;">変更されたイベントはありません<br/><small>（⚙️設定の「+30分変更テスト」で動作確認できます）</small></div>';

      const selCount = selectedIds.size;
      const bulkBarHtml = list.length
        ? `
          <div style="display:flex;align-items:center;justify-content:space-between;padding:6px 2px 10px;gap:8px;">
            <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:#3a3a3c;cursor:pointer;">
              <input type="checkbox" id="notif-select-all" ${allSelected ? 'checked' : ''} style="width:16px;height:16px;accent-color:var(--ios-red);" />
              すべて選択 (${selCount}/${list.length})
            </label>
          </div>
        `
        : '';

      const bulkActionsHtml = list.length
        ? `
          <div style="display:flex;gap:8px;margin-top:12px;">
            <button class="mini-btn primary" id="bulk-approve-notif-btn" style="flex:1;padding:11px;font-size:13px;${selCount ? '' : 'opacity:0.45;'}" ${selCount ? '' : 'disabled'}>
              ✓ 許可 (${selCount})
            </button>
            <button class="mini-btn" id="bulk-reject-notif-btn" style="flex:1;padding:11px;font-size:13px;color:#ff3b30;${selCount ? '' : 'opacity:0.45;'}" ${selCount ? '' : 'disabled'}>
              ✕ 却下 (${selCount})
            </button>
          </div>
          <div style="font-size:11px;color:#8e8e93;margin-top:6px;text-align:center;">
            許可：新しい公式時刻を適用 ／ 却下：変更前の時刻・手動設定を維持
          </div>
        `
        : '';

      eventModal.innerHTML = `
        <div class="modal-header">
          <button class="text-btn" id="close-notif-modal">閉じる</button>
          <h3 class="modal-title">🔔 更新通知 (${list.length})</h3>
          ${list.length ? '<button class="text-btn" id="clear-all-notif-btn" style="font-size:13px;">すべて確認</button>' : '<span style="width:40px;"></span>'}
        </div>
        ${bulkBarHtml}
        <div style="border:0.5px solid #e5e5ea;border-radius:12px;overflow:hidden;max-height:52vh;overflow-y:auto;">
          ${rowsHtml}
        </div>
        ${bulkActionsHtml}
      `;

      document.getElementById('close-notif-modal').onclick = () => closeModalBackdrop(eventModalBackdrop);

      document.getElementById('notif-select-all')?.addEventListener('change', (e) => {
        if (e.target.checked) list.forEach((r) => selectedIds.add(r.id));
        else selectedIds.clear();
        renderNotifModal();
      });

      eventModal.querySelectorAll('[data-notif-check]').forEach((cb) => {
        cb.addEventListener('change', () => {
          const id = cb.dataset.notifCheck;
          if (cb.checked) selectedIds.add(id);
          else selectedIds.delete(id);
          renderNotifModal();
        });
      });

      document.getElementById('bulk-approve-notif-btn')?.addEventListener('click', () => {
        if (!selectedIds.size) return;
        let count = 0;
        for (const raw of state.events) {
          if (!selectedIds.has(raw.id)) continue;
          if (raw.pendingOfficialStartUtc) {
            raw.autoStartUtc = raw.pendingOfficialStartUtc;
            delete raw.pendingOfficialStartUtc;
            delete raw.customStartUtc;
            delete raw.editedFromAutoUtc;
          }
          delete raw.autoUpdatedFromUtc;
          delete raw.isNewOfficial;
          count++;
        }
        selectedIds.clear();
        saveState();
        render();
        showToast(`${count}件の更新・追加を許可しました`);
        if (getNotificationEvents().length === 0) closeModalBackdrop(eventModalBackdrop);
        else renderNotifModal();
      });

      document.getElementById('bulk-reject-notif-btn')?.addEventListener('click', () => {
        if (!selectedIds.size) return;
        let count = 0;
        const removeIds = new Set();
        for (const raw of state.events) {
          if (!selectedIds.has(raw.id)) continue;
          if (raw.pendingOfficialStartUtc) {
            raw.autoStartUtc = raw.pendingOfficialStartUtc;
            raw.editedFromAutoUtc = raw.pendingOfficialStartUtc;
            delete raw.pendingOfficialStartUtc;
          } else if (raw.autoUpdatedFromUtc) {
            raw.customStartUtc = raw.autoUpdatedFromUtc;
            raw.editedFromAutoUtc = raw.autoStartUtc;
            delete raw.autoUpdatedFromUtc;
          } else if (raw.isNewOfficial) {
            if (!state.deletedOfficialIds) state.deletedOfficialIds = [];
            if (!state.deletedOfficialIds.includes(raw.id)) state.deletedOfficialIds.push(raw.id);
            removeIds.add(raw.id);
          }
          count++;
        }
        if (removeIds.size > 0) {
          state.events = state.events.filter((e) => !removeIds.has(e.id));
        }
        selectedIds.clear();
        saveState();
        render();
        showToast(`${count}件の変更・追加を却下しました`);
        if (getNotificationEvents().length === 0) closeModalBackdrop(eventModalBackdrop);
        else renderNotifModal();
      });

      document.getElementById('clear-all-notif-btn')?.addEventListener('click', () => {
        for (const raw of state.events) {
          delete raw.autoUpdatedFromUtc;
          delete raw.isNewOfficial;
          if (raw.pendingOfficialStartUtc) {
            raw.autoStartUtc = raw.pendingOfficialStartUtc;
            raw.editedFromAutoUtc = raw.pendingOfficialStartUtc;
            delete raw.pendingOfficialStartUtc;
          }
        }
        saveState();
        closeModalBackdrop(eventModalBackdrop);
        showToast('すべての通知を確認済みにしました');
        render();
      });

      eventModal.querySelectorAll('[data-notif-id]').forEach((row) => {
        row.addEventListener('click', () => openEventModal(row.dataset.notifId));
      });
    };

    openModalBackdrop(eventModalBackdrop);
    renderNotifModal();
  }

  addEventBtn.addEventListener('click', () => openNewPersonalModal(null));
  document.getElementById('open-notif-btn').addEventListener('click', openNotificationsModal);
  document.getElementById('open-settings-btn').addEventListener('click', openSettingsDrawer);
  document.getElementById('close-settings-btn').addEventListener('click', closeSettingsDrawer);
  drawerBackdrop.addEventListener('click', closeSettingsDrawer);

  eventModalBackdrop.addEventListener('click', (e) => {
    if (e.target === eventModalBackdrop) closeModalBackdrop(eventModalBackdrop);
  });
  icsModalBackdrop.addEventListener('click', (e) => {
    if (e.target === icsModalBackdrop) closeModalBackdrop(icsModalBackdrop);
  });

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.activeTab === btn.dataset.tab) return;
      state.activeTab = btn.dataset.tab;
      saveState();
      render();
      mainEl.classList.remove('anim-tab-switch');
      void mainEl.offsetWidth;
      mainEl.classList.add('anim-tab-switch');
    });
  });

  // 起動時は毎回「今日の日付」を表示する
  const initTodayParts = getZonedParts(new Date().toISOString());
  state.selectedDateStr = initTodayParts.dateStr;
  state.monthCursor = { year: initTodayParts.year, month: initTodayParts.month };

  // 初期描画
  render();
})();
