// tests/state.test.js
// Run with: node --test tests/
// Uses Node's built-in test runner (node:test) — no npm install needed.

const test = require('node:test');
const assert = require('node:assert/strict');
const {
    monthIndex, fmtDate, fmtMonthYear, daysUntil, initials, photoSrc, uid,
    emailToUsername, usernameToEmail
} = require('../js/state.js');

test('monthIndex parses a date string into a 0-based month', () => {
    assert.equal(monthIndex('2027-01-15'), 0);  // January
    assert.equal(monthIndex('2027-12-01'), 11); // December
});

test('monthIndex returns null for empty or invalid input', () => {
    assert.equal(monthIndex(''), null);
    assert.equal(monthIndex(null), null);
    assert.equal(monthIndex('not-a-date'), null);
});

test('fmtDate formats an ISO date as DD Mon YYYY', () => {
    assert.equal(fmtDate('2027-01-15'), '15 Jan 2027');
});

test('fmtDate returns an em dash for empty input', () => {
    assert.equal(fmtDate(''), '—');
    assert.equal(fmtDate(null), '—');
});

test('fmtDate falls back to the raw string for unparseable dates', () => {
    assert.equal(fmtDate('not-a-date'), 'not-a-date');
});

test('fmtMonthYear formats as Mon/YYYY', () => {
    assert.equal(fmtMonthYear('2027-01-15'), 'Jan/2027');
    assert.equal(fmtMonthYear('2026-12-25'), 'Dec/2026');
});

test('fmtMonthYear returns an em dash for empty or invalid input', () => {
    assert.equal(fmtMonthYear(''), '—');
    assert.equal(fmtMonthYear('nonsense'), '—');
});

test('daysUntil is positive for a future date and negative for a past date', () => {
    const future = new Date();
    future.setDate(future.getDate() + 10);
    const futureStr = future.toISOString().slice(0, 10);
    assert.equal(daysUntil(futureStr), 10);

    const past = new Date();
    past.setDate(past.getDate() - 5);
    const pastStr = past.toISOString().slice(0, 10);
    assert.equal(daysUntil(pastStr), -5);
});

test('daysUntil is 0 for today', () => {
    const todayStr = new Date().toISOString().slice(0, 10);
    assert.equal(daysUntil(todayStr), 0);
});

test('initials takes the first letter of the first two words, uppercased', () => {
    assert.equal(initials('Nurul Aisyah binti Zainal'), 'NA');
    assert.equal(initials('Cher'), 'C');
});

test('initials returns a question mark for empty input', () => {
    assert.equal(initials(''), '?');
    assert.equal(initials(null), '?');
});

test('photoSrc prefixes a plain filename with upload/', () => {
    assert.equal(photoSrc('a1b2c3.jpg'), 'upload/a1b2c3.jpg');
});

test('photoSrc leaves a legacy base64 data URL untouched', () => {
    const dataUrl = 'data:image/jpeg;base64,AAAA';
    assert.equal(photoSrc(dataUrl), dataUrl);
});

test('photoSrc returns null for no photo', () => {
    assert.equal(photoSrc(''), null);
    assert.equal(photoSrc(null), null);
});

test('uid generates a non-empty string, and two calls differ', () => {
    const a = uid();
    const b = uid();
    assert.ok(a.length > 0);
    assert.notEqual(a, b);
});

test('emailToUsername strips the domain off a full email', () => {
    assert.equal(emailToUsername('john.tan@nswautomation.com'), 'john.tan');
});

test('emailToUsername returns the input unchanged if there is no @', () => {
    assert.equal(emailToUsername('john.tan'), 'john.tan');
});

test('emailToUsername returns empty string for empty input', () => {
    assert.equal(emailToUsername(''), '');
    assert.equal(emailToUsername(null), '');
});

test('usernameToEmail appends the fixed company domain', () => {
    assert.equal(usernameToEmail('john.tan'), 'john.tan@nswautomation.com');
});

test('usernameToEmail does not double up the domain if one was already typed', () => {
    assert.equal(usernameToEmail('john.tan@nswautomation.com'), 'john.tan@nswautomation.com');
    assert.equal(usernameToEmail('john.tan@othercompany.com'), 'john.tan@othercompany.com');
});

test('usernameToEmail returns empty string for empty input', () => {
    assert.equal(usernameToEmail(''), '');
    assert.equal(usernameToEmail(null), '');
});

test('emailToUsername and usernameToEmail round-trip for a plain username', () => {
    assert.equal(emailToUsername(usernameToEmail('john.tan')), 'john.tan');
});
