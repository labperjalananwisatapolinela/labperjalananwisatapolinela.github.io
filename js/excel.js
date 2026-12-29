// Pembaca .xlsx dan .csv sederhana. File hanya dibaca di browser, tidak diunggah ke mana pun.
window.bacaTabel = async function (file) {
  if (/\.(csv|txt)$/i.test(file.name)) {
    const teks = (await file.text()).replace(/^\ufeff/, ""), awal = teks.split("\n")[0];
    const p = [";", "\t", ","].find((x) => awal.includes(x)) || ",";
    const baris = [[]]; let sel = "", kutip = false;
    for (let i = 0; i < teks.length; i++) {
      const c = teks[i];
      if (kutip) { if (c === '"' && teks[i + 1] === '"') { sel += '"'; i++; } else if (c === '"') kutip = false; else sel += c; }
      else if (c === '"' && !sel) kutip = true;
      else if (c === p) { baris.at(-1).push(sel); sel = ""; }
      else if (c === "\n") { baris.at(-1).push(sel.replace(/\r$/, "")); sel = ""; baris.push([]); }
      else sel += c;
    }
    baris.at(-1).push(sel);
    return [{ nama: file.name, baris }];
  }
  if (!/\.xlsx$/i.test(file.name)) throw new Error("Pilih file Excel (.xlsx) atau CSV. File .xls lama perlu disimpan ulang sebagai .xlsx.");
  const rusak = () => new Error("File Excel tidak bisa dibaca. Buka di Excel, simpan ulang sebagai .xlsx, lalu coba lagi.");
  if (!window.DecompressionStream) throw new Error("Browser ini belum mendukung baca Excel. Perbarui browser, atau simpan file sebagai CSV.");
  const buf = await file.arrayBuffer(), v = new DataView(buf), isi = {};
  let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw rusak();
  let o = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i > 0; i--) {
    if (v.getUint32(o, true) !== 0x02014b50) throw rusak();
    const n = v.getUint16(o + 28, true);
    isi[new TextDecoder().decode(new Uint8Array(buf, o + 46, n))] = { cara: v.getUint16(o + 10, true), pj: v.getUint32(o + 20, true), letak: v.getUint32(o + 42, true) };
    o += 46 + n + v.getUint16(o + 30, true) + v.getUint16(o + 32, true);
  }
  const xml = async (nama) => {
    const f = isi[nama]; if (!f) return null;
    const a = f.letak + 30 + v.getUint16(f.letak + 26, true) + v.getUint16(f.letak + 28, true);
    let b = new Blob([new Uint8Array(buf, a, f.pj)]).stream();
    if (f.cara === 8) b = b.pipeThrough(new DecompressionStream("deflate-raw"));
    return new DOMParser().parseFromString(await new Response(b).text(), "application/xml");
  };
  const semua = (el, t) => [...el.getElementsByTagNameNS("*", t)];
  const teks = (el) => semua(el, "t").filter((t) => t.parentNode.localName !== "rPh").map((t) => t.textContent).join("");
  const buku = await xml("xl/workbook.xml"), hub = await xml("xl/_rels/workbook.xml.rels");
  if (!buku || !hub) throw rusak();
  const tujuan = Object.fromEntries(semua(hub, "Relationship").map((r) => [r.getAttribute("Id"), r.getAttribute("Target")]));
  const ss = await xml("xl/sharedStrings.xml"), kata = ss ? semua(ss, "si").map(teks) : [];
  const hasil = [];
  for (const s of semua(buku, "sheet")) {
    const t = tujuan[s.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id")] || "";
    const x = await xml(t.startsWith("/") ? t.slice(1) : "xl/" + t); if (!x) continue;
    hasil.push({ nama: s.getAttribute("name"), baris: semua(x, "row").map((r) => {
      const b = []; let i = 0;
      for (const c of semua(r, "c")) {
        const ref = (c.getAttribute("r") || "").match(/^[A-Z]+/);
        if (ref) i = [...ref[0]].reduce((n, h) => n * 26 + h.charCodeAt(0) - 64, 0) - 1;
        const j = c.getAttribute("t"), nilai = semua(c, "v")[0]?.textContent ?? "";
        b[i++] = j === "s" ? kata[+nilai] ?? "" : j === "inlineStr" ? teks(c) : nilai;
      }
      return Array.from(b, (z) => z ?? "");
    }) });
  }
  return hasil;
};
// Mencari tabel berkolom NPM dan Nama. Angkatan ditebak dari dua angka awal NPM bila kolomnya tidak ada.
window.cariMahasiswa = function (lembar) {
  let terbaik = [];
  for (const { baris } of lembar) {
    const k = baris.findIndex((b) => { const c = b.map((x) => String(x).trim().toLowerCase()); return (c.includes("npm") || c.includes("nim")) && c.some((x) => /^nama/.test(x)); });
    if (k < 0) continue;
    const c = baris[k].map((x) => String(x).trim().toLowerCase()), kol = (f) => c.findIndex(f);
    const iN = kol((x) => x === "npm" || x === "nim"), iA = kol((x) => /^nama/.test(x)), iG = kol((x) => x === "angkatan"), iK = kol((x) => x === "kelas");
    const r = baris.slice(k + 1).map((b) => {
      const npm = String(b[iN] ?? "").trim(), g = iG >= 0 ? +b[iG] : NaN;
      return { npm, nama: String(b[iA] ?? "").replace(/\s+/g, " ").trim(), angkatan: g >= 2000 ? g : /^\d{2}/.test(npm) ? 2000 + +npm.slice(0, 2) : 0, kelas: iK >= 0 ? String(b[iK] ?? "").trim() : "" };
    }).filter((m) => /^[0-9A-Za-z.]{5,20}$/.test(m.npm) && m.nama && m.angkatan);
    if (r.length > terbaik.length) terbaik = r;
  }
  return [...new Map(terbaik.map((m) => [m.npm, m])).values()];
};
