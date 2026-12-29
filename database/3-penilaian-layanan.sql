-- Penilaian layanan laboratorium. Jalankan setelah 1-buat-tabel.sql, satu kali saja.

create table public.penilaian (
  id bigint generated always as identity primary key,
  lab_id smallint not null references public.lab(id),
  ruang smallint not null check (ruang between 1 and 5),
  peralatan smallint not null check (peralatan between 1 and 5),
  petugas smallint not null check (petugas between 1 and 5),
  prosedur smallint not null check (prosedur between 1 and 5),
  saran text not null default '' check (length(saran) <= 500),
  tanggal date not null default (now() at time zone 'Asia/Jakarta')::date
);
create index on public.penilaian (tanggal);
create index on public.penilaian (lab_id);

alter table public.penilaian enable row level security;
revoke all on public.penilaian from anon, authenticated;
-- Hanya kepala lab yang bisa membaca isi tiap penilaian, dan tidak ada yang bisa mengubahnya lewat website.
grant select on public.penilaian to authenticated;
create policy lihat on public.penilaian for select to authenticated using (public.peran() = 'kepala');

-- Siapa pun dapat menilai tanpa akun dan tanpa identitas.
create function public.beri_penilaian(p_lab smallint, p_ruang smallint, p_peralatan smallint,
  p_petugas smallint, p_prosedur smallint, p_saran text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(7412);
  if (select count(*) from public.penilaian where tanggal = (now() at time zone 'Asia/Jakarta')::date) >= 300 then
    raise exception 'Penilaian hari ini sudah penuh. Silakan coba lagi besok.';
  end if;
  insert into public.penilaian (lab_id, ruang, peralatan, petugas, prosedur, saran)
  values (p_lab, p_ruang, p_peralatan, p_petugas, p_prosedur, trim(coalesce(p_saran, '')));
end $$;

-- Rata-rata per lab untuk kepala lab dan petugas, tanpa saran tertulis.
create function public.ringkasan_penilaian(p_dari date)
returns table (lab_id smallint, jumlah bigint, ruang numeric, peralatan numeric, petugas numeric, prosedur numeric)
language sql stable security definer set search_path = '' as $$
  select n.lab_id, count(*), avg(n.ruang), avg(n.peralatan), avg(n.petugas), avg(n.prosedur)
  from public.penilaian n
  where public.peran() is not null and n.tanggal >= p_dari
  group by n.lab_id order by n.lab_id
$$;

revoke all on function public.beri_penilaian(smallint, smallint, smallint, smallint, smallint, text),
  public.ringkasan_penilaian(date) from public, anon, authenticated;
grant execute on function public.beri_penilaian(smallint, smallint, smallint, smallint, smallint, text) to anon, authenticated;
grant execute on function public.ringkasan_penilaian(date) to authenticated;
