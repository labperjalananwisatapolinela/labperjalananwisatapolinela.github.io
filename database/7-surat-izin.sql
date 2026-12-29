-- Surat izin peminjaman barang. Jalankan setelah 6-reservasi-ruang.sql, satu kali saja.

-- Tempat penyimpanan tertutup: maksimal 3 MB, hanya PDF, JPG, atau PNG.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('surat-izin', 'surat-izin', false, 3145728, array['application/pdf','image/jpeg','image/png']);

-- Nama file adalah kode pengajuan. Jadi tiap pengajuan hanya bisa punya satu surat,
-- dan orang luar tidak bisa mengunggah tanpa kode yang masih menunggu.
create function public.boleh_unggah_surat(p_kode text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pinjam where kode = p_kode and status = 'diajukan')
$$;
revoke all on function public.boleh_unggah_surat(text) from public, anon, authenticated;
grant execute on function public.boleh_unggah_surat(text) to anon, authenticated;

create policy surat_izin_unggah on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'surat-izin' and public.boleh_unggah_surat(name));
create policy surat_izin_baca on storage.objects for select to authenticated
  using (bucket_id = 'surat-izin' and public.peran() is not null);

-- Daftar surat yang sudah ada, khusus staf.
create function public.daftar_surat(p_kode text[]) returns table (kode text, jenis text)
language sql stable security definer set search_path = '' as $$
  select o.name, o.metadata->>'mimetype' from storage.objects o
  where public.peran() is not null and o.bucket_id = 'surat-izin' and o.name = any(p_kode)
$$;
revoke all on function public.daftar_surat(text[]) from public, anon, authenticated;
grant execute on function public.daftar_surat(text[]) to authenticated;

-- Cek status sekarang juga memberi tahu apakah suratnya sudah diterima.
drop function public.cek_pinjam(text);
create function public.cek_pinjam(p_kode text)
returns table (barang text, jumlah int, tgl_pinjam date, batas date, status text, alasan_tolak text, surat boolean)
language sql stable security definer set search_path = '' as $$
  select b.nama, p.jumlah, p.tgl_pinjam, p.batas, p.status, p.alasan_tolak,
    exists (select 1 from storage.objects o where o.bucket_id = 'surat-izin' and o.name = p.kode)
  from public.pinjam p join public.inventaris b on b.id = p.inventaris_id
  where p.kode = upper(trim(p_kode)) order by p.id
$$;
revoke all on function public.cek_pinjam(text) from public, anon, authenticated;
grant execute on function public.cek_pinjam(text) to anon, authenticated;
