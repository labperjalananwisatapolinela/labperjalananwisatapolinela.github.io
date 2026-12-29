-- LANGKAH 1. Tempel seluruh isi file ini di Supabase > SQL Editor, lalu klik Run.
-- Cukup dijalankan satu kali.

create extension if not exists btree_gist;

-- ---------- Tabel ----------
create table public.staf (
  id uuid primary key references auth.users(id) on delete cascade,
  nama text not null,
  peran text not null check (peran in ('kepala','petugas'))
);

create table public.lab (
  id smallint primary key,
  nama text not null
);
insert into public.lab values (1,'Lab. Tour & Travel'), (2,'Lab. Perjalanan Wisata Terpadu');

create table public.jadwal (
  id bigint generated always as identity primary key,
  seri uuid not null default gen_random_uuid(),
  lab_id smallint not null references public.lab(id),
  tanggal date not null,
  mulai time not null,
  selesai time not null,
  kegiatan text not null check (length(kegiatan) between 1 and 200),
  kelas text not null default '',
  pengampu text not null default '',
  status text not null default 'menunggu' check (status in ('menunggu','disetujui','ditolak')),
  catatan_kepala text not null default '',
  diajukan_oleh uuid default auth.uid() references public.staf(id) on delete set null,
  diputus_pada timestamptz,
  dibuat_pada timestamptz not null default now(),
  check (selesai > mulai),
  -- Dua jadwal yang disetujui tidak mungkin bentrok di lab yang sama.
  constraint jadwal_bentrok exclude using gist (
    lab_id with =, tsrange(tanggal + mulai, tanggal + selesai) with &&
  ) where (status = 'disetujui')
);
create index on public.jadwal (tanggal);
create index on public.jadwal (status);

create table public.inventaris (
  id bigint generated always as identity primary key,
  kode text not null unique,
  nama text not null,
  lab_id smallint not null references public.lab(id),
  kategori text not null default '',
  jumlah int not null check (jumlah >= 0),
  rusak int not null default 0 check (rusak >= 0),
  dipinjam int not null default 0 check (dipinjam >= 0),
  keterangan text not null default '',
  -- Barang tidak mungkin dipinjam melebihi stok yang ada.
  constraint stok_cukup check (dipinjam + rusak <= jumlah)
);

create table public.pinjam (
  id bigint generated always as identity primary key,
  kode text not null default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  inventaris_id bigint not null references public.inventaris(id) on delete restrict,
  jumlah int not null check (jumlah > 0),
  peminjam text not null,
  npm text not null default '',
  kelas text not null default '',
  kontak text not null default '',
  keperluan text not null default '',
  tgl_pinjam date not null,
  batas date not null,
  status text not null default 'dipinjam' check (status in ('diajukan','dipinjam','ditolak','dikembalikan')),
  tgl_kembali date,
  jumlah_rusak int not null default 0,
  catatan_kembali text not null default '',
  alasan_tolak text not null default '',
  dicatat_oleh uuid default auth.uid() references public.staf(id) on delete set null,
  diterima_oleh uuid references public.staf(id) on delete set null,
  dibuat_pada timestamptz not null default now(),
  check (batas >= tgl_pinjam),
  check (jumlah_rusak between 0 and jumlah)
);
create index on public.pinjam (status);
create index on public.pinjam (kode);

create table public.kompensasi (
  id bigint generated always as identity primary key,
  judul text not null,
  uraian text not null default '',
  tanggal date not null,
  mulai time not null,
  selesai time not null,
  tempat text not null,
  sasaran text not null default '',
  penanggung_jawab text not null default '',
  dibuat_pada timestamptz not null default now(),
  check (selesai > mulai)
);

create table public.kompensasi_peserta (
  id bigint generated always as identity primary key,
  kompensasi_id bigint not null references public.kompensasi(id) on delete cascade,
  npm text not null,
  nama text not null default '',
  kelas text not null default '',
  jam numeric(5,1) not null default 0 check (jam >= 0),
  status text not null default 'terdaftar' check (status in ('terdaftar','selesai','tidak_hadir')),
  unique (kompensasi_id, npm)
);
create index on public.kompensasi_peserta (npm);

-- ---------- Fungsi ----------
create function public.peran() returns text
language sql stable security definer set search_path = '' as
$$ select peran from public.staf where id = auth.uid() $$;

-- Hanya kepala lab yang bisa memutuskan status jadwal.
create function public.atur_jadwal() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if; -- dari dashboard Supabase
  if tg_op = 'INSERT' then new.diajukan_oleh := auth.uid();
  else new.diajukan_oleh := old.diajukan_oleh; end if;
  if public.peran() is distinct from 'kepala' then
    -- Setiap perubahan oleh petugas harus disetujui ulang.
    new.status := 'menunggu';
    new.catatan_kepala := '';
  end if;
  new.diputus_pada := case when new.status = 'menunggu' then null else now() end;
  return new;
end $$;
create trigger atur_jadwal before insert or update on public.jadwal
  for each row execute function public.atur_jadwal();

