<?php
require_once __DIR__ . '/player.php';
header('Content-Type: application/json');

$playerId = get_player_id();
$slot = isset($_GET['slot']) ? preg_replace('/[^a-zA-Z0-9_-]/', '', $_GET['slot']) : 'slot_1';
if ($slot === '') {
    $slot = 'slot_1';
}

$filePath = __DIR__ . '/../saves/' . $playerId . '/' . $slot . '.json';

if (!file_exists($filePath)) {
    http_response_code(404);
    echo json_encode(['error' => 'Save slot not found']);
    exit;
}

echo file_get_contents($filePath);