// How dates and sizes look.

import * as settings from '../model/settings.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * A date in the PC's time zone, like "2026-12-18 19:48"; "" for no date.
 * @param {string | Date} date  A Date, or text in ISO format
 * @param {string} [format]  What the letters mean is explained to users in
 *   ui/settings-controls.js. MM right after the hours are minutes, otherwise it's the month.
 */
export function formatDate(date, format = settings.get('dateFormat')) {
  if (!date) return '';
  const d = new Date(date);
  const hours = format.includes('AM') ? d.getHours() % 12 || 12 : d.getHours();
  let afterHours = false;
  return format.replace(/YYYY|YY|MMM|MM?|DD?|HH?|SS|AM/g, (part) => {
    const isMinutes = afterHours && part[0] === 'M';
    afterHours = part[0] === 'H';
    if (part === 'MMM') return MONTHS[d.getMonth()];
    if (part === 'AM') return d.getHours() < 12 ? 'AM' : 'PM';
    const month = isMinutes ? d.getMinutes() : d.getMonth() + 1;
    const number = { Y: d.getFullYear(), M: month, D: d.getDate(), H: hours, S: d.getSeconds() }[part[0]];
    return String(number).padStart(part.length, '0').slice(-Math.max(part.length, 2)); // YY: the last two digits
  });
}

/** How wide a column has to be for a date, as a CSS length. */
export function dateWidth() {
  const sample = formatDate('2028-08-28T20:08:08');
  return `max(5.5em, ${sample.length}ch + 1.1em)`; // ch is the width of a digit
}

/** Sizes as Windows Explorer shows them, in units of 1024; "" for none. @param {number | null} bytes */
export function formatSize(bytes) {
  if (bytes === null) return '';
  const units = ['bytes', 'KB', 'MB', 'GB', 'TB'];
  let size = bytes;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit++;
  }
  return unit === 0 ? `${size} bytes` : `${size.toFixed(1)} ${units[unit]}`;
}

/** "1 file", "2 files". */
export function count(n, word) {
  return `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
}
