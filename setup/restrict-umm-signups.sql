-- Use in a NEW Supabase project dedicated to this inventory application.
-- Then enable this function as the Before User Created Postgres auth hook.
create or replace function public.restrict_umm_signup(event jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(lower(trim(event->'user'->>'email')), '') !~ '^[^[:space:]@]+@umm[.]edu$' then
    return jsonb_build_object('error',jsonb_build_object('http_code',403,'message','An @umm.edu email is required.'));
  end if;
  return '{}'::jsonb;
end;
$$;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.restrict_umm_signup(jsonb) to supabase_auth_admin;
revoke execute on function public.restrict_umm_signup(jsonb) from public, anon, authenticated;
