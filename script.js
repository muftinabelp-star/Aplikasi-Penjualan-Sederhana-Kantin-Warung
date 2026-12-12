// ==========================================
// KONFIGURASI API
// ==========================================
const API = "api.php";

async function panggilApi(aksi, opsi) {
    opsi = opsi || {};
    const url = API + "?action=" + encodeURIComponent(aksi);

    let config = { method: "GET", credentials: "same-origin" };

    if (opsi.body instanceof FormData) {
        config.method = "POST";
        config.body = opsi.body;
    } else if (opsi.body !== undefined) {
        config.method = "POST";
        config.headers = { "Content-Type": "application/json" };
        config.body = JSON.stringify(opsi.body);
    }

    try {
        const respons = await fetch(url, config);
        const json = await respons.json();
        return {
            sukses: json.ok === true,
            pesan: json.message || "",
            ...json
        };
    } catch (e) {
        return { sukses: false, pesan: "Tidak dapat terhubung ke server!" };
    }
}

// ==========================================
// DATA
// ==========================================
let kategori = [];
let produk = [];
let transaksi = [];
let keranjang = [];
let userAktif = null;

async function muatData() {
    let hasil = await panggilApi("init");
    if (!hasil.sukses) {
        notif(hasil.pesan || "Gagal memuat data dari server!");
        return false;
    }

    kategori = (hasil.categories || []).map(k => ({ id: Number(k.id), nama: k.nama }));
    produk = (hasil.products || []).map(p => ({
        id: Number(p.id), kode: p.kode, nama: p.nama, kategori: p.kategori,
        kategori_id: Number(p.kategori_id), harga: Number(p.harga), stok: Number(p.stok), gambar: p.gambar
    }));
    transaksi = (hasil.transactions || []).map(t => {
        t.total = Number(t.total); t.bayar = Number(t.bayar); t.kembalian = Number(t.kembalian);
        t.items = (t.items || []).map(it => ({ kode: it.kode, nama: it.nama, harga: Number(it.harga), qty: Number(it.qty) }));
        return t;
    });
    return true;
}

async function segarkan() {
    await muatData();
    tampilkanSemua();
}

// ==========================================
// LOGIN & HAK AKSES
// ==========================================
const aksesHalaman = {
    pemilik: ["laporan"], 
    kasir: ["kategori", "produk", "transaksi", "riwayat"],
    pembeli: ["transaksi"] // Pembeli HANYA bisa akses menu transaksi (membeli)
};

async function login() {
    let username = document.getElementById("username").value.trim();
    let password = document.getElementById("password").value.trim();
    let pesan = document.getElementById("loginError");
    pesan.classList.remove("sukses");

    if (username === "" || password === "") {
        pesan.innerText = "Username dan password wajib diisi!";
        return;
    }

    let hasil = await panggilApi("login", { body: { username, password } });

    if (!hasil.sukses) {
        pesan.innerText = hasil.pesan || "Username atau password salah!";
        return;
    }

    masukAplikasi({
        username: hasil.user.username,
        role: hasil.user.role
    });
}

function tampilkanRegister() {
    document.getElementById("loginBox").style.display = "none";
    document.getElementById("registerBox").style.display = "block";
    document.getElementById("registerError").innerText = "";
    document.getElementById("registerError").classList.remove("sukses");
    document.getElementById("regUsername").focus();
}

function tampilkanLogin() {
    document.getElementById("registerBox").style.display = "none";
    document.getElementById("loginBox").style.display = "block";
    document.getElementById("regUsername").value = "";
    document.getElementById("regPassword").value = "";
    document.getElementById("regPassword2").value = "";
    document.getElementById("registerError").innerText = "";
}

