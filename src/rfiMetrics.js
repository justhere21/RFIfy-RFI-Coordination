/**
 * rfiMetrics.js
 * Standalone metric calculators with input validation.
 *
 *   calculateTotalDelayCost(record)        -> "$12,345.67"
 *   calculateDaysToAnswer(record, options) -> 14
 *
 * Both functions throw a MetricInputError (with a `field` property) on bad
 * input, so callers can catch it and flag the specific field.
 */

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export class MetricInputError extends Error {
  constructor(field, message) {
    super(`${field}: ${message}`);
    this.name = 'MetricInputError';
    this.field = field;
  }
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

const MAX_DELAY_DAYS = 36500;            // ~100 years; sanity ceiling
const MAX_MONEY_CENTS = Number.MAX_SAFE_INTEGER; // keeps cent math exact


/**
 * Converts a currency string ("$1,234.56", "1234.5", " $ 0.99 ") to integer
 * cents. Also accepts a finite number. Rejects negatives, blanks, junk text,
 * and more than 2 decimal places.
 */
export function parseCurrencyToCents(value, field) {
  if (value === null || value === undefined) {
    throw new MetricInputError(field, 'is required');
  }

  let text;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new MetricInputError(field, 'must be a finite number');
    text = String(value);
  } else if (typeof value === 'string') {
    text = value.trim();
  } else {
    throw new MetricInputError(field, `must be a string or number, got ${typeof value}`);
  }

  // Strip a single leading "$", then thousands separators. Commas must group
  // exactly three digits, so "$12,00" (a decimal comma) is refused instead
  // of being read as $1,200.
  const unsigned = text.replace(/^\$\s*/, '');
  if (unsigned.includes(',') && !/^[-(]?\d{1,3}(,\d{3})+(\.\d*)?\)?$/.test(unsigned)) {
    throw new MetricInputError(field, `"${value}" has misplaced commas; use 1,234.56 or 1234.56`);
  }
  const cleaned = unsigned.replace(/,/g, '');

  if (cleaned === '') throw new MetricInputError(field, 'is empty');
  if (cleaned.startsWith('-') || /^\(.*\)$/.test(cleaned)) {
    throw new MetricInputError(field, 'cannot be negative');
  }
  if (!/^\d+(\.\d{1,2})?$|^\.\d{1,2}$/.test(cleaned)) {
    throw new MetricInputError(field, `"${value}" is not a valid currency amount`);
  }

  const [whole, frac = ''] = cleaned.split('.');
  const cents = Number(whole || '0') * 100 + Number(frac.padEnd(2, '0'));

  if (!Number.isSafeInteger(cents) || cents > MAX_MONEY_CENTS) {
    throw new MetricInputError(field, 'is too large');
  }
  return cents;
}

/** Formats whole cents exactly (no floating-point division, so large totals keep their last cent). */
const usdWhole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
export function formatCents(cents) {
  if (!Number.isSafeInteger(cents)) throw new MetricInputError('cents', 'must be a whole number of cents');
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}$${usdWhole.format((abs - (abs % 100)) / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/**
 * Parses a strict YYYY-MM-DD string into a UTC Date at midnight.
 * Rejects impossible dates such as 2026-02-30.
 */
export function parseIsoDate(value, field) {
  if (typeof value !== 'string') {
    throw new MetricInputError(field, 'must be a YYYY-MM-DD string');
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) throw new MetricInputError(field, `"${value}" is not in YYYY-MM-DD format`);

  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));

  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) {
    throw new MetricInputError(field, `"${value}" is not a real calendar date`);
  }
  return date;
}

const MS_PER_DAY = 86_400_000;
const isWeekend = (date) => date.getUTCDay() === 0 || date.getUTCDay() === 6;

// ---------------------------------------------------------------------------
// 1. Total Cost of Delay
// ---------------------------------------------------------------------------

/**
 * Total_Delay_Cost = (Schedule_Delay_Days × Daily_Overhead_Cost) + Direct_Fix_Cost
 *
 * With 0 delay days the overhead drops out, so Daily_Overhead_Cost may be blank.
 *
 * @param {object} record
 * @param {number} record.Schedule_Delay_Days  Non-negative integer.
 * @param {string|number} record.Daily_Overhead_Cost  e.g. "$1,250.00"
 * @param {string|number} record.Direct_Fix_Cost      e.g. "$8,400"
 * @returns {string} Total_Delay_Cost as a USD string, e.g. "$17,150.00"
 */
