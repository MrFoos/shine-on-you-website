-- Alle filer databasen viser til, som <bøtte>/<sti>. Brukes av importer-filer.sh
-- og av infra/backup/soy-backup-send.sh. Nye tabeller med filer må inn her.
select sti from (
  select 'gallery/'||storage_path as sti from gallery
  union select 'members/'||storage_path from members
  union select 'presskit/'||storage_path from presskit_files
  union select 'media/'||storage_path from media_items
  union select 'media/'||preview_path from media_items
  union select split_part(hero_background_image,'/object/public/',2) from settings
  union select split_part(reviews_background_image,'/object/public/',2) from settings
) f where sti <> '' order by sti;
