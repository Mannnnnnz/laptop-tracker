<?php
// api/org_chart.php
// The Org Chart's department hierarchy — a manually-maintained tree,
// separate from the free-text `assignments.department` field. Staff lists
// per node are resolved client-side by matching assignments.department to
// a node's name (see js/orgchart.js) — this table only stores structure
// (name, parent, manager), same "don't force two tables into sync"
// precedent as laptop_inventory (DOCUMENTATION.md §18).
//
// GET    -> any logged-in user (IT or HR) — full flat list of department
//           nodes; the frontend builds the tree from parentId.
// POST   -> IT only — add a node: { name, parentId, managerName, sortOrder }
// PUT    -> IT only — update a node: { id, name, parentId, managerName, sortOrder }
// DELETE -> IT only — remove a node: { id } (children cascade-delete via FK,
//           confirmed client-side before sending)

header('Content-Type: application/json');

require __DIR__ . '/db_config.php';
require __DIR__ . '/session_helpers.php';

try {
    $pdo = new PDO(
        "mysql:host=$DB_HOST;dbname=$DB_NAME;charset=utf8mb4",
        $DB_USER,
        $DB_PASS,
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
    );
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Database connection failed: ' . $e->getMessage()]);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'];

function orgRowToNode($row) {
    return [
        'id' => (int) $row['id'],
        'name' => $row['name'],
        'parentId' => $row['parent_id'] !== null ? (int) $row['parent_id'] : null,
        'managerName' => $row['manager_name'],
        'sortOrder' => (int) $row['sort_order'],
    ];
}

if ($method === 'GET') {
    require_login(); // both IT and HR may view the chart — read-only for HR
    $stmt = $pdo->query("SELECT * FROM org_departments ORDER BY sort_order ASC, name ASC");
    echo json_encode(array_map('orgRowToNode', $stmt->fetchAll(PDO::FETCH_ASSOC)));
    exit;
}

// Everything below changes structure — IT only, same line as Trash and
// the Laptop Pool (HR never edits anything outside Employee + Remark).
require_role('IT');

if ($method === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true);
    $name = trim($input['name'] ?? '');
    $parentId = $input['parentId'] ?? null;
    $managerName = trim($input['managerName'] ?? '');
    $sortOrder = isset($input['sortOrder']) ? (int) $input['sortOrder'] : 0;

    if ($name === '') {
        http_response_code(400);
        echo json_encode(['error' => 'Department name is required.']);
        exit;
    }

    if ($parentId !== null) {
        $check = $pdo->prepare("SELECT id FROM org_departments WHERE id = :id");
        $check->execute([':id' => $parentId]);
        if (!$check->fetch()) {
            http_response_code(400);
            echo json_encode(['error' => 'Selected parent department does not exist.']);
            exit;
        }
    }

    $stmt = $pdo->prepare("
        INSERT INTO org_departments (name, parent_id, manager_name, sort_order)
        VALUES (:name, :parent_id, :manager_name, :sort_order)
    ");
    $stmt->execute([
        ':name' => $name,
        ':parent_id' => $parentId,
        ':manager_name' => $managerName ?: null,
        ':sort_order' => $sortOrder,
    ]);
    echo json_encode(['ok' => true, 'id' => $pdo->lastInsertId()]);
    exit;
}

if ($method === 'PUT') {
    $input = json_decode(file_get_contents('php://input'), true);
    $id = $input['id'] ?? null;
    $name = trim($input['name'] ?? '');
    $parentId = $input['parentId'] ?? null;
    $managerName = trim($input['managerName'] ?? '');
    $sortOrder = isset($input['sortOrder']) ? (int) $input['sortOrder'] : 0;

    if (!$id || $name === '') {
        http_response_code(400);
        echo json_encode(['error' => 'id and name are required.']);
        exit;
    }

    // Prevent a node becoming its own parent — the FK/cascade model can't
    // meaningfully represent that, and it'd orphan the tree from that node down.
    if ($parentId !== null && (int) $parentId === (int) $id) {
        http_response_code(400);
        echo json_encode(['error' => 'A department cannot be its own parent.']);
        exit;
    }

    // Prevent assigning a descendant as the new parent (would create a
    // cycle). Walk up from the proposed parent; if we hit $id, reject.
    if ($parentId !== null) {
        $walkId = $parentId;
        $guard = 0;
        while ($walkId !== null && $guard < 50) {
            if ((int) $walkId === (int) $id) {
                http_response_code(400);
                echo json_encode(['error' => 'Cannot move a department under one of its own sub-departments.']);
                exit;
            }
            $stmt = $pdo->prepare("SELECT parent_id FROM org_departments WHERE id = :id");
            $stmt->execute([':id' => $walkId]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            $walkId = $row ? $row['parent_id'] : null;
            $guard++;
        }
    }

    $stmt = $pdo->prepare("
        UPDATE org_departments
        SET name = :name, parent_id = :parent_id, manager_name = :manager_name, sort_order = :sort_order
        WHERE id = :id
    ");
    $stmt->execute([
        ':name' => $name,
        ':parent_id' => $parentId,
        ':manager_name' => $managerName ?: null,
        ':sort_order' => $sortOrder,
        ':id' => $id,
    ]);
    echo json_encode(['ok' => true]);
    exit;
}

if ($method === 'DELETE') {
    $input = json_decode(file_get_contents('php://input'), true);
    $id = $input['id'] ?? null;
    if (!$id) {
        http_response_code(400);
        echo json_encode(['error' => 'id is required.']);
        exit;
    }
    // ON DELETE CASCADE on the parent_id FK removes descendants too — the
    // client confirms this explicitly (with a child count) before calling.
    $stmt = $pdo->prepare("DELETE FROM org_departments WHERE id = :id");
    $stmt->execute([':id' => $id]);
    echo json_encode(['ok' => true]);
    exit;
}

http_response_code(405);
echo json_encode(['error' => 'Method not allowed']);
