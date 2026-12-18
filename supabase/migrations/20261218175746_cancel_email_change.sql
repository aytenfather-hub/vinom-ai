-- =====================================================================================
-- Step 2.3: cancel a pending email change.
-- Supabase Auth has no API to withdraw an email change the user asked for; this clears the
-- pending address and its confirmation links so the links in the emails stop working.
-- Service role only; the server passes the user id it validated.
-- =====================================================================================

create or replace function public.auth_cancel_email_change(p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_found boolean;
begin
  update auth.users
     set email_change = '', email_change_token_new = '', email_change_token_current = '',
         email_change_confirm_status = 0, email_change_sent_at = null
   where id = p_user and coalesce(email_change, '') <> '';
  v_found := found;
  delete from auth.one_time_tokens
   where user_id = p_user and token_type::text in ('email_change_token_new', 'email_change_token_current');
  return v_found;
end $$;

revoke all on function public.auth_cancel_email_change(uuid) from public, anon, authenticated;
grant execute on function public.auth_cancel_email_change(uuid) to service_role;
