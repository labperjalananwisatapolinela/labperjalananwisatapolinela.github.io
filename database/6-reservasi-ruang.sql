-- Reservasi ruang oleh mahasiswa. Jalankan setelah 5-email-penilai.sql, satu kali saja.

alter table public.jadwal
  add column asal text not null default 'staf' check (asal in ('staf','mahasiswa')),
  add column diputus_oleh uuid references public.staf(id) on delete set null;

-- Identitas pemohon disimpan terpisah dan hanya terlihat oleh staf.
create table public.reservasi (
  id bigint generated always as identity primary key,
  jadwal_id bigint not null unique references public.jadwal(id) on delete cascade,
  kode text not null unique,
  mahasiswa_id bigint not null references public.mahasiswa(id) on delete restrict,
  email text not null,
  kontak text not null,
  diajukan_pada timestamptz not null default now()
);
create index on public.reservasi (mahasiswa_id);
alter table public.reservasi enable row level security;
revoke all on public.reservasi from anon, authenticated;
grant select on public.reservasi to authenticated;
create policy lihat on public.reservasi for select to authenticated using (public.peran() is not null);

-- Petugas boleh memutuskan reservasi mahasiswa. Jadwal yang diajukan petugas sendiri tetap diputuskan kepala lab.
create or replace function public.atur_jadwal() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_peran text := public.peran();
begin
  if auth.uid() is null then return new; end if; -- pengajuan mahasiswa atau dashboard Supabase
  if tg_op = 'INSERT' then
    new.diajukan_oleh := auth.uid();
    new.asal := 'staf';
  else
    new.diajukan_oleh := old.diajukan_oleh;
    new.asal := old.asal;
  end if;
  if v_peran is distinct from 'kepala' and not (
    tg_op = 'UPDATE' and v_peran = 'petugas' and old.asal = 'mahasiswa' and old.status = 'menunggu'
    and (new.lab_id, new.tanggal, new.mulai, new.selesai, new.kegiatan, new.kelas, new.pengampu)
      is not distinct from (old.lab_id, old.tanggal, old.mulai, old.selesai, old.kegiatan, old.kelas, old.pengampu)
  ) then
    -- Setiap perubahan lain oleh petugas harus disetujui ulang.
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

create function public.ajukan_ruang(p_npm text, p_nama text, p_email text, p_kontak text, p_lab smallint,
  p_tanggal date, p_mulai time, p_selesai time, p_kegiatan text, p_pengampu text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_id bigint; v_nama text; v_kelas text; v_jadwal bigint; v_n int;
  v_kode text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  v_email text := lower(trim(coalesce(p_email, '')));
  v_kini timestamp := now() at time zone 'Asia/Jakarta';
  v_kata text[] := regexp_split_to_array(trim(regexp_replace(lower(coalesce(p_nama, '')), '[^a-z]+', ' ', 'g')), ' ');
begin
  if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' or length(v_email) > 150 then
    raise exception 'Alamat email belum benar.'; end if;
  if length(trim(coalesce(p_kontak, ''))) not between 8 and 20 then raise exception 'Nomor HP belum benar.'; end if;
  if length(trim(coalesce(p_kegiatan, ''))) not between 3 and 200 or length(trim(coalesce(p_pengampu, ''))) not between 3 and 100 then
    raise exception 'Kegiatan dan dosen penanggung jawab harus diisi.'; end if;
  if p_mulai is null or p_selesai is null or p_selesai <= p_mulai then raise exception 'Jam selesai harus setelah jam mulai.'; end if;
  if p_tanggal is null or p_tanggal + p_mulai <= v_kini or p_tanggal > v_kini::date + 60 then
    raise exception 'Pilih waktu yang belum lewat dan paling jauh 60 hari dari sekarang.'; end if;
  if not exists (select 1 from public.lab where id = p_lab) then raise exception 'Lab tidak ditemukan.'; end if;

  select id, ' ' || trim(regexp_replace(lower(nama), '[^a-z]+', ' ', 'g')) || ' ',
      'Angkatan ' || angkatan || case when kelas = '' then '' else ' kelas ' || kelas end
    into v_id, v_nama, v_kelas from public.mahasiswa where upper(npm) = upper(trim(p_npm)) and aktif;
  if v_id is null
     or exists (select 1 from unnest(v_kata) k where k = '' or position(' ' || k || ' ' in v_nama) = 0)
     or not (exists (select 1 from unnest(v_kata) k where length(k) >= 3)
       or ' ' || array_to_string(v_kata, ' ') || ' ' = v_nama) then
    raise exception 'NPM dan nama tidak cocok dengan data mahasiswa aktif. Tulis nama sesuai E-Kuliah, atau hubungi petugas lab.';
  end if;

  perform pg_advisory_xact_lock(7413);
  select count(*) into v_n from public.reservasi r join public.jadwal j on j.id = r.jadwal_id
    where r.mahasiswa_id = v_id and j.status = 'menunggu' and j.tanggal >= v_kini::date;
  if v_n >= 3 then raise exception 'Anda masih punya 3 reservasi yang menunggu. Tunggu diproses dulu.'; end if;
  select count(*) into v_n from public.jadwal where asal = 'mahasiswa' and status = 'menunggu' and tanggal >= v_kini::date;
  if v_n >= 200 then raise exception 'Antrean reservasi sedang penuh. Hubungi petugas lab.'; end if;
  if exists (select 1 from public.jadwal where status = 'disetujui' and lab_id = p_lab and tanggal = p_tanggal
      and mulai < p_selesai and p_mulai < selesai) then
    raise exception 'Lab sudah terpakai pada jam itu. Lihat jadwal, lalu pilih jam atau lab lain.'; end if;

  insert into public.jadwal (lab_id, tanggal, mulai, selesai, kegiatan, kelas, pengampu, status, asal)
    values (p_lab, p_tanggal, p_mulai, p_selesai, trim(p_kegiatan), v_kelas, trim(p_pengampu), 'menunggu', 'mahasiswa')
    returning id into v_jadwal;
  insert into public.reservasi (jadwal_id, kode, mahasiswa_id, email, kontak) values (v_jadwal, v_kode, v_id, v_email, trim(p_kontak));
  return v_kode;
end $$;

-- Cek status dengan kode; identitas pemohon tidak ikut ditampilkan.
create function public.cek_ruang(p_kode text)
returns table (kegiatan text, lab text, tanggal date, mulai time, selesai time, status text, alasan text)
language sql stable security definer set search_path = '' as $$
  select j.kegiatan, l.nama, j.tanggal, j.mulai, j.selesai, j.status, j.catatan_kepala
  from public.reservasi r join public.jadwal j on j.id = r.jadwal_id join public.lab l on l.id = j.lab_id
  where r.kode = upper(trim(p_kode))
$$;

revoke all on function public.ajukan_ruang(text, text, text, text, smallint, date, time, time, text, text),
  public.cek_ruang(text) from public, anon, authenticated;
grant execute on function public.ajukan_ruang(text, text, text, text, smallint, date, time, time, text, text),
  public.cek_ruang(text) to anon, authenticated;
