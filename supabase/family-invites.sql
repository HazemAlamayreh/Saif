begin;
create schema if not exists family_private;
revoke all on schema family_private from public, anon, authenticated;

create table family_private.invites (
  token_hash text primary key check (token_hash ~ '^[a-f0-9]{64}$'),
  profile text not null unique check (profile in ('saif', 'sanad', 'parent')),
  email text,
  expires_at timestamptz not null,
  used_at timestamptz
);
alter table family_private.invites enable row level security;

create function public.family_invite_available(hash_value text, email_value text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from family_private.invites
    where token_hash = hash_value and expires_at > now() and used_at is null
      and (email is null or email = lower(email_value))
  );
$$;
revoke all on function public.family_invite_available(text, text) from public, anon, authenticated;
grant execute on function public.family_invite_available(text, text) to service_role;

create function family_private.bind_invited_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare selected_profile text;
begin
  if new.raw_app_meta_data ->> 'family_invite_hash' is null then
    return new;
  end if;

  update family_private.invites
    set used_at = now()
    where token_hash = new.raw_app_meta_data ->> 'family_invite_hash'
      and expires_at > now() and used_at is null
      and (email is null or lower(new.email) = email)
    returning profile into selected_profile;

  if selected_profile is null then
    raise exception 'Family invitation is invalid or expired';
  end if;

  insert into public.family_lms_access (user_id, profile)
    values (new.id, selected_profile);
  return new;
end;
$$;

revoke all on function family_private.bind_invited_user() from public, anon, authenticated;
create trigger family_invite_after_user_insert
after insert on auth.users
for each row execute function family_private.bind_invited_user();
commit;
