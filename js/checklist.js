/* ============================================================
   PILL PAL — CHECKLIST.JS
   Daily medication checklist — Taken/Untaken per slot
   ============================================================ */

function renderChecklist() {
  const rxList = DB.getRxList();
  const container = document.getElementById('checklist-content');

  if (rxList.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        No medications added yet.<br>Go to <strong>Meds</strong> to add prescriptions.
      </div>`;
    updateChecklistSummary(0, 0);
    return;
  }

  let totalPills = 0;
  let takenPills = 0;

  const html = TIME_SLOTS.map(slot => {
    const pillsInSlot = rxList.filter(rx => (rx.schedule || []).includes(slot.key));
    if (pillsInSlot.length === 0) return '';

    const allDone = pillsInSlot.every(rx => DB.isTaken(rx.id, slot.key));
    totalPills += pillsInSlot.length;
    takenPills += pillsInSlot.filter(rx => DB.isTaken(rx.id, slot.key)).length;

    const rows = pillsInSlot.map(rx => {
      const taken = DB.isTaken(rx.id, slot.key);
      return `
        <div class="pill-row" id="row-cl-${rx.id}-${slot.key}">
          <div class="pill-info">
            <span class="pill-name">${escHtml(rx.name)}</span>
            <span class="pill-dosage">${escHtml(rx.dosage || '')}</span>
          </div>
          <button
            class="btn btn-sm pill-btn ${taken ? 'done' : 'btn-primary'}"
            onclick="toggleTaken('${rx.id}', '${slot.key}')"
            aria-pressed="${taken}"
            aria-label="${taken ? 'Mark as not taken' : 'Mark as taken'}: ${escHtml(rx.name)}"
          >${taken ? 'Taken \u2713' : 'Taken?'}</button>
        </div>`;
    }).join('');

    return `
      <div class="time-slot ${allDone ? 'complete' : ''}" id="slot-cl-${slot.key}">
        <div class="slot-header">
          <span class="slot-name">${slot.label}</span>
          <span class="slot-complete-badge" aria-hidden="true">\u2713 Done</span>
        </div>
        <div class="slot-pill-list">${rows}</div>
      </div>`;
  }).join('');

  container.innerHTML = html || `<div class="empty-state">No medications scheduled today.</div>`;
  updateChecklistSummary(takenPills, totalPills);
}

function toggleTaken(rxId, slot) {
  const wasTaken = DB.isTaken(rxId, slot);
  if (wasTaken) {
    DB.markUntaken(rxId, slot);
  } else {
    DB.markTaken(rxId, slot);
  }
  // Targeted re-render for the affected slot
  rerenderChecklistSlot(slot);
  updateChecklistSummaryFromDOM();
}

function rerenderChecklistSlot(slotKey) {
  const rxList = DB.getRxList();
  const slot = TIME_SLOTS.find(s => s.key === slotKey);
  const pillsInSlot = rxList.filter(rx => (rx.schedule || []).includes(slotKey));

  const slotEl = document.getElementById(`slot-cl-${slotKey}`);
  if (!slotEl) return;

  const allDone = pillsInSlot.every(rx => DB.isTaken(rx.id, slotKey));
  slotEl.classList.toggle('complete', allDone);

  pillsInSlot.forEach(rx => {
    const row = document.getElementById(`row-cl-${rx.id}-${slotKey}`);
    if (!row) return;
    const taken = DB.isTaken(rx.id, slotKey);
    const btn = row.querySelector('button');
    if (btn) {
      btn.className = `btn btn-sm pill-btn ${taken ? 'done' : 'btn-primary'}`;
      btn.setAttribute('aria-pressed', taken);
      btn.setAttribute('aria-label', `${taken ? 'Mark as not taken' : 'Mark as taken'}: ${rx.name}`);
      btn.textContent = taken ? 'Taken \u2713' : 'Taken?';
    }
  });
}

function updateChecklistSummaryFromDOM() {
  const rxList = DB.getRxList();
  let total = 0, taken = 0;
  TIME_SLOTS.forEach(slot => {
    rxList.filter(rx => (rx.schedule || []).includes(slot.key)).forEach(rx => {
      total++;
      if (DB.isTaken(rx.id, slot.key)) taken++;
    });
  });
  updateChecklistSummary(taken, total);
}

function updateChecklistSummary(taken, total) {
  const el = document.getElementById('checklist-summary');
  if (!el) return;
  if (total === 0) {
    el.textContent = 'No medications scheduled.';
  } else if (taken === total) {
    el.textContent = `All ${total} medication${total !== 1 ? 's' : ''} taken today. Great job!`;
  } else {
    el.textContent = `${taken} of ${total} medication${total !== 1 ? 's' : ''} taken today.`;
  }
}

function resetChecklist() {
  openModal(
    'Reset Checklist?',
    'This will clear all "Taken" marks for today.',
    () => {
      DB.resetChecklist();
      renderChecklist();
      showToast('Checklist reset.');
    }
  );
}
