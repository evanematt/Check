-- Голосові. Запусти один раз: SQL Editor → New query → встав → Run.

alter table public.notes add column if not exists audio text;
alter table public.notes add column if not exists dur real;

-- Те саме приватне сховище, що й для фото, тепер приймає й аудіо (до 10 МБ).
update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'audio/wav'],
    file_size_limit = 10485760
where id = 'photos';
