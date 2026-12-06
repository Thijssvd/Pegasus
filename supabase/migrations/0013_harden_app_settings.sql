-- Harden app_settings: the app never reads it directly. The push token is only
-- needed by the Edge Function (service role) and the nightly/one-minute jobs,
-- so remove client read access.
revoke select on public.app_settings from authenticated, anon;
