<?php
// API backend Kantin Kampus - PHP + MySQL (PDO)
session_start();
header('Content-Type: application/json; charset=utf-8');

try {
    require_once __DIR__ . '/koneksi.php';
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['ok'=>false,'message'=>'Koneksi database gagal. Pastikan database kantin_kampus sudah di-import dan MySQL Laragon aktif. Detail: '.$e->getMessage()]);
    exit;
}

function out($data, $code=200) {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}
function body() {
    $v = json_decode(file_get_contents('php://input'), true);
    return is_array($v) ? $v : [];
}
function authRequired() {
    if (empty($_SESSION['user'])) out(['ok'=>false,'message'=>'Silakan login kembali.'],401);
}
function ownerRequired() {
    authRequired();
    if ($_SESSION['user']['role'] !== 'pemilik') out(['ok'=>false,'message'=>'Akses hanya untuk pemilik.'],403);
}
// Fungsi untuk Kasir & Pembeli (Transaksi)
function kasirRequired() {
    authRequired();
    if ($_SESSION['user']['role'] !== 'pemilik' && $_SESSION['user']['role'] !== 'kasir' && $_SESSION['user']['role'] !== 'pembeli') {
        out(['ok'=>false,'message'=>'Akses ditolak.'],403);
    }
}
// Fungsi khusus Kasir/Pemilik (Kelola Produk & Kategori)
function adminKasirRequired() {
    authRequired();
    if ($_SESSION['user']['role'] !== 'pemilik' && $_SESSION['user']['role'] !== 'kasir') {
        out(['ok'=>false,'message'=>'Akses hanya untuk Kasir atau Pemilik.'],403);
    }
}

// Buat akun awal satu kali
$seed = [
    ['Abel','Abel','pemilik'],
    ['kasir1','kasir1','kasir']
];
$count = (int)$pdo->query("SELECT COUNT(*) FROM users")->fetchColumn();
if ($count === 0) {
    $ins = $pdo->prepare("INSERT INTO users(username,password,role) VALUES(?,?,?)");
    foreach ($seed as $u) $ins->execute([$u[0], password_hash($u[1], PASSWORD_DEFAULT), $u[2]]);
}

$action = $_GET['action'] ?? '';
$data = body();