export function calculateTotalDelayCost(record) {
  if (!record || typeof record !== 'object') {
    throw new MetricInputError('record', 'must be an object');
  }
  const { Schedule_Delay_Days, Daily_Overhead_Cost, Direct_Fix_Cost } = record;

  // Accept integer-looking strings ("12") as well as numbers.
  const days = typeof Schedule_Delay_Days === 'string' && /^\s*\d+\s*$/.test(Schedule_Delay_Days)
    ? Number(Schedule_Delay_Days)
    : Schedule_Delay_Days;

  if (typeof days !== 'number' || !Number.isInteger(days)) {
    throw new MetricInputError('Schedule_Delay_Days', `must be a whole number, got "${Schedule_Delay_Days}"`);
  }
  if (days < 0) throw new MetricInputError('Schedule_Delay_Days', 'cannot be negative');
  if (days > MAX_DELAY_DAYS) {
    throw new MetricInputError('Schedule_Delay_Days', `exceeds the ${MAX_DELAY_DAYS}-day limit`);
  }

  const overheadBlank = Daily_Overhead_Cost === undefined || Daily_Overhead_Cost === null || (typeof Daily_Overhead_Cost === 'string' && !Daily_Overhead_Cost.trim());
  const overheadCents = days === 0 && overheadBlank ? 0 : parseCurrencyToCents(Daily_Overhead_Cost, 'Daily_Overhead_Cost');
  const fixCents = parseCurrencyToCents(Direct_Fix_Cost, 'Direct_Fix_Cost');

  // Integer-cent arithmetic avoids floating-point drift (0.1 + 0.2 issues).
  const totalCents = days * overheadCents + fixCents;
  if (!Number.isSafeInteger(totalCents)) {
    throw new MetricInputError('Total_Delay_Cost', 'result is too large to calculate precisely');
  }

  return formatCents(totalCents);
}

// ---------------------------------------------------------------------------
// 2. Reviewer Turnaround Lag
// ---------------------------------------------------------------------------

/**
 * Days_To_Answer = days between Date_Sent and Date_Closed.
 *
 * Calendar mode: plain day difference (sent 03-01, closed 03-04 -> 3).
 * Business mode: counts Mon–Fri days after Date_Sent up to and including
 *   Date_Closed, skipping any listed holidays. Same-day answer -> 0.
 *
 * @param {object} record
 * @param {string} record.Date_Sent    YYYY-MM-DD
 * @param {string} record.Date_Closed  YYYY-MM-DD
 * @param {object} [options]
 * @param {'calendar'|'business'} [options.mode='calendar']
 * @param {string[]} [options.holidays=[]]  YYYY-MM-DD dates excluded in business mode
 * @returns {number} Days_To_Answer (integer >= 0)
 */
export function calculateDaysToAnswer(record, options = {}) {
  if (!record || typeof record !== 'object') {
    throw new MetricInputError('record', 'must be an object');
  }
  const { mode = 'calendar', holidays = [] } = options;

  if (mode !== 'calendar' && mode !== 'business') {
    throw new MetricInputError('mode', `must be "calendar" or "business", got "${mode}"`);
  }

  const sent = parseIsoDate(record.Date_Sent, 'Date_Sent');
  const closed = parseIsoDate(record.Date_Closed, 'Date_Closed');

  if (closed < sent) {
    throw new MetricInputError(
      'Date_Closed',
      `(${record.Date_Closed}) is before Date_Sent (${record.Date_Sent})`
    );
  }

  const calendarDays = Math.round((closed - sent) / MS_PER_DAY);
  if (mode === 'calendar') return calendarDays;

  // Business days: whole weeks contribute 5 each; walk the remainder.
  const fullWeeks = Math.floor(calendarDays / 7);
  let business = fullWeeks * 5;
  const cursor = new Date(sent.getTime() + fullWeeks * 7 * MS_PER_DAY);
  for (let i = 0; i < calendarDays % 7; i++) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    if (!isWeekend(cursor)) business++;
  }

  // Subtract holidays that fall on a weekday inside (sent, closed].
  if (!Array.isArray(holidays)) {
    throw new MetricInputError('holidays', 'must be an array of YYYY-MM-DD strings');
  }
  const seen = new Set();
  for (const h of holidays) {
    const hd = parseIsoDate(h, 'holidays');
    const key = hd.getTime();
    if (seen.has(key)) continue;
    seen.add(key);
    if (hd > sent && hd <= closed && !isWeekend(hd)) business--;
  }

  return business;
}