async function daftar() {
    let username = document.getElementById("regUsername").value.trim();
    let password = document.getElementById("regPassword").value.trim();
    let ulangi = document.getElementById("regPassword2").value.trim();
    let pesan = document.getElementById("registerError");
    pesan.classList.remove("sukses");

    if (username === "" || password === "" || ulangi === "") {
        pesan.innerText = "Semua kolom wajib diisi!"; return;
    }
    if (username.length < 3) { pesan.innerText = "Username minimal 3 karakter!"; return; }
    if (password.length < 4) { pesan.innerText = "Password minimal 4 karakter!"; return; }
    if (password !== ulangi) { pesan.innerText = "Konfirmasi password tidak sama!"; return; }

    let hasil = await panggilApi("register", { body: { username, password } });

    if (!hasil.sukses) {
        pesan.innerText = hasil.pesan || "Gagal membuat akun!";
        return;
    }

    tampilkanLogin();
    document.getElementById("username").value = username;
    document.getElementById("password").value = "";

    let info = document.getElementById("loginError");
    info.innerText = "Akun berhasil dibuat! Silakan login.";
    info.classList.add("sukses");
    document.getElementById("password").focus();
}

function masukAplikasi(user) {
    userAktif = user;
    document.getElementById("loginPage").style.display = "none";
    document.getElementById("app").style.display = "block";
    document.getElementById("loginError").innerText = "";
    document.getElementById("namaUser").innerText = user.username;
    document.getElementById("roleUser").innerText = user.role;
    aturMenuSesuaiRole();
    
    // Arahkan ke halaman awal sesuai role
    if (user.role === "pemilik") {
        showPage("laporan");
    } else if (user.role === "kasir") {
        showPage("transaksi"); // Kasir langsung ke transaksi
    } else {
        showPage("transaksi"); // Pembeli langsung ke transaksi (membeli)
    }
}

function aturMenuSesuaiRole() {
    document.querySelectorAll("nav button[data-role]").forEach(function (btn) {
        let roleBtn = btn.getAttribute("data-role");
        // Tampilkan hanya jika role tombol sama dengan role user yang login
        btn.style.display = (roleBtn === userAktif.role) ? "" : "none";
    });
}

async function logout() {
    await panggilApi("logout", { body: {} });

    userAktif = null;
    keranjang = [];
    kategori = [];
    produk = [];
    transaksi = [];

    document.getElementById("app").style.display = "none";
    document.getElementById("loginPage").style.display = "flex";
    document.getElementById("username").value = "";
    document.getElementById("password").value = "";
    document.getElementById("loginError").innerText = "";
    document.getElementById("loginError").classList.remove("sukses");
    tampilkanLogin();
    document.getElementById("uangBayar").value = "";
    document.getElementById("hasilBayar").innerText = "";
    tutupStruk();
}

// ==========================================
// NAVIGASI
// ==========================================
async function showPage(namaPage) {
    if (!userAktif) return;
    if (!aksesHalaman[userAktif.role].includes(namaPage)) {
        notif("Anda tidak memiliki akses ke halaman ini!");
        return;
    }

    document.querySelectorAll(".page").forEach(p => p.style.display = "none");
    document.getElementById(namaPage).style.display = "block";

    await segarkan();
}

// ==========================================
// DIALOG FORM
// ==========================================
let aksiFormSimpan = null;

function bukaForm(judul, fields, onSimpan, labelTombol) {
    let html = "<h3>" + escapeHtml(judul) + "</h3>";

    fields.forEach(function (f, i) {
        html += `
            <label class="form-label" for="formField${i}">${escapeHtml(f.label)}</label>
            <input class="form-input" id="formField${i}" type="${f.type || "text"}"
                ${f.type === "file" ? 'accept="image/*"' : 'value="' + escapeHtml(f.value === undefined ? "" : f.value) + '"'}
                ${f.placeholder ? 'placeholder="' + escapeHtml(f.placeholder) + '"' : ""}>
        `;
    });

    html += '<p id="formError" class="form-error"></p>';

    document.getElementById("formIsi").innerHTML = html;
    document.getElementById("formSimpanBtn").innerText = labelTombol || "Simpan";

    let sedangProses = false;

    aksiFormSimpan = async function () {
        if (sedangProses) return;

        let values = fields.map(function (f, i) {
            let el = document.getElementById("formField" + i);
            return f.type === "file" ? (el.files[0] || null) : el.value;
        });

        sedangProses = true;
        let pesan = await onSimpan(values);
        sedangProses = false;

        if (typeof pesan === "string") {
            let el = document.getElementById("formError");
            if (el) el.innerText = pesan;
            return;
        }
        tutupForm();
    };

    document.getElementById("formModal").style.display = "flex";
    let pertama = document.getElementById("formField0");
    if (pertama) pertama.focus();
}

