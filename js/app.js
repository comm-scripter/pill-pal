/* ============================================================
   PILL PAL — APP.JS
   Main controller: navigation, home screen, modals, toast,
   export/import, midnight reset
   ============================================================ */

// ── Navigation ───────────────────────────────────

// Screens that have their own nav items
const NAV_SCREENS = ['home', 'prescriptions', 'organizer', 'pharmacy', 'settings'];
// Screens reachable only within nav sections
const CHILD_SCREENS = ['rx-detail', 'rx-form', 'checklist'];

let _currentScreen = 'home';

function navigate(screen) {
  // Hide all screens
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));

  // Show target
  const el = document.getElementById(`screen-${screen}`);
  if (!el) { console.warn('Screen not found:', screen); return; }
  el.classList.add('active');
  _currentScreen = screen;

  // Update bottom nav active state
  document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));
  const navId = CHILD_SCREENS.includes(screen) ? null : `nav-${screen}`;
  if (navId) {
    const navBtn = document.getElementById(navId);
    if (navBtn) navBtn.classList.add('active');
  }
  // For child screens, keep parent nav highlighted
  if (screen === 'rx-detail' || screen === 'rx-form') {
    document.getElementById('nav-prescriptions')?.classList.add('active');
  }
  if (screen === 'checklist') {
    document.getElementById('nav-home')?.classList.add('active');
  }

  // Scroll to top
  document.getElementById('main-content').scrollTop = 0;

  // Render on demand
  switch (screen) {
    case 'home':          renderHome();           break;
    case 'prescriptions': renderPrescriptionList(); break;
    case 'organizer':     renderOrganizer();      break;
    case 'checklist':     renderChecklist();      break;
    case 'pharmacy':      renderPharmacy();       break;
  }
}

// ── Home Screen ──────────────────────────────────

function renderHome() {
  renderHeaderDate();
  renderRefillAlerts();
  renderHomeRefillList();
  updateChecklistSummaryFromDOM();
  // Force a checklist summary read from DB (not from DOM render)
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

function renderHeaderDate() {
  const el = document.getElementById('header-date');
  if (!el) return;
  el.textContent = new Date().toLocaleDateString(undefined, {
    weekday: 'short', month: 'short', day: 'numeric'
  });
}

function renderRefillAlerts() {
  const rxList = DB.getRxList();
  const alerts = Refill.getAlerts(rxList);
  const container = document.getElementById('refill-alerts');

  if (alerts.length === 0) {
    container.innerHTML = '';
    return;
  }

  container.innerHTML = alerts.map(({ rx, s }) => `
    <div class="alert-item ${s}">
      <strong>${escHtml(rx.name)}</strong> — ${escHtml(Refill.statusLabel(rx))}
      ${rx.pharmacyPhone
        ? ` <a href="tel:${rx.pharmacyPhone}" style="margin-left:8px; color:inherit; font-weight:700;">Call Pharmacy</a>`
        : ''}
    </div>`).join('');
}

function renderHomeRefillList() {
  const rxList = DB.getRxList();
  const container = document.getElementById('home-refill-list');

  if (rxList.length === 0) {
    container.innerHTML = `<p class="text-muted text-sm">No medications added yet.</p>`;
    return;
  }

  const sorted = [...rxList].sort((a, b) => {
    const da = Refill.daysRemaining(a) ?? 9999;
    const db = Refill.daysRemaining(b) ?? 9999;
    return da - db;
  });

  container.innerHTML = sorted.map(rx => {
    const s = Refill.status(rx);
    const label = Refill.statusLabel(rx);
    const pct = Refill.barPercent(rx);
    return `
      <div style="margin-bottom:12px">
        <div style="display:flex; justify-content:space-between; align-items:baseline; gap:8px; margin-bottom:4px;">
          <span style="font-weight:700; font-size:var(--font-size-base)">${escHtml(rx.name)}</span>
          <span class="status-${s === 'unknown' ? 'green' : s} text-sm">${escHtml(label)}</span>
        </div>
        <div class="refill-bar-track">
          <div class="refill-bar-fill ${s === 'unknown' ? 'green' : s}" style="width:${Math.max(pct,4)}%"></div>
        </div>
      </div>`;
  }).join('');
}

// ── Modal ────────────────────────────────────────

let _modalCallback = null;

function openModal(title, body, onConfirm) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').textContent  = body;
  _modalCallback = onConfirm;
  const overlay = document.getElementById('modal-overlay');
  overlay.classList.add('open');
  overlay.setAttribute('aria-hidden', 'false');
  document.getElementById('modal-confirm').focus();
}

function closeModal() {
  const overlay = document.getElementById('modal-overlay');
  overlay.classList.remove('open');
  overlay.setAttribute('aria-hidden', 'true');
  _modalCallback = null;
}

document.getElementById('modal-confirm').addEventListener('click', () => {
  if (_modalCallback) _modalCallback();
  closeModal();
});

// Close on overlay click
document.getElementById('modal-overlay').addEventListener('click', (e) => {
  if (e.target === e.currentTarget) closeModal();
});

// ── Toast ────────────────────────────────────────

let _toastTimer = null;

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.add('show');
  if (_toastTimer) clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => toast.classList.remove('show'), 2800);
}

// ── Export / Import / Clear ──────────────────────

function exportData() {
  const data = DB.exportAll();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `pillpal-backup-${DB.todayStr()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Data exported.');
}

function importData(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = JSON.parse(e.target.result);
      DB.importAll(data);
      showToast('Data imported successfully.');
      navigate(_currentScreen);
    } catch {
      showToast('Error: Could not read file.');
    }
  };
  reader.readAsText(file);
  // Reset so same file can be imported again
  event.target.value = '';
}

function confirmClearAll() {
  openModal(
    'Clear All Data?',
    'This will permanently delete all medications and history. This cannot be undone.',
    () => {
      DB.clearAll();
      showToast('All data cleared.');
      navigate('home');
    }
  );
}

// ── Midnight Reset ───────────────────────────────

function scheduleMidnightReset() {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 100); // just past midnight
  const msUntilMidnight = midnight - now;
  setTimeout(() => {
    // Checklist auto-resets via DB.getChecklistState() date comparison
    // Organizer auto-resets weekly via DB.getOrganizerState() weekStart comparison
    if (_currentScreen === 'home')      renderHome();
    if (_currentScreen === 'checklist') renderChecklist();
    scheduleMidnightReset(); // reschedule for next midnight
  }, msUntilMidnight);
}

// ── Init ─────────────────────────────────────────

(function init() {
  renderHeaderDate();
  navigate('home');
  scheduleMidnightReset();
})();
