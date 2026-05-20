alter table public.profiles
  add column if not exists avatar_url text;

alter table public.vendor_listings
  add column if not exists vendor_avatar_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'vendor-profile-images',
  'vendor-profile-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists vendor_profile_images_public_read on storage.objects;
create policy vendor_profile_images_public_read on storage.objects
for select
using (bucket_id = 'vendor-profile-images');

drop policy if exists vendor_profile_images_insert_own on storage.objects;
create policy vendor_profile_images_insert_own on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'vendor-profile-images'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists vendor_profile_images_update_own on storage.objects;
create policy vendor_profile_images_update_own on storage.objects
for update
to authenticated
using (
  bucket_id = 'vendor-profile-images'
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'vendor-profile-images'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists vendor_profile_images_delete_own on storage.objects;
create policy vendor_profile_images_delete_own on storage.objects
for delete
to authenticated
using (
  bucket_id = 'vendor-profile-images'
  and (storage.foldername(name))[1] = auth.uid()::text
);
