// Mock records use dates relative to today, so the demo always shows a
// believable mix of recent, due and overdue items.

const DAY = 24 * 60 * 60 * 1000;

/** ISO timestamp `days` ago (negative = in the future), at a given hour. */
const daysAgo = (days, hour = 10) => {
  const date = new Date(Date.now() - days * DAY);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
};

/** 'YYYY-MM-DD' `days` ago (negative = in the future). */
const dateDaysAgo = (days) => daysAgo(days).slice(0, 10);

module.exports = { daysAgo, dateDaysAgo };
