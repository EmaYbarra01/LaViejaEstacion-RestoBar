import test from 'node:test';
import assert from 'node:assert/strict';
import { formatClockTimeWithMeridiem } from './clockFormat.js';

test('formats 24-hour times with the matching am/pm suffix', () => {
  assert.equal(formatClockTimeWithMeridiem(new Date(2026, 11, 13, 8, 55)), '08:55 am');
  assert.equal(formatClockTimeWithMeridiem(new Date(2026, 11, 13, 12, 0)), '12:00 pm');
  assert.equal(formatClockTimeWithMeridiem(new Date(2026, 11, 13, 20, 55)), '20:55 pm');
});
