-- LANGKAH 2. Jalankan SETELAH ketiga akun dibuat di Authentication > Users.
-- Ganti email dan nama di bawah ini, lalu klik Run.
-- Boleh dijalankan ulang kapan saja, misalnya saat petugas berganti.

do $$
declare
  r record;
  uid uuid;
begin
  for r in select * from (values
    ('kepala@contoh.ac.id',   'Nama Kepala Lab', 'kepala'),
    ('petugas1@contoh.ac.id', 'Nama Petugas 1',  'petugas'),
    ('petugas2@contoh.ac.id', 'Nama Petugas 2',  'petugas')
  ) as t(email, nama, peran)
  loop
    select id into uid from auth.users where lower(email) = lower(trim(r.email));
    if uid is null then
      raise exception 'Akun % belum ada. Buat dulu di Authentication > Users.', r.email;
    end if;
    insert into public.staf (id, nama, peran) values (uid, r.nama, r.peran)
      on conflict (id) do update set nama = excluded.nama, peran = excluded.peran;
  end loop;
end $$;

select nama, peran from public.staf order by peran;