function submitForm() { if (aksiFormSimpan) aksiFormSimpan(); }
function tutupForm() {
    aksiFormSimpan = null;
    document.getElementById("formModal").style.display = "none";
}

function konfirmasi(pertanyaan, onYa, labelTombol) {
    bukaForm(pertanyaan, [], function () { return onYa(); }, labelTombol || "Ya");
}

let timerNotif = null;
function notif(pesan) {
    let el = document.getElementById("notifBox");
    if (!el) {
        el = document.createElement("div");
        el.id = "notifBox";
        document.body.appendChild(el);
    }
    el.innerText = pesan;
    el.style.display = "block";
    clearTimeout(timerNotif);
    timerNotif = setTimeout(() => { el.style.display = "none"; }, 3500);
}

// ==========================================
// FOTO PRODUK
// ==========================================
const MAKS_UKURAN_FOTO = 2 * 1024 * 1024;

function cekGambar(file) {
    if (!file) return null;
    if (!file.type.startsWith("image/")) return "File harus berupa gambar!";
    if (file.size > MAKS_UKURAN_FOTO) return "Ukuran foto maksimal 2 MB!";
    return null;
}

function tampilFoto(item) {
    if (item.gambar) {
        return '<img class="foto-produk" src="' + escapeHtml(item.gambar) + '" alt="' + escapeHtml(item.nama) + '">';
    }
    return '<div class="foto-kosong">🍽️</div>';
}

// ==========================================
// TAMBAH KASIR (Khusus Pemilik)
// ==========================================
async function tambahKasir() {
    if (userAktif.role !== 'pemilik') return;
    
    bukaForm("Tambah Akun Kasir Baru", [
        { label: "Username Kasir Baru", value: "" },
        { label: "Password (min 4 karakter)", value: "", type: "password" }
    ], async function (v) {
        if (v[0].trim() === "" || v[1] === "") return "Semua kolom wajib diisi!";
        
        let hasil = await panggilApi("user_add_kasir", {
            body: { username: v[0].trim(), password: v[1] }
        });
        
        if (!hasil.sukses) return hasil.pesan || "Gagal menambah kasir!";
        notif("Akun kasir berhasil dibuat!");
    });
}

// ==========================================
// KATEGORI
// ==========================================
async function tambahKategori() {
    let nama = document.getElementById("namaKategori").value.trim();
    if (nama === "") { notif("Nama kategori harus diisi!"); return; }
    if (kategori.some(k => k.nama.toLowerCase() === nama.toLowerCase())) {
        notif("Kategori sudah ada!"); return;
    }

    let hasil = await panggilApi("category_add", { body: { nama: nama } });
    if (!hasil.sukses) { notif(hasil.pesan || "Gagal menambah kategori!"); return; }

    document.getElementById("namaKategori").value = "";
    await segarkan();
    notif("Kategori berhasil ditambahkan!");
}

function tampilkanKategori() {
    let tabel = document.getElementById("tabelKategori");
    if (!tabel) return;
    tabel.innerHTML = "";

    kategori.forEach(function (k, index) {
        tabel.innerHTML += `
            <tr>
                <td>${index + 1}</td>
                <td>${escapeHtml(k.nama)}</td>
                <td>
                    <button onclick="editKategori(${index})">Edit</button>
                    <button onclick="hapusKategori(${index})">Hapus</button>
                </td>
            </tr>
        `;
    });
}