try {
    switch ($action) {
        case 'login':
            $username = trim($data['username'] ?? '');
            $password = (string)($data['password'] ?? '');
            $q = $pdo->prepare("SELECT id_user,username,password,role FROM users WHERE LOWER(username)=LOWER(?) LIMIT 1");
            $q->execute([$username]);
            $u = $q->fetch();
            if (!$u || !password_verify($password, $u['password'])) out(['ok'=>false,'message'=>'Username atau password salah!'],401);
            session_regenerate_id(true);
            
            $_SESSION['user'] = ['id'=>(int)$u['id_user'],'username'=>$u['username'],'role'=>$u['role']];
            out(['ok'=>true,'user'=>$_SESSION['user']]);
            
        case 'register':
            $username = trim($data['username'] ?? '');
            $password = (string)($data['password'] ?? '');
            if (mb_strlen($username) < 3 || mb_strlen($password) < 4) out(['ok'=>false,'message'=>'Username minimal 3 karakter dan password minimal 4 karakter.'],422);
            $q=$pdo->prepare("SELECT id_user FROM users WHERE LOWER(username)=LOWER(?)");
            $q->execute([$username]);
            if ($q->fetch()) out(['ok'=>false,'message'=>'Username sudah dipakai.'],409);
            $q=$pdo->prepare("INSERT INTO users(username,password,role) VALUES(?,?, 'pembeli')");
            $q->execute([$username,password_hash($password,PASSWORD_DEFAULT)]);
            out(['ok'=>true,'message'=>'Akun berhasil dibuat. Silakan login.']);
            
        case 'me':
            out(['ok'=>true,'user'=>$_SESSION['user'] ?? null]);
            
        case 'logout':
            $_SESSION=[];
            if (ini_get('session.use_cookies')) {
                $p=session_get_cookie_params();
                setcookie(session_name(),'',time()-42000,$p['path'],$p['domain'],$p['secure'],$p['httponly']);
            }
            session_destroy();
            out(['ok'=>true]);

        case 'init':
            kasirRequired(); // Pembeli, Kasir, dan Pemilik boleh akses data
            $cats=$pdo->query("SELECT id_kategori AS id,nama_kategori AS nama FROM kategori_produk ORDER BY id_kategori")->fetchAll();
            $prods=$pdo->query("SELECT p.id_produk AS id,p.kode_produk AS kode,p.nama_produk AS nama,p.id_kategori AS kategori_id,p.harga,p.stok,p.gambar,k.nama_kategori AS kategori FROM produk p JOIN kategori_produk k ON k.id_kategori=p.id_kategori ORDER BY p.id_produk")->fetchAll();
            foreach($prods as &$p) { $p['harga']=(float)$p['harga']; $p['stok']=(int)$p['stok']; }
            unset($p);
            $tx=$pdo->query("SELECT id_penjualan AS id,no_transaksi AS nomor,tanggal,id_user AS pembeli_id,nama_pembeli AS pembeli,total,bayar,kembalian FROM penjualan ORDER BY id_penjualan DESC")->fetchAll();
            foreach($tx as &$t) {
                $t['total']=(float)$t['total']; $t['bayar']=(float)$t['bayar']; $t['kembalian']=(float)$t['kembalian'];
                $q=$pdo->prepare("SELECT kode_produk AS kode,nama_produk AS nama,harga,qty FROM detail_penjualan WHERE id_penjualan=?");
                $q->execute([$t['id']]); $t['items']=$q->fetchAll();
                foreach($t['items'] as &$it) { $it['harga']=(float)$it['harga']; $it['qty']=(int)$it['qty']; } unset($it);
            }
            unset($t);
            out(['ok'=>true,'categories'=>$cats,'products'=>$prods,'transactions'=>$tx,'user'=>$_SESSION['user']]);

        case 'user_add_kasir':
            ownerRequired();
            $u = trim($data['username'] ?? '');
            $p = (string)($data['password'] ?? '');
            if (mb_strlen($u) < 3 || mb_strlen($p) < 4) out(['ok'=>false,'message'=>'Username min 3, password min 4 karakter.'],422);
            $q = $pdo->prepare("SELECT id_user FROM users WHERE LOWER(username)=LOWER(?)");
            $q->execute([$u]);
            if ($q->fetch()) out(['ok'=>false,'message'=>'Username sudah dipakai.'],409);
            $q = $pdo->prepare("INSERT INTO users(username,password,role) VALUES(?,?, 'kasir')");
            $q->execute([$u, password_hash($p, PASSWORD_DEFAULT)]);
            out(['ok'=>true]);

        case 'category_add':
            adminKasirRequired(); // Hanya Kasir/Pemilik
            $name=trim($data['nama']??'');
            if ($name==='') out(['ok'=>false,'message'=>'Nama kategori wajib diisi.'],422);
            $q=$pdo->prepare("INSERT INTO kategori_produk(nama_kategori) VALUES(?)"); $q->execute([$name]);
            out(['ok'=>true]);
            
        case 'category_edit':
            adminKasirRequired();
            $id=(int)($data['id']??0); $name=trim($data['nama']??'');
            if ($name==='' || !$id) out(['ok'=>false,'message'=>'Data kategori tidak valid.'],422);
            $q=$pdo->prepare("UPDATE kategori_produk SET nama_kategori=? WHERE id_kategori=?"); $q->execute([$name,$id]);
            out(['ok'=>true]);
            
        case 'category_delete':
            adminKasirRequired();
            $id=(int)($data['id']??0);
            if (!$id) out(['ok'=>false,'message'=>'ID kategori tidak valid.'],422);
            $q=$pdo->prepare("SELECT COUNT(*) FROM produk WHERE id_kategori=?"); $q->execute([$id]);
            if ((int)$q->fetchColumn()>0) out(['ok'=>false,'message'=>'Kategori masih digunakan produk.'],409);
            $q=$pdo->prepare("DELETE FROM kategori_produk WHERE id_kategori=?"); $q->execute([$id]);
            out(['ok'=>true]);

        case 'product_add':
            adminKasirRequired();
            $isForm = !empty($_POST);
            $src = $isForm ? $_POST : $data;
            $kode=trim($src['kode']??''); $nama=trim($src['nama']??'');
            $kat=(int)($src['kategori_id']??0); $harga=(float)($src['harga']??0); $stok=(int)($src['stok']??-1);
            if (!$kode || !$nama || !$kat || $harga<=0 || $stok<0) out(['ok'=>false,'message'=>'Data produk belum lengkap atau tidak valid.'],422);

            $gambar = null;
            if (isset($_FILES['gambar']) && $_FILES['gambar']['error'] === UPLOAD_ERR_OK) {
                $ext = strtolower(pathinfo($_FILES['gambar']['name'], PATHINFO_EXTENSION));
                if (in_array($ext, ['jpg','jpeg','png','gif','webp'])) {
                    $dir = __DIR__ . '/uploads';
                    if (!is_dir($dir)) mkdir($dir, 0777, true);
                    $filename = 'produk_' . time() . '_' . bin2hex(random_bytes(4)) . '.' . $ext;
                    if (move_uploaded_file($_FILES['gambar']['tmp_name'], $dir . '/' . $filename)) {
                        $gambar = 'uploads/' . $filename;
                    }
                }
            }
            try {
                $q=$pdo->prepare("INSERT INTO produk(kode_produk,nama_produk,id_kategori,harga,stok,gambar) VALUES(?,?,?,?,?,?)");
                $q->execute([$kode,$nama,$kat,$harga,$stok,$gambar]);
            } catch (PDOException $e) {
                if ($e->getCode() === '23000') out(['ok'=>false,'message'=>'Kode produk sudah digunakan.'],409);
                throw $e;
            }
            out(['ok'=>true]);
            
        case 'product_edit':
            adminKasirRequired();
            $isForm = !empty($_POST);
            $src = $isForm ? $_POST : $data;
            $id=(int)($src['id']??0); $nama=trim($src['nama']??'');
            $harga=(float)($src['harga']??0); $stok=(int)($src['stok']??-1);
            if (!$id || !$nama || $harga<=0 || $stok<0) out(['ok'=>false,'message'=>'Nama, harga, atau stok tidak valid.'],422);

            $q=$pdo->prepare("SELECT gambar FROM produk WHERE id_produk=?"); $q->execute([$id]); $gambarLama=$q->fetchColumn();
            
            $gambarBaru = null;
            if (isset($_FILES['gambar']) && $_FILES['gambar']['error'] === UPLOAD_ERR_OK) {
                $ext = strtolower(pathinfo($_FILES['gambar']['name'], PATHINFO_EXTENSION));
                if (in_array($ext, ['jpg','jpeg','png','gif','webp'])) {
                    $dir = __DIR__ . '/uploads';
                    if (!is_dir($dir)) mkdir($dir, 0777, true);
                    $filename = 'produk_' . time() . '_' . bin2hex(random_bytes(4)) . '.' . $ext;
                    if (move_uploaded_file($_FILES['gambar']['tmp_name'], $dir . '/' . $filename)) {
                        $gambarBaru = 'uploads/' . $filename;
                    }
                }
            }

            if ($gambarBaru) {
                $q=$pdo->prepare("UPDATE produk SET nama_produk=?,harga=?,stok=?,gambar=? WHERE id_produk=?");
                $q->execute([$nama,$harga,$stok,$gambarBaru,$id]);
                if ($gambarLama && file_exists(__DIR__ . '/' . $gambarLama)) @unlink(__DIR__ . '/' . $gambarLama);
            } else {
                $q=$pdo->prepare("UPDATE produk SET nama_produk=?,harga=?,stok=? WHERE id_produk=?");
                $q->execute([$nama,$harga,$stok,$id]);
            }
            out(['ok'=>true]);
            
        case 'product_delete':
            adminKasirRequired();
            $id=(int)($data['id']??0);
            if(!$id) out(['ok'=>false,'message'=>'ID tidak valid.'],422);
            $q=$pdo->prepare("DELETE FROM produk WHERE id_produk=?"); $q->execute([$id]);
            out(['ok'=>true]);

        case 'checkout':
            kasirRequired(); // Pembeli, Kasir, dan Pemilik boleh checkout
            $items=$data['items']??[]; $bayar=(float)($data['bayar']??0);
            if (!$items || $bayar<=0) out(['ok'=>false,'message'=>'Keranjang kosong atau pembayaran tidak valid.'],422);
            $pdo->beginTransaction();
            $total=0; $verified=[];
            foreach($items as $it) {
                $q=$pdo->prepare("SELECT id_produk AS id,kode_produk AS kode,nama_produk AS nama,harga,stok FROM produk WHERE kode_produk=? FOR UPDATE");
                $q->execute([$it['kode']??'']); $p=$q->fetch();
                $qty=(int)($it['qty']??0);
                if (!$p || $qty<1 || $qty>(int)$p['stok']) throw new Exception('Stok produk '.($it['nama']??'').' tidak mencukupi.');
                $p['qty']=$qty; $p['subtotal']=(float)$p['harga']*$qty; $total+=$p['subtotal']; $verified[]=$p;
            }
            if ($bayar<$total) throw new Exception('Uang pembayaran kurang.');
            $nomor='TRX'.date('YmdHis').random_int(100,999);
            $kembalian=$bayar-$total;
            $q=$pdo->prepare("INSERT INTO penjualan(no_transaksi,id_user,nama_pembeli,total,bayar,kembalian) VALUES(?,?,?,?,?,?)");
            $q->execute([$nomor,$_SESSION['user']['id'],$_SESSION['user']['username'],$total,$bayar,$kembalian]);
            $trxId=(int)$pdo->lastInsertId();
            $detail=$pdo->prepare("INSERT INTO detail_penjualan(id_penjualan,id_produk,kode_produk,nama_produk,harga,qty,subtotal) VALUES(?,?,?,?,?,?,?)");
            $stock=$pdo->prepare("UPDATE produk SET stok=stok-? WHERE id_produk=?");
            foreach($verified as $p) {
                $detail->execute([$trxId,$p['id'],$p['kode'],$p['nama'],$p['harga'],$p['qty'],$p['subtotal']]);
                $stock->execute([$p['qty'],$p['id']]);
            }
            $pdo->commit();
            out(['ok'=>true,'transaction'=>['nomor'=>$nomor,'tanggal'=>date('Y-m-d H:i:s'),'pembeli'=>$_SESSION['user']['username'],'items'=>array_map(function($p){return ['kode'=>$p['kode'],'nama'=>$p['nama'],'harga'=>(float)$p['harga'],'qty'=>$p['qty']];},$verified),'total'=>$total,'bayar'=>$bayar,'kembalian'=>$kembalian]]);
            
        case 'reset_sales':
            ownerRequired();
            $restore = !empty($data['restore_stock']);
            $pdo->beginTransaction();
            if ($restore) {
                $pdo->exec("UPDATE produk p JOIN (SELECT id_produk,SUM(qty) qty FROM detail_penjualan WHERE id_produk IS NOT NULL GROUP BY id_produk) d ON d.id_produk=p.id_produk SET p.stok=p.stok+d.qty");
            }
            $pdo->exec("DELETE FROM penjualan");
            $pdo->commit();
            out(['ok'=>true]);
            
        default:
            out(['ok'=>false,'message'=>'Aksi API tidak dikenal.'],404);
    }
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    $msg=$e instanceof PDOException ? 'Data gagal disimpan. Periksa apakah kode/nama sudah digunakan.' : $e->getMessage();
    out(['ok'=>false,'message'=>$msg],400);
}