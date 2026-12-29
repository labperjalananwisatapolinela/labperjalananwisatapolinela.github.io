// Membuat file ZIP di browser (tanpa kompresi, karena PDF dan JPG sudah padat).
// berkas: [{ nama, isi: Uint8Array }]
window.buatZip = function (berkas) {
  const tabel = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1; return n >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = (c >>> 8) ^ tabel[(c ^ b[i]) & 255]; return (c ^ 0xffffffff) >>> 0; };
  const d = new Date(), jam = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), tgl = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const isi = [], daftar = []; let letak = 0, besar = 0;
  for (const f of berkas) {
    const nama = new TextEncoder().encode(f.nama), c = crc(f.isi);
    const umum = (v, o) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 4, 0, true); v.setUint16(o + 6, jam, true); v.setUint16(o + 8, tgl, true); v.setUint32(o + 10, c, true); v.setUint32(o + 14, f.isi.length, true); v.setUint32(o + 18, f.isi.length, true); v.setUint16(o + 22, nama.length, true); };
    const a = new DataView(new ArrayBuffer(30)); a.setUint32(0, 0x04034b50, true); umum(a, 4);
    const b = new DataView(new ArrayBuffer(46)); b.setUint32(0, 0x02014b50, true); b.setUint16(4, 20, true); umum(b, 6); b.setUint32(42, letak, true);
    isi.push(a.buffer, nama, f.isi); daftar.push(b.buffer, nama);
    letak += 30 + nama.length + f.isi.length; besar += 46 + nama.length;
  }
  const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, berkas.length, true); e.setUint16(10, berkas.length, true); e.setUint32(12, besar, true); e.setUint32(16, letak, true);
  return new Blob([...isi, ...daftar, e.buffer], { type: "application/zip" });
};