function editKategori(index) {
    let item = kategori[index];
    bukaForm("Edit Kategori", [{ label: "Nama kategori baru", value: item.nama }], async function (v) {
        let namaBaru = v[0].trim();
        if (namaBaru === "") return "Nama kategori harus diisi!";
        let hasil = await panggilApi("category_edit", { body: { id: item.id, nama: namaBaru } });
        if (!hasil.sukses) return hasil.pesan || "Gagal mengubah kategori!";
        await segarkan();
    });
}

function hapusKategori(index) {
    let item = kategori[index];
    let digunakan = produk.some(p => p.kategori_id === item.id);
    if (digunakan) { notif("Kategori tidak bisa dihapus karena masih digunakan produk!"); return; }

    konfirmasi('Hapus kategori "' + item.nama + '"?', async function () {
        let hasil = await panggilApi("category_delete", { body: { id: item.id } });
        if (!hasil.sukses) return hasil.pesan || "Gagal menghapus kategori!";
        await segarkan();
        notif("Kategori berhasil dihapus!");
    }, "Ya, Hapus");
}

function isiSelectKategori() {
    let select = document.getElementById("kategoriProduk");
    if (!select) return;
    let dipilih = select.value;
    select.innerHTML = "";
    kategori.forEach(function (k) {
        select.innerHTML += `<option value="${k.id}">${escapeHtml(k.nama)}</option>`;
    });
    if (dipilih) select.value = dipilih;
}

// ==========================================
// PRODUK
// ==========================================
async function tambahProduk() {
    let kode = document.getElementById("kodeProduk").value.trim();
    let nama = document.getElementById("namaProduk").value.trim();
    let kat = document.getElementById("kategoriProduk").value;
    let harga = Number(document.getElementById("hargaProduk").value);
    let stok = Number(document.getElementById("stokProduk").value);

    if (kode === "" || nama === "" || kat === "" || harga <= 0 || stok < 0) {
        notif("Data produk belum lengkap atau tidak valid!"); return;
    }
    if (produk.some(p => p.kode === kode)) { notif("Kode produk sudah digunakan!"); return; }

    let berkas = document.getElementById("gambarProduk").files[0];
    let errorGambar = cekGambar(berkas);
    if (errorGambar) { notif(errorGambar); return; }

    let data = new FormData();
    data.append("kode", kode);
    data.append("nama", nama);
    data.append("kategori_id", Number(kat));
    data.append("harga", harga);
    data.append("stok", stok);
    if (berkas) data.append("gambar", berkas);

    let hasil = await panggilApi("product_add", { body: data });

    if (!hasil.sukses) { notif(hasil.pesan || "Gagal menambah produk!"); return; }

    document.getElementById("kodeProduk").value = "";
    document.getElementById("namaProduk").value = "";
    document.getElementById("hargaProduk").value = "";
    document.getElementById("stokProduk").value = "";
    document.getElementById("gambarProduk").value = "";

    await segarkan();
    notif("Produk berhasil ditambahkan!");
}

function tampilkanProduk() {
    let tabel = document.getElementById("tabelProduk");
    if (!tabel) return;
    let keyword = document.getElementById("cariProduk").value.toLowerCase();
    tabel.innerHTML = "";

    produk.forEach(function (item, index) {
        let cocok = item.kode.toLowerCase().includes(keyword) || item.nama.toLowerCase().includes(keyword) || (item.kategori || "").toLowerCase().includes(keyword);
        if (cocok) {
            tabel.innerHTML += `
                <tr>
                    <td>${tampilFoto(item)}</td>
                    <td>${escapeHtml(item.kode)}</td>
                    <td>${escapeHtml(item.nama)}</td>
                    <td>${escapeHtml(item.kategori)}</td>
                    <td>${formatRupiah(item.harga)}</td>
                    <td>${item.stok}</td>
                    <td>
                        <button onclick="editProduk(${index})">Edit</button>
                        <button onclick="hapusProduk(${index})">Hapus</button>
                    </td>
                </tr>
            `;
        }
    });
}

