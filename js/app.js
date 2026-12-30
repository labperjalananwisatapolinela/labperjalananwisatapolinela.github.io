(function () {
  "use strict";
  const D = window.DATA, { hariIni, geser, semester, jamIni } = window.WAKTU;
  const $ = (s, el = document) => el.querySelector(s);
  const dlg = $("#dialog"), isi = $("#isi");
  let saya = null, LAB = [], STAF = {}, rute = "beranda", token = 0;
  const S = { minggu: null, lab: 0, cari: "", tab: "", tampil: "minggu", periode: semester(hariIni()), angkatan: 0, jenis: "" };
  const ASPEK = [["ruang", "Kebersihan dan kenyamanan ruang"], ["peralatan", "Kelengkapan dan kondisi peralatan"], ["petugas", "Keramahan dan bantuan teknisi"], ["prosedur", "Kemudahan jadwal dan peminjaman"]];
  const NILAI = ["Sangat kurang", "Kurang", "Cukup", "Baik", "Sangat baik"];

  // ---------- Alat bantu ----------
  class Mentah { constructor(s) { this.s = s; } }
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
  const jadi = (v) => (v instanceof Mentah ? v.s : Array.isArray(v) ? v.map(jadi).join("") : v === false || v == null ? "" : esc(v));
  // Semua nilai yang disisipkan lewat h`` otomatis diamankan.
  const h = (t, ...v) => new Mentah(t.reduce((a, s, i) => a + jadi(v[i - 1]) + s));
  const pasang = (el, m) => { el.innerHTML = m.s; };
  const fmt = (tgl, o) => new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", ...o }).format(new Date(tgl + "T00:00:00Z"));
  const tglPanjang = (t) => fmt(t, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const tglPendek = (t) => (t ? fmt(t, { day: "numeric", month: "short", year: "numeric" }) : "");
  const jam = (t) => String(t).slice(0, 5).replace(":", ".");
  const rentang = (a) => jam(a.mulai) + "–" + jam(a.selesai);
  const namaLab = (id) => LAB.find((l) => l.id === id)?.nama || "";
  const namaStaf = (id) => STAF[id] || "akun lama";
  const tersedia = (b) => b.jumlah - b.rusak - b.dipinjam;
  const tumpang = (a, b) => a.lab_id === b.lab_id && a.tanggal === b.tanggal && a.mulai.slice(0, 5) < b.selesai.slice(0, 5) && b.mulai.slice(0, 5) < a.selesai.slice(0, 5);
  const senin = (t) => geser(t, -((new Date(t + "T00:00:00Z").getUTCDay() + 6) % 7));
  const opsiLab = (pilih) => LAB.map((l) => h`<option value="${l.id}" ${l.id === pilih ? new Mentah("selected") : ""}>${l.nama}</option>`);
  const kepala = () => saya?.peran === "kepala", petugas = () => saya?.peran === "petugas";

  let jamKabar;
  function kabar(t) { $("#kabar").textContent = t; clearTimeout(jamKabar); jamKabar = setTimeout(() => ($("#kabar").textContent = ""), 4500); }

  function pesan(e) {
    const m = e?.message || String(e);
    if (/jadwal_bentrok/.test(m)) return "Jadwal bentrok dengan jadwal lain yang sudah disetujui di lab yang sama.";
    if (/stok_cukup/.test(m)) return "Jumlah melebihi stok yang ada. Periksa jumlah barang, yang rusak, dan yang sedang dipinjam.";
    if (/inventaris_kode_key/.test(m)) return "Kode barang ini sudah dipakai barang lain.";
    if (/dosen_nama_key/.test(m)) return "Nama dosen ini sudah ada di daftar.";
    if (/mahasiswa_npm_key/.test(m)) return "NPM ini sudah terdaftar.";
    if (/reservasi_mahasiswa_id_fkey/.test(m)) return "Mahasiswa ini punya riwayat reservasi sehingga tidak bisa dihapus. Hilangkan centang Aktif bila sudah lulus atau keluar.";
    if (/penilaian_mahasiswa_id_fkey/.test(m)) return "Mahasiswa ini sudah pernah menilai sehingga tidak bisa dihapus. Hilangkan centang Aktif bila sudah lulus atau keluar.";
    if (/inventaris_id_fkey/.test(m)) return "Barang ini punya riwayat peminjaman sehingga tidak bisa dihapus. Ubah jumlahnya menjadi 0 bila sudah tidak dipakai.";
    if (/kompensasi_id_npm_key/.test(m)) return "Ada NPM yang sudah terdaftar atau tertulis dua kali. Tidak ada peserta yang ditambahkan.";
    if (/Invalid login credentials/i.test(m)) return "Email atau kata sandi salah.";
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return "Tidak dapat terhubung ke database. Periksa internet Anda, lalu coba lagi.";
    if (/different from the old/i.test(m)) return "Kata sandi baru harus berbeda dari yang lama.";
    if (/password/i.test(m)) return "Kata sandi belum memenuhi syarat keamanan. Coba yang lebih panjang.";
    if (/JWT|permission denied|row-level security/i.test(m)) return "Sesi berakhir atau akun Anda tidak punya hak untuk ini. Masuk lagi, lalu coba kembali.";
    return m;
  }

  // Dialog formulir. simpan(FormData) dijalankan saat dikirim; galat tampil di dalam dialog.
  function buka(judul, badan, simpan, { tombol = "Simpan", besar = false, bahaya = false } = {}) {
    dlg.className = besar ? "besar" : "";
    pasang(dlg, h`<h2 id="jd">${judul}</h2><form>${badan}<p class="salah" role="alert" hidden></p>
      <div class="kaki"><button type="button" class="dua" data-tutup>${simpan ? "Batal" : "Tutup"}</button>
      ${simpan && h`<button class="${bahaya ? "hapus" : ""}">${tombol}</button>`}</div></form>`);
    dlg.setAttribute("aria-labelledby", "jd");
    const f = $("form", dlg);
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      if (!simpan) return;
      const salah = $(".salah", f), b = $(".kaki button:last-child", f);
      salah.hidden = true; b.disabled = true;
      try {
        const k = await simpan(new FormData(f));
        dlg.close(); if (k) kabar(k); await gambar();
      } catch (e) { salah.textContent = pesan(e); salah.hidden = false; }
      b.disabled = false;
    };
    if (!dlg.open) dlg.showModal();
    else f.querySelector("input,select,textarea,button").focus();
    return f;
  }
  dlg.addEventListener("click", (e) => { if (e.target.closest("[data-tutup]")) dlg.close(); });
  const yakin = (judul, teks, kerja, tombol) => buka(judul, h`<p>${teks}</p>`, kerja, { tombol, bahaya: true });
  const teks = (f, k) => String(f.get(k) ?? "").trim();
  const wajib = (f, k, nama) => { const v = teks(f, k); if (!v) throw new Error(nama + " belum diisi."); return v; };

  // ---------- Kerangka ----------
  async function menu() {
    const m = [["beranda", "Hari ini"], ["jadwal", "Jadwal ruang"], ["inventaris", "Inventaris & Peminjaman Alat Lab"], ["kompensasi", "Kompensasi"]];
    let n = 0, np = 0;
    if (petugas()) np = new Set((await D.ambil("pinjam", { sama: { status: "diajukan" } })).map((p) => p.kode)).size;
    if (saya) {
      n = new Set((await D.ambil("jadwal", { sama: { status: "menunggu", ...(kepala() ? {} : { asal: ["mahasiswa", "dosen"] }) } })).map((j) => j.seri)).size;
      m.push(["pengajuan", kepala() ? "Persetujuan" : "Pengajuan"], ["peminjaman", "Peminjaman"], ["penilaian", "Penilaian"], ["mahasiswa", "Mahasiswa"], ["akun", "Akun"]);
    } else m.push(["penilaian", "Penilaian"], ["masuk", "Masuk staf"]);
    m.splice(4, 0, ["profil", "Profil Pengelola"], ["galeri", "Galeri"]);
    pasang($("#menu"), h`${m.map(([r, t]) => h`<a href="#/${r}" ${r === "masuk" && new Mentah('class="tombol-masuk"')} ${r === rute ? new Mentah('aria-current="page"') : ""}>${r === "akun" && fotoAkun() && h`<img class="foto-menu" src="img/akun-${fotoAkun()}.jpg" width="28" height="28" alt="">`}${t}${r === "pengajuan" && n > 0 && h`<span class="lencana">${n}</span>`}${r === "peminjaman" && np > 0 && h`<span class="lencana">${np}</span>`}</a>`)}`);
  }
  async function gambar() {
    const t = ++token;
    if (["pengajuan", "peminjaman", "mahasiswa", "akun"].includes(rute) && !saya) rute = "masuk";
    if (rute === "masuk" && saya) rute = kepala() ? "pengajuan" : "beranda";
    if (!HAL[rute]) rute = "beranda";
    try {
      const [m] = await Promise.all([HAL[rute](), menu()]);
      if (t === token) { pasang(isi, m); }
    } catch (e) {
      if (t === token) pasang(isi, h`<h1>Data belum bisa dimuat</h1><p class="salah">${pesan(e)}</p><p><button data-a="ulang">Coba lagi</button></p>`);
    }
  }
  function tampilkan(r) {
    rute = r; S.cari = "";
    gambar().then(() => { window.scrollTo(0, 0); isi.focus({ preventScroll: true }); });
  }
  // Riwayat browser dijaga hanya dua tingkat: halaman utama, lalu fitur yang sedang dibuka.
  // Jadi tombol back dari fitur mana pun langsung ke halaman utama.
  function pergi(r) {
    try {
      if (r === "beranda" && history.state?.fitur) return history.back();
      if (r === "beranda" || history.state?.fitur) history.replaceState(r === "beranda" ? null : { fitur: true }, "", "#/" + r);
      else history.pushState({ fitur: true }, "", "#/" + r);
    } catch {}
    tampilkan(r);
  }
  window.addEventListener("popstate", () => {
    const r = location.hash.startsWith("#/") ? location.hash.slice(2) : "beranda";
    if (dlg.open) {
      // Back saat formulir terbuka cukup menutup formulirnya.
      dlg.close();
      if (r !== rute) { history.pushState({ fitur: true }, "", "#/" + rute); return; }
    }
    if (r !== rute) tampilkan(r);
  });

  // ---------- Halaman ----------
  const kartuKompen = (k, p) => h`<article class="kotak kompen"><div class="tgl">${fmt(k.tanggal, { weekday: "long" })} <b>${fmt(k.tanggal, { day: "numeric" })}</b> ${fmt(k.tanggal, { month: "long", year: "numeric" })}</div>
    <div><h3>${k.judul}</h3><p><b>${rentang(k)} WIB</b>, ${k.tempat}</p>
    ${k.sasaran && h`<p>Untuk: ${k.sasaran}</p>`}${k.uraian && h`<p class="pre">${k.uraian}</p>`}
    ${k.penanggung_jawab && h`<p class="redup">Penanggung jawab: ${k.penanggung_jawab}</p>`}
    ${saya && h`<div class="aksi"><button class="kecil" data-a="peserta" data-id="${k.id}">Peserta (${p?.[k.id] || 0})</button>
      <button class="kecil dua" data-a="kompen" data-id="${k.id}">Ubah</button><button class="kecil hapus" data-a="hapus-kompen" data-id="${k.id}">Hapus</button></div>`}</div></article>`;

  const alatJadwal = () => h`<div class="saring"><span class="pilah" role="group" aria-label="Tampilan jadwal"><button class="dua" data-a="tampil" data-n="minggu" aria-pressed="${S.tampil === "minggu"}">Mingguan</button><button class="dua" data-a="tampil" data-n="bulan" aria-pressed="${S.tampil === "bulan"}">Kalender</button></span>
    <button class="dua" data-a="geser" data-n="-1">Sebelumnya</button><button class="dua" data-a="geser" data-n="0">${S.tampil === "bulan" ? "Bulan ini" : "Minggu ini"}</button><button class="dua" data-a="geser" data-n="1">Berikutnya</button>
    <select data-u="lab" aria-label="Pilih lab"><option value="0">Semua lab</option>${opsiLab(S.lab)}</select></div>`;
  const tombolJadwal = (tgl) => h`<button type="button" data-a="${saya ? "jadwal" : "reservasi"}" ${tgl ? new Mentah(`data-tgl="${esc(tgl)}"`) : ""}>${!saya ? "Ajukan reservasi" : kepala() ? "Tambah jadwal" : "Ajukan jadwal"}</button>`;
  const cekReservasi = () => !saya && h`<section class="daftar"><h2>Cek status reservasi</h2><form class="cek" data-f="cek-ruang"><label>Kode reservasi<input name="kode" autocomplete="off" required minlength="8" maxlength="12"></label><button>Cek</button></form><div id="hasil-cek" aria-live="polite"></div></section>`;
  // Kepala lab memutuskan semua jadwal; petugas memutuskan reservasi mahasiswa dan dosen.
  const umum = (a) => a.asal === "mahasiswa" || a.asal === "dosen";
  const bolehPutus = (a) => kepala() || (petugas() && umum(a));
  async function pemohon(jadwal) {
    const i = jadwal.filter(umum).map((a) => a.id);
    if (!i.length) return {};
    const r = await D.ambil("reservasi", { sama: { jadwal_id: i } });
    const im = [...new Set(r.map((x) => x.mahasiswa_id).filter(Boolean))];
    const m = im.length ? Object.fromEntries((await D.ambil("mahasiswa", { sama: { id: im } })).map((x) => [x.id, x])) : {};
    return Object.fromEntries(r.map((x) => [x.jadwal_id, { ...x, ...(m[x.mahasiswa_id] ? { nama: m[x.mahasiswa_id].nama, npm: m[x.mahasiswa_id].npm } : {}) }]));
  }
  const infoPemohon = (a, p) => (!umum(a) ? h`Diajukan oleh ${namaStaf(a.diajukan_oleh)}` : a.asal === "dosen" ? (p ? h`Reservasi dosen: ${a.pengampu}<br>${p.kontak}, ${p.email}` : h`Reservasi dosen`) : p ? h`Reservasi mahasiswa: ${p.nama} (${p.npm})<br>${p.kontak}, ${p.email}` : h`Reservasi mahasiswa`);
  const ambilJadwal = async (dari, sampai) => (await D.ambil("jadwal", { dari, sampai, urut: ["tanggal", "mulai"] })).filter((a) => a.status !== "ditolak" && (!S.lab || a.lab_id === S.lab));
  const awalBulan = (t) => t.slice(0, 8) + "01";

  async function kalender(t) {
    S.bulan = S.bulan || awalBulan(t);
    const akhir = geser(awalBulan(geser(S.bulan, 31)), -1), mulai = senin(S.bulan), sampai = geser(senin(akhir), 6);
    const semua = await ambilJadwal(mulai, sampai);
    const hari = []; for (let d = mulai; d <= sampai; d = geser(d, 1)) hari.push(d);
    return h`<div class="judul"><div><h1>${fmt(S.bulan, { month: "long", year: "numeric" })}</h1><p>Jadwal ruang${S.lab ? " " + namaLab(S.lab) : ""}. Pilih tanggal untuk melihat rinciannya.</p></div>
      <div class="aksi">${tombolJadwal()}<button class="dua" data-a="cetak">Cetak</button></div></div>
      ${alatJadwal()}
      <p class="keterangan">${LAB.map((l) => h`<span class="l${l.id}"><i class="titik"></i>${l.nama}</span>`)}${saya && h`<span><i class="titik tunggu"></i>Menunggu persetujuan</span>`}</p>
      <div class="kalender"><div class="nama-hari" aria-hidden="true">${hari.slice(0, 7).map((d) => h`<span>${fmt(d, { weekday: "short" })}</span>`)}</div>
      <div class="petak">${hari.map((d) => { const a = semua.filter((x) => x.tanggal === d);
        return h`<button class="tanggal ${d.slice(0, 7) !== S.bulan.slice(0, 7) ? "luar" : ""} ${d === t ? "kini" : ""}" data-a="hari" data-tgl="${d}" aria-label="${tglPanjang(d)}, ${a.length ? a.length + " kegiatan" : "kosong"}"><b>${+d.slice(8)}</b>
          ${a.slice(0, a.length > 3 ? 2 : 3).map((x) => h`<span class="pita l${x.lab_id} ${x.status}">${jam(x.mulai)} ${x.kegiatan}</span>`)}${a.length > 3 && h`<span class="lagi">+${a.length - 2} lagi</span>`}
          <span class="titik-titik">${a.slice(0, 6).map((x) => h`<i class="titik l${x.lab_id} ${x.status === "menunggu" ? "tunggu" : ""}"></i>`)}</span></button>`; })}</div></div>${cekReservasi()}`;
  }

  const waktu = (t) => new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(t)) + " WIB";
  const angka = (n) => Number(n).toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  // Mengelompokkan barang menurut jenis; yang belum diberi jenis masuk "Lainnya" di urutan terakhir.
  function perJenis(b) {
    const g = {};
    b.forEach((x) => { const k = x.kategori.trim() || "Lainnya"; (g[k] = g[k] || []).push(x); });
    return Object.entries(g).sort(([a], [c]) => (a === "Lainnya") - (c === "Lainnya") || a.localeCompare(c, "id"));
  }
  const PENGELOLA = [
    ["Deris Astriawan, S.Pd., M.Pd.", "Kepala Laboratorium", "deris"],
    ["Rudi Deswan, S.Tr.Pi.", "Teknisi", "rudi"],
    ["Shelly Yulindra Astri Ningtias, A.Md.Par.", "Teknisi", "shelly"]
  ];
  const GALERI = [
    ["Lab Tour & Travel", "Tampak depan", "tour-travel", 1274, 720],
    ["Front office area", "Lab Terpadu", "front-office", 1600, 1200],
    ["Area simulasi rapat", "Lab Terpadu", "simulasi-rapat", 1200, 1140],
    ["Marketing corner", "Lab Terpadu", "marketing-corner", 1200, 1600],
    ["Simulator bus", "Lab Terpadu", "simulator-bus", 1600, 1200],
    ["Simulator bus", "Lab Terpadu", "simulator-bus-2", 1280, 720]
  ];
  // Foto akun dicocokkan dari nama depan pengelola.
  const fotoAkun = () => PENGELOLA.find((p) => p[2] === saya?.nama.trim().split(/\s+/)[0].toLowerCase())?.[2];
  const HAL = {
    async profil() {
      return h`<div class="judul"><div><h1>Profil Pengelola Lab</h1><p>Pengelola laboratorium D3 Perjalanan Wisata, Politeknik Negeri Lampung.</p></div></div>
        <ul class="pengelola">${PENGELOLA.map(([nama, jabatan, foto]) => h`<li><img src="img/pengelola-${foto}.jpg" width="800" height="1000" alt="Foto ${nama}"><div><h2>${nama}</h2><p>${jabatan}</p></div></li>`)}</ul>`;
    },
    async galeri() {
      return h`<div class="judul"><div><h1>Galeri</h1><p>Fasilitas laboratorium D3 Perjalanan Wisata. Pilih foto untuk memperbesar.</p></div></div>
        <ul class="galeri">${GALERI.map(([nama, ket, foto, l, t], i) => h`<li><button data-a="foto" data-id="${i}"><img src="img/galeri-${foto}.jpg" width="${l}" height="${t}" alt="" ${i > 1 && new Mentah('loading="lazy"')}><span><b>${nama}</b>${ket}</span></button></li>`)}</ul>`;
    },
    async penilaian() {
      if (!saya) return h`<div class="judul"><div><h1>Penilaian layanan lab</h1><p>Semester ${semester(hariIni())}. Tiap mahasiswa menilai satu kali untuk masing-masing lab.</p></div></div>
        <form class="kotak nilai" data-f="nilai"><div class="dua-kolom atas"><label>NPM<input name="npm" inputmode="numeric" autocomplete="off" required minlength="5" maxlength="20"></label><label>Nama<input name="nama" autocomplete="name" required minlength="2" maxlength="150"></label></div>
        <label>Email<small>Gunakan email Anda sendiri. Satu email hanya untuk satu NPM.</small><input name="email" type="email" autocomplete="email" required maxlength="150"></label>
        <p class="redup">Tulis nama sesuai E-Kuliah. Penilaian ini tidak anonim: nama, NPM, kelas, email, waktu pengisian, nilai, dan saran Anda dapat dilihat kepala lab.</p>
        <fieldset><legend>Lab yang dinilai</legend><div class="pilihan lebar-2">${LAB.map((l) => h`<label><input type="radio" name="lab" value="${l.id}" required><span>${l.nama}</span></label>`)}</div></fieldset>
        ${ASPEK.map(([k, j]) => h`<fieldset><legend>${j}</legend><div class="pilihan">${NILAI.map((n, i) => h`<label><input type="radio" name="${k}" value="${i + 1}" required><span><b>${i + 1}</b>${n}</span></label>`)}</div></fieldset>`)}
        <label>Saran atau masukan<small>Boleh dikosongkan</small><textarea name="saran" maxlength="500"></textarea></label>
        <p class="salah" role="alert" hidden></p><p><button>Kirim penilaian</button></p></form>`;
      const [semua, ikut, mhs] = await Promise.all([D.ringkasanPenilaian(), D.partisipasiPenilaian(), D.ambil("mahasiswa")]);
      const kini = semester(hariIni()), pilihan = [...new Set([kini, ...semua.map((x) => x.semester)])].sort().reverse();
      const total = S.periode === "semua";
      const r = !total ? semua.filter((x) => x.semester === S.periode) : LAB.map((l) => {
        const a = semua.filter((x) => x.lab_id === l.id), jumlah = a.reduce((t, x) => t + +x.jumlah, 0);
        return { lab_id: l.id, jumlah, ...Object.fromEntries(ASPEK.map(([k]) => [k, a.reduce((t, x) => t + x[k] * x.jumlah, 0) / jumlah])) };
      }).filter((x) => x.jumlah);
      const n = kepala() ? await D.ambil("penilaian", { sama: total ? {} : { semester: S.periode }, urut: ["-diisi_pada"] }) : [];
      const M = Object.fromEntries(mhs.map((m) => [m.id, m])), aktif = mhs.filter((m) => m.aktif);
      const angkatan = [...new Set(aktif.map((m) => m.angkatan))].sort().reverse();
      return h`<div class="judul"><div><h1>Penilaian layanan lab</h1><p>Rata-rata skala 1 sampai 5</p></div>
        <div class="aksi"><select data-u="periode" aria-label="Semester">${pilihan.map((v) => h`<option value="${v}" ${v === S.periode ? new Mentah("selected") : ""}>${v}</option>`)}<option value="semua" ${total ? new Mentah("selected") : ""}>Semua semester</option></select>${kepala() && n.length > 0 && h`<button class="dua" data-a="unduh-nilai">Unduh (CSV)</button>`}</div></div>
        ${r.length ? h`<div class="hasil">${r.map((x) => { const rata = ASPEK.reduce((a, [k]) => a + +x[k], 0) / ASPEK.length;
          return h`<section class="kotak l${x.lab_id}"><div class="skor"><h2>${namaLab(x.lab_id)}</h2><p><b>${angka(rata)}</b> ${NILAI[Math.min(4, Math.max(0, Math.round(rata) - 1))]}<br><span class="redup">${x.jumlah} penilaian</span></p></div>
          ${ASPEK.map(([k, j]) => h`<div class="batang"><span>${j}</span><b>${angka(x[k])}</b><i><i style="width:${(+x[k] / 5) * 100}%"></i></i></div>`)}</section>`; })}</div>` : h`<p class="kosong">Belum ada penilaian.</p>`}
        ${S.periode === kini && angkatan.length > 0 && h`<section class="daftar"><h2>Yang sudah menilai</h2><div class="ruang">${angkatan.map((g) => h`<p><span>Angkatan ${g}</span><b>${ikut.find((x) => x.semester === kini && x.angkatan === g)?.menilai || 0} dari ${aktif.filter((m) => m.angkatan === g).length} mahasiswa</b></p>`)}</div></section>`}
        ${kepala() ? h`<section class="daftar"><h2>Riwayat penilaian</h2>${n.length ? h`<div class="saring"><input type="search" data-u="cari" placeholder="Cari nama, NPM, email, atau saran" aria-label="Cari penilaian" value="${S.cari}"></div><div class="kotak gulir"><table class="susun"><thead><tr><th>Mahasiswa</th><th>Lab</th><th class="angka">Ruang</th><th class="angka">Alat</th><th class="angka">Teknisi</th><th class="angka">Prosedur</th><th>Saran</th></tr></thead><tbody>
          ${n.map((x) => { const m = M[x.mahasiswa_id] || { nama: "Tidak diketahui", npm: "", angkatan: "", kelas: "" }; return h`<tr data-cari="${[m.nama, m.npm, x.email, x.saran].join(" ").toLowerCase()}"><td><b>${m.nama}</b><small>${m.npm}, ${m.angkatan} ${m.kelas}</small><small>${x.email}</small></td><td>${namaLab(x.lab_id)}<small>${waktu(x.diisi_pada)}</small>${total && h`<small>${x.semester}</small>`}</td>
          <td class="angka" data-l="Ruang">${x.ruang}</td><td class="angka" data-l="Alat">${x.peralatan}</td><td class="angka" data-l="Teknisi">${x.petugas}</td><td class="angka" data-l="Prosedur">${x.prosedur}</td><td class="kolom-saran">${x.saran}</td></tr>`; })}</tbody></table><p class="kosong" id="nihil" hidden>Tidak ada yang cocok.</p></div>` : h`<p class="kosong">Belum ada penilaian.</p>`}</section>`
          : h`<p class="redup">Riwayat penilai dan saran tertulis hanya dapat dibaca kepala lab.</p>`}`;
    },

    async mahasiswa() {
      const m = await D.ambil("mahasiswa", { urut: ["-angkatan", "kelas", "npm"] });
      const g = [...new Set(m.map((x) => x.angkatan))];
      if (S.angkatan && !g.includes(S.angkatan)) S.angkatan = 0;
      return h`<div class="judul"><div><h1>Data mahasiswa</h1><p>Hanya mahasiswa aktif yang dapat memberi penilaian layanan lab.</p></div>
        <div class="aksi"><button data-a="impor">Impor dari Excel</button><button class="dua" data-a="mhs">Tambah satu</button><button class="dua" data-a="data-dosen">Data dosen</button></div></div>
        ${m.length > 0 && h`<div class="ruang">${g.map((x) => { const a = m.filter((y) => y.angkatan === x), n = a.filter((y) => y.aktif).length;
          return h`<p><span>Angkatan ${x}<br><span class="redup">${n} aktif dari ${a.length}</span></span><button class="kecil dua" data-a="status-angkatan" data-angkatan="${x}" data-n="${n ? "0" : "1"}">${n ? "Nonaktifkan" : "Aktifkan"}</button></p>`; })}</div>`}
        <div class="saring"><input type="search" data-u="cari" placeholder="Cari nama atau NPM" aria-label="Cari mahasiswa" value="${S.cari}"><select data-u="angkatan" aria-label="Pilih angkatan"><option value="0">Semua angkatan</option>${g.map((x) => h`<option value="${x}" ${x === S.angkatan ? new Mentah("selected") : ""}>${x}</option>`)}</select></div>
        <div class="kotak gulir"><table class="susun"><thead><tr><th>Nama</th><th>NPM</th><th>Angkatan</th><th>Kelas</th><th>Status</th><th><span hidden>Aksi</span></th></tr></thead><tbody>
        ${m.map((x) => h`<tr data-cari="${(x.nama + " " + x.npm).toLowerCase()}" data-angkatan="${x.angkatan}"><td><b>${x.nama}</b></td><td>${x.npm}</td><td data-l="Angkatan">${x.angkatan}</td><td data-l="Kelas">${x.kelas || "-"}</td><td>${x.aktif ? "Aktif" : h`<span class="redup">Tidak aktif</span>`}</td><td><div class="aksi"><button class="kecil dua" data-a="mhs" data-id="${x.id}">Ubah</button></div></td></tr>`)}</tbody></table>
        <p class="kosong" id="nihil" hidden>Tidak ada mahasiswa yang cocok.</p>${!m.length && h`<p class="kosong">Belum ada data. Mulai dengan mengimpor daftar dari Excel.</p>`}</div>`;
    },
    async beranda() {
      const t = hariIni(), kini = jamIni();
      const [semua, komp] = await Promise.all([
        D.ambil("jadwal", { dari: t, sampai: t, sama: { status: "disetujui" }, urut: ["mulai"] }),
        D.ambil("kompensasi", { dari: t, urut: ["tanggal", "mulai"], batas: 3 })]);
      const ket = (a) => (a.selesai.slice(0, 5) <= kini ? "lewat" : a.mulai.slice(0, 5) <= kini ? "kini" : "nanti");
      return h`<div class="judul"><div><h1>${tglPanjang(t)}</h1><p>Pemakaian laboratorium hari ini</p></div></div>
        <div class="ruang">${LAB.map((l) => {
          const a = semua.find((x) => x.lab_id === l.id && ket(x) === "kini"), b = semua.find((x) => x.lab_id === l.id && ket(x) === "nanti");
          return h`<p><span>${l.nama}</span>${a ? h`<b class="isi">Dipakai sampai ${jam(a.selesai)}</b>` : h`<b class="lowong">Kosong${b ? " sampai " + jam(b.mulai) : ""}</b>`}</p>`;
        })}</div>
        <section class="papan" aria-label="Jadwal hari ini">${semua.length ? h`<table class="susun"><thead><tr><th>Jam</th><th>Kegiatan</th><th>Kelas</th><th>Ruang</th><th>Keterangan</th></tr></thead><tbody>
          ${semua.map((a) => h`<tr class="${ket(a)}"><td class="jam">${rentang(a)}</td><td>${a.kegiatan}</td><td>${a.kelas}</td><td>${namaLab(a.lab_id)}</td><td>${{ lewat: "Selesai", kini: "Berlangsung", nanti: "Akan datang" }[ket(a)]}</td></tr>`)}</tbody></table>`
          : h`<p class="kosong">Tidak ada kegiatan terjadwal hari ini.</p>`}</section>
        <section class="daftar"><div class="judul"><h2>Tugas kompensasi mendatang</h2><a href="#/kompensasi">Lihat semua dan cek NPM</a></div>
        ${komp.length ? komp.map((k) => h`<p><b>${fmt(k.tanggal, { weekday: "long", day: "numeric", month: "long" })}, ${rentang(k)}</b><br>${k.judul} di ${k.tempat}${k.sasaran && " untuk " + k.sasaran}</p>`) : h`<p class="kosong">Belum ada jadwal kompensasi.</p>`}</section>`;
    },

    async jadwal() {
      const t = hariIni();
      S.minggu = S.minggu || senin(t);
      if (S.tampil === "bulan") return kalender(t);
      const ahad = geser(S.minggu, 6);
      const semua = (await D.ambil("jadwal", { dari: S.minggu, sampai: ahad, urut: ["tanggal", "mulai"] }))
        .filter((a) => a.status !== "ditolak" && (!S.lab || a.lab_id === S.lab));
      const hari = [0, 1, 2, 3, 4, 5, 6].map((i) => geser(S.minggu, i)).filter((d, i) => i < 6 || d === t || semua.some((a) => a.tanggal === d));
      return h`<div class="judul"><div><h1>Jadwal ruang</h1><p>${tglPendek(S.minggu)} sampai ${tglPendek(ahad)}${S.lab ? ", " + namaLab(S.lab) : ""}</p></div>
        <div class="aksi">${tombolJadwal()}<button class="dua" data-a="cetak">Cetak</button></div></div>
        ${alatJadwal()}
        ${saya && semua.some((a) => a.status === "menunggu") && h`<p class="redup">Garis putus-putus: menunggu persetujuan, belum terlihat oleh mahasiswa.</p>`}
        <div class="minggu" style="--n:${hari.length}">${hari.map((d) => {
          const a = semua.filter((x) => x.tanggal === d);
          return h`<section class="hari ${d === t ? "kini" : ""}"><h3>${fmt(d, { weekday: "long" })}<span>${fmt(d, { day: "numeric", month: "short" })}</span></h3>
          ${a.length ? a.map((x) => h`<button class="acara l${x.lab_id} ${x.status}" data-a="rinci" data-id="${x.id}"><b>${rentang(x)}</b><span>${x.kegiatan}</span>${x.kelas && h`<span>${x.kelas}</span>`}<span class="ruangan">${namaLab(x.lab_id)}</span>${x.status === "menunggu" && h`<span>Menunggu persetujuan</span>`}</button>`) : h`<p>Kosong</p>`}</section>`;
        })}</div>${cekReservasi()}`;
    },

    async pengajuan() {
      const t = hariIni();
      const semua = await D.ambil("jadwal", { sama: { status: ["menunggu", "ditolak"] }, urut: ["tanggal", "mulai"] });
      const tunggu = semua.filter((a) => a.status === "menunggu"), tolak = semua.filter((a) => a.status === "ditolak" && a.tanggal >= t);
      const setuju = tunggu.length ? await D.ambil("jadwal", { sama: { status: "disetujui" }, dari: tunggu[0].tanggal, sampai: tunggu.at(-1).tanggal }) : [];
      const P = await pemohon(semua);
      const seri = Object.values(tunggu.reduce((o, a) => ((o[a.seri] = o[a.seri] || []).push(a), o), {}));
      const tanda = (a) => { const b = setuju.find((x) => tumpang(a, x)); return b && h`<span class="bentrok">Bentrok dengan ${b.kegiatan} (${rentang(b)})</span>`; };
      return h`<div class="judul"><div><h1>${kepala() ? "Persetujuan jadwal" : "Pengajuan jadwal"}</h1><p>${kepala() ? "Jadwal baru terlihat oleh mahasiswa setelah disetujui." : "Anda dapat memutuskan reservasi mahasiswa dan dosen. Jadwal yang Anda ajukan diputuskan kepala lab."}</p></div>
        ${!kepala() && h`<button data-a="jadwal">Ajukan jadwal</button>`}</div>
        <div class="daftar">${seri.length ? seri.map((g) => { const a = g[0]; const bisa = g.filter((x) => !setuju.some((y) => tumpang(x, y)));
          return h`<article class="kotak"><h3>${a.kegiatan}</h3><p>${namaLab(a.lab_id)}${a.kelas && ", " + a.kelas}${a.pengampu && ", " + a.pengampu}<br><span class="redup">${infoPemohon(a, P[a.id])}</span></p>
          <ul class="tanggal-seri">${g.map((x) => h`<li><span><b>${tglPanjang(x.tanggal)}</b>, ${rentang(x)}<br>${tanda(x)}</span><span class="aksi">
            ${bolehPutus(x) ? h`${bisa.includes(x) && h`<button class="kecil" data-a="setuju" data-id="${x.id}">Setujui</button>`}<button class="kecil hapus" data-a="tolak" data-id="${x.id}" data-asal="${x.asal}">Tolak</button>`
              : h`<button class="kecil dua" data-a="jadwal" data-id="${x.id}">Ubah</button><button class="kecil hapus" data-a="hapus-jadwal" data-id="${x.id}">Batalkan</button>`}</span></li>`)}</ul>
          ${kepala() && g.length > 1 && h`<div class="aksi">${bisa.length > 0 && h`<button data-a="setuju" data-id="${bisa.map((x) => x.id).join()}">Setujui ${bisa.length} tanggal${bisa.length < g.length ? " yang tidak bentrok" : ""}</button>`}<button class="hapus" data-a="tolak" data-id="${g.map((x) => x.id).join()}">Tolak semua</button></div>`}</article>`; })
          : h`<p class="kosong">Tidak ada pengajuan yang menunggu.</p>`}</div>
        ${tolak.length > 0 && h`<section class="daftar"><h2>Ditolak</h2>${tolak.map((a) => h`<article class="kotak"><h3>${a.kegiatan}</h3><p>${tglPanjang(a.tanggal)}, ${rentang(a)}, ${namaLab(a.lab_id)}<br><span class="redup">${infoPemohon(a, P[a.id])}</span></p>${a.catatan_kepala && h`<p>Alasan: ${a.catatan_kepala}</p>`}
          ${!umum(a) && h`<div class="aksi"><button class="kecil dua" data-a="jadwal" data-id="${a.id}">Ubah${!kepala() && " dan ajukan lagi"}</button><button class="kecil hapus" data-a="hapus-jadwal" data-id="${a.id}">Hapus</button></div>`}</article>`)}</section>`}`;
    },

    async inventaris() {
      const b = await D.ambil("inventaris", { urut: ["nama"] }), G = perJenis(b);
      if (S.jenis && !G.some(([k]) => k === S.jenis)) S.jenis = "";
      return h`<div class="judul"><div><h1>Inventaris &amp; Peminjaman Alat Lab</h1><p>${saya ? "Kelola data barang kedua lab." : "Ajukan peminjaman di sini, lalu ambil barang di lab setelah disetujui teknisi."}</p></div>
        <div class="aksi">${!kepala() && h`<button data-a="pinjam">${saya ? "Catat peminjaman" : "Ajukan peminjaman"}</button>`}${saya && h`<button class="dua" data-a="barang">Tambah barang</button>`}</div></div>
        ${!saya && h`<section class="daftar"><form class="cek" data-f="cek-pinjam"><label>Cek status dengan kode pengajuan<input name="kode" autocomplete="off" required minlength="8" maxlength="12"></label><button>Cek</button></form><div id="hasil-cek" aria-live="polite"></div></section>`}
        <div class="saring"><input type="search" data-u="cari" placeholder="Cari nama atau kode" aria-label="Cari barang" value="${S.cari}"><select data-u="lab" aria-label="Pilih lab"><option value="0">Semua lab</option>${opsiLab(S.lab)}</select>
          <select data-u="jenis" aria-label="Pilih jenis barang"><option value="">Semua jenis barang</option>${G.map(([k, isi]) => h`<option value="${k}" ${k === S.jenis ? new Mentah("selected") : ""}>${k} (${isi.length})</option>`)}</select></div>
        <div class="kotak gulir"><table class="susun"><thead><tr><th>Barang</th><th>Lab</th><th class="angka">Tersedia</th><th class="angka">Dipinjam</th><th class="angka">Rusak berat/hilang</th><th class="angka">Total</th>${saya && h`<th><span hidden>Aksi</span></th>`}</tr></thead>${G.map(([k, isi]) => h`<tbody data-jenis="${k}"><tr class="kelompok"><th colspan="7" scope="rowgroup">${k}<small>${isi.length} jenis, ${isi.reduce((t, x) => t + tersedia(x), 0)} tersedia</small></th></tr>
        ${isi.map((x) => h`<tr data-cari="${(x.nama + " " + x.kode + " " + x.kategori).toLowerCase()}" data-lab="${x.lab_id}"><td><b>${x.nama}</b><small>${[x.kode, x.keterangan].filter(Boolean).join(", ")}</small></td><td>${namaLab(x.lab_id)}</td>
          <td class="angka" data-l="Tersedia"><span class="status ${tersedia(x) > 0 ? "hijau" : "merah"}">${tersedia(x)}</span></td><td class="angka" data-l="Dipinjam">${x.dipinjam}</td><td class="angka" data-l="Rusak berat/hilang">${x.rusak}</td><td class="angka" data-l="Total">${x.jumlah}</td>
          ${saya && h`<td><div class="aksi"><button class="kecil dua" data-a="barang" data-id="${x.id}">Ubah</button><button class="kecil hapus" data-a="hapus-barang" data-id="${x.id}">Hapus</button></div></td>`}</tr>`)}</tbody>`)}</table>
        <p class="kosong" id="nihil" hidden>Tidak ada barang yang cocok.</p>${!b.length && h`<p class="kosong">Belum ada barang yang didata.</p>`}</div>`;
    },

    async peminjaman() {
      S.tab = S.tab || (kepala() ? "dipinjam" : "diajukan");
      const aju = S.tab === "diajukan", aktif = S.tab === "dipinjam", t = hariIni();
      const [p, inv] = await Promise.all([D.ambil("pinjam", { sama: { status: S.tab === "riwayat" ? ["dikembalikan", "ditolak"] : S.tab }, urut: aktif ? ["batas"] : aju ? ["tgl_pinjam"] : ["-id"], batas: S.tab === "riwayat" ? 200 : 0 }), D.ambil("inventaris")]);
      const B = Object.fromEntries(inv.map((x) => [x.id, x]));
      const surat = Object.fromEntries((await D.daftarSurat([...new Set(p.map((x) => x.kode).filter(Boolean))])).map((x) => [x.kode, x.jenis || "application/pdf"]));
      const telat = p.filter((x) => aktif && x.batas < t).length;
      const orang = (x) => h`${x.peminjam}<small>${[x.npm, x.kelas, x.kontak].filter(Boolean).join(", ")}</small>${x.keperluan && h`<small>${x.keperluan}</small>`}${tombolSurat(x.kode, surat)}`;
      const cari = (x) => { const b = B[x.inventaris_id] || {}; return [x.peminjam, x.npm, x.kelas, x.kode, b.nama, b.kode].join(" ").toLowerCase(); };
      const grup = aju ? Object.values(p.reduce((o, x) => ((o[x.kode] = o[x.kode] || []).push(x), o), {})) : [];
      const cukup = (x) => B[x.inventaris_id] && tersedia(B[x.inventaris_id]) >= x.jumlah;
      return h`<div class="judul"><div><h1>${kepala() ? "Pantau peminjaman" : "Peminjaman barang"}</h1><p>${aju ? `${grup.length} pengajuan menunggu teknisi` : aktif ? h`${p.length} catatan belum kembali${telat > 0 && h`, <b class="bentrok">${telat} terlambat</b>`}` : "200 catatan terakhir yang selesai atau ditolak"}</p></div>
        <div class="aksi">${petugas() && h`<button data-a="pinjam">Catat peminjaman</button>`}<button class="dua" data-a="unduh">Unduh data</button><button class="dua" data-a="unduh-semua-surat">Unduh semua surat</button></div></div>
        <div class="saring">${[["diajukan", "Pengajuan"], ["dipinjam", "Sedang dipinjam"], ["riwayat", "Riwayat"]].map(([n, j]) => h`<button class="dua" data-a="tab" data-n="${n}" aria-pressed="${S.tab === n}">${j}</button>`)}
          <input type="search" data-u="cari" placeholder="Cari peminjam, NPM, atau barang" aria-label="Cari peminjaman" value="${S.cari}"></div>
        ${aju ? h`<div class="daftar">${grup.map((g) => { const x = g[0], bisa = g.filter(cukup);
          return h`<article class="kotak" data-cari="${g.map(cari).join(" ")}"><div><h3>${x.peminjam}</h3><p>${[x.npm, x.kelas, x.kontak].filter(Boolean).join(", ")}<br>${x.keperluan}<br><b>${tglPendek(x.tgl_pinjam)} sampai ${tglPendek(x.batas)}</b> <span class="redup">Kode ${x.kode}</span></p></div>
          <div>${tombolSurat(x.kode, surat) || h`<p class="bentrok">Surat izin belum diunggah</p>`}</div>
          <ul class="tanggal-seri">${g.map((y) => { const b = B[y.inventaris_id] || {}; return h`<li><span><b>${y.jumlah} × ${b.nama}</b><br><span class="${cukup(y) ? "redup" : "bentrok"}">${b.kode}, ${cukup(y) ? "" : "stok kurang, "}tersedia ${tersedia(b)}</span></span>
            ${petugas() && h`<span class="aksi">${cukup(y) && h`<button class="kecil" data-a="setuju-pinjam" data-id="${y.id}">Setujui</button>`}<button class="kecil hapus" data-a="tolak-pinjam" data-id="${y.id}">Tolak</button></span>`}</li>`; })}</ul>
          ${petugas() && g.length > 1 && h`<div class="aksi">${bisa.length > 1 && h`<button data-a="setuju-pinjam" data-id="${bisa.map((y) => y.id).join()}">Setujui ${bisa.length} barang</button>`}<button class="hapus" data-a="tolak-pinjam" data-id="${g.map((y) => y.id).join()}">Tolak semua</button></div>`}</article>`; })}
          <p class="kosong" id="nihil" hidden>Tidak ada pengajuan yang cocok.</p>${!grup.length && h`<p class="kosong">Tidak ada pengajuan yang menunggu.</p>`}</div>`
        : h`<div class="kotak gulir"><table class="susun"><thead><tr><th>Barang</th><th>Peminjam</th><th>Tanggal</th><th>Status</th>${petugas() && aktif && h`<th><span hidden>Aksi</span></th>`}</tr></thead><tbody>
        ${p.map((x) => { const b = B[x.inventaris_id] || {}; return h`<tr data-cari="${cari(x)}"><td><b>${x.jumlah} × ${b.nama}</b><small>${b.kode}, ${namaLab(b.lab_id)}</small></td>
          <td>${orang(x)}</td>
          <td>${tglPendek(x.tgl_pinjam)}<small>Batas ${tglPendek(x.batas)}</small>${x.status !== "ditolak" && h`<small>Disetujui ${namaStaf(x.dicatat_oleh)}</small>`}</td>
          <td>${aktif ? (x.batas < t ? h`<span class="status merah">Terlambat</span>` : x.batas === t ? h`<span class="status kuning">Batas hari ini</span>` : h`<span class="status">Dipinjam</span>`)
            : x.status === "ditolak" ? h`<span class="status merah">Ditolak</span><small>Oleh ${namaStaf(x.dicatat_oleh)}</small><small>${x.alasan_tolak}</small>`
            : h`<span class="status hijau">Kembali ${tglPendek(x.tgl_kembali)}</span>${x.jumlah_rusak > 0 && h`<small class="bentrok">${x.jumlah_rusak} rusak berat/hilang</small>`}<small>Diterima ${namaStaf(x.diterima_oleh)}</small>${x.catatan_kembali && h`<small>${x.catatan_kembali}</small>`}`}</td>
          ${petugas() && aktif && h`<td><div class="aksi"><button class="kecil" data-a="kembali" data-id="${x.id}">Terima kembali</button></div></td>`}</tr>`; })}</tbody></table>
        <p class="kosong" id="nihil" hidden>Tidak ada catatan yang cocok.</p>${!p.length && h`<p class="kosong">${aktif ? "Tidak ada barang yang sedang dipinjam." : "Belum ada riwayat."}</p>`}</div>`}`;
    },

    async kompensasi() {
      const t = hariIni();
      const k = await D.ambil("kompensasi", { urut: ["tanggal", "mulai"], ...(saya ? {} : { dari: geser(t, -30) }) });
      const jml = {};
      if (saya) (await D.ambil("kompensasi_peserta")).forEach((p) => (jml[p.kompensasi_id] = (jml[p.kompensasi_id] || 0) + 1));
      const datang = k.filter((x) => x.tanggal >= t), lalu = k.filter((x) => x.tanggal < t).reverse();
      return h`<div class="judul"><div><h1>Tugas kompensasi</h1><p>Jadwal pelaksanaan tugas kompensasi mahasiswa</p></div>${saya && h`<button data-a="kompen">Buat pemberitahuan</button>`}</div>
        ${!saya && h`<section class="daftar"><form class="cek" data-f="cek"><label>Cek tugas dengan NPM<input name="npm" inputmode="numeric" autocomplete="off" required minlength="5"></label><button>Cek</button></form><div id="hasil-cek" aria-live="polite"></div></section>`}
        <div class="daftar">${datang.length ? datang.map((x) => kartuKompen(x, jml)) : h`<p class="kosong">Belum ada jadwal kompensasi.</p>`}</div>
        ${lalu.length > 0 && h`<section class="daftar"><h2>Sudah lewat</h2>${lalu.map((x) => kartuKompen(x, jml))}</section>`}`;
    },

    async masuk() {
      return h`<section class="kotak masuk"><h1>Masuk staf lab</h1><p class="redup">Khusus kepala lab dan teknisi. Mahasiswa dapat melihat jadwal tanpa masuk.</p>
        ${D.contoh ? h`<button data-a="masuk-contoh" data-n="kepala">Coba sebagai kepala lab</button><button class="dua" data-a="masuk-contoh" data-n="petugas">Coba sebagai teknisi</button>`
          : h`<form data-f="masuk"><label>Email<input name="email" type="email" autocomplete="username" required></label><label>Kata sandi<input name="sandi" type="password" autocomplete="current-password" required></label><p class="salah" role="alert" hidden></p><button>Masuk</button></form>`}</section>`;
    },

    async akun() {
      const foto = fotoAkun();
      return h`<section class="kotak masuk">${foto && h`<img class="foto-akun" src="img/akun-${foto}.jpg" width="128" height="128" alt="Foto ${saya.nama}">`}<h1>${saya.nama}</h1><p>${kepala() ? "Kepala Laboratorium" : "Teknisi"}</p><button class="dua" data-a="sandi">Ganti kata sandi</button><button class="dua" data-a="keluar">Keluar</button></section>`;
    },
  };

  function isiCsvBlob(baris) {
    // Tanda petik di depan mencegah isian dijalankan sebagai rumus oleh Excel.
    const sel = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    return new Blob(["\ufeff" + baris.map((r) => r.map(sel).join(";")).join("\r\n")], { type: "text/csv" });
  }
  const STATUS_PINJAM = { diajukan: "Menunggu persetujuan", dipinjam: "Sedang dipinjam", dikembalikan: "Dikembalikan", ditolak: "Ditolak" };
  // Logo diubah ke JPEG berlatar putih agar bisa disisipkan ke PDF. Bila gagal, PDF tetap dibuat tanpa logo.
  async function logoPdf() {
    try {
      return await Promise.all(["img/logo-polinela.png", "img/logo-perjalanan-wisata.png"].map(async (src) => {
        const g = new Image(); g.src = src; await g.decode();
        const c = document.createElement("canvas"); c.width = Math.round(160 * g.naturalWidth / g.naturalHeight); c.height = 160;
        const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(g, 0, 0, c.width, c.height);
        const b = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.92));
        return { isi: new Uint8Array(await b.arrayBuffer()), l: c.width, t: c.height };
      }));
    } catch { return []; }
  }
  function simpanBerkas(nama, blob) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = nama; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  const simpanCsv = (nama, baris) => simpanBerkas(nama, isiCsvBlob(baris));

  // Memeriksa surat izin. Foto dikecilkan supaya cepat terkirim dari HP.
  async function siapkanSurat(file) {
    if (!file || !file.size) throw new Error("Surat izin belum dipilih.");
    if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
      if (file.size > 3145728) throw new Error("Ukuran PDF lebih dari 3 MB. Kecilkan dulu, atau unggah foto suratnya.");
      if (!(await file.slice(0, 1024).text()).includes("%PDF-")) throw new Error("File ini bukan PDF yang benar.");
      return new Blob([file], { type: "application/pdf" });
    }
    let g;
    try { g = await createImageBitmap(file); } catch { throw new Error("File tidak bisa dibaca. Pilih foto JPG atau PNG, atau PDF."); }
    const skala = Math.min(1, 2000 / Math.max(g.width, g.height)), k = document.createElement("canvas");
    k.width = Math.round(g.width * skala); k.height = Math.round(g.height * skala);
    const c = k.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, k.width, k.height); c.drawImage(g, 0, 0, k.width, k.height);
    const b = await new Promise((r) => k.toBlob(r, "image/jpeg", 0.85));
    if (!b || b.size > 3145728) throw new Error("Foto terlalu besar. Coba foto ulang atau unggah PDF.");
    return b;
  }
  const isianSurat = h`<label>Surat izin peminjaman<small>Foto surat (JPG, PNG) atau PDF, paling besar 3 MB</small><input type="file" name="surat" accept="image/jpeg,image/png,application/pdf,.pdf" required></label>`;
  const tombolSurat = (kode, surat) => surat[kode] && h`<button class="kecil dua" data-a="lihat-surat" data-kode="${kode}" data-jenis="${surat[kode]}">Lihat surat izin</button> <button class="kecil dua" data-a="unduh-surat" data-kode="${kode}" aria-label="Unduh surat izin ${kode}">Unduh</button>`;
  const namaSurat = (p, jenis) => `${p.tgl_pinjam}_${p.peminjam.normalize("NFKD").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "peminjam"}_${p.kode}.${{ "image/jpeg": "jpg", "image/png": "png" }[jenis] || "pdf"}`;

  // ---------- Tindakan ----------
  const satu = async (tabel, id) => { const r = await D.ambil(tabel, { sama: { id } }); if (!r[0]) throw new Error("Data tidak ditemukan. Mungkin sudah dihapus."); return r[0]; };
  const A = {
    ulang: () => mulai(),
    cetak: () => window.print(),
    geser: (_, d) => {
      const n = +d.n;
      if (S.tampil === "bulan") S.bulan = !n ? awalBulan(hariIni()) : awalBulan(geser(S.bulan, n > 0 ? 31 : -1));
      else S.minggu = n ? geser(S.minggu, n * 7) : senin(hariIni());
      return gambar();
    },
    tampil: (_, d) => {
      if (d.n === S.tampil) return;
      const t = hariIni();
      // Pindah tampilan tetap di sekitar tanggal yang sedang dilihat.
      if (d.n === "bulan") S.bulan = awalBulan(S.minggu === senin(t) ? t : geser(S.minggu, 3));
      else S.minggu = senin(S.bulan === awalBulan(t) ? t : S.bulan);
      S.tampil = d.n; return gambar();
    },
    async hari(_, d) {
      const a = await ambilJadwal(d.tgl, d.tgl);
      buka(tglPanjang(d.tgl), h`<div>${a.length ? a.map((x) => h`<button type="button" class="acara l${x.lab_id} ${x.status}" data-a="rinci" data-id="${x.id}"><b>${rentang(x)}</b><span>${x.kegiatan}${x.kelas && ", " + x.kelas}</span><span class="ruangan">${namaLab(x.lab_id)}</span>${x.status === "menunggu" && h`<span>Menunggu persetujuan</span>`}</button>`) : h`<p class="kosong">Tidak ada kegiatan terjadwal.</p>`}</div>${(saya || d.tgl >= hariIni()) && h`<p>${tombolJadwal(d.tgl)}</p>`}`);
    },
    tab: (_, d) => { S.tab = d.n; return gambar(); },
    "masuk-contoh": async (_, d) => { saya = await D.masuk(d.n); S.tab = ""; await muatStaf(); pergi(kepala() ? "pengajuan" : "beranda"); },
    keluar: async () => { await D.keluar(); saya = null; pergi("beranda"); },
    sandi: () => buka("Ganti kata sandi", h`<label>Kata sandi baru<small>Minimal 8 karakter</small><input name="a" type="password" minlength="8" autocomplete="new-password" required></label><label>Ulangi kata sandi baru<input name="b" type="password" autocomplete="new-password" required></label>`, async (f) => {
      if (f.get("a") !== f.get("b")) throw new Error("Kedua isian belum sama."); await D.gantiSandi(f.get("a")); return "Kata sandi sudah diganti."; }),

    async jadwal(id, d) {
      const a = id ? await satu("jadwal", id) : { lab_id: S.lab || 1, tanggal: d?.tgl || hariIni(), mulai: "08:00", selesai: "10:00", kegiatan: "", kelas: "", pengampu: "" };
      buka(id ? "Ubah jadwal" : kepala() ? "Tambah jadwal" : "Ajukan jadwal", h`
        <label>Kegiatan atau mata kuliah<input name="kegiatan" maxlength="200" required value="${a.kegiatan}"></label>
        <label>Lab<select name="lab">${opsiLab(a.lab_id)}</select></label>
        <div class="dua-kolom"><label>Tanggal<input type="date" name="tanggal" required value="${a.tanggal}"></label><label>Mulai<input type="time" name="mulai" required value="${a.mulai.slice(0, 5)}"></label><label>Selesai<input type="time" name="selesai" required value="${a.selesai.slice(0, 5)}"></label></div>
        <div class="dua-kolom"><label>Kelas atau kelompok<input name="kelas" value="${a.kelas}"></label><label>Dosen atau penanggung jawab<input name="pengampu" value="${a.pengampu}"></label></div>
        ${!id && h`<label>Berulang tiap minggu, jumlah pertemuan<small>Isi 1 bila hanya sekali</small><input type="number" name="ulang" min="1" max="24" value="1" required></label>`}
        ${!kepala() && h`<p class="redup">${id && a.status === "disetujui" ? "Setelah diubah, jadwal ini perlu disetujui ulang dan sementara tidak terlihat oleh mahasiswa." : "Jadwal tampil untuk mahasiswa setelah disetujui kepala lab."}</p>`}`,
      async (f) => {
        const b = { kegiatan: wajib(f, "kegiatan", "Kegiatan"), lab_id: +f.get("lab"), tanggal: f.get("tanggal"), mulai: f.get("mulai"), selesai: f.get("selesai"), kelas: teks(f, "kelas"), pengampu: teks(f, "pengampu") };
        if (b.selesai <= b.mulai) throw new Error("Jam selesai harus setelah jam mulai.");
        const n = id ? 1 : +f.get("ulang");
        const daftar = Array.from({ length: n }, (_, i) => ({ ...b, tanggal: geser(b.tanggal, i * 7) }));
        const ada = (await D.ambil("jadwal", { dari: b.tanggal, sampai: daftar.at(-1).tanggal, sama: { status: "disetujui" } })).filter((x) => x.id !== id);
        const bentrok = daftar.map((x) => ada.find((y) => tumpang(x, y))).filter(Boolean);
        if (bentrok.length) throw new Error(`Bentrok pada ${bentrok.map((x) => `${tglPendek(x.tanggal)} (${x.kegiatan}, ${rentang(x)})`).join("; ")}. Pilih jam, tanggal, atau lab lain.`);
        const status = kepala() ? "disetujui" : "menunggu";
        if (id) await D.ubah("jadwal", id, { ...b, status });
        else { const seri = crypto.randomUUID ? crypto.randomUUID() : undefined; await D.tambah("jadwal", daftar.map((x) => ({ ...x, status, ...(seri && { seri }) }))); }
        return kepala() ? "Jadwal tersimpan dan sudah tampil untuk mahasiswa." : "Terkirim ke kepala lab untuk disetujui.";
      }, { tombol: kepala() ? "Simpan" : "Kirim pengajuan" });
    },
    async reservasi(_, d) {
      const t = d.tgl || hariIni(), ds = await D.ambil("dosen", { sama: { aktif: true }, urut: ["nama"] });
      buka("Ajukan reservasi ruang", h`<fieldset><legend>Anda mengajukan sebagai</legend><div class="pilihan berdua"><label><input type="radio" name="sebagai" value="mahasiswa" checked><span>Mahasiswa</span></label><label><input type="radio" name="sebagai" value="dosen"><span>Dosen</span></label></div></fieldset>
        <fieldset data-untuk="mahasiswa"><div class="dua-kolom atas"><label>NPM<input name="npm" inputmode="numeric" autocomplete="off" required minlength="5" maxlength="20"></label><label>Nama sesuai E-Kuliah<input name="nama" autocomplete="name" required minlength="2" maxlength="150"></label></div></fieldset>
        <fieldset data-untuk="dosen" hidden disabled><div class="dua-kolom atas"><label>Nama dosen<select name="dosen" required><option value="">Pilih nama</option>${ds.map((x) => h`<option value="${x.id}">${x.nama}</option>`)}</select><small>Nama belum ada? Hubungi teknisi lab.</small></label></div></fieldset>
        <div class="dua-kolom"><label>Email<input name="email" type="email" autocomplete="email" required maxlength="150"></label><label>Nomor HP<input name="kontak" type="tel" autocomplete="tel" required minlength="8" maxlength="20"></label></div>
        <label>Lab<select name="lab">${opsiLab(S.lab || 1)}</select></label>
        <div class="dua-kolom"><label>Tanggal<input type="date" name="tanggal" required min="${hariIni()}" max="${geser(hariIni(), 60)}" value="${t}"></label><label>Mulai<input type="time" name="mulai" required></label><label>Selesai<input type="time" name="selesai" required></label></div>
        <label>Kegiatan<input name="kegiatan" required minlength="3" maxlength="200"></label><fieldset data-untuk="mahasiswa"><label>Dosen penanggung jawab<input name="pengampu" list="daftar-dosen" required minlength="3" maxlength="100"></label><datalist id="daftar-dosen">${ds.map((x) => h`<option value="${x.nama}">`)}</datalist></fieldset>
        <fieldset data-untuk="dosen" hidden disabled><label>Kelas atau peserta (boleh kosong)<input name="kelas" maxlength="100"></label></fieldset>
        <p class="redup">Reservasi berlaku setelah disetujui kepala lab atau teknisi. Yang tampil di jadwal umum hanya kegiatan, kelas, dan nama dosen. NPM, nama mahasiswa, email, dan nomor HP hanya terlihat oleh staf lab.</p>`, async (f) => {
        const dosen = f.get("sebagai") === "dosen";
        const u = { dosen, email: teks(f, "email"), kontak: teks(f, "kontak"), lab_id: +f.get("lab"), tanggal: f.get("tanggal"), mulai: f.get("mulai"), selesai: f.get("selesai"), kegiatan: teks(f, "kegiatan"),
          ...(dosen ? { dosen_id: +f.get("dosen"), kelas: teks(f, "kelas") } : { npm: teks(f, "npm"), nama: teks(f, "nama"), pengampu: teks(f, "pengampu") }) };
        if (u.selesai <= u.mulai) throw new Error("Jam selesai harus setelah jam mulai.");
        const kode = await D.ajukanRuang(u);
        setTimeout(() => buka("Reservasi terkirim", h`<p>Kode reservasi Anda:</p><p class="kode">${kode}</p><p>Catat kode ini. Pakai di bagian bawah halaman Jadwal ruang untuk mengecek apakah reservasi sudah disetujui.</p>`), 0);
        return "";
      }, { tombol: "Kirim reservasi" });
    },
    async rinci(id) {
      const a = await satu("jadwal", id), p = saya ? (await pemohon([a]))[id] : null;
      buka(a.kegiatan, h`<p>${tglPanjang(a.tanggal)}<br><b>${rentang(a)} WIB</b><br>${namaLab(a.lab_id)}</p>${a.kelas && h`<p>Kelas: ${a.kelas}</p>`}${a.pengampu && h`<p>Penanggung jawab: ${a.pengampu}</p>`}
        ${saya && h`<p class="redup">${infoPemohon(a, p)}<br>${a.status === "disetujui" ? (a.diputus_oleh ? "Disetujui oleh " + namaStaf(a.diputus_oleh) + "." : "Sudah disetujui.") : "Menunggu persetujuan."}</p><div class="aksi">
          ${bolehPutus(a) && a.status === "menunggu" && h`<button type="button" data-a="setuju" data-id="${id}">Setujui</button>`}
          <button type="button" class="dua" data-a="jadwal" data-id="${id}">Ubah</button>${(kepala() || a.status !== "disetujui") && h`<button type="button" class="hapus" data-a="hapus-jadwal" data-id="${id}">Hapus</button>`}</div>`}`);
    },
    async setuju(_, d) {
      const ids = d.id.split(",").map(Number); let ok = 0, galat;
      for (const i of ids) try { await D.ubah("jadwal", i, { status: "disetujui", catatan_kepala: "" }); ok++; } catch (e) { galat = e; }
      if (dlg.open) dlg.close();
      await gambar();
      kabar(galat ? `${ok} dari ${ids.length} disetujui. ${pesan(galat)}` : `${ok} jadwal disetujui dan tampil untuk mahasiswa.`);
    },
    tolak(_, d) {
      const ids = d.id.split(",").map(Number);
      buka(ids.length > 1 ? `Tolak ${ids.length} jadwal` : "Tolak jadwal", h`<label>Alasan<small>${d.asal === "mahasiswa" || d.asal === "dosen" ? `Terlihat oleh ${d.asal} saat mengecek kode` : "Dibaca oleh teknisi, tidak tampil untuk mahasiswa"}</small><textarea name="c" required></textarea></label>`, async (f) => {
        const c = wajib(f, "c", "Alasan"); for (const i of ids) await D.ubah("jadwal", i, { status: "ditolak", catatan_kepala: c }); return "Pengajuan ditolak."; }, { tombol: "Tolak", bahaya: true });
    },
    "hapus-jadwal": async (id) => { const a = await satu("jadwal", id); yakin("Hapus jadwal?", `${a.kegiatan}, ${tglPanjang(a.tanggal)}. Hanya tanggal ini yang dihapus dan tidak bisa dikembalikan.`, async () => { await D.hapus("jadwal", id); return "Jadwal dihapus."; }, "Hapus"); },

    async barang(id) {
      const jenis = perJenis(await D.ambil("inventaris")).map(([k]) => k).filter((k) => k !== "Lainnya");
      const b = id ? await satu("inventaris", id) : { kode: "", nama: "", lab_id: S.lab || 1, kategori: "", jumlah: 1, rusak: 0, keterangan: "" };
      buka(id ? "Ubah barang" : "Tambah barang", h`<div class="dua-kolom"><label>Nama barang<input name="nama" required value="${b.nama}"></label><label>Kode<input name="kode" required value="${b.kode}"></label></div>
        <div class="dua-kolom"><label>Lab<select name="lab">${opsiLab(b.lab_id)}</select></label><label>Jenis barang<input name="kategori" list="daftar-jenis" maxlength="60" placeholder="Pilih atau tulis baru" value="${b.kategori}"></label><datalist id="daftar-jenis">${jenis.map((k) => h`<option value="${k}">`)}</datalist></div>
        <div class="dua-kolom"><label>Jumlah total<input type="number" name="jumlah" min="0" required value="${b.jumlah}"></label><label>Rusak berat/hilang<input type="number" name="rusak" min="0" required value="${b.rusak}"></label></div>
        <label>Keterangan<input name="keterangan" value="${b.keterangan}"></label>`, async (f) => {
        const x = { nama: wajib(f, "nama", "Nama barang"), kode: wajib(f, "kode", "Kode"), lab_id: +f.get("lab"), kategori: teks(f, "kategori"), jumlah: +f.get("jumlah"), rusak: +f.get("rusak"), keterangan: teks(f, "keterangan") };
        id ? await D.ubah("inventaris", id, x) : await D.tambah("inventaris", [x]); return "Data barang tersimpan."; });
    },
    "hapus-barang": async (id) => { const b = await satu("inventaris", id); yakin("Hapus barang?", `${b.nama} (${b.kode}) akan dihapus dari inventaris.`, async () => { await D.hapus("inventaris", id); return "Barang dihapus."; }, "Hapus"); },

    async pinjam() {
      const umum = !saya, sisa = (b) => (umum ? b.jumlah - b.rusak : tersedia(b));
      const inv = (await D.ambil("inventaris", { urut: ["nama"] })).filter((b) => sisa(b) > 0);
      if (!inv.length) return kabar("Tidak ada barang yang tersedia untuk dipinjam.");
      const w = umum ? new Mentah("required") : "";
      const baris = h`<div class="baris-barang"><select name="barang" aria-label="Barang">${perJenis(inv).map(([k, g]) => h`<optgroup label="${k}">${g.map((b) => h`<option value="${b.id}">${b.nama}, tersedia ${tersedia(b)}</option>`)}</optgroup>`)}</select><input type="number" name="jumlah" min="1" value="1" required aria-label="Jumlah"><button type="button" class="dua" data-buang aria-label="Hapus baris">×</button></div>`;
      const f = buka(umum ? "Ajukan peminjaman" : "Catat peminjaman", h`<div><b>Barang dan jumlah</b><div id="baris">${baris}</div><p style="margin-top:8px"><button type="button" class="kecil dua" data-baris>Tambah barang lain</button></p></div>
        <div class="dua-kolom"><label>Nama peminjam<input name="peminjam" required minlength="3" maxlength="100"></label><label>NPM<input name="npm" inputmode="numeric" ${w} minlength="5" maxlength="20"></label></div>
        <div class="dua-kolom"><label>Kelas<input name="kelas" ${w} maxlength="50"></label><label>Nomor HP<input name="kontak" type="tel" ${w} minlength="8" maxlength="20"></label></div>
        <label>Keperluan<input name="keperluan" ${w} maxlength="300"></label>
        <div class="dua-kolom"><label>Tanggal pinjam<input type="date" name="tgl" required value="${hariIni()}"></label><label>Batas kembali<input type="date" name="batas" required value="${geser(hariIni(), 1)}"></label></div>
        ${umum && isianSurat}
        <p class="redup">${umum ? "Pengajuan diperiksa teknisi lab. Nama, NPM, nomor HP, dan surat izin hanya terlihat oleh staf lab." : "Untuk peminjaman langsung di lab. Catatan ini langsung disetujui atas nama Anda."}</p>`, async (f) => {
        const u = { peminjam: wajib(f, "peminjam", "Nama peminjam"), npm: teks(f, "npm"), kelas: teks(f, "kelas"), kontak: teks(f, "kontak"), keperluan: teks(f, "keperluan"), tgl_pinjam: f.get("tgl"), batas: f.get("batas") };
        if (u.batas < u.tgl_pinjam) throw new Error("Batas kembali tidak boleh sebelum tanggal pinjam.");
        const n = f.getAll("jumlah"), daftar = f.getAll("barang").map((b, i) => ({ id: +b, jumlah: +n[i] }));
        if (umum) {
          const surat = await siapkanSurat(f.get("surat"));
          const kode = await D.ajukanPinjam(u, daftar);
          let gagal = false;
          try { await D.unggahSurat(kode, surat); } catch { gagal = true; }
          setTimeout(() => buka("Pengajuan terkirim", h`<p>Kode pengajuan Anda:</p><p class="kode">${kode}</p><p>Catat kode ini. Pakai di halaman Inventaris &amp; Peminjaman Alat Lab untuk mengecek apakah teknisi sudah menyetujui.</p>${gagal && h`<p class="salah">Pengajuan tersimpan, tetapi surat izinnya gagal terkirim.</p><p><button type="button" data-a="unggah" data-kode="${kode}">Unggah surat lagi</button></p>`}`), 0);
          return "";
        }
        await D.tambah("pinjam", daftar.map((x) => ({ ...u, inventaris_id: x.id, jumlah: x.jumlah }))); return "Peminjaman tercatat dan stok sudah dikurangi."; }, { tombol: umum ? "Kirim pengajuan" : "Simpan" });
      f.addEventListener("click", (e) => {
        if (e.target.closest("[data-baris]") && $("#baris", f).children.length < 10) $("#baris", f).insertAdjacentHTML("beforeend", baris.s);
        if (e.target.closest("[data-buang]") && $("#baris", f).children.length > 1) e.target.closest(".baris-barang").remove();
      });
    },
    unggah(_, d) {
      buka("Unggah surat izin", h`<p>Kode pengajuan <b>${d.kode}</b></p>${isianSurat}`, async (f) => {
        const surat = await siapkanSurat(f.get("surat"));
        try { await D.unggahSurat(d.kode, surat); } catch (e) {
          throw /row-level security|policy/i.test(e.message) ? new Error("Pengajuan ini sudah diproses, jadi suratnya tidak bisa ditambahkan. Hubungi teknisi lab.") : e;
        }
        return "Surat izin sudah terkirim.";
      }, { tombol: "Unggah" });
    },
    async "lihat-surat"(_, d) {
      const url = await D.tautanSurat(d.kode);
      buka("Surat izin peminjaman", h`${d.jenis !== "application/pdf" && h`<img class="surat" src="${url}" alt="Surat izin peminjaman kode ${d.kode}">`}<p><a class="tombol" href="${url}" target="_blank" rel="noopener">${d.jenis === "application/pdf" ? "Buka PDF" : "Buka ukuran penuh"}</a> <button type="button" class="dua" data-a="unduh-surat" data-kode="${d.kode}">Unduh</button></p><p class="redup">Tautan ini berlaku 10 menit.</p>`);
    },
    async "unduh-surat"(_, d) {
      const [p] = await D.ambil("pinjam", { sama: { kode: d.kode }, batas: 1 });
      if (!p) throw new Error("Data tidak ditemukan. Mungkin sudah dihapus.");
      const b = await D.unduhSurat(d.kode);
      simpanBerkas(namaSurat(p, b.type), b);
    },
    "unduh-semua-surat"() {
      // Bawaan: semester yang sedang berjalan.
      const [tahun, jenis] = semester(hariIni()).split(" "), [y1, y2] = tahun.split("/");
      const awal = jenis === "Ganjil" ? y1 + "-08-01" : y2 + "-02-01", akhir = jenis === "Ganjil" ? y2 + "-01-31" : y2 + "-07-31";
      const f = buka("Unduh semua surat izin", h`<p>Semua surat izin digabung menjadi satu file ZIP, lengkap dengan daftarnya.</p>
        <div class="dua-kolom"><label>Tanggal pinjam dari<input type="date" name="dari" required value="${awal}"></label><label>Sampai<input type="date" name="sampai" required value="${akhir}"></label></div><p id="maju" role="status" class="redup"></p>`, async (d) => {
        const dari = d.get("dari"), sampai = d.get("sampai"), maju = $("#maju", f);
        if (sampai < dari) throw new Error("Tanggal akhir tidak boleh sebelum tanggal awal.");
        maju.textContent = "Mencari surat…";
        try {
          const [p, inv] = await Promise.all([D.ambil("pinjam", { dari, sampai, kolomTanggal: "tgl_pinjam", urut: ["tgl_pinjam"] }), D.ambil("inventaris")]);
          const B = Object.fromEntries(inv.map((x) => [x.id, x.nama])), G = {};
          p.forEach((x) => (G[x.kode] = G[x.kode] || []).push(x));
          const s = (await D.daftarSurat(Object.keys(G))).sort((a, b) => (G[a.kode][0].tgl_pinjam + a.kode < G[b.kode][0].tgl_pinjam + b.kode ? -1 : 1));
          if (!s.length) throw new Error("Tidak ada surat izin pada rentang tanggal ini.");
          if (s.length > 300) throw new Error(`Ada ${s.length} surat. Paling banyak 300 surat sekali unduh, jadi persempit rentang tanggalnya.`);
          const hasil = []; let mulai = 0, selesai = 0;
          await Promise.all([1, 2, 3, 4].map(async () => {
            while (mulai < s.length) {
              const i = mulai++;
              try { const b = await D.unduhSurat(s[i].kode); hasil[i] = { nama: namaSurat(G[s[i].kode][0], b.type), isi: new Uint8Array(await b.arrayBuffer()) }; } catch {}
              maju.textContent = `Mengunduh ${++selesai} dari ${s.length} surat…`;
            }
          }));
          const ada = hasil.filter(Boolean);
          if (!ada.length) throw new Error("Surat gagal diunduh. Periksa internet Anda, lalu coba lagi.");
          const csv = isiCsvBlob([["File surat", "Kode", "Tanggal pinjam", "Batas kembali", "Peminjam", "NPM", "Kelas", "Keperluan", "Barang", "Status"],
            ...s.map((x, i) => { const g = G[x.kode], a = g[0]; return [hasil[i]?.nama || "GAGAL DIUNDUH", x.kode, a.tgl_pinjam, a.batas, a.peminjam, a.npm, a.kelas, a.keperluan, g.map((y) => `${y.jumlah} x ${B[y.inventaris_id]}`).join(", "), [...new Set(g.map((y) => y.status))].join(", ")]; })]);
          ada.push({ nama: "daftar-surat.csv", isi: new Uint8Array(await csv.arrayBuffer()) });
          simpanBerkas(`surat-izin_${dari}_sampai_${sampai}.zip`, window.buatZip(ada));
          const gagal = s.length - ada.length + 1;
          return gagal ? `${ada.length - 1} surat terunduh, ${gagal} gagal. Lihat daftar-surat.csv, lalu coba lagi.` : `${s.length} surat terunduh.`;
        } finally { maju.textContent = ""; }
      }, { tombol: "Unduh ZIP" });
    },
    async "setuju-pinjam"(_, d) {
      const ids = d.id.split(",").map(Number); let ok = 0, galat;
      for (const i of ids) try { await D.ubah("pinjam", i, { status: "dipinjam" }); ok++; } catch (e) { galat = e; }
      await gambar();
      kabar(galat ? `${ok} dari ${ids.length} disetujui. ${pesan(galat)}` : "Peminjaman disetujui dan stok sudah dikurangi.");
    },
    "tolak-pinjam"(_, d) {
      const ids = d.id.split(",").map(Number);
      buka("Tolak pengajuan", h`<label>Alasan<small>Terlihat oleh mahasiswa saat mengecek kode</small><textarea name="c" required maxlength="300"></textarea></label>`, async (f) => {
        const c = wajib(f, "c", "Alasan"); for (const i of ids) await D.ubah("pinjam", i, { status: "ditolak", alasan_tolak: c }); return "Pengajuan ditolak."; }, { tombol: "Tolak", bahaya: true });
    },
    async kembali(id) {
      const p = await satu("pinjam", id), b = await satu("inventaris", p.inventaris_id);
      buka("Terima pengembalian", h`<p><b>${p.jumlah} × ${b.nama}</b> dari ${p.peminjam}</p><div class="dua-kolom"><label>Tanggal kembali<input type="date" name="tgl" required value="${hariIni()}"></label><label>Jumlah rusak berat/hilang<input type="number" name="rusak" min="0" max="${p.jumlah}" value="0" required></label></div><label>Catatan kondisi<small>Tulis di sini kalau hanya rusak ringan</small><textarea name="catatan"></textarea></label>`, async (f) => {
        await D.ubah("pinjam", id, { status: "dikembalikan", tgl_kembali: f.get("tgl"), jumlah_rusak: +f.get("rusak"), catatan_kembali: teks(f, "catatan") }); return "Barang diterima dan stok sudah diperbarui."; }, { tombol: "Terima barang" });
    },
    unduh() {
      const f = buka("Unduh data peminjaman", h`<fieldset><legend>Format</legend><div class="pilihan berdua"><label><input type="radio" name="format" value="xlsx" checked><span>Excel</span></label><label><input type="radio" name="format" value="pdf"><span>PDF</span></label></div></fieldset>
        <label>Status<select name="status"><option value="">Semua status</option>${Object.entries(STATUS_PINJAM).map(([k, v]) => h`<option value="${k}">${v}</option>`)}</select></label>
        <div class="dua-kolom"><label>Tanggal pinjam dari<input type="date" name="dari"></label><label>Sampai<input type="date" name="sampai"></label></div>
        <p class="redup">Kosongkan tanggal untuk mengunduh semua data. PDF berisi ringkasan siap cetak, sedangkan Excel berisi semua kolom.</p>`, async (d) => {
        const dari = d.get("dari"), sampai = d.get("sampai"), status = d.get("status"), pdf = d.get("format") === "pdf";
        if (dari && sampai && sampai < dari) throw new Error("Tanggal akhir tidak boleh sebelum tanggal awal.");
        const [p, inv] = await Promise.all([D.ambil("pinjam", { ...(dari && { dari }), ...(sampai && { sampai }), kolomTanggal: "tgl_pinjam", ...(status && { sama: { status } }), urut: ["tgl_pinjam"] }), D.ambil("inventaris")]);
        if (!p.length) throw new Error("Tidak ada data peminjaman dengan pilihan ini.");
        const B = Object.fromEntries(inv.map((x) => [x.id, x])), t = hariIni(), staf = (i) => (i ? namaStaf(i) : "");
        const rentangTgl = dari && sampai ? `${tglPendek(dari)} sampai ${tglPendek(sampai)}` : dari ? `Sejak ${tglPendek(dari)}` : sampai ? `Sampai ${tglPendek(sampai)}` : "Semua tanggal";
        const umum = { judul: "Data Peminjaman Alat Lab Perjalanan Wisata", keterangan: `Politeknik Negeri Lampung. ${rentangTgl}. ${status ? STATUS_PINJAM[status] : "Semua status"}. ${p.length} catatan.` };
        const nama = `peminjaman-lab-${t}.${pdf ? "pdf" : "xlsx"}`;
        const st = (x) => STATUS_PINJAM[x.status] + (x.status === "dipinjam" && x.batas < t ? " (terlambat)" : "");
        if (pdf) {
          const kolom = [["No", 24, 1], ["Tanggal pinjam", 58], ["Batas kembali", 58], ["Barang", 130], ["Jumlah", 46, 1], ["Peminjam", 140], ["Keperluan", 110], ["Status", 62], ["Pengembalian dan catatan", 120], ["Diputuskan oleh", 90]].map(([judul, lebar, kanan]) => ({ judul, lebar, kanan }));
          const baris = p.map((x, i) => { const b = B[x.inventaris_id] || {}; return [i + 1, tglPendek(x.tgl_pinjam), tglPendek(x.batas), `${b.nama || ""}\n${b.kode || ""}`, x.jumlah, [x.peminjam, [x.npm, x.kelas].filter(Boolean).join(", "), x.kontak].filter(Boolean).join("\n"), x.keperluan, st(x),
            [x.tgl_kembali && "Kembali " + tglPendek(x.tgl_kembali), x.jumlah_rusak > 0 && x.jumlah_rusak + " rusak berat/hilang", x.catatan_kembali, x.alasan_tolak && "Alasan: " + x.alasan_tolak].filter(Boolean).join("\n"), staf(x.dicatat_oleh)]; });
          simpanBerkas(nama, window.buatPdf({ ...umum, kolom, baris, kaki: `Diunduh ${tglPendek(t)} oleh ${saya.nama}`, logo: await logoPdf() }));
        } else {
          const kolom = [["No", 6, "angka"], ["Kode pengajuan", 15], ["Tanggal pinjam", 13, "tanggal"], ["Batas kembali", 13, "tanggal"], ["Status", 22], ["Kode barang", 13], ["Barang", 28], ["Lab", 24], ["Jumlah", 9, "angka"], ["Peminjam", 26], ["NPM", 13], ["Kelas", 12], ["Nomor HP", 16], ["Keperluan", 30], ["Tanggal kembali", 13, "tanggal"], ["Rusak berat/hilang", 12, "angka"], ["Catatan", 28], ["Alasan ditolak", 28], ["Diputuskan oleh", 30], ["Diterima oleh", 30]].map(([judul, lebar, jenis]) => ({ judul, lebar, jenis }));
          const baris = p.map((x, i) => { const b = B[x.inventaris_id] || {}; return [i + 1, x.kode, x.tgl_pinjam, x.batas, st(x), b.kode, b.nama, namaLab(b.lab_id), x.jumlah, x.peminjam, x.npm, x.kelas, x.kontak, x.keperluan, x.tgl_kembali, x.jumlah_rusak, x.catatan_kembali, x.alasan_tolak, staf(x.dicatat_oleh), staf(x.diterima_oleh)]; });
          simpanBerkas(nama, window.buatXlsx({ ...umum, lembar: "Peminjaman", kolom, baris }));
        }
        return `${p.length} catatan diunduh.`;
      }, { tombol: "Unduh" });
      return f;
    },

    foto(id) {
      const [nama, ket, foto, l, t] = GALERI[id];
      buka(nama, h`<img class="foto-besar" src="img/galeri-${foto}.jpg" width="${l}" height="${t}" alt="${nama}, ${ket}">`, null, { besar: true });
    },
    async "data-dosen"() {
      const n = await D.ambil("dosen", { urut: ["nama"] });
      buka("Data dosen", h`<p class="redup">Dosen aktif dapat memilih namanya saat mengajukan reservasi ruang.</p><p><button type="button" data-a="dosen">Tambah dosen</button></p>
        <ul class="tanggal-seri">${n.map((x) => h`<li><span><b>${x.nama}</b>${!x.aktif && h`<br><span class="redup">Tidak aktif</span>`}</span><button type="button" class="kecil dua" data-a="dosen" data-id="${x.id}">Ubah</button></li>`)}</ul>`);
    },
    async dosen(id) {
      const x = id ? await satu("dosen", id) : { nama: "", aktif: true };
      buka(id ? "Ubah data dosen" : "Tambah dosen", h`<label>Nama dan gelar<input name="nama" required minlength="3" maxlength="100" value="${x.nama}"></label>
        <label class="centang"><input type="checkbox" name="aktif" ${x.aktif ? new Mentah("checked") : ""}> Aktif, tampil di formulir reservasi</label>`, async (f) => {
        const isi = { nama: wajib(f, "nama", "Nama"), aktif: f.has("aktif") };
        id ? await D.ubah("dosen", id, isi) : await D.tambah("dosen", [isi]); return "Data dosen tersimpan."; });
    },
    async mhs(id) {
      const m = id ? await satu("mahasiswa", id) : { npm: "", nama: "", angkatan: +semester(hariIni()).slice(0, 4), kelas: "", aktif: true };
      const f = buka(id ? "Ubah data mahasiswa" : "Tambah mahasiswa", h`<label>Nama<input name="nama" required maxlength="150" value="${m.nama}"></label>
        <div class="dua-kolom"><label>NPM<input name="npm" required pattern="[0-9A-Za-z.]{5,20}" value="${m.npm}"></label><label>Angkatan<input type="number" name="angkatan" min="2000" max="2100" required value="${m.angkatan}"></label><label>Kelas<input name="kelas" maxlength="30" value="${m.kelas}"></label></div>
        <label class="centang"><input type="checkbox" name="aktif" ${m.aktif ? new Mentah("checked") : ""}> Aktif, boleh memberi penilaian</label>${id && h`<p><button type="button" class="kecil hapus" data-a="hapus-mhs" data-id="${id}">Hapus mahasiswa</button></p>`}`, async (f) => {
        const x = { nama: wajib(f, "nama", "Nama"), npm: wajib(f, "npm", "NPM"), angkatan: +f.get("angkatan"), kelas: teks(f, "kelas"), aktif: f.has("aktif") };
        id ? await D.ubah("mahasiswa", id, x) : await D.tambah("mahasiswa", [x]); return "Data mahasiswa tersimpan."; });
      return f;
    },
    "hapus-mhs": async (id) => { const m = await satu("mahasiswa", id); yakin("Hapus mahasiswa?", `${m.nama} (${m.npm}) akan dihapus dari daftar.`, async () => { await D.hapus("mahasiswa", id); return "Data dihapus."; }, "Hapus"); },
    "status-angkatan": (_, d) => {
      const aktif = d.n === "1";
      buka(`${aktif ? "Aktifkan" : "Nonaktifkan"} angkatan ${d.angkatan}?`, h`<p>${aktif ? "Semua mahasiswa angkatan ini dapat memberi penilaian lagi." : "Mahasiswa angkatan ini tidak bisa memberi penilaian lagi. Data dan penilaian lama tetap tersimpan, dan angkatan ini bisa diaktifkan kembali."}</p>`, async () => { await D.aktifkanAngkatan(+d.angkatan, aktif); return `Angkatan ${d.angkatan} ${aktif ? "diaktifkan" : "dinonaktifkan"}.`; }, { tombol: aktif ? "Aktifkan" : "Nonaktifkan" });
    },
    async impor() {
      // Yang belum masuk kelas tidak aktif, dan menjadi aktif begitu daftar terbaru mencantumkan kelasnya.
      const belum = (m) => /^belum masuk$/i.test(m.kelas);
      const statusBaru = (m, l) => (belum(m) ? false : !l || belum(l) ? true : l.aktif);
      const lama = Object.fromEntries((await D.ambil("mahasiswa")).map((m) => [m.npm, m]));
      let data = [];
      const f = buka("Impor data mahasiswa", h`<label>File Excel (.xlsx) atau CSV<small>Harus ada kolom NPM dan Nama. Kolom Angkatan dan Kelas ikut dibaca bila ada.</small><input type="file" name="file" accept=".xlsx,.csv,.txt" required></label><div id="hasil-impor" aria-live="polite"></div>
        <p class="redup">NPM yang sudah ada akan diperbarui, NPM baru akan ditambahkan. Mahasiswa berketerangan "Belum masuk" kelas disimpan sebagai tidak aktif. Tidak ada data yang dihapus.</p>`, async (d) => {
        const pilih = d.getAll("angkatan").map(Number), baris = data.filter((m) => pilih.includes(m.angkatan));
        if (!data.length) throw new Error("Pilih file yang berisi kolom NPM dan Nama.");
        if (!baris.length) throw new Error("Centang minimal satu angkatan.");
        await D.simpanMahasiswa(baris.map((m) => ({ ...m, aktif: statusBaru(m, lama[m.npm]) })));
        return `${baris.length} data mahasiswa tersimpan.`;
      }, { tombol: "Impor" });
      f.elements.file.addEventListener("change", async (e) => {
        const wadah = $("#hasil-impor", f), file = e.target.files[0]; data = []; pasang(wadah, h``); if (!file) return;
        try {
          data = window.cariMahasiswa(await window.bacaTabel(file));
          if (!data.length) throw new Error("Tidak ditemukan tabel dengan kolom NPM dan Nama di file ini.");
          const g = [...new Set(data.map((m) => m.angkatan))].sort().reverse(), batas = g[0] - 2;
          pasang(wadah, h`<fieldset><legend>Angkatan yang diimpor</legend>${g.map((x) => { const a = data.filter((m) => m.angkatan === x), baru = a.filter((m) => !lama[m.npm]).length; return h`<label class="centang"><input type="checkbox" name="angkatan" value="${x}" ${x >= batas ? new Mentah("checked") : ""}> ${x}: ${a.length} mahasiswa, ${baru} baru</label>`; })}</fieldset>`);
        } catch (x) { data = []; pasang(wadah, h`<p class="salah">${pesan(x)}</p>`); }
      });
    },
    async "unduh-nilai"() {
      const [n, mhs] = await Promise.all([D.ambil("penilaian", { sama: S.periode === "semua" ? {} : { semester: S.periode }, urut: ["diisi_pada"] }), D.ambil("mahasiswa")]);
      const M = Object.fromEntries(mhs.map((m) => [m.id, m]));
      simpanCsv(`penilaian-lab-${S.periode.replace(/[^0-9A-Za-z]+/g, "-")}.csv`, [["Waktu pengisian", "Semester", "Email", "NPM", "Nama", "Angkatan", "Kelas", "Lab", ...ASPEK.map((x) => x[1]), "Saran"],
        ...n.map((x) => { const m = M[x.mahasiswa_id] || {}; return [waktu(x.diisi_pada), x.semester, x.email, m.npm, m.nama, m.angkatan, m.kelas, namaLab(x.lab_id), ...ASPEK.map(([k]) => x[k]), x.saran]; })]);
    },

    async kompen(id) {
      const k = id ? await satu("kompensasi", id) : { judul: "", uraian: "", tanggal: geser(hariIni(), 1), mulai: "08:00", selesai: "12:00", tempat: LAB[0].nama, sasaran: "", penanggung_jawab: saya.nama };
      buka(id ? "Ubah pemberitahuan" : "Buat pemberitahuan kompensasi", h`<label>Judul tugas<input name="judul" required value="${k.judul}"></label>
        <div class="dua-kolom"><label>Tanggal<input type="date" name="tanggal" required value="${k.tanggal}"></label><label>Mulai<input type="time" name="mulai" required value="${k.mulai.slice(0, 5)}"></label><label>Selesai<input type="time" name="selesai" required value="${k.selesai.slice(0, 5)}"></label></div>
        <label>Tempat<input name="tempat" required list="tempat" value="${k.tempat}"></label><datalist id="tempat">${LAB.map((l) => h`<option value="${l.nama}">`)}</datalist>
        <div class="dua-kolom"><label>Untuk kelas<input name="sasaran" value="${k.sasaran}"></label><label>Penanggung jawab<input name="pj" value="${k.penanggung_jawab}"></label></div>
        <label>Uraian dan perlengkapan<textarea name="uraian">${k.uraian}</textarea></label><p class="redup">Pemberitahuan langsung terlihat oleh semua orang. Masukkan nama mahasiswa lewat tombol Peserta, bukan di sini.</p>`, async (f) => {
        const x = { judul: wajib(f, "judul", "Judul"), tanggal: f.get("tanggal"), mulai: f.get("mulai"), selesai: f.get("selesai"), tempat: wajib(f, "tempat", "Tempat"), sasaran: teks(f, "sasaran"), penanggung_jawab: teks(f, "pj"), uraian: teks(f, "uraian") };
        if (x.selesai <= x.mulai) throw new Error("Jam selesai harus setelah jam mulai.");
        id ? await D.ubah("kompensasi", id, x) : await D.tambah("kompensasi", [x]); return "Pemberitahuan sudah tampil."; }, { tombol: "Terbitkan" });
    },
    "hapus-kompen": async (id) => { const k = await satu("kompensasi", id); yakin("Hapus pemberitahuan?", `${k.judul} beserta daftar peserta dan status kehadirannya akan dihapus permanen.`, async () => { await D.hapus("kompensasi", id); return "Pemberitahuan dihapus."; }, "Hapus"); },
    async peserta(id) {
      const [k, p] = await Promise.all([satu("kompensasi", id), D.ambil("kompensasi_peserta", { sama: { kompensasi_id: id }, urut: ["kelas", "nama"] })]);
      const f = buka("Peserta: " + k.judul, h`<div class="gulir">${p.length ? h`<table class="susun"><thead><tr><th>Mahasiswa</th><th>Kelas</th><th class="angka">Jam</th><th>Status</th><th></th></tr></thead><tbody>${p.map((x) => h`<tr><td>${x.nama || x.npm}<small>${x.npm}</small></td><td>${x.kelas}</td><td class="angka" data-l="Jam">${String(+x.jam).replace(".", ",")}</td>
          <td><select data-status="${x.id}" aria-label="Status ${x.nama}">${[["terdaftar", "Terdaftar"], ["selesai", "Selesai"], ["tidak_hadir", "Tidak hadir"]].map(([v, t]) => h`<option value="${v}" ${v === x.status ? new Mentah("selected") : ""}>${t}</option>`)}</select></td><td><button type="button" class="kecil hapus" data-lepas="${x.id}">Hapus</button></td></tr>`)}</tbody></table>` : h`<p class="kosong">Belum ada peserta.</p>`}</div>
        <label>Tambah peserta<small>Satu mahasiswa per baris: NPM, Nama, Kelas, Jam. Bisa disalin langsung dari Excel.</small><textarea name="t" placeholder="24751001, Nama Mahasiswa, PW 2A, 4"></textarea></label>
        <p class="redup">Nama hanya terlihat oleh staf. Mahasiswa mengecek dengan NPM masing-masing.</p>`, async (d) => {
        const baris = teks(d, "t").split(/\r?\n/).filter((s) => s.trim()).map((s, i) => {
          const c = s.split(s.includes("\t") ? "\t" : s.includes(";") ? ";" : ",").map((x) => x.trim());
          if (!/^[0-9A-Za-z.\-\/]{5,}$/.test(c[0])) throw new Error(`Baris ${i + 1}: NPM belum benar.`);
          const jamnya = c[3] ? Number([c[3], c[4]].filter(Boolean).join(".").replace(",", ".")) : 0;
          if (!(jamnya >= 0)) throw new Error(`Baris ${i + 1}: jam harus berupa angka.`);
          return { kompensasi_id: id, npm: c[0], nama: c[1] || "", kelas: c[2] || "", jam: jamnya };
        });
        if (!baris.length) throw new Error("Isi dulu data peserta yang ingin ditambahkan.");
        await D.tambah("kompensasi_peserta", baris); setTimeout(() => A.peserta(id), 0); return baris.length + " peserta ditambahkan.";
      }, { besar: true, tombol: "Tambahkan" });
      f.addEventListener("change", async (e) => { const i = e.target.dataset.status; if (!i) return; try { await D.ubah("kompensasi_peserta", +i, { status: e.target.value }); kabar("Status tersimpan."); } catch (x) { kabar(pesan(x)); A.peserta(id); } });
      f.addEventListener("click", async (e) => { const i = e.target.dataset?.lepas; if (!i) return; try { await D.hapus("kompensasi_peserta", +i); await A.peserta(id); gambar(); } catch (x) { kabar(pesan(x)); } });
    },
  };

  function saring() {
    const q = S.cari.toLowerCase().trim(); let n = 0; const tr = document.querySelectorAll("[data-cari]");
    tr.forEach((r) => { r.hidden = !(r.dataset.cari.includes(q) && (!r.dataset.lab || !S.lab || +r.dataset.lab === S.lab) && (!r.dataset.angkatan || !S.angkatan || +r.dataset.angkatan === S.angkatan)); if (!r.hidden) n++; });
    document.querySelectorAll("tbody[data-jenis]").forEach((g) => { g.hidden = (S.jenis && g.dataset.jenis !== S.jenis) || !g.querySelector("tr[data-cari]:not([hidden])"); });
    if ($("tbody[data-jenis]")) n = document.querySelectorAll("tbody[data-jenis]:not([hidden])").length;
    if ($("#nihil")) $("#nihil").hidden = n > 0 || !tr.length;
  }
  new MutationObserver(() => saring()).observe(isi, { childList: true });

  document.addEventListener("click", async (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (a) { e.preventDefault(); const t = a.getAttribute("href"); return t.startsWith("#/") ? pergi(t.slice(2)) : isi.focus(); }
    const b = e.target.closest("[data-a]"); if (!b) return;
    b.disabled = true;
    try { await A[b.dataset.a](b.dataset.id ? +b.dataset.id : null, b.dataset); } catch (x) { kabar(pesan(x)); }
    b.disabled = false;
  });
  document.addEventListener("input", (e) => { if (e.target.dataset.u === "cari") { S.cari = e.target.value; saring(); } });
  document.addEventListener("change", (e) => { if (e.target.name === "sebagai") e.target.form.querySelectorAll("[data-untuk]").forEach((x) => { x.hidden = x.disabled = x.dataset.untuk !== e.target.value; }); if (e.target.dataset.u === "lab") { S.lab = +e.target.value; rute === "jadwal" ? gambar() : saring(); } if (e.target.dataset.u === "periode") { S.periode = e.target.value; gambar(); } if (e.target.dataset.u === "jenis") { S.jenis = e.target.value; saring(); } if (e.target.dataset.u === "angkatan") { S.angkatan = +e.target.value; saring(); } });
  document.addEventListener("submit", async (e) => {
    const jenis = e.target.dataset.f; if (!jenis) return;
    e.preventDefault(); const f = new FormData(e.target), b = $("button", e.target); b.disabled = true;
    try {
      if (jenis === "masuk") { $(".salah", e.target).hidden = true; S.tab = ""; saya = await D.masuk(teks(f, "email"), f.get("sandi")); await muatStaf(); pergi(kepala() ? "pengajuan" : "beranda"); }
      if (jenis === "nilai") {
        $(".salah", e.target).hidden = true;
        await D.beriPenilaian({ npm: teks(f, "npm"), nama: teks(f, "nama"), email: teks(f, "email"), lab_id: +f.get("lab"), ...Object.fromEntries(ASPEK.map(([k]) => [k, +f.get(k)])), saran: teks(f, "saran") });
        pasang(isi, h`<section class="kotak masuk"><h1>Terima kasih</h1><p>Penilaian Anda sudah kami terima dan dipakai untuk memperbaiki layanan lab.</p><p><a href="#/penilaian">Nilai lab lainnya</a></p><p><a href="#/beranda">Kembali ke halaman utama</a></p></section>`);
        window.scrollTo(0, 0); isi.focus({ preventScroll: true });
      }
      if (jenis === "cek-ruang") {
        const r = await D.cekRuang(teks(f, "kode"));
        pasang($("#hasil-cek"), r.length ? h`${r.map((a) => h`<p><b>${a.kegiatan}</b><br>${tglPanjang(a.tanggal)}, ${rentang(a)}, ${a.lab}<br><span class="status ${{ disetujui: "hijau", ditolak: "merah", menunggu: "kuning" }[a.status]}">${{ menunggu: "Menunggu persetujuan", disetujui: "Disetujui", ditolak: "Ditolak" }[a.status]}</span>${a.alasan && ". Alasan: " + a.alasan}</p>`)}` : h`<p>Kode ini tidak ditemukan. Periksa lagi penulisannya.</p>`);
      }
      if (jenis === "cek-pinjam") {
        const r = await D.cekPinjam(teks(f, "kode"));
        pasang($("#hasil-cek"), r.length ? h`${r.map((p) => h`<p><b>${p.jumlah} × ${p.barang}</b>, ${tglPendek(p.tgl_pinjam)} sampai ${tglPendek(p.batas)}<br><span class="status ${{ dipinjam: "hijau", ditolak: "merah", diajukan: "kuning" }[p.status] || ""}">${{ diajukan: "Menunggu persetujuan teknisi", dipinjam: "Disetujui", ditolak: "Ditolak", dikembalikan: "Sudah dikembalikan" }[p.status]}</span>${p.alasan_tolak && ". Alasan: " + p.alasan_tolak}</p>`)}${r[0].status === "diajukan" && (r[0].surat ? h`<p>Surat izin sudah diterima.</p>` : h`<p class="bentrok">Surat izin belum diunggah.</p><p><button type="button" data-a="unggah" data-kode="${teks(f, "kode").toUpperCase()}">Unggah surat izin</button></p>`)}` : h`<p>Kode ini tidak ditemukan. Periksa lagi penulisannya.</p>`);
      }
      if (jenis === "cek") {
        const r = await D.cekKompensasi(teks(f, "npm"));
        pasang($("#hasil-cek"), r.length ? h`${r.map((k) => h`<p><b>${k.judul}</b>, ${String(+k.jam).replace(".", ",")} jam<br>${tglPanjang(k.tanggal)}, ${rentang(k)}, ${k.tempat}<br><span class="status ${{ selesai: "hijau", tidak_hadir: "merah" }[k.status] || ""}">${{ terdaftar: "Terdaftar", selesai: "Selesai", tidak_hadir: "Tidak hadir" }[k.status]}</span></p>`)}` : h`<p>NPM ini tidak terdaftar pada tugas kompensasi. Hubungi teknisi lab bila menurut Anda keliru.</p>`);
      }
    } catch (x) { const s = $(".salah", e.target); if (s) { s.textContent = pesan(x); s.hidden = false; } else kabar(pesan(x)); }
    b.disabled = false;
  });
  // Segarkan data saat halaman dibuka kembali, dan tiap menit di halaman Hari ini.
  const segarkan = () => { if (!dlg.open && document.visibilityState === "visible" && !["masuk", "akun"].includes(rute) && !(rute === "penilaian" && !saya) && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && !$("#hasil-cek")?.children.length) gambar(); };
  document.addEventListener("visibilitychange", segarkan);
  setInterval(() => rute === "beranda" && segarkan(), 60000);

  async function muatStaf() { STAF = saya ? Object.fromEntries((await D.ambil("staf")).map((s) => [s.id, s.nama])) : {}; }
  async function mulai() {
    if (D.contoh) { $("#pita").hidden = false; $("#pita").textContent = "Mode contoh: semua data di halaman ini fiktif dan perubahan hilang saat dimuat ulang."; }
    try {
      saya = await D.sesi(); await muatStaf(); LAB = await D.ambil("lab");
    } catch (e) { pasang(isi, h`<h1>Data belum bisa dimuat</h1><p class="salah">${pesan(e)}</p><p><button data-a="ulang">Coba lagi</button></p>`); return; }
    if (location.hash.startsWith("#/")) rute = location.hash.slice(2);
    // Tautan langsung ke sebuah fitur tetap punya halaman utama di belakangnya.
    if (rute !== "beranda" && !history.state?.fitur) try {
      history.replaceState(null, "", "#/beranda"); history.pushState({ fitur: true }, "", "#/" + rute);
    } catch {}
    await gambar();
  }
  mulai();
})();
