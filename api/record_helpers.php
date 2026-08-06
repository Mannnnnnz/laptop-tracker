<?php
// api/record_helpers.php
// Shared conversion functions between DB rows (snake_case) and app records
// (camelCase). Used by api/sync.php and api/trash.php — kept in its own
// file (rather than defined in sync.php) so trash.php can reuse them
// without accidentally re-running sync.php's GET/POST request handling.

function dbRowToRecord($row) {
    return [
        'id' => $row['id'],
        'dateJoin' => $row['date_join'],
        'employeeId' => $row['employee_id'],
        'name' => $row['name'],
        'position' => $row['position'],
        'level' => $row['level'],
        'department' => $row['department'],
        'reportingManager' => $row['reporting_manager'],
        'email' => $row['email'],
        'phone' => $row['phone'],
        'status' => $row['status'],
        'laptopRequired' => (bool) $row['laptop_required'],
        'assetTag' => $row['asset_tag'],
        'license' => $row['license'],
        'software' => $row['software'] ? json_decode($row['software'], true) : [],
        'prepared' => (bool) $row['prepared'],
        'preparedDate' => $row['prepared_date'],
        'deployed' => (bool) $row['deployed'],
        'deployedDate' => $row['deployed_date'],
        'returned' => (bool) $row['returned'],
        'returnDate' => $row['return_date'],
        'returnCondition' => $row['return_condition'],
        'offboardingDone' => (bool) $row['offboarding_done'],
        'remark' => $row['remark'],
        'photo' => $row['photo'],
        'deletedAt' => $row['deleted_at'] ?? null,
    ];
}

function recordToDbParams($r) {
    return [
        ':id' => $r['id'] ?? uniqid(),
        ':date_join' => !empty($r['dateJoin']) ? $r['dateJoin'] : null,
        ':employee_id' => $r['employeeId'] ?? '',
        ':name' => $r['name'] ?? '',
        ':position' => $r['position'] ?? '',
        ':level' => $r['level'] ?? '',
        ':department' => $r['department'] ?? '',
        ':reporting_manager' => $r['reportingManager'] ?? '',
        ':email' => $r['email'] ?? '',
        ':phone' => $r['phone'] ?? '',
        ':status' => $r['status'] ?: 'Active',
        ':laptop_required' => !empty($r['laptopRequired']) ? 1 : 0,
        ':asset_tag' => $r['assetTag'] ?? '',
        ':license' => $r['license'] ?: 'Basic',
        ':software' => json_encode($r['software'] ?? []),
        ':prepared' => !empty($r['prepared']) ? 1 : 0,
        ':prepared_date' => !empty($r['preparedDate']) ? $r['preparedDate'] : null,
        ':deployed' => !empty($r['deployed']) ? 1 : 0,
        ':deployed_date' => !empty($r['deployedDate']) ? $r['deployedDate'] : null,
        ':returned' => !empty($r['returned']) ? 1 : 0,
        ':return_date' => !empty($r['returnDate']) ? $r['returnDate'] : null,
        ':return_condition' => !empty($r['returnCondition']) ? $r['returnCondition'] : null,
        ':offboarding_done' => !empty($r['offboardingDone']) ? 1 : 0,
        ':remark' => $r['remark'] ?? '',
        ':photo' => $r['photo'] ?? '',
    ];
}
