-- Data mahasiswa dan penilaian beridentitas. Jalankan setelah 3-penilaian-layanan.sql, satu kali saja.
-- Daftar mahasiswa TIDAK disimpan di repositori ini; impor lewat menu Mahasiswa di website.

create table public.mahasiswa (
  id bigint generated always as identity primary key,
  npm text not null unique check (npm ~ '^[0-9A-Za-z.]{5,20}$'),
  nama text not null check (length(nama) between 1 and 150),
  angkatan int not null check (angkatan between 2000 and 2100),
  kelas text not null default '' check (length(kelas) <= 30),
  aktif boolean not null default true
);
create index on public.mahasiswa (angkatan);
alter table public.mahasiswa enable row level security;
revoke all on public.mahasiswa from anon, authenticated;
grant select, delete, insert (npm, nama, angkatan, kelas, aktif), update (npm, nama, angkatan, kelas, aktif)
  on public.mahasiswa to authenticated;
create policy kelola on public.mahasiswa for all to authenticated
  using (public.peran() is not null) with check (public.peran() is not null);

-- Contoh: Desember 2026 menjadi '2026/2027 Ganjil' (Agustus-Januari), Maret 2027 menjadi '2026/2027 Genap'.
create function public.semester(p_tgl date) returns text
language sql immutable set search_path = '' as $$
  select case when extract(month from p_tgl) >= 8
    then extract(year from p_tgl)::int || '/' || (extract(year from p_tgl)::int + 1) || ' Ganjil'
    else (extract(year from p_tgl)::int - 1) || '/' || extract(year from p_tgl)::int
      || case when extract(month from p_tgl) = 1 then ' Ganjil' else ' Genap' end end
$$;

alter table public.penilaian
  add column mahasiswa_id bigint references public.mahasiswa(id) on delete restrict,
  add column semester text;
update public.penilaian set semester = public.semester(tanggal);
alter table public.penilaian alter column semester set not null;
-- Satu mahasiswa menilai satu kali untuk tiap lab pada tiap semester.
alter table public.penilaian add constraint penilaian_sekali unique (mahasiswa_id, lab_id, semester);

drop function public.beri_penilaian(smallint, smallint, smallint, smallint, smallint, text);
drop function public.ringkasan_penilaian(date);

create function public.beri_penilaian(p_npm text, p_nama text, p_lab smallint, p_ruang smallint,
  p_peralatan smallint, p_petugas smallint, p_prosedur smallint, p_saran text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_id bigint;
  v_nama text;
  v_hari date := (now() at time zone 'Asia/Jakarta')::date;
  v_kata text[] := regexp_split_to_array(trim(regexp_replace(lower(coalesce(p_nama, '')), '[^a-z]+', ' ', 'g')), ' ');
begin
  select id, ' ' || trim(regexp_replace(lower(nama), '[^a-z]+', ' ', 'g')) || ' ' into v_id, v_nama
    from public.mahasiswa where upper(npm) = upper(trim(p_npm)) and aktif;
  -- Setiap kata yang ditulis harus ada di nama resmi, dan minimal satu kata terdiri dari 3 huruf
  -- (atau seluruh nama ditulis). Pesan dibuat sama supaya nama orang tidak bisa ditebak dari NPM.
  if v_id is null
     or exists (select 1 from unnest(v_kata) k where k = '' or position(' ' || k || ' ' in v_nama) = 0)
     or not (exists (select 1 from unnest(v_kata) k where length(k) >= 3)
       or ' ' || array_to_string(v_kata, ' ') || ' ' = v_nama) then
    raise exception 'NPM dan nama tidak cocok dengan data mahasiswa aktif. Tulis nama sesuai E-Kuliah, atau hubungi petugas lab.';
  end if;
  insert into public.penilaian (mahasiswa_id, lab_id, ruang, peralatan, petugas, prosedur, saran, tanggal, semester)
  values (v_id, p_lab, p_ruang, p_peralatan, p_petugas, p_prosedur, trim(coalesce(p_saran, '')), v_hari, public.semester(v_hari));
exception when unique_violation then
  raise exception 'Anda sudah menilai lab ini pada semester ini. Penilaian berikutnya dibuka semester depan.';
end $$;

-- Rata-rata per semester dan lab untuk kepala lab dan petugas, tanpa identitas dan saran.
create function public.ringkasan_penilaian()
returns table (semester text, lab_id smallint, jumlah bigint, ruang numeric, peralatan numeric, petugas numeric, prosedur numeric)
language sql stable security definer set search_path = '' as $$
  select n.semester, n.lab_id, count(*), avg(n.ruang), avg(n.peralatan), avg(n.petugas), avg(n.prosedur)
  from public.penilaian n where public.peran() is not null
  group by n.semester, n.lab_id order by n.semester desc, n.lab_id
$$;

-- Jumlah mahasiswa yang sudah menilai per angkatan.
create function public.partisipasi_penilaian()
returns table (semester text, angkatan int, menilai bigint)
language sql stable security definer set search_path = '' as $$
  select n.semester, m.angkatan, count(distinct n.mahasiswa_id)
  from public.penilaian n join public.mahasiswa m on m.id = n.mahasiswa_id
  where public.peran() is not null and m.aktif
  group by n.semester, m.angkatan
$$;

revoke all on function public.semester(date), public.ringkasan_penilaian(), public.partisipasi_penilaian(),
  public.beri_penilaian(text, text, smallint, smallint, smallint, smallint, smallint, text) from public, anon, authenticated;
grant execute on function public.beri_penilaian(text, text, smallint, smallint, smallint, smallint, smallint, text) to anon, authenticated;
grant execute on function public.ringkasan_penilaian(), public.partisipasi_penilaian() to authenticated;
