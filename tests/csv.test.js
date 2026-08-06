// tests/csv.test.js
// Run with: node --test tests/

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseCSV, normHeader, parseDateFlexible, parseBoolField } = require('../js/csv.js');

test('parseCSV splits a simple two-row CSV into rows of fields', () => {
    const rows = parseCSV('Name,Department\nAli,IT\nSiti,HR');
    assert.deepEqual(rows, [
        ['Name', 'Department'],
        ['Ali', 'IT'],
        ['Siti', 'HR'],
    ]);
});

test('parseCSV handles quoted fields containing commas', () => {
    const rows = parseCSV('Name,Remark\nAli,"Needs laptop, urgently"');
    assert.deepEqual(rows, [
        ['Name', 'Remark'],
        ['Ali', 'Needs laptop, urgently'],
    ]);
});

test('parseCSV handles escaped double quotes inside a quoted field', () => {
    const rows = parseCSV('Name,Remark\nAli,"He said ""hello"""');
    assert.deepEqual(rows[1], ['Ali', 'He said "hello"']);
});

test('parseCSV skips fully blank lines', () => {
    const rows = parseCSV('Name,Dept\nAli,IT\n\n\nSiti,HR');
    assert.equal(rows.length, 3);
});

test('normHeader lowercases and strips non-letters', () => {
    assert.equal(normHeader('Date Join'), 'datejoin');
    assert.equal(normHeader('Employee ID'), 'employeeid');
    assert.equal(normHeader('  Phone-Number '), 'phonenumber');
});

test('parseDateFlexible passes through an already-ISO date', () => {
    assert.equal(parseDateFlexible('2027-01-15'), '2027-01-15');
});

test('parseDateFlexible converts DD/MM/YYYY (Malaysia convention) to ISO', () => {
    assert.equal(parseDateFlexible('15/01/2027'), '2027-01-15');
    assert.equal(parseDateFlexible('5/1/2027'), '2027-01-05');
});

test('parseDateFlexible returns empty string for unparseable input', () => {
    assert.equal(parseDateFlexible('not a date at all'), '');
    assert.equal(parseDateFlexible(''), '');
});

test('parseBoolField recognizes common truthy words', () => {
    for (const val of ['Yes', 'y', 'TRUE', '1', 'done', 'Complete']) {
        assert.equal(parseBoolField(val), true, `expected "${val}" to be truthy`);
    }
});

test('parseBoolField treats a valid date as truthy (a date in the field implies it happened)', () => {
    assert.equal(parseBoolField('2027-01-15'), true);
});

test('parseBoolField is false for empty or unrecognized text', () => {
    assert.equal(parseBoolField(''), false);
    assert.equal(parseBoolField('no'), false);
    assert.equal(parseBoolField('maybe'), false);
});
