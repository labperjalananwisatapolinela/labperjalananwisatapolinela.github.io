-- Email wajib dan waktu pengisian pada penilaian. Jalankan setelah 4-mahasiswa.sql, satu kali saja.

alter table public.penilaian
  add column email text check (email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' and length(email) <= 150),
  add column diisi_pada timestamptz not null default now();
create index on public.penilaian (email);

create function public.beri_penilaian(p_npm text, p_nama text, p_email text, p_lab smallint, p_ruang smallint,
  p_peralatan smallint, p_petugas smallint, p_prosedur smallint, p_saran text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_id bigint;
  v_nama text;
  v_email text := lower(trim(coalesce(p_email, '')));
  v_hari date := (now() at time zone 'Asia/Jakarta')::date;
  v_kata text[] := regexp_split_to_array(trim(regexp_replace(lower(coalesce(p_nama, '')), '[^a-z]+', ' ', 'g')), ' ');
begin
  if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' or length(v_email) > 150 then
    raise exception 'Alamat email belum benar.';
  end if;
  select id, ' ' || trim(regexp_replace(lower(nama), '[^a-z]+', ' ', 'g')) || ' ' into v_id, v_nama
    from public.mahasiswa where upper(npm) = upper(trim(p_npm)) and aktif;
  -- Pesan dibuat sama supaya nama orang tidak bisa ditebak dari NPM.
  if v_id is null
     or exists (select 1 from unnest(v_kata) k where k = '' or position(' ' || k || ' ' in v_nama) = 0)
     or not (exists (select 1 from unnest(v_kata) k where length(k) >= 3)
       or ' ' || array_to_string(v_kata, ' ') || ' ' = v_nama) then
    raise exception 'NPM dan nama tidak cocok dengan data mahasiswa aktif. Tulis nama sesuai E-Kuliah, atau hubungi petugas lab.';
  end if;
  -- Satu email hanya untuk satu mahasiswa. Dikunci supaya dua kiriman bersamaan tidak lolos.
  perform pg_advisory_xact_lock(hashtext(v_email));
  if exists (select 1 from public.penilaian where email = v_email and mahasiswa_id is distinct from v_id) then
    raise exception 'Email ini sudah dipakai untuk penilaian dengan NPM lain. Gunakan email Anda sendiri.';
  end if;
  insert into public.penilaian (mahasiswa_id, email, lab_id, ruang, peralatan, petugas, prosedur, saran, tanggal, semester)
  values (v_id, v_email, p_lab, p_ruang, p_peralatan, p_petugas, p_prosedur, trim(coalesce(p_saran, '')), v_hari, public.semester(v_hari));
exception when unique_violation then
  raise exception 'Anda sudah menilai lab ini pada semester ini. Penilaian berikutnya dibuka semester depan.';
end $$;
revoke all on function public.beri_penilaian(text, text, text, smallint, smallint, smallint, smallint, smallint, text) from public, anon, authenticated;
grant execute on function public.beri_penilaian(text, text, text, smallint, smallint, smallint, smallint, smallint, text) to anon, authenticated;

-- Cara lama tanpa email ditutup.
drop function public.beri_penilaian(text, text, smallint, smallint, smallint, smallint, smallint, text);

-- Mahasiswa yang belum masuk kelas tidak dianggap aktif.
update public.mahasiswa set aktif = false where lower(kelas) = 'belum masuk';
