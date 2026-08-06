-- ============================================================
-- Dummy data: Upcoming joiners across all departments
-- Paste into phpMyAdmin SQL tab (or run via CLI) after
-- laptop_tracker.sql has already created the database/table.
-- All date_join values are in the future relative to 2026-07-10.
-- ============================================================

USE laptop_tracker;

INSERT INTO assignments
    (id, date_join, employee_id, name, position, level, department,
     reporting_manager, email, phone, status, laptop_required, asset_tag,
     license, software, prepared, deployed, returned, remark)
VALUES
('emp0101', '2026-07-14', 'EMP-1001', 'Nurul Aisyah binti Zainal', 'SSBI Analyst', 'Executive', 'SSBI',
 'Farah Hanim', 'nurul.aisyah@company.com', '012-3451001', 'Active', 1, '', 'Standard',
 JSON_ARRAY('SAP','VS Code 2026'), 0, 0, 0, 'New hire, laptop not yet assigned'),

('emp0102', '2026-07-16', 'EMP-1002', 'Muhammad Haziq bin Rahman', 'HR Executive', 'Executive', 'HR',
 'Siti Rohana', 'haziq.rahman@company.com', '012-3451002', 'Active', 1, '', 'Basic',
 JSON_ARRAY('SAP'), 0, 0, 0, ''),

('emp0103', '2026-07-18', 'EMP-1003', 'Tan Wei Jian', 'IT Support Engineer', 'Executive', 'IT',
 'Kumar Selvam', 'weijian.tan@company.com', '012-3451003', 'Active', 1, 'LT-2026-021', 'Standard',
 JSON_ARRAY('VS Code 2026','SAP'), 1, 0, 0, 'Laptop already prepared, pending deployment'),

('emp0104', '2026-07-20', 'EMP-1004', 'Nurhidayah binti Ismail', 'Finance Executive', 'Executive', 'Finance',
 'Lim Chee Keong', 'hidayah.ismail@company.com', '012-3451004', 'Active', 1, '', 'Standard',
 JSON_ARRAY('SAP'), 0, 0, 0, ''),

('emp0105', '2026-07-22', 'EMP-1005', 'Ahmad Danial bin Kamarudin', 'Production Supervisor', 'Senior', 'Operation - Production',
 'Rosnah Yusof', 'danial.kamarudin@company.com', '012-3451005', 'Active', 1, '', 'Basic',
 JSON_ARRAY(), 0, 0, 0, ''),

('emp0106', '2026-07-25', 'EMP-1006', 'Lee Mei Ling', 'Compliance Officer', 'Executive', 'Operation - Compliance',
 'Farah Hanim', 'meiling.lee@company.com', '012-3451006', 'Active', 1, '', 'Standard',
 JSON_ARRAY('SAP'), 0, 0, 0, ''),

('emp0107', '2026-07-28', 'EMP-1007', 'Mohd Firdaus bin Salleh', 'Supply Chain Executive', 'Executive', 'Operation - Supply Chain',
 'Rosnah Yusof', 'firdaus.salleh@company.com', '012-3451007', 'Active', 1, '', 'Standard',
 JSON_ARRAY('SAP'), 0, 0, 0, ''),

('emp0108', '2026-08-01', 'EMP-1008', 'Chong Yi Xuan', 'Planning Executive', 'Executive', 'Operation - Planning',
 'Rosnah Yusof', 'yixuan.chong@company.com', '012-3451008', 'Active', 1, '', 'Basic',
 JSON_ARRAY('SAP'), 0, 0, 0, ''),

('emp0109', '2026-08-03', 'EMP-1009', 'Nur Syafiqah binti Othman', 'Quality Engineer', 'Executive', 'Operation - Quality',
 'Kamal Arif', 'syafiqah.othman@company.com', '012-3451009', 'Active', 1, '', 'Standard',
 JSON_ARRAY('Autocad'), 0, 0, 0, ''),

('emp0110', '2026-08-05', 'EMP-1010', 'Vijay a/l Ramesh', 'Facility Executive', 'Executive', 'Operation - Facility',
 'Rosnah Yusof', 'vijay.ramesh@company.com', '012-3451010', 'Active', 1, '', 'Basic',
 JSON_ARRAY(), 0, 0, 0, ''),

