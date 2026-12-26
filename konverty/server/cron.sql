-- Запуск пошуку кожні 3 хвилини. Секрет лежить у Vault під назвою robota_cron.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('robota-scan', '*/3 * * * *', $$
  select net.http_post(
    url := 'https://xneazxzprqiovjhhdccf.supabase.co/functions/v1/robota',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'robota_cron')),
    body := '{"do":"scan"}'::jsonb,
    timeout_milliseconds := 120000)
$$);
