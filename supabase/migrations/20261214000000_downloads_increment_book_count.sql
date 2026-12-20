-- Auto-increment books.download_count whenever a row is inserted into downloads.
-- SECURITY DEFINER is needed because regular users cannot UPDATE books under RLS.
create or replace function public.increment_book_download_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.books
     set download_count = coalesce(download_count, 0) + 1
   where id = new.book_id;
  return new;
end;
$$;

revoke execute on function public.increment_book_download_count() from public, anon, authenticated;

drop trigger if exists trg_downloads_increment_count on public.downloads;
create trigger trg_downloads_increment_count
after insert on public.downloads
for each row execute function public.increment_book_download_count();

-- Backfill counts from existing download logs
update public.books b
   set download_count = s.c
  from (select book_id, count(*) as c from public.downloads group by book_id) s
 where s.book_id = b.id;
