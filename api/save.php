<?php
header('Content-Type: application/json');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

$raw = file_get_contents('php://input');
$data = json_decode($raw, true);

if (!$data || !isset($data['slot'])) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid save payload']);
    exit;
}

$slot = preg_replace('/[^a-zA-Z0-9_-]/', '', $data['slot']);
$dir = __DIR__ . '/../saves';
if (!is_dir($dir)) {
    mkdir($dir, 0777, true);
}

$data['savedAt'] = date('c');
$filePath = $dir . '/' . $slot . '.json';

if (file_put_contents($filePath, json_encode($data, JSON_PRETTY_PRINT))) {
    echo json_encode(['status' => 'ok', 'slot' => $slot, 'savedAt' => $data['savedAt']]);
} else {
    http_response_code(500);
    echo json_encode(['error' => 'Failed to write save file']);
}