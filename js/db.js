/* ============================================================
   PILL PAL — DB.JS
   IndexedDB wrapper with localStorage fallback
   ============================================================ */

const DB = (() => {
  const KEYS = {
    prescriptions: 'pillpal_prescriptions',
    checklist:     'pillpal_checklist',
    organizer:     'pillpal_organizer',
  };

  // ── Prescriptions ────────────────────────────────
  function getRxList() {
    try {
      const raw = localStorage.getItem(KEYS.prescriptions);
      return raw ? JSON.parse(raw) : [];
    } catch { return []; }
  }

  function saveRxList(list) {
    localStorage.setItem(KEYS.prescriptions, JSON.stringify(list));
  }

  function getRx(id) {
    return getRxList().find(rx => rx.id === id) || null;
  }

  function upsertRx(rx) {
    const list = getRxList();
    const idx = list.findIndex(r => r.id === rx.id);
    if (idx >= 0) {
      list[idx] = rx;
    } else {
      list.push(rx);
    }
    saveRxList(list);
  }

  function deleteRx(id) {
    const list = getRxList().filter(r => r.id !== id);
    saveRxList(list);
  }

  // ── Daily Checklist State ────────────────────────
  // Shape: { date: "YYYY-MM-DD", taken: { rxId_timeSlot: true } }
  function getChecklistState() {
    try {
      const today = todayStr();
      const raw = localStorage.getItem(KEYS.checklist);
      if (!raw) return { date: today, taken: {} };
      const state = JSON.parse(raw);
      // Auto-reset if it's a new day
      if (state.date !== today) return { date: today, taken: {} };
      return state;
    } catch { return { date: todayStr(), taken: {} }; }
  }

  function saveChecklistState(state) {
    localStorage.setItem(KEYS.checklist, JSON.stringify(state));
  }

  function markTaken(rxId, slot) {
    const state = getChecklistState();
    state.taken[`${rxId}_${slot}`] = true;
    saveChecklistState(state);
  }

  function markUntaken(rxId, slot) {
    const state = getChecklistState();
    delete state.taken[`${rxId}_${slot}`];
    saveChecklistState(state);
  }

  function isTaken(rxId, slot) {
    const state = getChecklistState();
    return !!state.taken[`${rxId}_${slot}`];
  }

  function resetChecklist() {
    saveChecklistState({ date: todayStr(), taken: {} });
  }

  // ── Organizer State ──────────────────────────────
  // Shape: { weekStart: "YYYY-MM-DD", added: { dayIndex_slot_rxId: true } }
  function getOrganizerState() {
    try {
      const ws = currentWeekStart();
      const raw = localStorage.getItem(KEYS.organizer);
      if (!raw) return { weekStart: ws, added: {} };
      const state = JSON.parse(raw);
      if (state.weekStart !== ws) return { weekStart: ws, added: {} };
      return state;
    } catch { return { weekStart: currentWeekStart(), added: {} }; }
  }

  function saveOrganizerState(state) {
    localStorage.setItem(KEYS.organizer, JSON.stringify(state));
  }

  function markAdded(dayIndex, slot, rxId) {
    const state = getOrganizerState();
    state.added[`${dayIndex}_${slot}_${rxId}`] = true;
    saveOrganizerState(state);
  }

  function markRemoved(dayIndex, slot, rxId) {
    const state = getOrganizerState();
    delete state.added[`${dayIndex}_${slot}_${rxId}`];
    saveOrganizerState(state);
  }

  function isAdded(dayIndex, slot, rxId) {
    const state = getOrganizerState();
    return !!state.added[`${dayIndex}_${slot}_${rxId}`];
  }

  function resetOrganizer() {
    saveOrganizerState({ weekStart: currentWeekStart(), added: {} });
  }

  // ── Export / Import ──────────────────────────────
  function exportAll() {
    return {
      prescriptions: getRxList(),
      checklist:     getChecklistState(),
      organizer:     getOrganizerState(),
      exportedAt:    new Date().toISOString(),
    };
  }

  function importAll(data) {
    if (data.prescriptions) saveRxList(data.prescriptions);
    if (data.checklist)     saveChecklistState(data.checklist);
    if (data.organizer)     saveOrganizerState(data.organizer);
  }

  function clearAll() {
    Object.values(KEYS).forEach(k => localStorage.removeItem(k));
  }

  // ── Helpers ──────────────────────────────────────
  function todayStr() {
    return new Date().toISOString().slice(0, 10);
  }

  function currentWeekStart() {
    const d = new Date();
    const day = d.getDay(); // 0=Sun
    d.setDate(d.getDate() - day);
    return d.toISOString().slice(0, 10);
  }

  function generateId() {
    return `rx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  return {
    getRxList, getRx, upsertRx, deleteRx,
    getChecklistState, saveChecklistState, markTaken, markUntaken, isTaken, resetChecklist,
    getOrganizerState, markAdded, markRemoved, isAdded, resetOrganizer,
    exportAll, importAll, clearAll,
    generateId, todayStr, currentWeekStart,
  };
})();

// ── Global HTML escaping utility (used by all modules) ──
function escHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
