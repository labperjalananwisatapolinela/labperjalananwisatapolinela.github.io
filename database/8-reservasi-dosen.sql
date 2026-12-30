-- Reservasi ruang oleh dosen. Jalankan setelah 7-surat-izin.sql, satu kali saja.
-- Daftar dosen diisi lewat website: menu Mahasiswa, tombol Data dosen.

create table public.dosen (
  id bigint generated always as identity primary key,
  nama text not null check (length(nama) between 3 and 100),
  aktif boolean not null default true,
  constraint dosen_nama_key unique (nama)
);
alter table public.dosen enable row level security;
revoke all on public.dosen from anon, authenticated;
grant select on public.dosen to anon;
grant select, insert (nama, aktif), update (nama, aktif) on public.dosen to authenticated;
create policy lihat on public.dosen for select to anon using (aktif);
create policy kelola on public.dosen for all to authenticated
  using (public.peran() is not null) with check (public.peran() is not null);

alter table public.jadwal drop constraint jadwal_asal_check,
  add constraint jadwal_asal_check check (asal in ('staf','mahasiswa','dosen'));

alter table public.reservasi alter column mahasiswa_id drop not null,
  add column dosen_id bigint references public.dosen(id) on delete restrict,
  add constraint reservasi_pemohon_check check (num_nonnulls(mahasiswa_id, dosen_id) = 1);
create index on public.reservasi (dosen_id);

-- Teknisi juga boleh memutuskan reservasi dosen.
create or replace function public.atur_jadwal() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_peran text := public.peran();
begin
  if auth.uid() is null then return new; end if; -- reservasi umum atau dashboard Supabase
  if tg_op = 'INSERT' then
    new.diajukan_oleh := auth.uid();
    new.asal := 'staf';
  else
    new.diajukan_oleh := old.diajukan_oleh;
    new.asal := old.asal;
  end if;
  if v_peran is distinct from 'kepala' and not (
    tg_op = 'UPDATE' and v_peran = 'petugas' and old.asal in ('mahasiswa','dosen') and old.status = 'menunggu'
    and (new.lab_id, new.tanggal, new.mulai, new.selesai, new.kegiatan, new.kelas, new.pengampu)
      is not distinct from (old.lab_id, old.tanggal, old.mulai, old.selesai, old.kegiatan, old.kelas, old.pengampu)
  ) then
    -- Setiap perubahan lain oleh teknisi harus disetujui ulang.
    new.status := 'menunggu';
    new.catatan_kepala := '';
  end if;
  if new.status = 'menunggu' then
    new.diputus_pada := null; new.diputus_oleh := null;
  else
    new.diputus_pada := now(); new.diputus_oleh := auth.uid();
  end if;
  return new;
end $$;

-- Dosen memilih namanya dari daftar; kepala lab atau teknisi memeriksa pemohon sebelum menyetujui.
create function public.ajukan_ruang_dosen(p_dosen bigint, p_email text, p_kontak text, p_lab smallint,
  p_tanggal date, p_mulai time, p_selesai time, p_kegiatan text, p_kelas text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_jadwal bigint; v_n int; v_nama text;
  v_kode text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  v_email text := lower(trim(coalesce(p_email, '')));
  v_kini timestamp := now() at time zone 'Asia/Jakarta';
begin
  select nama into v_nama from public.dosen where id = p_dosen and aktif;
  if v_nama is null then raise exception 'Pilih nama dosen dari daftar.'; end if;
  if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' or length(v_email) > 150 then
    raise exception 'Alamat email belum benar.'; end if;
  if length(trim(coalesce(p_kontak, ''))) not between 8 and 20 then raise exception 'Nomor HP belum benar.'; end if;
  if length(trim(coalesce(p_kegiatan, ''))) not between 3 and 200 then raise exception 'Kegiatan harus diisi.'; end if;
  if length(trim(coalesce(p_kelas, ''))) > 100 then raise exception 'Kelas atau peserta terlalu panjang.'; end if;
  if p_mulai is null or p_selesai is null or p_selesai <= p_mulai then raise exception 'Jam selesai harus setelah jam mulai.'; end if;
  if p_tanggal is null or p_tanggal + p_mulai <= v_kini or p_tanggal > v_kini::date + 60 then
    raise exception 'Pilih waktu yang belum lewat dan paling jauh 60 hari dari sekarang.'; end if;
  if not exists (select 1 from public.lab where id = p_lab) then raise exception 'Lab tidak ditemukan.'; end if;

  perform pg_advisory_xact_lock(7413);
  select count(*) into v_n from public.reservasi r join public.jadwal j on j.id = r.jadwal_id
    where r.dosen_id = p_dosen and j.status = 'menunggu' and j.tanggal >= v_kini::date;
  if v_n >= 5 then raise exception 'Anda masih punya 5 reservasi yang menunggu. Tunggu diproses dulu.'; end if;
  select count(*) into v_n from public.jadwal where asal = 'dosen' and status = 'menunggu' and tanggal >= v_kini::date;
  if v_n >= 100 then raise exception 'Antrean reservasi sedang penuh. Hubungi teknisi lab.'; end if;
  if exists (select 1 from public.jadwal where status = 'disetujui' and lab_id = p_lab and tanggal = p_tanggal
      and mulai < p_selesai and p_mulai < selesai) then
    raise exception 'Lab sudah terpakai pada jam itu. Lihat jadwal, lalu pilih jam atau lab lain.'; end if;

  insert into public.jadwal (lab_id, tanggal, mulai, selesai, kegiatan, kelas, pengampu, status, asal)
    values (p_lab, p_tanggal, p_mulai, p_selesai, trim(p_kegiatan), trim(coalesce(p_kelas, '')), v_nama, 'menunggu', 'dosen')
    returning id into v_jadwal;
  insert into public.reservasi (jadwal_id, kode, dosen_id, email, kontak)
    values (v_jadwal, v_kode, p_dosen, v_email, trim(p_kontak));
  return v_kode;
end $$;

revoke all on function public.ajukan_ruang_dosen(bigint, text, text, smallint, date, time, time, text, text) from public, anon, authenticated;
grant execute on function public.ajukan_ruang_dosen(bigint, text, text, smallint, date, time, time, text, text) to anon, authenticated;
