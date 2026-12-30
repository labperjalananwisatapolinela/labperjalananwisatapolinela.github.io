// Membuat laporan .xlsx dan .pdf langsung di browser; data tidak dikirim ke layanan lain.
(() => {
  const utf = (s) => new TextEncoder().encode(s);
  const xml = (s) => String(s ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const huruf = (n) => (n >= 26 ? huruf(Math.floor(n / 26) - 1) : "") + String.fromCharCode(65 + (n % 26));

  // kolom: [{ judul, lebar, jenis: "teks" | "angka" | "tanggal" }]
  window.buatXlsx = function ({ judul, keterangan, lembar, kolom, baris }) {
    const teks = (r, c, v, s) => `<c r="${huruf(c)}${r}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
    const sel = (r, c, v) => {
      const j = kolom[c].jenis;
      if (v === null || v === undefined || v === "") return `<c r="${huruf(c)}${r}" s="4"/>`;
      if (j === "angka") return `<c r="${huruf(c)}${r}" s="5"><v>${+v}</v></c>`;
      if (j === "tanggal") return `<c r="${huruf(c)}${r}" s="6"><v>${Math.round(Date.parse(String(v).slice(0, 10) + "T00:00:00Z") / 864e5) + 25569}</v></c>`;
      return teks(r, c, v, 4);
    };
    const akhir = huruf(kolom.length - 1), n = baris.length + 4;
    const isi = `<row r="1" ht="24" customHeight="1">${teks(1, 0, judul, 1)}</row><row r="2">${teks(2, 0, keterangan, 2)}</row><row r="4" ht="32" customHeight="1">${kolom.map((k, c) => teks(4, c, k.judul, 3)).join("")}</row>`
      + baris.map((b, i) => `<row r="${i + 5}">${b.map((v, c) => sel(i + 5, c, v)).join("")}</row>`).join("");
    const kepala = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main", rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", paket = "http://schemas.openxmlformats.org/package/2006";
    const garis = ["left", "right", "top", "bottom"].map((x) => `<${x} style="thin"><color rgb="FFC9D3D6"/></${x}>`).join("");
    const rata = (x = "") => `<alignment vertical="top" ${x}/>`;
    const berkas = {
      "[Content_Types].xml": `<Types xmlns="${paket}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
      "_rels/.rels": `<Relationships xmlns="${paket}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      "xl/workbook.xml": `<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="${xml(lembar)}" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${xml(lembar)}'!$A$4:$${akhir}$${n}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="0">'${xml(lembar)}'!$4:$4</definedName></definedNames></workbook>`,
      "xl/_rels/workbook.xml.rels": `<Relationships xmlns="${paket}/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
      "xl/styles.xml": `<styleSheet xmlns="${ns}"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="16"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FF5A6B70"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0A6C74"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${garis}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1">${rata('wrapText="1"')}</xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1">${rata()}</xf><xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1">${rata('horizontal="left"')}</xf></cellXfs></styleSheet>`,
      "xl/worksheets/sheet1.xml": `<worksheet xmlns="${ns}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${kolom.map((k, i) => `<col min="${i + 1}" max="${i + 1}" width="${k.lebar}" customWidth="1"/>`).join("")}</cols><sheetData>${isi}</sheetData><autoFilter ref="A4:${akhir}${n}"/><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`
    };
    return new Blob([window.buatZip(Object.entries(berkas).map(([nama, x]) => ({ nama, isi: utf(kepala + x) })))], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  };

  // Lebar huruf Helvetica dan Helvetica-Bold (WinAnsi, kode 32-255) agar teks bisa dipatahkan dengan tepat.
  const LEBAR = ["278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584 350 556 350 222 556 333 1000 556 556 333 1000 667 333 1000 350 611 350 350 222 222 333 333 350 556 1000 333 1000 500 333 944 350 500 667 278 333 556 556 556 556 260 556 333 737 370 556 584 333 737 333 400 584 333 333 333 556 537 278 333 333 365 556 834 834 834 611 667 667 667 667 667 667 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 500 556 556 556 556 278 278 278 278 556 556 556 556 556 556 556 584 611 556 556 556 556 500 556 500", "278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584 350 556 350 278 556 500 1000 556 556 333 1000 667 333 1000 350 611 350 350 278 278 500 500 350 556 1000 333 1000 556 333 944 350 500 667 278 333 556 556 556 556 280 556 333 737 370 556 584 333 737 333 400 584 333 333 333 611 556 278 333 333 365 556 834 834 834 611 722 722 722 722 722 722 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 556 556 556 556 556 278 278 278 278 611 611 611 611 611 611 611 584 611 611 611 611 611 556 611 556"].map((x) => x.split(" ").map(Number));
  const CP = { "€": 128, "‚": 130, "„": 132, "…": 133, "‘": 145, "’": 146, "“": 147, "”": 148, "•": 149, "–": 150, "—": 151, "™": 153 };
  const kode = (s) => Array.from(String(s ?? "").normalize("NFC").replace(/\s+/g, " "), (c) => { const n = c.codePointAt(0); return n >= 32 && n < 127 || n >= 160 && n < 256 ? n : CP[c] || 63; });
  const ukur = (k, tebal, u) => k.reduce((a, c) => a + LEBAR[+tebal][c - 32], 0) * u / 1000;
  const patah = (s, lebar, tebal, u) => {
    const hasil = [];
    for (const bagian of String(s ?? "").split("\n")) {
      let kini = [];
      for (const kata of bagian.split(/\s+/).filter(Boolean)) {
        let k = kode(kata);
        const coba = kini.length ? [...kini, 32, ...k] : k;
        if (ukur(coba, tebal, u) <= lebar) { kini = coba; continue; }
        if (kini.length) hasil.push(kini);
        while (ukur(k, tebal, u) > lebar) { let n = k.length - 1; while (n > 1 && ukur(k.slice(0, n), tebal, u) > lebar) n--; hasil.push(k.slice(0, n)); k = k.slice(n); }
        kini = k;
      }
      if (kini.length) hasil.push(kini);
    }
    return hasil;
  };

  // kolom: [{ judul, lebar (pt), kanan }]; logo: [{ isi: Uint8Array JPEG, l, t }]
  window.buatPdf = function ({ judul, keterangan, kolom, baris, kaki, logo = [] }) {
    const L = 841.89, T = 595.28, tepi = 30, u = 8, jarak = 10, pad = 4, bawah = 36;
    const skala = (L - 2 * tepi) / kolom.reduce((a, k) => a + k.lebar, 0), lb = kolom.map((k) => k.lebar * skala);
    const f = (n) => n.toFixed(2), hal = []; let s, y;
    const tulis = (k, x, yy, ukuran, tebal, warna) => { s.push(`BT /F${tebal ? 2 : 1} ${ukuran} Tf ${warna} rg ${f(x)} ${f(yy)} Td <${k.map((c) => c.toString(16).padStart(2, "0")).join("")}> Tj ET`); };
    const HITAM = "0.08 0.15 0.18", ABU = "0.35 0.42 0.44";
    const deret = (sel, tebal, warna, isian) => {
      const tinggi = Math.max(1, ...sel.map((x) => x.length)) * jarak + 2 * pad;
      if (isian) s.push(`${isian} rg ${f(tepi)} ${f(y - tinggi)} ${f(L - 2 * tepi)} ${f(tinggi)} re f`);
      let x = tepi;
      sel.forEach((b, i) => { b.forEach((k, j) => tulis(k, kolom[i].kanan ? x + lb[i] - pad - ukur(k, tebal, u) : x + pad, y - pad - u + 0.5 - j * jarak, u, tebal, warna)); x += lb[i]; });
      y -= tinggi; s.push(`0.79 0.83 0.84 RG 0.5 w ${f(tepi)} ${f(y)} m ${f(L - tepi)} ${f(y)} l S`);
    };
    const kepala = kolom.map((k, i) => patah(k.judul, lb[i] - 2 * pad, true, u));
    const baru = () => {
      s = []; hal.push(s); y = T - tepi;
      if (hal.length === 1) {
        let x = tepi;
        logo.forEach((g, i) => { const l = 40 * g.l / g.t; s.push(`q ${f(l)} 0 0 40 ${f(x)} ${f(y - 40)} cm /G${i} Do Q`); x += l + 8; });
        tulis(kode(judul), x + 2, y - 17, 16, true, HITAM); tulis(kode(keterangan), x + 2, y - 33, 9, false, ABU); y -= 54;
      }
      deret(kepala, true, "1 1 1", "0.04 0.42 0.455");
    };
    baru();
    baris.forEach((b, n) => {
      const sel = b.map((v, i) => { const p = patah(v, lb[i] - 2 * pad, false, u); return p.length > 30 ? [...p.slice(0, 29), kode("…")] : p; });
      if (y - Math.max(1, ...sel.map((x) => x.length)) * jarak - 2 * pad < bawah) baru();
      deret(sel, false, HITAM, n % 2 ? "0.96 0.97 0.97" : "");
    });
    hal.forEach((h, i) => { s = h; const k = kode(`Halaman ${i + 1} dari ${hal.length}`); tulis(kode(kaki), tepi, 20, 8, false, ABU); tulis(k, L - tepi - ukur(k, false, 8), 20, 8, false, ABU); });

    const bagian = [], letak = []; let panjang = 0;
    const tambah = (x) => { const b = typeof x === "string" ? Uint8Array.from(x, (c) => c.charCodeAt(0)) : x; bagian.push(b); panjang += b.length; };
    const objek = (isi, aliran) => { letak.push(panjang); tambah(`${letak.length} 0 obj\n`); if (aliran) { tambah(isi.replace(">>", ` /Length ${aliran.length} >>`) + "\nstream\n"); tambah(aliran); tambah("\nendstream"); } else tambah(isi); tambah("\nendobj\n"); };
    const awal = 5 + logo.length, nol = (n) => String(n).padStart(10, "0");
    tambah("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n");
    objek("<< /Type /Catalog /Pages 2 0 R /Lang (id) >>");
    objek(`<< /Type /Pages /Count ${hal.length} /Kids [${hal.map((_, i) => `${awal + i * 2} 0 R`).join(" ")}] >>`);
    objek("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    objek("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    logo.forEach((g) => objek(`<< /Type /XObject /Subtype /Image /Width ${g.l} /Height ${g.t} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode >>`, g.isi));
    hal.forEach((h, i) => {
      objek(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${L} ${T}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << ${logo.map((_, j) => `/G${j} ${5 + j} 0 R`).join(" ")} >> >> /Contents ${awal + i * 2 + 1} 0 R >>`);
      objek("<< >>", Uint8Array.from(h.join("\n"), (c) => c.charCodeAt(0)));
    });
    objek(`<< /Title <feff${Array.from(judul, (c) => c.charCodeAt(0).toString(16).padStart(4, "0")).join("")}> >>`);
    const x = panjang;
    tambah(`xref\n0 ${letak.length + 1}\n0000000000 65535 f \n${letak.map((n) => nol(n) + " 00000 n \n").join("")}trailer\n<< /Size ${letak.length + 1} /Root 1 0 R /Info ${letak.length} 0 R >>\nstartxref\n${x}\n%%EOF`);
    return new Blob(bagian, { type: "application/pdf" });
  };
})();
