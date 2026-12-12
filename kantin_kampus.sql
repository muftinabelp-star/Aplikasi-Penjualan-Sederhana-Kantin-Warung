-- ==========================================
-- DATABASE KANTIN KAMPUS
-- Import lewat phpMyAdmin (tab Import) atau: mysql -u root -p < kantin_kampus.sql
-- ==========================================

CREATE DATABASE IF NOT EXISTS kantin_kampus
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE kantin_kampus;

-- Hapus tabel lama (urutan dari anak ke induk)
DROP TABLE IF EXISTS detail_penjualan;
DROP TABLE IF EXISTS penjualan;
DROP TABLE IF EXISTS produk;
DROP TABLE IF EXISTS kategori_produk;
DROP TABLE IF EXISTS users;


-- ------------------------------------------
-- USERS (akun untuk login: pemilik / pembeli)
-- ------------------------------------------
CREATE TABLE users (
    id_user     INT AUTO_INCREMENT PRIMARY KEY,
    username    VARCHAR(50)  NOT NULL UNIQUE,
    password    VARCHAR(255) NOT NULL,          -- hasil password_hash(), bukan teks asli
    role        ENUM('pemilik', 'pembeli') NOT NULL DEFAULT 'pembeli',
    created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;


-- ------------------------------------------
-- KATEGORI PRODUK
-- ------------------------------------------
CREATE TABLE kategori_produk (
    id_kategori    INT AUTO_INCREMENT PRIMARY KEY,
    nama_kategori  VARCHAR(50) NOT NULL UNIQUE
) ENGINE=InnoDB;


-- ------------------------------------------
-- PRODUK
-- ------------------------------------------
CREATE TABLE produk (
    id_produk    INT AUTO_INCREMENT PRIMARY KEY,
    id_kategori  INT NOT NULL,
    kode_produk  VARCHAR(20)  NOT NULL UNIQUE,
    nama_produk  VARCHAR(100) NOT NULL,
    harga        DECIMAL(10,2) NOT NULL,
    stok         INT NOT NULL DEFAULT 0,
    gambar       VARCHAR(255) NULL,             -- tambahan: alamat file foto menu

    CONSTRAINT fk_produk_kategori
        FOREIGN KEY (id_kategori) REFERENCES kategori_produk(id_kategori)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,                     -- kategori yang dipakai produk tidak bisa dihapus

    CONSTRAINT chk_produk_harga CHECK (harga > 0),
    CONSTRAINT chk_produk_stok  CHECK (stok >= 0)
) ENGINE=InnoDB;


-- ------------------------------------------
-- PENJUALAN (header transaksi)
-- ------------------------------------------
CREATE TABLE penjualan (
    id_penjualan  INT AUTO_INCREMENT PRIMARY KEY,
    no_transaksi  VARCHAR(20) NOT NULL UNIQUE,
    tanggal       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    total         DECIMAL(12,2) NOT NULL,
    id_user       INT NULL,                     -- tambahan: pembeli yang login
    nama_pembeli  VARCHAR(50) NULL,             -- tambahan: salinan username saat transaksi
    bayar         DECIMAL(12,2) NOT NULL,       -- tambahan: uang yang dibayarkan
    kembalian     DECIMAL(12,2) NOT NULL DEFAULT 0,

    CONSTRAINT fk_penjualan_user
        FOREIGN KEY (id_user) REFERENCES users(id_user)
        ON UPDATE CASCADE
        ON DELETE SET NULL
) ENGINE=InnoDB;


-- ------------------------------------------
-- DETAIL PENJUALAN (isi transaksi)
-- ------------------------------------------
CREATE TABLE detail_penjualan (
    id_detail     INT AUTO_INCREMENT PRIMARY KEY,
    id_penjualan  INT NOT NULL,
    id_produk     INT NULL,                     -- NULL jika produknya kemudian dihapus
    nama_produk   VARCHAR(100) NOT NULL,        -- tambahan: salinan nama agar riwayat tetap utuh
    kode_produk   VARCHAR(20)  NOT NULL,        -- tambahan: salinan kode produk
    qty           INT NOT NULL,
    harga         DECIMAL(10,2) NOT NULL,
    subtotal      DECIMAL(12,2) NOT NULL,

    CONSTRAINT fk_detail_penjualan
        FOREIGN KEY (id_penjualan) REFERENCES penjualan(id_penjualan)
        ON UPDATE CASCADE
        ON DELETE CASCADE,                      -- reset penjualan ikut menghapus detailnya

    CONSTRAINT fk_detail_produk
        FOREIGN KEY (id_produk) REFERENCES produk(id_produk)
        ON UPDATE CASCADE
        ON DELETE SET NULL,

    CONSTRAINT chk_detail_qty CHECK (qty > 0)
) ENGINE=InnoDB;

CREATE INDEX idx_penjualan_tanggal ON penjualan(tanggal);


-- ==========================================
-- DATA AWAL
-- ==========================================

INSERT INTO kategori_produk (nama_kategori) VALUES
    ('Makanan'),
    ('Minuman');

INSERT INTO produk (id_kategori, kode_produk, nama_produk, harga, stok) VALUES
    (1, 'P001', 'Nasi Goreng', 15000, 10),
    (1, 'P002', 'Mie Goreng',  12000, 10),
    (1, 'P003', 'Ayam Geprek', 18000, 10),
    (2, 'P004', 'Es Teh',       5000, 15),
    (2, 'P005', 'Es Jeruk',     7000, 15);

-- Akun awal TIDAK diisi di sini karena password harus di-hash oleh PHP.
-- Jalankan buat_user_awal.php satu kali (lihat file tersebut).
