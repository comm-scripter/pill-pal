/* ============================================================
   PILL PAL — SCANNER.JS
   Prescription label OCR scanner using Tesseract.js
   Extracts: med name, dosage, instructions, doctor,
             pharmacy name/phone/address, qty, refills,
             and infers schedule from sig line.

   Requires internet on first use to load Tesseract.js (~10MB,
   then cached by the browser). Works fully offline after that.
   ============================================================ */

const Scanner = (() => {

  const TESSERACT_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
  let _extracted = null;

  // ── Public: Open modal ───────────────────────────
  function open() {
    _loadTesseract();
    _resetToCapture();
    const overlay = document.getElementById('scan-modal');
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
  }

  // ── Public: Close modal ──────────────────────────
  function close() {
    const overlay = document.getElementById('scan-modal');
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
  }

  // ── Public: Handle file selection ───────────────
  function handleFile(event) {
    const file = event.target.files[0];
    if (!file) return;

    // Revoke previous object URL if any
    const existing = document.getElementById('scan-img-preview').src;
    if (existing && existing.startsWith('blob:')) URL.revokeObjectURL(existing);

    const url = URL.createObjectURL(file);
    const img = document.getElementById('scan-img-preview');
    img.src = url;
    img.style.display = 'block';
    document.getElementById('scan-placeholder').style.display = 'none';
    document.getElementById('scan-btn-scan').disabled = false;

    // Reset the input so the same file can be re-selected
    event.target.value = '';
  }

  // ── Public: Run OCR ──────────────────────────────
  async function runScan() {
    const img = document.getElementById('scan-img-preview');
    if (!img.src || img.style.display === 'none') {
      showToast('Please select an image first.');
      return;
    }

    _showStep('processing');
    _setProgress(0, 'Loading OCR engine...');

    try {
      // Wait for Tesseract to be available (lazy-loaded)
      await _waitForTesseract();

      _setProgress(10, 'Reading label...');

      const result = await window.Tesseract.recognize(img, 'eng', {
        logger: (m) => {
          if (m.status === 'recognizing text') {
            _setProgress(15 + Math.round(m.progress * 72), 'Reading label...');
          } else if (m.status === 'loading language traineddata') {
            _setProgress(5 + Math.round(m.progress * 8), 'Loading language data...');
          }
        },
      });

      _setProgress(92, 'Extracting information...');
      const text = result.data.text;
      _extracted = _parseLabel(text);

      _setProgress(100, 'Done!');
      await _sleep(300);

      _showResults(_extracted);
      _showStep('review');

    } catch (err) {
      _showStep('capture');
      const msg = err.message && err.message.includes('load')
        ? 'Could not load OCR engine. Check your internet connection and try again.'
        : 'Scan failed. Try a clearer, well-lit photo.';
      showToast(msg);
    }
  }

  // ── Public: Fill form from extracted data ────────
  function fillForm() {
    if (!_extracted) return;
    const d = _extracted;

    if (d.name)            _setField('rx-name',            d.name);
    if (d.dosage)          _setField('rx-dosage',          d.dosage);
    if (d.instructions)    _setField('rx-instructions',    d.instructions);
    if (d.doctor)          _setField('rx-doctor',          d.doctor);
    if (d.pharmacyName)    _setField('rx-pharmacy-name',   d.pharmacyName);
    if (d.pharmacyPhone)   _setField('rx-pharmacy-phone',  d.pharmacyPhone);
    if (d.pharmacyAddress) _setField('rx-pharmacy-address',d.pharmacyAddress);
    if (d.refillQty)       _setField('rx-refill-qty',      d.refillQty);
    if (d.pillsPerDay)     _setField('rx-pills-per-day',   d.pillsPerDay);

    // Schedule checkboxes
    if (d.schedule && d.schedule.length > 0) {
      document.querySelectorAll('input[name="schedule"]').forEach(cb => {
        cb.checked = d.schedule.includes(cb.value);
      });
    }

    close();
    showToast('Form filled from scan. Please review and correct any errors.');
  }

  // ── Public: Go back to capture step ─────────────
  function retry() {
    _resetToCapture();
    _showStep('capture');
  }

  // ── Private: Lazy-load Tesseract.js ─────────────
  function _loadTesseract() {
    if (window.Tesseract || document.getElementById('tesseract-script')) return;
    const script = document.createElement('script');
    script.id = 'tesseract-script';
    script.src = TESSERACT_CDN;
    document.head.appendChild(script);
  }

  async function _waitForTesseract(maxMs = 20000) {
    const start = Date.now();
    while (!window.Tesseract) {
      if (Date.now() - start > maxMs) throw new Error('Tesseract load timeout');
      await _sleep(250);
    }
  }

  // ── Private: UI helpers ──────────────────────────
  function _showStep(step) {
    ['capture', 'processing', 'review'].forEach(s => {
      const el = document.getElementById(`scan-step-${s}`);
      if (el) el.style.display = s === step ? 'block' : 'none';
    });
  }

  function _setProgress(pct, msg) {
    const bar = document.getElementById('scan-progress-bar');
    const status = document.getElementById('scan-status');
    if (bar) bar.style.width = pct + '%';
    if (status) status.textContent = msg;
  }

  function _resetToCapture() {
    const img = document.getElementById('scan-img-preview');
    if (img) {
      if (img.src && img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
      img.src = '';
      img.style.display = 'none';
    }
    const placeholder = document.getElementById('scan-placeholder');
    if (placeholder) placeholder.style.display = 'flex';
    const scanBtn = document.getElementById('scan-btn-scan');
    if (scanBtn) scanBtn.disabled = true;
    _extracted = null;
  }

  function _showResults(d) {
    const container = document.getElementById('scan-results');
    if (!container) return;

    const scheduleLabels = {
      prebreakfast: 'Pre-Breakfast',
      morning:  'Morning',
      lunch:    'Lunch',
      dinner:   'Dinner',
      bedtime:  'Bedtime',
      asneeded: 'As Needed',
    };

    const rows = [
      { label: 'Medication Name',   value: d.name },
      { label: 'Dosage',            value: d.dosage },
      { label: 'Schedule',          value: d.schedule && d.schedule.length
          ? d.schedule.map(s => scheduleLabels[s] || s).join(', ')
          : null },
      { label: 'Instructions',      value: d.instructions },
      { label: 'Doctor',            value: d.doctor },
      { label: 'Pharmacy Name',     value: d.pharmacyName },
      { label: 'Pharmacy Phone',    value: d.pharmacyPhone },
      { label: 'Pharmacy Address',  value: d.pharmacyAddress },
      { label: 'Qty (pills)',        value: d.refillQty },
      { label: 'Pills Per Day',      value: d.pillsPerDay },
    ];

    container.innerHTML = rows.map(row => `
      <div class="scan-result-row">
        <span class="scan-result-label">${row.label}</span>
        <span class="scan-result-value ${row.value ? '' : 'not-found'}">
          ${row.value ? escHtml(String(row.value)) : 'Not detected'}
        </span>
      </div>`).join('');
  }

  function _setField(id, value) {
    const el = document.getElementById(id);
    if (el && value !== null && value !== undefined && value !== '') {
      el.value = value;
    }
  }

  function _sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

  // ================================================================
  // LABEL PARSING — extracts structured data from raw OCR text
  // Handles common US prescription label formats (CVS, Walgreens,
  // Rite Aid, independent pharmacies, etc.)
  // ================================================================

  function _parseLabel(rawText) {
    // Normalize: collapse runs of whitespace within lines, preserve line breaks
    const lines = rawText
      .split(/\r?\n/)
      .map(l => l.replace(/\s+/g, ' ').trim())
      .filter(l => l.length > 1);
    const full = lines.join('\n');
    const upper = full.toUpperCase();

    return {
      name:            _extractMedName(lines, full),
      dosage:          _extractDosage(lines, full),
      instructions:    _extractInstructions(lines, full),
      doctor:          _extractDoctor(lines, full),
      pharmacyName:    _extractPharmacyName(lines),
      pharmacyPhone:   _extractPhone(full),
      pharmacyAddress: _extractAddress(lines),
      refillQty:       _extractQty(upper),
      pillsPerDay:     _inferPillsPerDay(full),
      schedule:        _inferSchedule(full),
      _rawText:        rawText,
    };
  }

  // ── Med Name ─────────────────────────────────────
  // Looks for: "Drug:", "Medication:", "Rx Name:", standalone drug-looking line
  function _extractMedName(lines, full) {
    // Explicit label
    const labeled = full.match(/(?:drug|medication|medicine|rx name|drug name)\s*[:\-]\s*([A-Za-z][\w\s\-\/]+?)(?:\s+\d|\n|$)/i);
    if (labeled) return _titleCase(labeled[1].trim().replace(/\s+/g, ' '));

    // Look for a line that is ALL CAPS and looks like "METFORMIN HCL 500MG TABLETS"
    // (contains at least one word of 4+ caps letters, optionally followed by dosage)
    const drugLine = lines.find(l => /^[A-Z]{4,}(\s+[A-Z0-9\-\/\.]+){0,5}$/.test(l)
      && !/^(RX|QTY|REFILL|DATE|PATIENT|NAME|FILL|PRESCRIBER|DOCTOR|ADDRESS|PHONE|FAX|DEA|NDC|LOT|EXP)/i.test(l)
    );
    if (drugLine) {
      // Strip trailing dosage (e.g. "500MG TABLETS" → keep "METFORMIN HCL", also keep dosage separately)
      const nameOnly = drugLine.replace(/\s+\d[\d\.]*\s*(MG|MCG|ML|G|%|IU|UNIT).*$/i, '').trim();
      if (nameOnly.length >= 3) return _titleCase(nameOnly);
      return _titleCase(drugLine.replace(/\s+(TABLET|CAPSULE|CAP|TAB)S?.*$/i, '').trim());
    }

    return null;
  }

  // ── Dosage ───────────────────────────────────────
  // Looks for patterns like "500mg", "10 MG", "0.5mcg/mL", "5%"
  function _extractDosage(lines, full) {
    // Explicit label
    const labeled = full.match(/(?:dosage|strength|dose)\s*[:\-]\s*([\d\.\/]+\s*(?:mg|mcg|ml|g|%|iu|unit)[\w\/]*)/i);
    if (labeled) return labeled[1].trim();

    // Find dosage embedded in a line (after drug name pattern)
    const embedded = full.match(/\b(\d[\d\.]*\s*(?:mg|mcg|ml|g|%|iu|unit)(?:\/(?:\d+\s*)?(?:ml|mcg|mg|g))?)/i);
    if (embedded) return embedded[1].replace(/\s+/g, '').toLowerCase()
      .replace(/mg/, 'mg').replace(/mcg/, 'mcg').replace(/ml/, 'mL');

    return null;
  }

  // ── Instructions (Sig) ───────────────────────────
  function _extractInstructions(lines, full) {
    // "Sig:" or "Directions:" or "Instructions:" label
    const labeled = full.match(/(?:sig|directions?|instructions?|use|take)\s*[:\-]\s*(.{10,120}?)(?=\n|$)/i);
    if (labeled) return _cleanInstructions(labeled[1]);

    // A line starting with "Take" or "USE" (common sig format)
    const takeLine = lines.find(l => /^(take|use|apply|inject|inhale|place)\b/i.test(l) && l.length > 10);
    if (takeLine) return _cleanInstructions(takeLine);

    return null;
  }

  function _cleanInstructions(str) {
    return str.replace(/\s+/g, ' ').trim()
      // Capitalize first letter
      .replace(/^./, c => c.toUpperCase());
  }

  // ── Doctor ───────────────────────────────────────
  function _extractDoctor(lines, full) {
    const labeled = full.match(/(?:prescriber|prescrib|physician|doctor|dr\.?|md|ordered by|written by)\s*[:\-]?\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3}(?:\s*,?\s*(?:MD|DO|NP|PA|PharmD))?)/i);
    if (labeled) return _cleanName(labeled[1]);

    // Line containing "MD" or "DO" at end
    const mdLine = lines.find(l => /\b(MD|D\.O\.|NP|PA-C|PharmD)\b/.test(l) && l.length < 60);
    if (mdLine) {
      const cleaned = mdLine.replace(/\b(MD|D\.O\.|NP|PA-C|PharmD)\b.*$/, '').trim()
        .replace(/^(DR\.?|PRESCRIBER|PHYSICIAN)\s*/i, '').trim();
      if (cleaned.length >= 4) return _cleanName(cleaned) + (mdLine.match(/\b(MD|D\.O\.|NP|PA-C|PharmD)\b/)?.[0] ? ', ' + mdLine.match(/\b(MD|D\.O\.|NP|PA-C|PharmD)\b/)[0] : '');
    }

    return null;
  }

  // ── Pharmacy Name ────────────────────────────────
  // Heuristic: first line that looks like a business name, OR
  // a line containing a known chain keyword
  function _extractPharmacyName(lines) {
    const knownChains = /\b(cvs|walgreens|rite\s*aid|walmart|kroger|safeway|costco|target|publix|express\s*scripts|caremark|optum|humana|medco|pharmacy|drug\s*store|apothecary|rx|dispensary)\b/i;

    // First try a line containing a known chain
    const chainLine = lines.find(l => knownChains.test(l) && l.length < 60 && !/take|tablet|capsule|refill/i.test(l));
    if (chainLine) return _titleCase(chainLine.replace(/#\d+/, '').trim());

    // Otherwise, take the very first line if it looks like a name (not a date, not numeric)
    const firstLine = lines[0];
    if (firstLine && !/^\d/.test(firstLine) && firstLine.length < 60 && !/take|tablet|refill|patient/i.test(firstLine)) {
      return _titleCase(firstLine);
    }

    return null;
  }

  // ── Phone ────────────────────────────────────────
  function _extractPhone(full) {
    // Match standard US phone formats
    const match = full.match(/(?:tel|phone|ph|call)\.?\s*[:\-]?\s*(\(?\d{3}\)?[\s\-\.]\d{3}[\s\-\.]\d{4})/i)
      || full.match(/\b(\(?\d{3}\)?[\s\-\.]\d{3}[\s\-\.]\d{4})\b/);
    if (match) {
      // Normalize to (XXX) XXX-XXXX
      const digits = match[1].replace(/\D/g, '');
      if (digits.length === 10) {
        return `(${digits.slice(0,3)}) ${digits.slice(3,6)}-${digits.slice(6)}`;
      }
    }
    return null;
  }

  // ── Address ──────────────────────────────────────
  function _extractAddress(lines) {
    // Look for a line that starts with a house number
    const streetLine = lines.find(l => /^\d{1,5}\s+[A-Za-z]/.test(l) && l.length < 80 && !/take|tablet|qty|refill|rx\s*#/i.test(l));
    if (!streetLine) return null;

    // Check if the next line looks like "City, ST ZIP"
    const idx = lines.indexOf(streetLine);
    const nextLine = lines[idx + 1] || '';
    const isCityLine = /[A-Za-z]{2,},?\s+[A-Z]{2}\s+\d{5}/.test(nextLine) || /[A-Za-z\s]+,\s*[A-Z]{2}\s+\d{5}/.test(nextLine);
    if (isCityLine) return `${streetLine}, ${nextLine}`;

    return streetLine;
  }

  // ── Quantity ─────────────────────────────────────
  function _extractQty(upper) {
    const match = upper.match(/\bQT[YY]\.?\s*(?:DISPENSED|SUPPLIED|FILLED)?\s*[:\-]?\s*(\d+)\b/)
      || upper.match(/\bQUANTITY\s*[:\-]?\s*(\d+)\b/)
      || upper.match(/\b(\d+)\s*(?:TABLETS?|CAPSULES?|CAPS?|TABS?)\b/);
    if (match) {
      const n = parseInt(match[1], 10);
      return (n >= 1 && n <= 1000) ? n : null;
    }
    return null;
  }

  // ── Pills Per Day (from sig) ─────────────────────
  // "Take 2 tablets twice daily" → 2 * 2 = 4
  // "Take 1 tablet once daily"   → 1
  function _inferPillsPerDay(full) {
    const takeQty = full.match(/take\s+(\d+)\s+(?:tablet|capsule|cap|tab|pill)/i);
    const qty = takeQty ? parseInt(takeQty[1], 10) : 1;

    const freq = _parseFrequency(full);
    if (freq === null) return null;
    const result = qty * freq;
    return (result >= 1 && result <= 20) ? result : null;
  }

  function _parseFrequency(text) {
    const t = text.toLowerCase();
    if (/\b(qid|four times|4 times|4x)\b/.test(t)) return 4;
    if (/\b(tid|three times|3 times|3x)\b/.test(t)) return 3;
    if (/\b(bid|twice|two times|2 times|2x)\b/.test(t)) return 2;
    if (/\b(once\s*daily|qd|once\s*a\s*day|every\s*day|one\s*time)\b/.test(t)) return 1;
    if (/\b(every\s*12\s*hours|q12h?)\b/.test(t)) return 2;
    if (/\b(every\s*8\s*hours|q8h?)\b/.test(t)) return 3;
    if (/\b(every\s*6\s*hours|q6h?)\b/.test(t)) return 4;
    return null;
  }

  // ── Schedule Inference from Sig ──────────────────
  function _inferSchedule(text) {
    const t = text.toLowerCase();
    const schedule = new Set();

    // As needed
    if (/\b(prn|as\s+needed|as\s+required|when\s+needed)\b/.test(t)) {
      schedule.add('asneeded');
      return [...schedule];
    }

    // Bedtime / at night
    if (/\b(at\s+bedtime|qhs|at\s+night|bedtime|nightly|before\s+bed)\b/.test(t)) {
      schedule.add('bedtime');
    }

    // Pre-breakfast / before breakfast / fasting
    if (/\b(before\s+breakfast|pre[\-\s]?breakfast|on\s+empty\s+stomach|fasting|before\s+eating|before\s+meals?)\b/.test(t)) {
      schedule.add('prebreakfast');
    }

    // Morning / with breakfast
    if (/\b(morning|in\s+the\s+morning|with\s+breakfast|after\s+breakfast|am\b)\b/.test(t)) {
      schedule.add('morning');
    }

    // Lunch
    if (/\b(lunch|midday|noon|afternoon)\b/.test(t)) {
      schedule.add('lunch');
    }

    // Dinner / evening
    if (/\b(dinner|evening|supper|with\s+supper|pm\b)\b/.test(t)) {
      schedule.add('dinner');
    }

    // Frequency-based fallbacks when no explicit time is mentioned
    if (schedule.size === 0) {
      const freq = _parseFrequency(t);
      if (freq === 1) {
        schedule.add('morning');
      } else if (freq === 2) {
        schedule.add('morning');
        schedule.add('dinner');
      } else if (freq === 3) {
        schedule.add('morning');
        schedule.add('lunch');
        schedule.add('dinner');
      } else if (freq === 4) {
        schedule.add('morning');
        schedule.add('lunch');
        schedule.add('dinner');
        schedule.add('bedtime');
      }
    }

    // Preserve the canonical order from TIME_SLOTS
    const order = ['prebreakfast', 'morning', 'lunch', 'dinner', 'bedtime', 'asneeded'];
    return order.filter(s => schedule.has(s));
  }

  // ── String helpers ───────────────────────────────
  function _titleCase(str) {
    if (!str) return str;
    // Keep known abbreviations uppercase
    const abbrev = /^(HCL|HBR|ER|XR|XL|CR|SR|DR|IR|EC|LA|HS|OTC|IV|IM|SC|PO)$/;
    return str.toLowerCase().replace(/\b\w+/g, word =>
      abbrev.test(word.toUpperCase()) ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1)
    );
  }

  function _cleanName(str) {
    return _titleCase(
      str.replace(/^(DR\.?\s*|DOCTOR\s*|PRESCRIBER:\s*)/i, '').trim()
    );
  }

  // ── Expose public API ────────────────────────────
  return { open, close, handleFile, runScan, fillForm, retry };

})();
