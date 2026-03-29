/* ============================================================
   PILL PAL — PHARMACY.JS
   Pharmacy quick-access panel — deduped from prescriptions
   ============================================================ */

function renderPharmacy() {
  const rxList = DB.getRxList();
  const container = document.getElementById('pharmacy-list');
  const empty = document.getElementById('pharmacy-empty');

  // Collect unique pharmacies keyed by name+phone
  const seen = new Map();
  rxList.forEach(rx => {
    if (!rx.pharmacyName && !rx.pharmacyPhone) return;
    const key = `${rx.pharmacyName}|${rx.pharmacyPhone}`;
    if (!seen.has(key)) {
      seen.set(key, {
        name:    rx.pharmacyName,
        phone:   rx.pharmacyPhone,
        address: rx.pharmacyAddress,
        hours:   rx.pharmacyHours,
        rxNames: [],
      });
    }
    seen.get(key).rxNames.push(rx.name);
  });

  if (seen.size === 0) {
    container.innerHTML = '';
    empty.style.display = 'block';
    return;
  }
  empty.style.display = 'none';

  container.innerHTML = Array.from(seen.values()).map(ph => {
    const callBtn = ph.phone
      ? `<a href="tel:${ph.phone}" class="btn btn-primary">\uD83D\uDCDE Call Pharmacy</a>`
      : '';
    const dirBtn = ph.address
      ? `<a href="https://maps.google.com/?q=${encodeURIComponent(ph.address)}" target="_blank" rel="noopener" class="btn btn-secondary">\uD83D\uDDFA\uFE0F Directions</a>`
      : '';
    const rxList = ph.rxNames.length
      ? `<div class="pharmacy-info-row text-sm" style="margin-top:8px"><span>Medications:</span> ${escHtml(ph.rxNames.join(', '))}</div>`
      : '';

    return `
      <div class="pharmacy-card">
        <div class="pharmacy-name">${escHtml(ph.name || 'Pharmacy')}</div>
        ${ph.address ? `<div class="pharmacy-info-row"><span>Address:</span> ${escHtml(ph.address)}</div>` : ''}
        ${ph.phone   ? `<div class="pharmacy-info-row"><span>Phone:</span> ${escHtml(ph.phone)}</div>` : ''}
        ${ph.hours   ? `<div class="pharmacy-info-row"><span>Hours:</span> ${escHtml(ph.hours)}</div>` : ''}
        ${rxList}
        <div class="pharmacy-actions">
          ${callBtn}
          ${dirBtn}
        </div>
      </div>`;
  }).join('');
}