function editProduk(index) {
    let item = produk[index];
    bukaForm("Edit Produk (" + item.kode + ")", [
        { label: "Nama produk", value: item.nama },
        { label: "Harga", value: item.harga, type: "number" },
        { label: "Stok", value: item.stok, type: "number" },
        { label: "Ganti foto (opsional)", type: "file" },
        { label: "Hapus foto yang ada? Ketik YA", value: "", placeholder: "YA / kosong" }
    ], async function (v) {
        let nama = v[0].trim(); let harga = Number(v[1]); let stok = Number(v[2]);
        if (nama === "") return "Nama produk harus diisi!";
        if (v[1] === "" || v[2] === "" || isNaN(harga) || isNaN(stok) || harga <= 0 || stok < 0) return "Harga atau stok tidak valid!";
        
        let errorGambar = cekGambar(v[3]); if (errorGambar) return errorGambar;
        let hapusFoto = v[4].trim().toUpperCase() === "YA";

        let data = new FormData();
        data.append("id", item.id); data.append("nama", nama); data.append("harga", harga); data.append("stok", stok);
        data.append("hapus_gambar", hapusFoto ? "1" : "0");
        if (v[3]) data.append("gambar", v[3]);

        let hasil = await panggilApi("product_edit", { body: data });
        if (!hasil.sukses) return hasil.pesan || "Gagal mengubah produk!";
        await segarkan(); notif("Produk berhasil diubah!");
    });
}

function hapusProduk(index) {
    let item = produk[index];
    konfirmasi('Hapus produk "' + item.nama + '"?', async function () {
        let hasil = await panggilApi("product_delete", { body: { id: item.id } });
        if (!hasil.sukses) return hasil.pesan || "Gagal menghapus produk!";
        await segarkan(); notif("Produk berhasil dihapus!");
    }, "Ya, Hapus");
}

// ==========================================
// TRANSAKSI
// ==========================================
function tampilkanTransaksiProduk() {
    let container = document.getElementById("tabelTransaksiProduk");
    let filterContainer = document.getElementById("kategoriFilter");
    if (!container || !filterContainer) return;

    let kategoriAktif = window.kategoriAktif || "semua";
    filterContainer.innerHTML = `<button class="btn-kategori ${kategoriAktif === 'semua' ? 'aktif' : ''}" onclick="filterKategori('semua')">Semua Menu</button>`;
    kategori.forEach(k => {
        filterContainer.innerHTML += `<button class="btn-kategori ${kategoriAktif === k.nama ? 'aktif' : ''}" onclick="filterKategori('${k.nama}')">${escapeHtml(k.nama)}</button>`;
    });

    container.innerHTML = "";
    produk.forEach(function (item, index) {
        if (kategoriAktif !== "semua" && item.kategori !== kategoriAktif) return;
        container.innerHTML += `
            <div class="kartu-produk">
                <div class="kartu-gambar">${tampilFoto(item)}</div>
                <div class="kartu-detail">
                    <h4>${escapeHtml(item.nama)}</h4>
                    <p class="kartu-kategori">${escapeHtml(item.kategori)}</p>
                    <p class="kartu-harga">${formatRupiah(item.harga)}</p>
                    <p class="kartu-stok">Sisa Stok: ${item.stok}</p>
                    <button class="btn-tambah-keranjang" onclick="tambahKeranjang(${index})" ${item.stok <= 0 ? "disabled" : ""}>
                        ${item.stok <= 0 ? "Habis" : "+ Tambah"}
                    </button>
                </div>
            </div>
        `;
    });
}

function filterKategori(namaKategori) { window.kategoriAktif = namaKategori; tampilkanTransaksiProduk(); }

