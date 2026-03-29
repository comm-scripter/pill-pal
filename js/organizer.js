/* ============================================================
   PILL PAL — ORGANIZER.JS
   Weekly pill organizer — day tabs + slot Added buttons
   ============================================================ */

const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

let _currentOrgDay = new Date().getDay(); // 0=Sun

function renderOrganizer() {
  renderDayTabs();
  renderOrganizerDay(_currentOrgDay);
}

function renderDayTabs() {
  const container = document.getElementById('organizer-day-tabs');
  const today = new Date().getDay();

  container.innerHTML = DAYS.map((day, i) => {
    const isToday = i === today;
    const isActive = i === _currentOrgDay;
    const allDone = isOrgDayComplete(i);
    return `
      <button
        class="day-tab ${isActive ? 'active' : ''} ${allDone ? 'done' : ''}"
        role="tab"
        aria-selected="${isActive}"
        aria-label="${day}${isToday ? ' (today)' : ''}${allDone ? ', complete' : ''}"
        onclick="selectOrgDay(${i})"
      >${day.slice(0, 3)}${isToday ? '*' : ''}</button>`;
  }).join('');
}

function isOrgDayComplete(dayIndex) {
  const rxList = DB.getRxList();
  for (const slot of TIME_SLOTS) {
    const pillsInSlot = rxList.filter(rx => (rx.schedule || []).includes(slot.key));
    if (pillsInSlot.length === 0) continue;
    if (pillsInSlot.some(rx => !DB.isAdded(dayIndex, slot.key, rx.id))) return false;
  }
  // Edge: if no meds at all, not "complete"
  const hasMeds = TIME_SLOTS.some(slot =>
    rxList.filter(rx => (rx.schedule || []).includes(slot.key)).length > 0
  );
  return hasMeds;
}

function selectOrgDay(dayIndex) {
  _currentOrgDay = dayIndex;
  renderDayTabs();
  renderOrganizerDay(dayIndex);
}

function renderOrganizerDay(dayIndex) {
  const rxList = DB.getRxList();
  const container = document.getElementById('organizer-content');

  if (rxList.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        No medications added yet.<br>Go to <strong>Meds</strong> to add prescriptions.
      </div>`;
    return;
  }

  const html = TIME_SLOTS.map(slot => {
    const pillsInSlot = rxList.filter(rx => (rx.schedule || []).includes(slot.key));
    if (pillsInSlot.length === 0) return '';

    const allDone = pillsInSlot.every(rx => DB.isAdded(dayIndex, slot.key, rx.id));

    const rows = pillsInSlot.map(rx => {
      const added = DB.isAdded(dayIndex, slot.key, rx.id);
      return `
        <div class="pill-row" id="row-org-${dayIndex}-${slot.key}-${rx.id}">
          <div class="pill-info">
            <span class="pill-name">${escHtml(rx.name)}</span>
            <span class="pill-dosage">${escHtml(rx.dosage || '')}</span>
          </div>
          <button
            class="btn btn-sm pill-btn ${added ? 'done' : 'btn-primary'}"
            onclick="toggleAdded(${dayIndex}, '${slot.key}', '${rx.id}')"
            aria-pressed="${added}"
            aria-label="${added ? 'Remove from organizer' : 'Add to organizer'}: ${escHtml(rx.name)}"
          >${added ? 'Added \u2713' : 'Added?'}</button>
        </div>`;
    }).join('');

    return `
      <div class="time-slot ${allDone ? 'complete' : ''}" id="slot-org-${dayIndex}-${slot.key}">
        <div class="slot-header">
          <span class="slot-name">${slot.label}</span>
          <span class="slot-complete-badge" aria-hidden="true">\u2713 Done</span>
        </div>
        <div class="slot-pill-list">${rows}</div>
      </div>`;
  }).join('');

  container.innerHTML = html || `<div class="empty-state">No medications scheduled.</div>`;
}

function toggleAdded(dayIndex, slotKey, rxId) {
  const wasAdded = DB.isAdded(dayIndex, slotKey, rxId);
  if (wasAdded) {
    DB.markRemoved(dayIndex, slotKey, rxId);
  } else {
    DB.markAdded(dayIndex, slotKey, rxId);
  }
  rerenderOrgSlot(dayIndex, slotKey);
  renderDayTabs(); // refresh tab completion badges
}

function rerenderOrgSlot(dayIndex, slotKey) {
  const rxList = DB.getRxList();
  const pillsInSlot = rxList.filter(rx => (rx.schedule || []).includes(slotKey));
  const slotEl = document.getElementById(`slot-org-${dayIndex}-${slotKey}`);
  if (!slotEl) return;

  const allDone = pillsInSlot.every(rx => DB.isAdded(dayIndex, slotKey, rx.id));
  slotEl.classList.toggle('complete', allDone);

  pillsInSlot.forEach(rx => {
    const row = document.getElementById(`row-org-${dayIndex}-${slotKey}-${rx.id}`);
    if (!row) return;
    const added = DB.isAdded(dayIndex, slotKey, rx.id);
    const btn = row.querySelector('button');
    if (btn) {
      btn.className = `btn btn-sm pill-btn ${added ? 'done' : 'btn-primary'}`;
      btn.setAttribute('aria-pressed', added);
      btn.setAttribute('aria-label', `${added ? 'Remove from organizer' : 'Add to organizer'}: ${rx.name}`);
      btn.textContent = added ? 'Added \u2713' : 'Added?';
    }
  });
}

function resetOrganizer() {
  openModal(
    'Reset Organizer?',
    'This will clear all "Added" marks for the entire week.',
    () => {
      DB.resetOrganizer();
      renderOrganizer();
      showToast('Organizer reset.');
    }
  );
}