// ---------------------------------------------------------------------------
// 3. Record-level check: recalculate both metrics and warn on mismatches
// ---------------------------------------------------------------------------

/** How Days_To_Answer and days-open are counted across the app: 'calendar' or 'business'. */
export const DAY_COUNT_MODE = 'calendar';
export const DAY_UNIT = DAY_COUNT_MODE === 'business' ? 'business day' : 'calendar day';

const COST_INPUTS = ['Schedule_Delay_Days', 'Daily_Overhead_Cost', 'Direct_Fix_Cost'];
const isBlank = (value) => value === undefined || value === null || value === '';

/**
 * Recalculates Total_Delay_Cost and Days_To_Answer (counted per DAY_COUNT_MODE) for an RFI.
 * Never throws for bad input: problems come back as warnings, so an RFI with
 * a wrong uploaded total is still triaged, just flagged.
 *
 * @returns {{ total_delay_cost: string|null, days_to_answer: number|null,
 *             warnings: {code: string, field: string, message: string}[] }}
 */
export function checkRfiMetrics(rfi, { holidays = [] } = {}) {
  const result = { total_delay_cost: null, days_to_answer: null, warnings: [] };
  if (!rfi || typeof rfi !== 'object' || Array.isArray(rfi)) return result;
  const warn = (code, field, message) => result.warnings.push({ code, field, message });
  const asWarning = (error, prefix = '') => {
    if (!(error instanceof MetricInputError)) throw error;
    warn('metric_input', error.field, prefix + error.message.replace(`${error.field}: `, ''));
  };

  // With 0 delay days the overhead isn't needed (it is multiplied by 0).
  const zeroDays = rfi.Schedule_Delay_Days === 0 || rfi.Schedule_Delay_Days === '0';
  const needed = zeroDays ? COST_INPUTS.filter((field) => field !== 'Daily_Overhead_Cost') : COST_INPUTS;
  const present = COST_INPUTS.filter((field) => !isBlank(rfi[field]));
  if (needed.every((field) => present.includes(field))) {
    try {
      result.total_delay_cost = calculateTotalDelayCost(rfi);
    } catch (error) {
      asWarning(error, 'cannot calculate Total_Delay_Cost: ');
    }
    if (result.total_delay_cost && !isBlank(rfi.Total_Delay_Cost)) {
      try {
        const uploaded = parseCurrencyToCents(rfi.Total_Delay_Cost, 'Total_Delay_Cost');
        if (uploaded !== parseCurrencyToCents(result.total_delay_cost, 'Total_Delay_Cost')) {
          warn('total_delay_cost_mismatch', 'Total_Delay_Cost',
            `uploaded value ${formatCents(uploaded)} does not match the calculated ${result.total_delay_cost}; the calculated value is used`);
        }
      } catch (error) {
        asWarning(error);
      }
    }
  } else if (present.length) {
    const missing = needed.filter((field) => !present.includes(field));
    warn('incomplete_cost_inputs', missing.join(', '), 'missing, so Total_Delay_Cost cannot be calculated');
  }

  if (!isBlank(rfi.Date_Closed)) {
    try {
      result.days_to_answer = calculateDaysToAnswer(rfi, { mode: DAY_COUNT_MODE, holidays });
      if (!isBlank(rfi.Days_To_Answer) && rfi.Days_To_Answer !== result.days_to_answer) {
        warn('days_to_answer_mismatch', 'Days_To_Answer',
          `uploaded value ${rfi.Days_To_Answer} does not match the calculated ${result.days_to_answer} ${DAY_UNIT}s; the calculated value is used`);
      }
    } catch (error) {
      asWarning(error, 'cannot calculate Days_To_Answer: ');
    }
  } else if (!isBlank(rfi.Days_To_Answer)) {
    warn('days_without_close', 'Days_To_Answer', 'is set but Date_Closed is missing, so it cannot be checked');
  }

  return result;
}
