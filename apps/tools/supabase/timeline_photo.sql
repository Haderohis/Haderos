-- Timeline : photo d'une activité (image JPEG réduite, en base64)
alter table public.timeline_moments add column if not exists photo text;
