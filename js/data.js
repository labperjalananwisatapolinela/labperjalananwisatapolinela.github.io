// Lapisan data: Supabase bila config.js sudah diisi, data contoh bila belum.
(function () {
  const K = window.KONFIG || {};
  const hariIni = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  const geser = (tgl, n) => {
    const d = new Date(tgl + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };

  // Ganjil: Agustus-Januari. Genap: Februari-Juli.
  const semester = (t) => { const y = +t.slice(0, 4), b = +t.slice(5, 7); return b >= 8 ? `${y}/${y + 1} Ganjil` : `${y - 1}/${y} ${b === 1 ? "Ganjil" : "Genap"}`; };

  // ---------- Supabase ----------
  function supa() {
    const sb = window.supabase.createClient(K.SUPABASE_URL.trim(), K.SUPABASE_KEY.trim());
    const cek = ({ data, error }) => { if (error) throw error; return data; };
    const KOLOM_PUBLIK = { jadwal: "id,lab_id,tanggal,mulai,selesai,kegiatan,kelas,pengampu,status" };
    let staf = null;
    return {
      contoh: false,
      async sesi() {
        const { data } = await sb.auth.getSession();
        if (!data.session) return (staf = null);
        const r = cek(await sb.from("staf").select("*").eq("id", data.session.user.id));
        return (staf = r[0] || null);
      },
      async masuk(email, sandi) {
        cek(await sb.auth.signInWithPassword({ email, password: sandi }));
        const s = await this.sesi();
        if (!s) { await sb.auth.signOut(); throw new Error("Akun ini belum didaftarkan sebagai kepala lab atau teknisi."); }
        return s;
      },
      async keluar() { staf = null; await sb.auth.signOut({ scope: "local" }); },
      async gantiSandi(baru) { cek(await sb.auth.updateUser({ password: baru })); },
      async ambil(tabel, o = {}) {
        const hasil = [];
        const batas = o.batas || Infinity;
        while (hasil.length < batas) {
          let q = sb.from(tabel).select(staf ? "*" : KOLOM_PUBLIK[tabel] || "*");
          for (const [k, v] of Object.entries(o.sama || {})) q = Array.isArray(v) ? q.in(k, v) : q.eq(k, v);
          if (o.dari) q = q.gte(o.kolomTanggal || "tanggal", o.dari);
          if (o.sampai) q = q.lte(o.kolomTanggal || "tanggal", o.sampai);
          for (const u of o.urut || []) q = q.order(u.replace("-", ""), { ascending: u[0] !== "-" });
          if (tabel !== "staf") q = q.order("id");
          const n = Math.min(1000, batas - hasil.length);
          const r = cek(await q.range(hasil.length, hasil.length + n - 1));
          hasil.push(...r);
          if (r.length < n) break;
        }
        return hasil;
      },
      async tambah(tabel, baris) { return cek(await sb.from(tabel).insert(baris).select()); },
      async ubah(tabel, id, isi) {
        const r = cek(await sb.from(tabel).update(isi).eq("id", id).select());
        if (!r.length) throw new Error("Data tidak dapat diubah. Muat ulang halaman, lalu coba lagi.");
      },
      async hapus(tabel, id) {
        const r = cek(await sb.from(tabel).delete().eq("id", id).select());
        if (!r.length) throw new Error("Data ini tidak dapat dihapus oleh akun Anda.");
      },
      async cekKompensasi(npm) { return cek(await sb.rpc("cek_kompensasi", { p_npm: npm })); },
      async ajukanPinjam(u, barang) {
        return cek(await sb.rpc("ajukan_pinjam", { p_barang: barang, p_peminjam: u.peminjam, p_npm: u.npm, p_kelas: u.kelas, p_kontak: u.kontak, p_keperluan: u.keperluan, p_tgl: u.tgl_pinjam, p_batas: u.batas }));
      },
      async unggahSurat(kode, berkas) {
        const { error } = await sb.storage.from("surat-izin").upload(kode, berkas, { contentType: berkas.type, upsert: false });
        // Bila surat ternyata sudah tersimpan (misalnya koneksi putus setelah terkirim), itu bukan kegagalan.
        if (error && !/already exists|duplicate/i.test(error.message)) throw error;
      },
      async daftarSurat(kode) {
        const r = [];
        for (let i = 0; i < kode.length; i += 500) r.push(...cek(await sb.rpc("daftar_surat", { p_kode: kode.slice(i, i + 500) })));
        return r;
      },
      async unduhSurat(kode) { return cek(await sb.storage.from("surat-izin").download(kode)); },
      async tautanSurat(kode) { return cek(await sb.storage.from("surat-izin").createSignedUrl(kode, 600)).signedUrl; },
      async cekPinjam(kode) { return cek(await sb.rpc("cek_pinjam", { p_kode: kode })); },
      async ajukanRuang(u) {
        const jw = { p_email: u.email, p_kontak: u.kontak, p_lab: u.lab_id, p_tanggal: u.tanggal, p_mulai: u.mulai, p_selesai: u.selesai, p_kegiatan: u.kegiatan };
        if (u.dosen) return cek(await sb.rpc("ajukan_ruang_dosen", { ...jw, p_dosen: u.dosen_id, p_kelas: u.kelas }));
        return cek(await sb.rpc("ajukan_ruang", { ...jw, p_npm: u.npm, p_nama: u.nama, p_pengampu: u.pengampu }));
      },
      async cekRuang(kode) { return cek(await sb.rpc("cek_ruang", { p_kode: kode })); },
      async beriPenilaian(n) {
        cek(await sb.rpc("beri_penilaian", { p_npm: n.npm, p_nama: n.nama, p_email: n.email, p_lab: n.lab_id, p_ruang: n.ruang, p_peralatan: n.peralatan, p_petugas: n.petugas, p_prosedur: n.prosedur, p_saran: n.saran }));
      },
      async ringkasanPenilaian() { return cek(await sb.rpc("ringkasan_penilaian")); },
      async partisipasiPenilaian() { return cek(await sb.rpc("partisipasi_penilaian")); },
      async simpanMahasiswa(baris) {
        for (let i = 0; i < baris.length; i += 500) cek(await sb.from("mahasiswa").upsert(baris.slice(i, i + 500), { onConflict: "npm" }));
      },
      async aktifkanAngkatan(angkatan, aktif) { cek(await sb.from("mahasiswa").update({ aktif }).eq("angkatan", angkatan)); },
    };
  }

  // ---------- Mode contoh: tersimpan di memori, hilang saat halaman dimuat ulang ----------
  function contoh() {
    const h = hariIni();
    let no = 100, staf = null;
    const id = () => ++no;
    const j = (geserHari, lab_id, mulai, selesai, kegiatan, kelas, pengampu, status = "disetujui", seri) =>
      ({ id: id(), seri: seri || "s" + id(), lab_id, tanggal: geser(h, geserHari), mulai, selesai, kegiatan, kelas, pengampu,
        status, catatan_kepala: status === "ditolak" ? "Lab dipakai untuk akreditasi, mohon pindah hari." : "", diajukan_oleh: "p1", asal: "staf" });
    const cocok = (npm, nama) => {
      const rapi = (x) => x.toLowerCase().replace(/[^a-z]+/g, " ").trim(), kata = rapi(nama).split(" ");
      const m = T.mahasiswa.find((x) => x.npm === npm && x.aktif && kata.some((k) => k.length > 2) && kata.every((k) => rapi(x.nama).split(" ").includes(k)));
      if (!m) throw new Error("NPM dan nama tidak cocok dengan data mahasiswa aktif. Tulis nama sesuai E-Kuliah, atau hubungi teknisi lab.");
      return m;
    };
    const T = {
      staf: [
        { id: "k", nama: "Kepala Lab (contoh)", peran: "kepala" },
        { id: "p1", nama: "Teknisi 1 (contoh)", peran: "petugas" },
        { id: "p2", nama: "Teknisi 2 (contoh)", peran: "petugas" },
      ],
      lab: [{ id: 1, nama: "Lab. Tour & Travel" }, { id: 2, nama: "Lab. Perjalanan Wisata Terpadu" }],
      jadwal: [
        j(0, 1, "07:30", "10:00", "Praktik Reservasi dan Tiket", "PW 3A", "Dosen A"),
        j(0, 2, "08:00", "11:00", "Perencanaan Paket Wisata", "PW 2B", "Dosen B"),
        j(0, 1, "10:00", "12:30", "Tour Costing", "PW 2A", "Dosen C"),
        j(0, 2, "13:00", "15:30", "Teknik Pemanduan Wisata", "PW 1A", "Dosen D"),
        j(0, 1, "13:30", "23:00", "Persiapan Praktik Lapangan", "PW 3B", "Dosen A"),
        j(1, 1, "08:00", "10:30", "Praktik Reservasi dan Tiket", "PW 3B", "Dosen A"),
        j(1, 2, "10:30", "12:00", "Perencanaan Paket Wisata", "PW 2A", "Dosen B"),
        j(-1, 2, "08:00", "10:30", "Teknik Pemanduan Wisata", "PW 1B", "Dosen D"),
        j(2, 1, "09:00", "11:00", "Tour Costing", "PW 2B", "Dosen C"),
        j(-2, 1, "13:00", "15:00", "Tour Costing", "PW 2A", "Dosen C"),
        j(1, 1, "13:00", "15:00", "Latihan Presentasi Tour", "PW 3A", "Dosen E", "menunggu", "x1"),
        j(8, 1, "13:00", "15:00", "Latihan Presentasi Tour", "PW 3A", "Dosen E", "menunggu", "x1"),
        j(15, 1, "13:00", "15:00", "Latihan Presentasi Tour", "PW 3A", "Dosen E", "menunggu", "x1"),
        j(1, 2, "11:00", "13:00", "Rapat Himpunan Mahasiswa", "HMJ", "", "menunggu"),
        j(3, 2, "09:00", "11:00", "Pelatihan MC", "PW 1A", "", "ditolak"),
        { ...j(3, 1, "13:00", "15:00", "Latihan presentasi kelompok", "Angkatan 2026 kelas A", "Dosen B", "menunggu"), id: 900, asal: "mahasiswa", diajukan_oleh: null },
      ],
      dosen: [{ id: 1, nama: "Dosen A", aktif: true }, { id: 2, nama: "Dosen B", aktif: true }],
      reservasi: [{ id: 1, jadwal_id: 900, kode: "RUANG001", mahasiswa_id: 1, email: "contoh1@email.com", kontak: "0812xxxx", diajukan_pada: h + "T01:00:00Z" }],
      inventaris: [
        { id: 1, kode: "TT-001", nama: "Headset pemandu wisata", lab_id: 1, kategori: "Elektronik", jumlah: 20, rusak: 1, dipinjam: 6, keterangan: "" },
        { id: 2, kode: "TT-002", nama: "Megafon", lab_id: 1, kategori: "Elektronik", jumlah: 4, rusak: 0, dipinjam: 1, keterangan: "Baterai terpisah" },
        { id: 3, kode: "TT-003", nama: "Proyektor", lab_id: 1, kategori: "Elektronik", jumlah: 2, rusak: 0, dipinjam: 0, keterangan: "" },
        { id: 4, kode: "PW-001", nama: "Kamera DSLR", lab_id: 2, kategori: "Dokumentasi", jumlah: 3, rusak: 1, dipinjam: 2, keterangan: "Termasuk tas dan pengisi daya" },
        { id: 5, kode: "PW-002", nama: "Tripod", lab_id: 2, kategori: "Dokumentasi", jumlah: 5, rusak: 0, dipinjam: 0, keterangan: "" },
        { id: 6, kode: "PW-003", nama: "Bendera tour leader", lab_id: 2, kategori: "Perlengkapan tour", jumlah: 10, rusak: 0, dipinjam: 0, keterangan: "" },
      ],
      pinjam: [
        { id: 1, inventaris_id: 1, jumlah: 6, peminjam: "Mahasiswa Contoh A", npm: "24751001", kelas: "PW 2A", kontak: "0812xxxx", keperluan: "Praktik pemanduan", tgl_pinjam: geser(h, -1), batas: geser(h, 1), status: "dipinjam", dicatat_oleh: "p1", catatan_kembali: "", jumlah_rusak: 0 },
        { id: 2, inventaris_id: 4, jumlah: 2, peminjam: "Mahasiswa Contoh B", npm: "24751002", kelas: "PW 3A", kontak: "0813xxxx", keperluan: "Dokumentasi tour", tgl_pinjam: geser(h, -6), batas: geser(h, -3), status: "dipinjam", dicatat_oleh: "p2", catatan_kembali: "", jumlah_rusak: 0 },
        { id: 3, inventaris_id: 2, jumlah: 1, peminjam: "Mahasiswa Contoh C", npm: "24751003", kelas: "PW 1B", kontak: "", keperluan: "Kegiatan himpunan", tgl_pinjam: h, batas: geser(h, 2), status: "dipinjam", dicatat_oleh: "p1", catatan_kembali: "", jumlah_rusak: 0 },
        { id: 4, inventaris_id: 5, jumlah: 1, peminjam: "Mahasiswa Contoh A", npm: "24751001", kelas: "PW 2A", kontak: "", keperluan: "Tugas video", tgl_pinjam: geser(h, -9), batas: geser(h, -7), status: "dikembalikan", tgl_kembali: geser(h, -7), dicatat_oleh: "p1", diterima_oleh: "p2", catatan_kembali: "Lengkap", jumlah_rusak: 0 },
        { id: 5, kode: "CONTOH01", inventaris_id: 3, jumlah: 1, peminjam: "Mahasiswa Contoh E", npm: "24751005", kelas: "PW 3B", kontak: "0814xxxx", keperluan: "Presentasi paket wisata", tgl_pinjam: h, batas: geser(h, 1), status: "diajukan", catatan_kembali: "", jumlah_rusak: 0 },
        { id: 6, kode: "CONTOH01", inventaris_id: 6, jumlah: 2, peminjam: "Mahasiswa Contoh E", npm: "24751005", kelas: "PW 3B", kontak: "0814xxxx", keperluan: "Presentasi paket wisata", tgl_pinjam: h, batas: geser(h, 1), status: "diajukan", catatan_kembali: "", jumlah_rusak: 0 },
        { id: 7, kode: "CONTOH02", inventaris_id: 4, jumlah: 1, peminjam: "Mahasiswa Contoh F", npm: "24751006", kelas: "PW 1A", kontak: "0815xxxx", keperluan: "Tugas fotografi", tgl_pinjam: h, batas: geser(h, 2), status: "diajukan", catatan_kembali: "", jumlah_rusak: 0 },
      ],
      kompensasi: [
        { id: 1, judul: "Penataan ulang inventaris", uraian: "Membersihkan rak, menempel label kode, dan mencocokkan jumlah barang. Pakai pakaian praktik dan bawa kartu mahasiswa.", tanggal: geser(h, 2), mulai: "08:00", selesai: "12:00", tempat: "Lab. Tour & Travel", sasaran: "PW 2A, PW 2B", penanggung_jawab: "Teknisi 1" },
        { id: 2, judul: "Kebersihan ruang lab", uraian: "Membersihkan meja, komputer, dan jendela.", tanggal: geser(h, 5), mulai: "13:00", selesai: "16:00", tempat: "Lab. Perjalanan Wisata Terpadu", sasaran: "PW 1B", penanggung_jawab: "Teknisi 2" },
      ],
      mahasiswa: [
        { id: 1, npm: "26750001", nama: "Mahasiswa Contoh A", angkatan: 2026, kelas: "A", aktif: true },
        { id: 2, npm: "26750002", nama: "Mahasiswa Contoh B", angkatan: 2026, kelas: "B", aktif: true },
        { id: 3, npm: "25750001", nama: "Mahasiswa Contoh C", angkatan: 2025, kelas: "A", aktif: true },
        { id: 4, npm: "25750002", nama: "Mahasiswa Contoh D", angkatan: 2025, kelas: "C", aktif: true },
        { id: 5, npm: "24750001", nama: "Mahasiswa Contoh E", angkatan: 2024, kelas: "B", aktif: true },
        { id: 6, npm: "23750001", nama: "Mahasiswa Contoh F", angkatan: 2023, kelas: "A", aktif: false },
      ],
      penilaian: [
        { id: 1, mahasiswa_id: 1, lab_id: 1, ruang: 5, peralatan: 4, petugas: 5, prosedur: 4, saran: "Teknisi sangat membantu saat praktik.", tanggal: geser(h, -2) },
        { id: 2, mahasiswa_id: 3, lab_id: 1, ruang: 4, peralatan: 3, petugas: 4, prosedur: 4, saran: "Mohon headset ditambah.", tanggal: geser(h, -5) },
        { id: 3, mahasiswa_id: 5, lab_id: 1, ruang: 4, peralatan: 4, petugas: 5, prosedur: 3, saran: "", tanggal: geser(h, -12) },
        { id: 4, mahasiswa_id: 3, lab_id: 2, ruang: 3, peralatan: 4, petugas: 4, prosedur: 5, saran: "AC kurang dingin di siang hari.", tanggal: geser(h, -3) },
      ].map((n) => ({ ...n, semester: semester(n.tanggal), email: `contoh${n.mahasiswa_id}@email.com`, diisi_pada: n.tanggal + "T03:15:00Z" })),
      kompensasi_peserta: [
        { id: 1, kompensasi_id: 1, npm: "24751001", nama: "Mahasiswa Contoh A", kelas: "PW 2A", jam: 4, status: "terdaftar" },
        { id: 2, kompensasi_id: 1, npm: "24751004", nama: "Mahasiswa Contoh D", kelas: "PW 2B", jam: 3, status: "terdaftar" },
      ],
    };
    const salin = (x) => JSON.parse(JSON.stringify(x));
    const tersisa = (b) => b.jumlah - b.rusak - b.dipinjam;
    const barang = (i) => T.inventaris.find((b) => b.id === i);
    const periksaJadwal = (b, lama) => {
      const putus = lama && ["mahasiswa", "dosen"].includes(lama.asal) && lama.status === "menunggu" && ["lab_id", "tanggal", "mulai", "selesai", "kegiatan", "kelas", "pengampu"].every((k) => b[k] === lama[k]);
      if (staf.peran !== "kepala" && !putus) Object.assign(b, { status: "menunggu", catatan_kepala: "" });
      if (b.status === "disetujui" && T.jadwal.some((x) => x !== lama && x.status === "disetujui" && x.lab_id === b.lab_id &&
        x.tanggal === b.tanggal && x.mulai < b.selesai && b.mulai < x.selesai)) throw new Error("jadwal_bentrok");
    };
    return {
      contoh: true,
      async sesi() { return staf; },
      async masuk(peran) { return (staf = T.staf.find((s) => s.peran === peran)); },
      async keluar() { staf = null; },
      async gantiSandi() { throw new Error("Tidak tersedia di mode contoh."); },
      async ambil(tabel, o = {}) {
        let r = T[tabel].filter((b) =>
          Object.entries(o.sama || {}).every(([k, v]) => (Array.isArray(v) ? v.includes(b[k]) : b[k] === v)) &&
          (!o.dari || b[o.kolomTanggal || "tanggal"] >= o.dari) && (!o.sampai || b[o.kolomTanggal || "tanggal"] <= o.sampai));
        if (tabel === "jadwal" && !staf) r = r.filter((b) => b.status === "disetujui");
        const urut = [...(o.urut || []), "id"];
        r.sort((a, b) => {
          for (const u of urut) {
            const k = u.replace("-", ""), t = u[0] === "-" ? -1 : 1;
            if (a[k] !== b[k]) return a[k] > b[k] ? t : -t;
          }
          return 0;
        });
        return salin(o.batas ? r.slice(0, o.batas) : r);
      },
      async tambah(tabel, baris) {
        const baru = baris.map((b) => ({ ...b, id: id() }));
        if (tabel === "jadwal") baru.forEach((b) => { b.diajukan_oleh = staf.id; b.status = b.status || "menunggu"; b.catatan_kepala = ""; b.asal = "staf"; periksaJadwal(b); });
        if (tabel === "dosen" && T.dosen.some((x) => x.nama === baru[0].nama)) throw new Error("dosen_nama_key");
        if (tabel === "mahasiswa" && T.mahasiswa.some((x) => x.npm === baru[0].npm)) throw new Error("mahasiswa_npm_key");
        if (tabel === "inventaris") baru.forEach((b) => {
          b.dipinjam = 0;
          if (T.inventaris.some((x) => x.kode === b.kode)) throw new Error("inventaris_kode_key");
          if (b.rusak > b.jumlah) throw new Error("stok_cukup");
        });
        if (tabel === "pinjam") {
          const perlu = {};
          baru.forEach((b) => { perlu[b.inventaris_id] = (perlu[b.inventaris_id] || 0) + b.jumlah; });
          for (const [i, n] of Object.entries(perlu)) {
            const b = barang(+i);
            if (b.dipinjam + b.rusak + n > b.jumlah) throw new Error("stok_cukup");
          }
          baru.forEach((b) => { Object.assign(b, { status: "dipinjam", dicatat_oleh: staf.id, jumlah_rusak: 0, catatan_kembali: "" }); barang(b.inventaris_id).dipinjam += b.jumlah; });
        }
        if (tabel === "kompensasi_peserta") baru.forEach((b, i) => {
          if ([...T[tabel], ...baru.slice(0, i)].some((x) => x.kompensasi_id === b.kompensasi_id && x.npm === b.npm)) throw new Error("kompensasi_id_npm_key");
          b.status = "terdaftar";
        });
        T[tabel].push(...baru);
        return salin(baru);
      },
      async ubah(tabel, i, isi) {
        const lama = T[tabel].find((b) => b.id === i);
        const baru = { ...lama, ...isi };
        if (tabel === "jadwal") periksaJadwal(baru, lama);
        if (tabel === "mahasiswa" && T.mahasiswa.some((x) => x !== lama && x.npm === baru.npm)) throw new Error("mahasiswa_npm_key");
        if (tabel === "inventaris") {
          if (T.inventaris.some((x) => x !== lama && x.kode === baru.kode)) throw new Error("inventaris_kode_key");
          if (baru.dipinjam + baru.rusak > baru.jumlah) throw new Error("stok_cukup");
        }
        if (tabel === "pinjam" && lama.status === "diajukan") {
          baru.dicatat_oleh = staf.id;
          if (isi.status === "dipinjam") {
            const b = barang(lama.inventaris_id);
            if (tersisa(b) < lama.jumlah) throw new Error("stok_cukup");
            b.dipinjam += lama.jumlah;
          }
        }
        if (tabel === "pinjam" && isi.status === "dikembalikan") {
          const b = barang(lama.inventaris_id);
          b.dipinjam -= lama.jumlah; b.rusak += isi.jumlah_rusak; baru.diterima_oleh = staf.id;
        }
        Object.assign(lama, baru);
      },
      async hapus(tabel, i) {
        const b = T[tabel].find((x) => x.id === i);
        if (tabel === "inventaris" && T.pinjam.some((p) => p.inventaris_id === i)) throw new Error("pinjam_inventaris_id_fkey");
        if (tabel === "mahasiswa" && T.penilaian.some((p) => p.mahasiswa_id === i)) throw new Error("penilaian_mahasiswa_id_fkey");
        if (tabel === "kompensasi") T.kompensasi_peserta = T.kompensasi_peserta.filter((p) => p.kompensasi_id !== i);
        T[tabel] = T[tabel].filter((x) => x.id !== i);
      },
      async ajukanPinjam(u, daftar) {
        const kode = Math.random().toString(16).slice(2, 10).toUpperCase().padEnd(8, "0");
        daftar.forEach((x) => { const b = barang(x.id); if (x.jumlah > b.jumlah - b.rusak) throw new Error(`Jumlah ${b.nama} melebihi yang dimiliki lab (${b.jumlah - b.rusak}).`); });
        daftar.forEach((x) => T.pinjam.push({ ...u, id: id(), kode, inventaris_id: x.id, jumlah: x.jumlah, status: "diajukan", jumlah_rusak: 0, catatan_kembali: "", alasan_tolak: "" }));
        return kode;
      },
      async beriPenilaian({ npm, nama, email, ...n }) {
        const m = cocok(npm, nama);
        email = email.toLowerCase();
        if (T.penilaian.some((x) => x.email === email && x.mahasiswa_id !== m.id)) throw new Error("Email ini sudah dipakai untuk penilaian dengan NPM lain. Gunakan email Anda sendiri.");
        if (T.penilaian.some((x) => x.mahasiswa_id === m.id && x.lab_id === n.lab_id && x.semester === semester(h))) throw new Error("Anda sudah menilai lab ini pada semester ini. Penilaian berikutnya dibuka semester depan.");
        T.penilaian.push({ ...n, id: id(), mahasiswa_id: m.id, email, diisi_pada: new Date().toISOString(), tanggal: h, semester: semester(h) });
      },
      async ringkasanPenilaian() {
        const g = {};
        T.penilaian.forEach((n) => ((g[n.semester + n.lab_id] = g[n.semester + n.lab_id] || []).push(n)));
        return Object.values(g).map((r) => {
          const rata = (k) => r.reduce((a, n) => a + n[k], 0) / r.length;
          return { semester: r[0].semester, lab_id: r[0].lab_id, jumlah: r.length, ruang: rata("ruang"), peralatan: rata("peralatan"), petugas: rata("petugas"), prosedur: rata("prosedur") };
        }).sort((a, b) => a.lab_id - b.lab_id);
      },
      async partisipasiPenilaian() {
        const g = {};
        T.penilaian.forEach((n) => { const m = T.mahasiswa.find((x) => x.id === n.mahasiswa_id); if (!m.aktif) return; const k = n.semester + m.angkatan; (g[k] = g[k] || { semester: n.semester, angkatan: m.angkatan, s: new Set() }).s.add(m.id); });
        return Object.values(g).map((x) => ({ semester: x.semester, angkatan: x.angkatan, menilai: x.s.size }));
      },
      async simpanMahasiswa(baris) {
        baris.forEach((b) => { const l = T.mahasiswa.find((x) => x.npm === b.npm); l ? Object.assign(l, b) : T.mahasiswa.push({ ...b, id: id() }); });
      },
      async aktifkanAngkatan(angkatan, aktif) { T.mahasiswa.forEach((m) => { if (m.angkatan === angkatan) m.aktif = aktif; }); },
      async ajukanRuang(u) {
        const m = u.dosen ? null : cocok(u.npm, u.nama), kode = Math.random().toString(16).slice(2, 10).toUpperCase().padEnd(8, "0"), i = id();
        if (T.jadwal.some((x) => x.status === "disetujui" && x.lab_id === u.lab_id && x.tanggal === u.tanggal && x.mulai < u.selesai && u.mulai < x.selesai)) throw new Error("Lab sudah terpakai pada jam itu. Lihat jadwal, lalu pilih jam atau lab lain.");
        T.jadwal.push({ id: i, seri: "r" + i, lab_id: u.lab_id, tanggal: u.tanggal, mulai: u.mulai, selesai: u.selesai, kegiatan: u.kegiatan, kelas: m ? `Angkatan ${m.angkatan} kelas ${m.kelas}` : u.kelas, pengampu: m ? u.pengampu : T.dosen.find((x) => x.id === u.dosen_id).nama, status: "menunggu", catatan_kepala: "", diajukan_oleh: null, asal: m ? "mahasiswa" : "dosen" });
        T.reservasi.push({ id: id(), jadwal_id: i, kode, ...(m ? { mahasiswa_id: m.id } : { mahasiswa_id: null, dosen_id: u.dosen_id }), email: u.email, kontak: u.kontak, diajukan_pada: new Date().toISOString() });
        return kode;
      },
      async cekRuang(kode) {
        const r = T.reservasi.find((x) => x.kode === kode.trim().toUpperCase()), a = r && T.jadwal.find((x) => x.id === r.jadwal_id);
        return a ? [{ ...salin(a), lab: T.lab.find((l) => l.id === a.lab_id).nama, alasan: a.catatan_kepala }] : [];
      },
      async unggahSurat(kode, berkas) { T.surat = T.surat || {}; T.surat[kode] = berkas; },
      async daftarSurat(kode) { return kode.filter((k) => T.surat?.[k]).map((k) => ({ kode: k, jenis: T.surat[k].type })); },
      async unduhSurat(kode) { return T.surat[kode]; },
      async tautanSurat(kode) { return URL.createObjectURL(T.surat[kode]); },
      async cekPinjam(kode) {
        return T.pinjam.filter((p) => p.kode === kode.trim().toUpperCase()).map((p) => ({ ...salin(p), barang: barang(p.inventaris_id).nama, surat: !!T.surat?.[p.kode] }));
      },
      async cekKompensasi(npm) {
        return T.kompensasi_peserta.filter((p) => p.npm === npm.trim())
          .map((p) => ({ ...salin(T.kompensasi.find((k) => k.id === p.kompensasi_id)), jam: p.jam, status: p.status }));
      },
    };
  }

  window.WAKTU = { hariIni, geser, semester, jamIni: () => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date()) };
  window.DATA = K.SUPABASE_URL && K.SUPABASE_KEY ? supa() : contoh();
})();