function tambahKeranjang(index) {
    let item = produk[index];
    let ada = keranjang.find(x => x.kode === item.kode);
    if (ada) { if (ada.qty >= item.stok) { notif("Jumlah melebihi stok!"); return; } ada.qty++; }
    else { keranjang.push({ kode: item.kode, nama: item.nama, harga: item.harga, qty: 1 }); }
    tampilkanKeranjang();
}

function hitungTotalKeranjang() { let total = 0; keranjang.forEach(item => { total += item.harga * item.qty; }); return total; }

function tampilkanKeranjang() {
    let tabel = document.getElementById("tabelKeranjang");
    if (!tabel) return;
    tabel.innerHTML = "";
    keranjang.forEach(function (item, index) {
        tabel.innerHTML += `
            <tr>
                <td>${escapeHtml(item.nama)}</td>
                <td>${formatRupiah(item.harga)}</td>
                <td><button onclick="kurangQty(${index})">-</button> ${item.qty} <button onclick="tambahQty(${index})">+</button></td>
                <td>${formatRupiah(item.harga * item.qty)}</td>
                <td><button onclick="hapusKeranjang(${index})">Hapus</button></td>
            </tr>
        `;
    });
    let total = hitungTotalKeranjang();
    if(document.getElementById("totalKeranjang")) document.getElementById("totalKeranjang").innerText = formatRupiah(total);
}

function tambahQty(index) {
    let item = keranjang[index]; let produkAsli = produk.find(x => x.kode === item.kode);
    if (!produkAsli || item.qty >= produkAsli.stok) { notif("Melebihi stok!"); return; }
    item.qty++; tampilkanKeranjang();
}
function kurangQty(index) { if (keranjang[index].qty <= 1) { notif("Minimal 1!"); return; } keranjang[index].qty--; tampilkanKeranjang(); }
function hapusKeranjang(index) { keranjang.splice(index, 1); tampilkanKeranjang(); }

// ==========================================
// PEMBAYARAN
// ==========================================
let sedangBayar = false;
async function prosesPembayaran() {
    if (sedangBayar) return;
    let hasil = document.getElementById("hasilBayar");
    if (keranjang.length === 0) { hasil.innerText = "Keranjang kosong!"; return; }

    let total = hitungTotalKeranjang();
    let uang = Number(document.getElementById("uangBayar").value);

    if (uang <= 0) { hasil.innerText = "Masukkan uang!"; return; }
    if (uang < total) { hasil.innerText = "Uang kurang " + formatRupiah(total - uang); return; }

    sedangBayar = true;
    let respons = await panggilApi("checkout", {
        body: { items: keranjang.map(item => ({ kode: item.kode, qty: item.qty })), bayar: uang }
    });
    sedangBayar = false;

    if (!respons.sukses) { hasil.innerText = respons.pesan || "Gagal!"; await segarkan(); return; }

    let dataTransaksi = respons.transaction;
    dataTransaksi.total = Number(dataTransaksi.total); dataTransaksi.bayar = Number(dataTransaksi.bayar); dataTransaksi.kembalian = Number(dataTransaksi.kembalian);
    dataTransaksi.items = (dataTransaksi.items || []).map(it => ({ kode: it.kode, nama: it.nama, harga: Number(it.harga), qty: Number(it.qty) }));

    keranjang = []; document.getElementById("uangBayar").value = ""; hasil.innerText = "";
    await segarkan(); tampilkanStruk(dataTransaksi);
}

