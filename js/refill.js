/* ============================================================
   PILL PAL — REFILL.JS
   Refill calculation and status logic
   ============================================================ */

const Refill = (() => {

  /**
   * Calculate days of supply remaining.
   * Uses remaining pill count if provided,
   * otherwise estimates from last refill date + qty / pills-per-day.
   */
  function daysRemaining(rx) {
    const pillsPerDay = parseFloat(rx.pillsPerDay) || 1;

    // If a remaining count is manually set, use it directly
    if (rx.remaining !== '' && rx.remaining !== null && rx.remaining !== undefined) {
      const rem = parseFloat(rx.remaining);
      if (!isNaN(rem) && rem >= 0) {
        return Math.floor(rem / pillsPerDay);
      }
    }

    // Otherwise estimate from last refill date + quantity
    if (rx.lastRefillDate && rx.refillQty) {
      const lastDate = new Date(rx.lastRefillDate + 'T00:00:00');
      const qty = parseFloat(rx.refillQty);
      if (!isNaN(lastDate) && !isNaN(qty) && pillsPerDay > 0) {
        const daysSupply = Math.floor(qty / pillsPerDay);
        const depletionDate = new Date(lastDate);
        depletionDate.setDate(depletionDate.getDate() + daysSupply);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const diff = Math.floor((depletionDate - today) / (1000 * 60 * 60 * 24));
        return Math.max(diff, 0);
      }
    }

    return null; // Not enough info
  }

  /**
   * Returns depletion date as a formatted string, or null.
   */
  function depletionDate(rx) {
    const days = daysRemaining(rx);
    if (days === null) return null;
    const d = new Date();
    d.setDate(d.getDate() + days);
    return formatDate(d);
  }

  /**
   * Returns status: 'green' | 'yellow' | 'red' | 'unknown'
   */
  function status(rx) {
    const days = daysRemaining(rx);
    if (days === null) return 'unknown';
    if (days < 5)  return 'red';
    if (days < 10) return 'yellow';
    return 'green';
  }

  /**
   * Returns status label text.
   */
  function statusLabel(rx) {
    const days = daysRemaining(rx);
    if (days === null) return 'Refill info not set';
    if (days === 0)    return 'Refill today!';
    if (days === 1)    return '1 day remaining';
    return `${days} days remaining`;
  }

  /**
   * Returns a 0–100 fill percentage for the refill bar.
   * Based on refillQty / pillsPerDay as the max supply.
   */
  function barPercent(rx) {
    const days = daysRemaining(rx);
    if (days === null) return 0;
    const pillsPerDay = parseFloat(rx.pillsPerDay) || 1;
    const totalDays = rx.refillQty ? Math.floor(parseFloat(rx.refillQty) / pillsPerDay) : 30;
    if (totalDays <= 0) return 0;
    return Math.min(100, Math.round((days / totalDays) * 100));
  }

  /**
   * Returns all prescriptions that need refill attention
   * (red or yellow), sorted by urgency.
   */
  function getAlerts(rxList) {
    return rxList
      .map(rx => ({ rx, days: daysRemaining(rx), s: status(rx) }))
      .filter(item => item.s === 'red' || item.s === 'yellow')
      .sort((a, b) => (a.days ?? 999) - (b.days ?? 999));
  }

  function formatDate(d) {
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }

  return { daysRemaining, depletionDate, status, statusLabel, barPercent, getAlerts };
})();