('emp0111', '2026-08-08', 'EMP-1011', 'Nor Aina binti Yaakob', 'Technical Support Engineer', 'Executive', 'Operation - Technical Support',
 'Kamal Arif', 'aina.yaakob@company.com', '012-3451011', 'Active', 1, '', 'Standard',
 JSON_ARRAY('VS Code 2026'), 0, 0, 0, ''),

('emp0112', '2026-08-10', 'EMP-1012', 'Koh Jun Wei', 'Manufacturing Engineer', 'Executive', 'Operation - Manufacturing Engineering',
 'Kamal Arif', 'junwei.koh@company.com', '012-3451012', 'Active', 1, '', 'Standard',
 JSON_ARRAY('Autocad','Creo3/11'), 0, 0, 0, ''),

('emp0113', '2026-08-12', 'EMP-1013', 'Siti Nurhaliza binti Kassim', 'Business Account Executive', 'Executive', 'Business Account Sales',
 'Faizal Ahmad', 'nurhaliza.kassim@company.com', '012-3451013', 'Active', 1, '', 'Standard',
 JSON_ARRAY('SAP'), 0, 0, 0, ''),

('emp0114', '2026-08-15', 'EMP-1014', 'Wong Kar Yee', 'Solutions Consultant', 'Executive', 'Application & Solution',
 'Faizal Ahmad', 'karyee.wong@company.com', '012-3451014', 'Active', 1, '', 'Standard',
 JSON_ARRAY('VS Code 2026'), 0, 0, 0, ''),

('emp0115', '2026-08-18', 'EMP-1015', 'Muhammad Aiman bin Zulkifli', 'Business Development Executive', 'Executive', 'Business Development',
 'Faizal Ahmad', 'aiman.zulkifli@company.com', '012-3451015', 'Active', 1, '', 'Standard',
 JSON_ARRAY('SAP'), 0, 0, 0, ''),

('emp0116', '2026-08-20', 'EMP-1016', 'Priya a/p Suresh', 'Mechanical Design Engineer', 'Executive', 'Product Development - Mechanical',
 'Kamal Arif', 'priya.suresh@company.com', '012-3451016', 'Active', 1, '', 'Standard',
 JSON_ARRAY('Solidwork','Creo3/11'), 0, 0, 0, ''),

('emp0117', '2026-08-22', 'EMP-1017', 'Lim Jia Hao', 'Electrical & Electronics Engineer', 'Executive', 'Product Development - Electrical & Electronics',
 'Kamal Arif', 'jiahao.lim@company.com', '012-3451017', 'Active', 1, '', 'Standard',
 JSON_ARRAY('Autocad'), 0, 0, 0, ''),

('emp0118', '2026-08-25', 'EMP-1018', 'Nur Fatin binti Azman', 'Software Engineer', 'Executive', 'Product Development - Software',
 'Kumar Selvam', 'fatin.azman@company.com', '012-3451018', 'Active', 1, '', 'Standard',
 JSON_ARRAY('VS Code 2026'), 0, 0, 0, ''),

('emp0119', '2026-08-28', 'EMP-1019', 'Chan Boon Hui', 'Product Engineer', 'Executive', 'Product Development - Product',
 'Kamal Arif', 'boonhui.chan@company.com', '012-3451019', 'Active', 1, '', 'Standard',
 JSON_ARRAY('Solidwork'), 0, 0, 0, ''),

('emp0120', '2026-09-01', 'EMP-1020', 'Amirul Hakim bin Roslan', 'Intern - Network Engineering', 'Intern', 'Internship',
 'Kumar Selvam', 'amirul.roslan@company.com', '012-3451020', 'Contract', 1, '', 'Basic',
 JSON_ARRAY('VS Code 2026'), 0, 0, 0, 'Internship placement, 6 months'),

('emp0121', '2026-09-05', 'EMP-1021', 'Grace Anak Robert', 'Intern - Marketing', 'Intern', 'Internship',
 'Faizal Ahmad', 'grace.robert@company.com', '012-3451021', 'Contract', 0, '', 'Basic',
 JSON_ARRAY(), 0, 0, 0, 'No laptop required, uses shared department unit'),

('emp0122', '2026-09-10', 'EMP-1022', 'To Be Confirmed', 'Pending Placement', '', 'Pending',
 '', '', '', 'Active', 1, '', 'Basic',
 JSON_ARRAY(), 0, 0, 0, 'Department not yet finalized by HR');