-- Stok berkurang saat petugas menyetujui dan bertambah saat barang kembali.
-- Pengajuan yang belum disetujui tidak mengurangi stok.
create function public.atur_stok() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status not in ('diajukan','dipinjam') then raise exception 'Status awal peminjaman tidak sah'; end if;
    new.dicatat_oleh := null;
    if new.status = 'dipinjam' then
      new.dicatat_oleh := auth.uid();
      update public.inventaris set dipinjam = dipinjam + new.jumlah where id = new.inventaris_id;
    end if;
    return new;
  elsif tg_op = 'UPDATE' then
    if new.status = old.status then return new; end if;
    if old.status = 'diajukan' and new.status in ('dipinjam','ditolak') then
      new.dicatat_oleh := auth.uid(); -- petugas yang memutuskan
      if new.status = 'dipinjam' then
        update public.inventaris set dipinjam = dipinjam + old.jumlah where id = old.inventaris_id;
      end if;
    elsif old.status = 'dipinjam' and new.status = 'dikembalikan' then
      new.diterima_oleh := auth.uid();
      update public.inventaris
        set dipinjam = dipinjam - old.jumlah, rusak = rusak + new.jumlah_rusak
        where id = old.inventaris_id;
    else
      raise exception 'Pengajuan ini sudah diproses. Muat ulang halaman.';
    end if;
    return new;
  else
    if old.status = 'dipinjam' then
      update public.inventaris set dipinjam = dipinjam - old.jumlah where id = old.inventaris_id;
    end if;
    return old;
  end if;
end $$;
create trigger atur_stok before insert or delete or update of status on public.pinjam
  for each row execute function public.atur_stok();

-- Mahasiswa mengecek kompensasi dengan NPM; nama tidak ikut ditampilkan.
create function public.cek_kompensasi(p_npm text)
returns table (judul text, tanggal date, mulai time, selesai time, tempat text, jam numeric, status text)
language sql stable security definer set search_path = '' as $$
  select k.judul, k.tanggal, k.mulai, k.selesai, k.tempat, p.jam, p.status
  from public.kompensasi_peserta p join public.kompensasi k on k.id = p.kompensasi_id
  where p.npm = trim(p_npm) and length(trim(p_npm)) >= 5
  order by k.tanggal desc
$$;

-- Mahasiswa mengajukan peminjaman tanpa akun. Hasilnya kode untuk mengecek status.
create function public.ajukan_pinjam(p_barang jsonb, p_peminjam text, p_npm text, p_kelas text,
  p_kontak text, p_keperluan text, p_tgl date, p_batas date) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_kode text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  v_hari date := (now() at time zone 'Asia/Jakarta')::date;
  v_n int;
  r record;
begin
  if p_barang is null or jsonb_typeof(p_barang) <> 'array' or jsonb_array_length(p_barang) not between 1 and 10 then
    raise exception 'Pilih 1 sampai 10 jenis barang.'; end if;
  if length(trim(coalesce(p_peminjam,''))) not between 3 and 100 or length(trim(coalesce(p_npm,''))) not between 5 and 20
     or length(trim(coalesce(p_kelas,''))) not between 1 and 50 or length(trim(coalesce(p_kontak,''))) not between 8 and 20
     or length(trim(coalesce(p_keperluan,''))) not between 3 and 300 then
    raise exception 'Nama, NPM, kelas, nomor HP, dan keperluan harus diisi dengan benar.'; end if;
  if p_tgl is null or p_batas is null or p_tgl < v_hari or p_tgl > v_hari + 60 or p_batas < p_tgl or p_batas > p_tgl + 30 then
    raise exception 'Tanggal pinjam paling cepat hari ini dan lama pinjam paling lama 30 hari.'; end if;
  -- Pembatas supaya formulir umum ini tidak dibanjiri.
  perform pg_advisory_xact_lock(7411);
  select count(distinct kode) into v_n from public.pinjam where status = 'diajukan' and npm = trim(p_npm);
  if v_n >= 3 then raise exception 'NPM ini masih punya 3 pengajuan yang menunggu. Tunggu diproses petugas dulu.'; end if;
  select count(*) into v_n from public.pinjam where status = 'diajukan';
  if v_n >= 300 then raise exception 'Antrean pengajuan sedang penuh. Hubungi petugas lab.'; end if;
  for r in select x.id, sum(x.jumlah) as jumlah, min(x.jumlah) as terkecil, b.nama, b.jumlah - b.rusak as ada
    from jsonb_to_recordset(p_barang) as x(id bigint, jumlah int)
    left join public.inventaris b on b.id = x.id group by x.id, b.nama, b.jumlah, b.rusak
  loop
    if r.nama is null then raise exception 'Barang tidak ditemukan. Muat ulang halaman.'; end if;
    if r.terkecil is null or r.terkecil < 1 then raise exception 'Jumlah barang harus minimal 1.'; end if;
    if r.jumlah > r.ada then raise exception 'Jumlah % melebihi yang dimiliki lab (%).', r.nama, r.ada; end if;
    insert into public.pinjam (kode, inventaris_id, jumlah, peminjam, npm, kelas, kontak, keperluan, tgl_pinjam, batas, status)
    values (v_kode, r.id, r.jumlah, trim(p_peminjam), trim(p_npm), trim(p_kelas), trim(p_kontak), trim(p_keperluan), p_tgl, p_batas, 'diajukan');
  end loop;
  return v_kode;
