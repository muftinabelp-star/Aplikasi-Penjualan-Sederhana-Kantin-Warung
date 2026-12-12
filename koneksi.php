<?php
// Koneksi database bersama untuk seluruh file PHP Kantin Kampus.
$host = '127.0.0.1';
$db   = 'kantin_kampus';
$user = 'root';
$pass = ''; // Ubah jika MySQL Laragon Anda memakai password.

try {
    $pdo = new PDO(
        "mysql:host={$host};dbname={$db};charset=utf8mb4",
        $user,
        $pass,
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]
    );
} catch (PDOException $e) {
    // Jika koneksi gagal, tampilkan pesan error yang rapi
    header('Content-Type: application/json');
    echo json_encode(['ok' => false, 'message' => 'Koneksi database gagal: ' . $e->getMessage()]);
    exit;
}