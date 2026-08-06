// js/csv.js
// CSV export and import, including flexible header mapping and date/boolean parsing.

function exportCSV() {
    const headers = ['Date join', 'Employee id', 'Name', 'Department', 'email', 'Status', 'Asset tag', 'remark'];
    const rows = state.records.slice().sort((a, b) => (a.dateJoin || '').localeCompare(b.dateJoin || '')).map(r => [
        r.dateJoin, r.employeeId, r.name, r.department, r.email, r.status || 'Active', r.assetTag,
        (r.remark || '').replace(/\n/g, ' ')
    ]);
    const csv = [headers, ...rows].map(row =>
        row.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')
    ).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `laptop-assignments-${todayISO()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function parseCSV(text) {
    const rows = [];
    let row = [], field = '', inQuotes = false;
    text = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (inQuotes) {
            if (c === '"') {
                if (text[i + 1] === '"') { field += '"'; i++; }
                else inQuotes = false;
            } else field += c;
        } else {
            if (c === '"') inQuotes = true;
            else if (c === ',') { row.push(field); field = ''; }
            else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
            else field += c;
        }
    }
    if (field.length || row.length) { row.push(field); rows.push(row); }
    return rows.filter(r => r.some(c => c.trim() !== ''));
}

function normHeader(h) {
    return h.toLowerCase().replace(/[^a-z]/g, '');
}

const HEADER_ALIASES = {
    datejoin: 'dateJoin', joindate: 'dateJoin',
    name: 'name',
    employeeid: 'employeeId', empid: 'employeeId', id: 'employeeId',
    position: 'position', jobtitle: 'position', title: 'position',
    level: 'level',
    department: 'department', dept: 'department',
    reportingmanager: 'reportingManager', manager: 'reportingManager',
    email: 'email',
    phone: 'phone', phonenumber: 'phone', mobile: 'phone',
    status: 'status', employmentstatus: 'status',
    laptoprequired: 'laptopRequired', laptop: 'laptopRequired',
    assettag: 'assetTag', asset: 'assetTag',
    license: 'license',
    softwareneeded: 'software', software: 'software',
    prepared: 'prepared', prepare: 'prepared',
    prepareddate: 'preparedDate', preparedate: 'preparedDate',
    deployed: 'deployed', deploy: 'deployed',
    deployeddate: 'deployedDate', deploydate: 'deployedDate',
    returned: 'returned', laptopreturned: 'returned',
    returndate: 'returnDate',
    returncondition: 'returnCondition', condition: 'returnCondition',
    remark: 'remark', remarks: 'remark'
};

function parseDateFlexible(str) {
    if (!str) return '';
    str = str.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    let m = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (m) { // DD/MM/YYYY (Malaysia convention)
        const [, d, mo, y] = m;
        return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
    const parsed = new Date(str);
    if (!isNaN(parsed)) return parsed.toISOString().slice(0, 10);
    return '';
}

function parseBoolField(str) {
    if (!str) return false;
    const s = str.trim().toLowerCase();
    if (['yes', 'y', 'true', '1', 'done', 'complete'].includes(s)) return true;
    if (parseDateFlexible(str)) return true; // a date in the field implies it happened
    return false;
}

function handleCSVImport(file) {
    if (!isIT()) return; // defense in depth — Import CSV button is already hidden for HR
    const reader = new FileReader();
    reader.onload = (e) => {
        const rows = parseCSV(e.target.result);
        if (rows.length < 2) { alert('That CSV has no data rows to import.'); return; }
        const headerRow = rows[0].map(h => HEADER_ALIASES[normHeader(h)] || null);
        let imported = 0;
        for (let i = 1; i < rows.length; i++) {
            const raw = rows[i];
            const obj = {};
            headerRow.forEach((key, idx) => { if (key) obj[key] = raw[idx] ?? ''; });

            // Missing/unparseable values are simply left blank rather than
            // causing the row to be skipped — dateJoin becomes '' (the record
            // just won't appear in "Upcoming joiners" or the month timeline
            // until a date is added), name becomes '' (shows as "—" in the table).
            const dateJoin = parseDateFlexible(obj.dateJoin || '');
            const name = (obj.name || '').trim();
            const software = (obj.software || '').split(/[;,]/).map(s => s.trim()).filter(Boolean);
            const prepared = parseBoolField(obj.prepared || '');
            const deployed = parseBoolField(obj.deployed || '');
            const returned = parseBoolField(obj.returned || '');
            const laptopRequired = obj.laptopRequired ? parseBoolField(obj.laptopRequired) : true;
            let status = 'Active';
            if (/resign/i.test(obj.status || '')) status = 'Resigned';
            else if (/contract/i.test(obj.status || '')) status = 'Contract';
            else if (/incoming/i.test(obj.status || '')) status = 'Incoming';
            state.records.push({
                id: uid(),
                dateJoin, name,
                employeeId: (obj.employeeId || '').trim(),
                position: (obj.position || '').trim(),
                level: (obj.level || '').trim(),
                department: (obj.department || '').trim(),
                reportingManager: (obj.reportingManager || '').trim(),
                email: (obj.email || '').trim(),
                phone: (obj.phone || '').trim(),
                status, laptopRequired,
                assetTag: (obj.assetTag || '').trim(),
                license: /standard/i.test(obj.license || '') ? 'Standard' : 'Basic',
                software, prepared, deployed,
                preparedDate: prepared ? (parseDateFlexible(obj.preparedDate || '') || todayISO()) : null,
                deployedDate: deployed ? (parseDateFlexible(obj.deployedDate || '') || todayISO()) : null,
                returned,
                returnDate: returned ? (parseDateFlexible(obj.returnDate || '') || todayISO()) : null,
                returnCondition: (obj.returnCondition || '').trim(),
                offboardingDone: false,
                remark: (obj.remark || '').trim(),
                photo: ''
            });
            imported++;
        }
        saveRecords();
        renderAll();
        alert(`Import complete: ${imported} record(s) added.`);
    };
    reader.readAsText(file);
}

// Node-testable exports (no-op in the browser). See tests/csv.test.js.
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { parseCSV, normHeader, HEADER_ALIASES, parseDateFlexible, parseBoolField };
}
