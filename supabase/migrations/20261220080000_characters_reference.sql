-- Characters (real): a character is a named set of the owner's own library photos, used as reference
-- images when the owner writes @handle in a prompt. No training job: saving is free, each use is priced
-- as the model it runs on (server price table). Rows stay owner-only (RLS from the base schema).
alter table public.character_images add column if not exists asset_id uuid references public.assets(id) on delete cascade;
create index if not exists character_images_char_idx on public.character_images(character_id);

-- a character photo must be the same owner's image
create or replace function private.character_image_owner() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.characters c where c.id = new.character_id and c.user_id = new.user_id) then
    raise exception 'character not owned';
  end if;
  if new.asset_id is not null and not exists (select 1 from public.assets a where a.id = new.asset_id and a.user_id = new.user_id and a.kind = 'image') then
    raise exception 'asset not owned';
  end if;
  return new;
end $$;
drop trigger if exists character_images_owner on public.character_images;
create trigger character_images_owner before insert or update on public.character_images for each row execute function private.character_image_owner();

insert into public.feature_flags(key, description, enabled, rollout_pct)
values ('characters.live', 'Characters: saved reference photos used with @handle (real mode)', false, 0)
on conflict (key) do nothing;