end $$;

-- Cek status pengajuan dengan kode; identitas peminjam tidak ikut ditampilkan.
create function public.cek_pinjam(p_kode text)
returns table (barang text, jumlah int, tgl_pinjam date, batas date, status text, alasan_tolak text)
language sql stable security definer set search_path = '' as $$
  select b.nama, p.jumlah, p.tgl_pinjam, p.batas, p.status, p.alasan_tolak
  from public.pinjam p join public.inventaris b on b.id = p.inventaris_id
  where p.kode = upper(trim(p_kode)) order by p.id
$$;

-- ---------- Hak akses ----------
alter table public.staf enable row level security;
alter table public.lab enable row level security;
alter table public.jadwal enable row level security;
alter table public.inventaris enable row level security;
alter table public.pinjam enable row level security;
alter table public.kompensasi enable row level security;
alter table public.kompensasi_peserta enable row level security;

revoke all on public.staf, public.lab, public.jadwal, public.inventaris, public.pinjam,
  public.kompensasi, public.kompensasi_peserta from anon, authenticated;
revoke all on function public.peran(), public.cek_kompensasi(text), public.cek_pinjam(text),
  public.ajukan_pinjam(jsonb, text, text, text, text, text, date, date),
  public.atur_jadwal(), public.atur_stok() from public, anon, authenticated;
grant usage on schema public to anon, authenticated;
grant execute on function public.peran(), public.cek_kompensasi(text), public.cek_pinjam(text),
  public.ajukan_pinjam(jsonb, text, text, text, text, text, date, date) to anon, authenticated;

-- Publik (mahasiswa, tanpa login)
grant select on public.lab, public.inventaris, public.kompensasi to anon;
grant select (id, lab_id, tanggal, mulai, selesai, kegiatan, kelas, pengampu, status) on public.jadwal to anon;
create policy lihat on public.lab for select using (true);
create policy lihat on public.inventaris for select using (true);
create policy lihat on public.kompensasi for select using (true);
create policy lihat on public.jadwal for select using (status = 'disetujui' or public.peran() is not null);

-- Kepala lab dan petugas
grant select on public.staf, public.lab, public.jadwal, public.inventaris, public.pinjam,
  public.kompensasi, public.kompensasi_peserta to authenticated;
create policy lihat on public.staf for select to authenticated using (public.peran() is not null);

grant insert, update, delete on public.jadwal to authenticated;
create policy tambah on public.jadwal for insert to authenticated with check (public.peran() is not null);
create policy ubah on public.jadwal for update to authenticated
  using (public.peran() is not null) with check (public.peran() is not null);
create policy hapus on public.jadwal for delete to authenticated
  using (public.peran() = 'kepala' or (public.peran() = 'petugas' and status <> 'disetujui'));

grant insert (kode, nama, lab_id, kategori, jumlah, rusak, keterangan),
  update (kode, nama, lab_id, kategori, jumlah, rusak, keterangan), delete
  on public.inventaris to authenticated;
create policy tambah on public.inventaris for insert to authenticated with check (public.peran() is not null);
create policy ubah on public.inventaris for update to authenticated
  using (public.peran() is not null) with check (public.peran() is not null);
create policy hapus on public.inventaris for delete to authenticated using (public.peran() is not null);

-- Peminjaman: petugas menyetujui dan mencatat, kepala lab hanya memantau.
grant insert (kode, inventaris_id, jumlah, peminjam, npm, kelas, kontak, keperluan, tgl_pinjam, batas),
  update (status, tgl_kembali, jumlah_rusak, catatan_kembali, alasan_tolak), delete
  on public.pinjam to authenticated;
create policy lihat on public.pinjam for select to authenticated using (public.peran() is not null);
create policy tambah on public.pinjam for insert to authenticated with check (public.peran() = 'petugas');
-- Catatan yang sudah selesai tidak bisa diubah lagi.
create policy ubah on public.pinjam for update to authenticated
  using (public.peran() = 'petugas' and status in ('diajukan','dipinjam')) with check (public.peran() = 'petugas');
create policy hapus on public.pinjam for delete to authenticated
  using (public.peran() = 'petugas' and status in ('diajukan','ditolak'));

grant insert, update, delete on public.kompensasi, public.kompensasi_peserta to authenticated;
create policy kelola on public.kompensasi for all to authenticated
  using (public.peran() is not null) with check (public.peran() is not null);
create policy kelola on public.kompensasi_peserta for all to authenticated
  using (public.peran() is not null) with check (public.peran() is not null);