// ==========================================
// STRUK & RIWAYAT & LAPORAN
// ==========================================
function escapeHtml(teks) { return String(teks).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

function tampilkanStruk(data) {
    let baris = "";
    data.items.forEach(function (item) {
        baris += `<tr><td class="kiri">${escapeHtml(item.nama)}</td><td>${item.qty} x ${formatRupiah(item.harga)}</td><td class="kanan">${formatRupiah(item.harga * item.qty)}</td></tr>`;
    });
    document.getElementById("strukIsi").innerHTML = `
        <div class="struk">
            <h3>🍔 Kantin Kampus</h3><p class="struk-sub">BUKTI TRANSAKSI</p><hr>
            <p>No. Transaksi : ${escapeHtml(data.nomor)}</p>
            <p>Tanggal : ${formatTanggal(data.tanggal)}</p>
            <p>Kasir : ${escapeHtml(data.pembeli || "-")}</p><hr>
            <table class="struk-tabel">${baris}</table><hr>
            <table class="struk-tabel">
                <tr><td class="kiri"><b>Total</b></td><td class="kanan"><b>${formatRupiah(data.total)}</b></td></tr>
                <tr><td class="kiri">Bayar</td><td class="kanan">${formatRupiah(data.bayar || data.total)}</td></tr>
                <tr><td class="kiri">Kembalian</td><td class="kanan">${formatRupiah(data.kembalian || 0)}</td></tr>
            </table><hr>
            <p class="struk-sub">Terima kasih!</p>
        </div>
    `;
    document.getElementById("strukModal").style.display = "flex";
}

function lihatStruk(nomor) { let data = transaksi.find(item => item.nomor === nomor); if (data) tampilkanStruk(data); }
function tutupStruk() { document.getElementById("strukModal").style.display = "none"; }
function cetakStruk() { window.print(); }

function tampilkanRiwayat() {
    let tabel = document.getElementById("tabelRiwayat"); if (!tabel) return;
    let keyword = document.getElementById("cariTransaksi").value.toLowerCase();
    let tanggal = document.getElementById("tanggalTransaksi").value;
    tabel.innerHTML = "";

    transaksi.forEach(function (item) {
        let cocokNomor = item.nomor.toLowerCase().includes(keyword);
        let cocokTanggal = tanggal === "" || tanggal === tanggalLokal(item.tanggal);
        if (cocokNomor && cocokTanggal) {
            tabel.innerHTML += `
                <tr>
                    <td>${escapeHtml(item.nomor)}</td><td>${formatTanggal(item.tanggal)}</td>
                    <td>${escapeHtml(item.pembeli || "-")}</td><td>${formatRupiah(item.total)}</td>
                    <td><button onclick="lihatStruk('${escapeHtml(item.nomor)}')">Lihat Bukti</button></td>
                </tr>
            `;
        }
    });
}

function tampilkanLaporan() {
    let tabel = document.getElementById("tabelLaporan");
    let tabelPerHari = document.getElementById("tabelPerHari");
    if (!tabel || !tabelPerHari) return;

    tabel.innerHTML = ""; tabelPerHari.innerHTML = "";
    let filter = document.getElementById("filterLaporan").value;
    let hariIni = tanggalLokal(new Date().toISOString());
    let bulanIni = hariIni.substring(0, 7);

    let totalHari = 0, totalBulan = 0, totalSemua = 0;
    let perHari = {};

    transaksi.forEach(function (item) {
        let tanggal = tanggalLokal(item.tanggal);
        totalSemua += item.total;
        if (tanggal === hariIni) totalHari += item.total;
        if (tanggal.substring(0, 7) === bulanIni) totalBulan += item.total;

        if (!perHari[tanggal]) perHari[tanggal] = { jumlah: 0, total: 0 };
        perHari[tanggal].jumlah++; perHari[tanggal].total += item.total;
    });

    Object.keys(perHari).sort().reverse().forEach(function (tgl) {
        tabelPerHari.innerHTML += `
            <tr>
                <td>${formatTanggalSaja(tgl)}</td><td>${perHari[tgl].jumlah}</td>
                <td>${formatRupiah(perHari[tgl].total)}</td>
                <td><button onclick="cekHariLaporan('${tgl}')">Lihat Detail</button></td>
            </tr>
        `;
    });
    if (Object.keys(perHari).length === 0) tabelPerHari.innerHTML = '<tr><td colspan="4">Belum ada transaksi</td></tr>';

    let totalFilter = 0, jumlahFilter = 0;
    transaksi.forEach(function (item) {
        let tanggal = tanggalLokal(item.tanggal);
        if (filter !== "" && filter !== tanggal) return;
        totalFilter += item.total; jumlahFilter++;
        item.items.forEach(function (produkItem) {
            tabel.innerHTML += `
                <tr>
                    <td>${escapeHtml(item.nomor)}</td><td>${formatTanggal(item.tanggal)}</td>
                    <td>${escapeHtml(item.pembeli || "-")}</td><td>${escapeHtml(produkItem.nama)}</td>
                    <td>${produkItem.qty}</td><td>${formatRupiah(produkItem.harga * produkItem.qty)}</td>
                </tr>
            `;
        });
    });
    if (tabel.innerHTML === "") tabel.innerHTML = '<tr><td colspan="6">Tidak ada data</td></tr>';

    let ringkasanEl = document.getElementById("ringkasanFilter");
    if(ringkasanEl) {
        ringkasanEl.innerText = filter === "" ? "Menampilkan semua transaksi (" + jumlahFilter + " transaksi)." : "Tanggal " + formatTanggalSaja(filter) + ": " + jumlahFilter + " transaksi, pendapatan " + formatRupiah(totalFilter);
    }

    document.getElementById("laporanHari").innerText = formatRupiah(totalHari);
    document.getElementById("laporanBulan").innerText = formatRupiah(totalBulan);
    document.getElementById("laporanTotal").innerText = formatRupiah(totalSemua);
    document.getElementById("footTotalPerHari").innerText = formatRupiah(totalSemua);
}

function resetPenjualan() {
    if (transaksi.length === 0) { notif("Belum ada data!"); return; }
    bukaForm("Reset Data Penjualan", [
        { label: "Ketik RESET untuk melanjutkan:", value: "", placeholder: "RESET" },
        { label: "Kembalikan stok produk? Ketik YA", value: "", placeholder: "YA / kosong" }
    ], async function (v) {
        if (v[0].trim() !== "RESET") return 'Ketik "RESET" (huruf besar).';
        let kembalikanStok = v[1].trim().toUpperCase() === "YA";
        let hasil = await panggilApi("reset_sales", { body: { restore_stock: kembalikanStok } });
        if (!hasil.sukses) return hasil.pesan || "Gagal mereset!";
        document.getElementById("filterLaporan").value = "";
        await segarkan();
    }, "Reset Sekarang");
}

function cekHariLaporan(tanggal) { document.getElementById("filterLaporan").value = tanggal; tampilkanLaporan(); }
function resetFilterLaporan() { document.getElementById("filterLaporan").value = ""; tampilkanLaporan(); }

function formatTanggalSaja(tanggal) {
    let bagian = tanggal.split("-");
    return new Date(bagian[0], bagian[1] - 1, bagian[2]).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

function formatRupiah(angka) { return "Rp" + Number(angka).toLocaleString("id-ID"); }
function formatTanggal(tanggal) { return new Date(tanggal).toLocaleString("id-ID"); }
function tanggalLokal(iso) {
    let d = new Date(iso); let bulan = String(d.getMonth() + 1).padStart(2, "0"); let hari = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + bulan + "-" + hari;
}

function tampilkanSemua() {
    if(document.getElementById("tabelKategori")) tampilkanKategori();
    if(document.getElementById("kategoriProduk")) isiSelectKategori();
    if(document.getElementById("tabelProduk")) tampilkanProduk();
    if(document.getElementById("tabelTransaksiProduk")) tampilkanTransaksiProduk();
    if(document.getElementById("tabelKeranjang")) tampilkanKeranjang();
    if(document.getElementById("tabelRiwayat")) tampilkanRiwayat();
    if(document.getElementById("tabelLaporan")) tampilkanLaporan();
}

(async function pulihkanSesi() {
    let hasil = await panggilApi("me");
    if (hasil.sukses && hasil.user) {
        masukAplikasi({ username: hasil.user.username, role: hasil.user.role });
    }
})();