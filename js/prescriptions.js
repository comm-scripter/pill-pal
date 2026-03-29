/* ============================================================
   PILL PAL — PRESCRIPTIONS.JS
   Prescription list, detail, add/edit, delete
   ============================================================ */

const TIME_SLOTS = [
  { key: 'prebreakfast', label: 'Pre-Breakfast' },
  { key: 'morning',  label: 'Morning'  },
  { key: 'lunch',    label: 'Lunch'    },
  { key: 'dinner',   label: 'Dinner'   },
  { key: 'bedtime',  label: 'Bedtime'  },
  { key: 'asneeded', label: 'As Needed'},
];

let _editingRxId = null;

// ── Render Prescription List ─────────────────────
function renderPrescriptionList() {
  const container = document.getElementById('prescription-list');
  const rxList = DB.getRxList();

  if (rxList.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        No medications added yet.<br>Tap <strong>+ Add New</strong> to get started.
      </div>`;
    return;
  }

  container.innerHTML = rxList.map(rx => renderRxCard(rx)).join('');
}

function renderRxCard(rx) {
  const s = Refill.status(rx);
  const label = Refill.statusLabel(rx);
  const pct = Refill.barPercent(rx);
  const scheduleTags = (rx.schedule || [])
    .map(slot => {
      const t = TIME_SLOTS.find(ts => ts.key === slot);
      return t ? `<span class="schedule-tag">${t.label}</span>` : '';
    }).join('');

  return `
    <button class="rx-card" onclick="openRxDetail('${rx.id}')" aria-label="View details for ${escHtml(rx.name)}">
      <div class="rx-card-name">${escHtml(rx.name)}</div>
      <div class="rx-card-dosage">${escHtml(rx.dosage || '')}</div>
      <div class="rx-card-schedule">${scheduleTags || '<span class="text-muted text-sm">No schedule set</span>'}</div>
      <div class="refill-bar-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Refill level ${pct}%">
        <div class="refill-bar-fill ${s === 'unknown' ? 'green' : s}" style="width:${pct}%"></div>
      </div>
      <div class="status-${s === 'unknown' ? 'green' : s} text-sm">${escHtml(label)}</div>
    </button>`;
}

// ── Open Detail Screen ───────────────────────────
function openRxDetail(id) {
  const rx = DB.getRx(id);
  if (!rx) return;
  _editingRxId = id;

  const s = Refill.status(rx);
  const label = Refill.statusLabel(rx);
  const pct = Refill.barPercent(rx);
  const depletion = Refill.depletionDate(rx);

  const scheduleTags = (rx.schedule || [])
    .map(slot => {
      const t = TIME_SLOTS.find(ts => ts.key === slot);
      return t ? `<span class="schedule-tag">${t.label}</span>` : '';
    }).join('');

  const phoneLink = rx.pharmacyPhone
    ? `<a href="tel:${rx.pharmacyPhone}" class="btn btn-primary">\uD83D\uDCDE Call ${escHtml(rx.pharmacyPhone)}</a>`
    : '';
  const dirLink = rx.pharmacyAddress
    ? `<a href="https://maps.google.com/?q=${encodeURIComponent(rx.pharmacyAddress)}" target="_blank" rel="noopener" class="btn btn-secondary">Directions</a>`
    : '';

  document.getElementById('rx-detail-content').innerHTML = `
    <div class="card">
      <div class="rx-detail-section">
        <div class="rx-card-name">${escHtml(rx.name)}</div>
        <div class="rx-card-dosage">${escHtml(rx.dosage || '')}</div>
        <div class="rx-card-schedule" style="margin-top:8px">${scheduleTags || '<span class="text-muted">No schedule set</span>'}</div>
      </div>

      ${rx.instructions ? `
      <div class="rx-detail-section">
        <div class="rx-detail-label">Instructions</div>
        <div class="rx-detail-value">${escHtml(rx.instructions)}</div>
      </div>` : ''}

      ${rx.doctor ? `
      <div class="rx-detail-section">
        <div class="rx-detail-label">Prescribing Doctor</div>
        <div class="rx-detail-value">${escHtml(rx.doctor)}</div>
      </div>` : ''}

      <div class="rx-detail-section">
        <div class="rx-detail-label">Refill Status</div>
        <div class="refill-bar-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
          <div class="refill-bar-fill ${s === 'unknown' ? 'green' : s}" style="width:${Math.max(pct,4)}%"></div>
        </div>
        <div class="status-${s === 'unknown' ? 'green' : s}" style="margin-top:4px; font-size:var(--font-size-lg); font-weight:700;">
          ${escHtml(label)}
        </div>
        ${depletion ? `<div class="text-muted text-sm">Estimated depletion: ${escHtml(depletion)}</div>` : ''}
      </div>

      ${rx.refillQty ? `
      <div class="rx-detail-section">
        <div class="rx-detail-label">Refill Quantity</div>
        <div class="rx-detail-value">${escHtml(String(rx.refillQty))} pills</div>
      </div>` : ''}

      ${rx.lastRefillDate ? `
      <div class="rx-detail-section">
        <div class="rx-detail-label">Last Refill Date</div>
        <div class="rx-detail-value">${escHtml(rx.lastRefillDate)}</div>
      </div>` : ''}
    </div>

    ${(rx.pharmacyName || rx.pharmacyPhone || rx.pharmacyAddress) ? `
    <div class="pharmacy-card">
      <div class="pharmacy-name">${escHtml(rx.pharmacyName || 'Pharmacy')}</div>
      ${rx.pharmacyAddress ? `<div class="pharmacy-info-row"><span>Address:</span> ${escHtml(rx.pharmacyAddress)}</div>` : ''}
      ${rx.pharmacyPhone   ? `<div class="pharmacy-info-row"><span>Phone:</span> ${escHtml(rx.pharmacyPhone)}</div>` : ''}
      ${rx.pharmacyHours   ? `<div class="pharmacy-info-row"><span>Hours:</span> ${escHtml(rx.pharmacyHours)}</div>` : ''}
      <div class="pharmacy-actions">
        ${phoneLink}
        ${dirLink}
      </div>
    </div>` : ''}

    <div style="margin-top: var(--space-md)">
      <button class="btn btn-secondary btn-block" onclick="openEditPrescription('${rx.id}')">
        Edit This Medication
      </button>
    </div>
  `;

  navigate('rx-detail');
}

// ── Add / Edit Form ──────────────────────────────
function openAddPrescription() {
  _editingRxId = null;
  document.getElementById('rx-form-title').textContent = 'Add Medication';
  clearRxForm();
  navigate('rx-form');
}

function openEditPrescription(id) {
  const rx = DB.getRx(id);
  if (!rx) return;
  _editingRxId = id;
  document.getElementById('rx-form-title').textContent = 'Edit Medication';
  populateRxForm(rx);
  navigate('rx-form');
}

function clearRxForm() {
  document.getElementById('rx-name').value          = '';
  document.getElementById('rx-dosage').value        = '';
  document.getElementById('rx-doctor').value        = '';
  document.getElementById('rx-pharmacy-name').value = '';
  document.getElementById('rx-pharmacy-phone').value= '';
  document.getElementById('rx-pharmacy-address').value = '';
  document.getElementById('rx-pharmacy-hours').value= '';
  document.getElementById('rx-refill-qty').value    = '';
  document.getElementById('rx-pills-per-day').value = '';
  document.getElementById('rx-remaining').value     = '';
  document.getElementById('rx-last-refill').value   = '';
  document.getElementById('rx-instructions').value  = '';
  document.querySelectorAll('input[name="schedule"]').forEach(cb => cb.checked = false);
}

function populateRxForm(rx) {
  document.getElementById('rx-name').value          = rx.name          || '';
  document.getElementById('rx-dosage').value        = rx.dosage        || '';
  document.getElementById('rx-doctor').value        = rx.doctor        || '';
  document.getElementById('rx-pharmacy-name').value = rx.pharmacyName  || '';
  document.getElementById('rx-pharmacy-phone').value= rx.pharmacyPhone || '';
  document.getElementById('rx-pharmacy-address').value = rx.pharmacyAddress || '';
  document.getElementById('rx-pharmacy-hours').value= rx.pharmacyHours || '';
  document.getElementById('rx-refill-qty').value    = rx.refillQty     ?? '';
  document.getElementById('rx-pills-per-day').value = rx.pillsPerDay   ?? '';
  document.getElementById('rx-remaining').value     = rx.remaining     ?? '';
  document.getElementById('rx-last-refill').value   = rx.lastRefillDate|| '';
  document.getElementById('rx-instructions').value  = rx.instructions  || '';
  document.querySelectorAll('input[name="schedule"]').forEach(cb => {
    cb.checked = (rx.schedule || []).includes(cb.value);
  });
}

function saveRx(e) {
  e.preventDefault();
  const name = document.getElementById('rx-name').value.trim();
  const dosage = document.getElementById('rx-dosage').value.trim();
  if (!name) { showToast('Please enter a medication name.'); return; }

  const schedule = Array.from(document.querySelectorAll('input[name="schedule"]:checked'))
    .map(cb => cb.value);

  const rx = {
    id:              _editingRxId || DB.generateId(),
    name,
    dosage,
    schedule,
    doctor:          document.getElementById('rx-doctor').value.trim(),
    pharmacyName:    document.getElementById('rx-pharmacy-name').value.trim(),
    pharmacyPhone:   document.getElementById('rx-pharmacy-phone').value.trim(),
    pharmacyAddress: document.getElementById('rx-pharmacy-address').value.trim(),
    pharmacyHours:   document.getElementById('rx-pharmacy-hours').value.trim(),
    refillQty:       parseFloatOrNull(document.getElementById('rx-refill-qty').value),
    pillsPerDay:     parseFloatOrNull(document.getElementById('rx-pills-per-day').value),
    remaining:       parseFloatOrNull(document.getElementById('rx-remaining').value),
    lastRefillDate:  document.getElementById('rx-last-refill').value || '',
    instructions:    document.getElementById('rx-instructions').value.trim(),
    updatedAt:       new Date().toISOString(),
  };

  DB.upsertRx(rx);
  showToast(_editingRxId ? 'Medication updated.' : 'Medication saved.');
  navigate('prescriptions');
}

function deleteCurrentRx() {
  if (!_editingRxId) return;
  const rx = DB.getRx(_editingRxId);
  if (!rx) return;
  openModal(
    'Delete Medication?',
    `Remove "${rx.name}" from your list? This cannot be undone.`,
    () => {
      DB.deleteRx(_editingRxId);
      _editingRxId = null;
      showToast('Medication deleted.');
      navigate('prescriptions');
    }
  );
}

// ── Helpers ──────────────────────────────────────
function parseFloatOrNull(val) {
  if (val === '' || val === null || val === undefined) return null;
  const n = parseFloat(val);
  return isNaN(n) ? null : n;
}
