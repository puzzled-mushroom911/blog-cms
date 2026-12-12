-- Blog CMS — Complete Database Schema
-- Run this in your Supabase SQL Editor to set up everything the CMS needs.
-- Safe to run more than once. This is the only copy: the CMS setup page and `npm run init` both use it.
-- https://github.com/puzzled-mushroom911/blog-cms

-- ============================================================
-- Extensions
-- ============================================================

create extension if not exists vector with schema extensions;

-- ============================================================
-- Helper Functions
-- ============================================================

create or replace function public.update_updated_at()
returns trigger language plpgsql as $$
begin
  NEW.updated_at = now();
  return NEW;
end;
$$;

-- ============================================================
-- 1. Profiles (auto-created on signup)
-- ============================================================

create table if not exists public.profiles (
  id          uuid primary key references auth.users on delete cascade,
  display_name text,
  avatar_url  text,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Anyone can read profiles" on public.profiles;
create policy "Anyone can read profiles"    on public.profiles for select using (true);
drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile" on public.profiles for insert with check (auth.uid() = id);
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile" on public.profiles for update using (auth.uid() = id);

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles
  for each row execute function update_updated_at();

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (NEW.id, NEW.raw_user_meta_data->>'full_name')
  on conflict (id) do nothing;
  return NEW;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================
-- 2. Workspaces (multi-tenant)
-- ============================================================

create table if not exists public.workspaces (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  slug       text not null unique,
  owner_id   uuid not null references auth.users on delete cascade,
  settings   jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);

alter table public.workspaces enable row level security;

create table if not exists public.workspace_members (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  user_id      uuid not null references auth.users on delete cascade,
  role         text not null default 'editor',
  created_at   timestamptz default now(),
  unique (workspace_id, user_id)
);

alter table public.workspace_members enable row level security;

-- Helper: check if the current user is a member of a workspace
create or replace function public.is_workspace_member(ws_id uuid)
returns boolean language sql stable security definer as $$
  select exists (
    select 1 from workspace_members
    where workspace_id = ws_id and user_id = auth.uid()
  );
$$;

-- Workspace policies
drop policy if exists "Authenticated can create workspace" on public.workspaces;
create policy "Authenticated can create workspace" on public.workspaces
  for insert with check (auth.role() = 'authenticated');
drop policy if exists "Owner can view own workspace" on public.workspaces;
create policy "Owner can view own workspace" on public.workspaces
  for select using (owner_id = auth.uid());
drop policy if exists "Members can view workspace" on public.workspaces;
create policy "Members can view workspace" on public.workspaces
  for select using (is_workspace_member(id));
drop policy if exists "Owner can update workspace" on public.workspaces;
create policy "Owner can update workspace" on public.workspaces
  for update using (owner_id = auth.uid());

-- Workspace member policies
drop policy if exists "Members can view own memberships" on public.workspace_members;
create policy "Members can view own memberships" on public.workspace_members
  for select using (user_id = auth.uid());
drop policy if exists "Owner can manage members" on public.workspace_members;
create policy "Owner can manage members" on public.workspace_members
  for all using (workspace_id in (
    select id from workspaces where owner_id = auth.uid()
  ));

-- ============================================================
-- 3. Blog Posts
-- ============================================================

create table if not exists public.blog_posts (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique,
  title            text not null,
  excerpt          text not null,
  date             date not null,
  read_time        text not null,
  author           text not null default 'Author',
  category         text not null,
  tags             text[] not null default '{}',
  youtube_id       text,
  video_duration   text,
  image            text not null,
  meta_description text not null,
  keywords         text not null default '',
  content          jsonb not null default '[]',
  status           text not null default 'draft',
  editor_notes     jsonb default '[]',
  original_content jsonb,
  sources          jsonb default '[]',
  ai_reasoning     text default '',
  workspace_id     uuid references public.workspaces on delete set null,
  created_at       timestamptz default now(),
  updated_at       timestamptz default now()
);

alter table public.blog_posts enable row level security;

drop trigger if exists blog_posts_updated_at on public.blog_posts;
create trigger blog_posts_updated_at before update on public.blog_posts
  for each row execute function update_updated_at();

-- Public can read published posts (for your website's anon key)
drop policy if exists "Public read published posts" on public.blog_posts;
create policy "Public read published posts" on public.blog_posts
  for select using (status = 'published');
-- Workspace members get full access
drop policy if exists "Workspace members full access" on public.blog_posts;
create policy "Workspace members full access" on public.blog_posts
  for all using (is_workspace_member(workspace_id));
-- Workspace members can insert posts (for Claude Code / MCP writes)
drop policy if exists "Workspace members can insert posts" on public.blog_posts;
create policy "Workspace members can insert posts" on public.blog_posts
  for insert to authenticated with check (is_workspace_member(workspace_id));

-- ============================================================
-- 4. Blog Post Relations (internal linking)
-- ============================================================

create table if not exists public.blog_post_relations (
  id        serial primary key,
  from_slug text not null,
  to_slug   text not null,
  created_at timestamptz default now(),
  unique (from_slug, to_slug)
);

alter table public.blog_post_relations enable row level security;

drop policy if exists "Public can read relations" on public.blog_post_relations;
create policy "Public can read relations" on public.blog_post_relations
  for select to anon using (true);
drop policy if exists "Workspace members can manage relations" on public.blog_post_relations;
create policy "Workspace members can manage relations" on public.blog_post_relations
  for all to authenticated
  using (from_slug in (select slug from blog_posts where is_workspace_member(workspace_id)))
  with check (from_slug in (select slug from blog_posts where is_workspace_member(workspace_id)));

-- ============================================================
-- 5. Blog Topics (content pipeline)
-- ============================================================

create table if not exists public.blog_topics (
  id                  uuid primary key default gen_random_uuid(),
  title               text not null,
  primary_keyword     text not null,
  secondary_keywords  text[] default '{}',
  search_volume       integer default 0,
  keyword_difficulty  integer default 0,
  cpc                 numeric(10,2) default 0,
  competition_level   text default 'medium',
  status              text default 'researched',
  research_data       jsonb default '{}',
  blog_post_id        uuid references public.blog_posts on delete set null,
  seo_page_id         uuid,
  notes               text default '',
  workflow_type       text default 'editorial',
  workspace_id        uuid references public.workspaces on delete set null,
  created_at          timestamptz default now(),
  updated_at          timestamptz default now()
);

alter table public.blog_topics enable row level security;

drop trigger if exists blog_topics_updated_at on public.blog_topics;
create trigger blog_topics_updated_at before update on public.blog_topics
  for each row execute function update_updated_at();

drop policy if exists "Workspace members full access" on public.blog_topics;
create policy "Workspace members full access" on public.blog_topics
  for all using (is_workspace_member(workspace_id));
drop policy if exists "Workspace members can insert topics" on public.blog_topics;
create policy "Workspace members can insert topics" on public.blog_topics
  for insert to authenticated with check (is_workspace_member(workspace_id));

-- ============================================================
-- 6. SEO Pages (programmatic pages)
-- ============================================================

create table if not exists public.seo_pages (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique,
  page_type        text not null,
  title            text not null,
  h1               text not null default '',
  meta_description text not null default '',
  keywords         text default '',
  data             jsonb default '{}',
  content          jsonb default '[]',
  internal_links   jsonb default '[]',
  status           text default 'draft',
  scheduled_date   date,
  workspace_id     uuid references public.workspaces on delete set null,
  created_at       timestamptz default now(),
  updated_at       timestamptz default now()
);

alter table public.seo_pages enable row level security;

drop trigger if exists seo_pages_updated_at on public.seo_pages;
create trigger seo_pages_updated_at before update on public.seo_pages
  for each row execute function update_updated_at();

drop policy if exists "Public can read published seo_pages" on public.seo_pages;
create policy "Public can read published seo_pages" on public.seo_pages
  for select using (status = 'published');
drop policy if exists "Workspace members full access" on public.seo_pages;
create policy "Workspace members full access" on public.seo_pages
  for all using (is_workspace_member(workspace_id));
drop policy if exists "Workspace members can insert seo_pages" on public.seo_pages;
create policy "Workspace members can insert seo_pages" on public.seo_pages
  for insert to authenticated with check (is_workspace_member(workspace_id));

-- Add FK from blog_topics after seo_pages exists
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'blog_topics_seo_page_id_fkey') then
    alter table public.blog_topics
      add constraint blog_topics_seo_page_id_fkey
      foreign key (seo_page_id) references public.seo_pages on delete set null;
  end if;
end $$;

-- ============================================================
-- 7. Editorial Research
-- ============================================================

create table if not exists public.editorial_research (
  id              uuid primary key default gen_random_uuid(),
  source_type     text not null,
  source_name     text not null default '',
  source_url      text default '',
  title           text not null,
  summary         text not null,
  raw_content     text default '',
  tags            text[] default '{}',
  relevance_score integer default 50,
  used_in_post_id uuid references public.blog_posts on delete set null,
  workspace_id    uuid references public.workspaces on delete set null,
  created_at      timestamptz default now()
);

alter table public.editorial_research enable row level security;

drop policy if exists "Workspace members full access" on public.editorial_research;
create policy "Workspace members full access" on public.editorial_research
  for all using (is_workspace_member(workspace_id));
drop policy if exists "Workspace members can insert research" on public.editorial_research;
create policy "Workspace members can insert research" on public.editorial_research
  for insert to authenticated with check (is_workspace_member(workspace_id));

-- ============================================================
-- 8. CMS Block Comments (inline editorial comments)
-- ============================================================

create table if not exists public.cms_block_comments (
  id           uuid primary key default gen_random_uuid(),
  post_id      uuid references public.blog_posts on delete cascade,
  block_index  integer not null,
  comment_text text not null,
  status       text not null default 'open',
  created_by   uuid references auth.users on delete set null,
  created_at   timestamptz default now()
);

alter table public.cms_block_comments enable row level security;

drop policy if exists "Workspace members can manage comments" on public.cms_block_comments;
create policy "Workspace members can manage comments" on public.cms_block_comments
  for all to authenticated
  using (post_id in (select id from blog_posts where is_workspace_member(workspace_id)))
  with check (post_id in (select id from blog_posts where is_workspace_member(workspace_id)));

-- ============================================================
-- 9. Feedback (learning from your edits)
-- ============================================================

create table if not exists public.feedback (
  id            uuid primary key default gen_random_uuid(),
  post_id       uuid references public.blog_posts on delete set null,
  block_index   integer not null,
  block_type    text not null,
  original_text text not null,
  edited_text   text not null,
  context       text not null default '',
  workspace_id  uuid references public.workspaces on delete set null,
  created_at    timestamptz default now()
);

alter table public.feedback enable row level security;

drop policy if exists "Workspace members full access" on public.feedback;
create policy "Workspace members full access" on public.feedback
  for all using (is_workspace_member(workspace_id));
drop policy if exists "Workspace members can insert feedback" on public.feedback;
create policy "Workspace members can insert feedback" on public.feedback
  for insert to authenticated with check (is_workspace_member(workspace_id));

-- ============================================================
-- 10. Feedback Embeddings (vector search for style learning)
-- ============================================================

create table if not exists public.feedback_embeddings (
  id           bigint generated always as identity primary key,
  feedback_id  uuid references public.feedback on delete cascade,
  content      text not null,
  embedding    extensions.vector(384),
  workspace_id uuid references public.workspaces on delete set null
);

alter table public.feedback_embeddings enable row level security;

drop policy if exists "Workspace members full access" on public.feedback_embeddings;
create policy "Workspace members full access" on public.feedback_embeddings
  for all using (is_workspace_member(workspace_id));

-- Semantic search function for feedback
create or replace function public.query_feedback(
  query_embedding extensions.vector,
  match_threshold float default 0.7,
  match_count int default 10,
  ws_id uuid default null
)
returns table (content text, similarity float) language plpgsql as $$
begin
  return query
  select
    fe.content,
    (1 - (fe.embedding <=> query_embedding))::float as similarity
  from feedback_embeddings fe
  where 1 - (fe.embedding <=> query_embedding) > match_threshold
    and (ws_id is null or fe.workspace_id = ws_id)
  order by fe.embedding <=> query_embedding
  limit match_count;
end;
$$;

-- ============================================================
-- 11. Preferences (global style rules)
-- ============================================================

create table if not exists public.preferences (
  id           uuid primary key default gen_random_uuid(),
  rule         text not null,
  category     text not null default 'tone',
  active       boolean default true,
  workspace_id uuid references public.workspaces on delete set null,
  created_at   timestamptz default now()
);

alter table public.preferences enable row level security;

drop policy if exists "Workspace members full access" on public.preferences;
create policy "Workspace members full access" on public.preferences
  for all using (is_workspace_member(workspace_id));

-- ============================================================
-- 12. API Keys (for MCP server access)
-- ============================================================

create table if not exists public.api_keys (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  key_hash     text not null,
  key_prefix   text not null,
  name         text not null default 'Untitled key',
  last_used_at timestamptz,
  created_at   timestamptz default now()
);

alter table public.api_keys enable row level security;

drop policy if exists "Members can view keys" on public.api_keys;
create policy "Members can view keys" on public.api_keys
  for select using (workspace_id in (
    select workspace_id from workspace_members where user_id = auth.uid()
  ));
drop policy if exists "Members can manage keys" on public.api_keys;
create policy "Members can manage keys" on public.api_keys
  for all using (workspace_id in (
    select workspace_id from workspace_members where user_id = auth.uid()
  ));

-- ============================================================
-- 13. Helper: get editor comments with block context
-- ============================================================

-- Returns unresolved editor comments with block type, nearest heading,
-- and text preview so you don't have to count through content blocks.
-- Usage: SELECT * FROM get_comments_with_context('<post_id>');

create or replace function public.get_comments_with_context(target_post_id uuid)
returns table (
  block_index int,
  block_type text,
  nearest_heading text,
  text_preview text,
  comment_text text,
  author text,
  created_at text,
  resolved boolean
) language plpgsql stable as $$
declare
  post_content jsonb;
  notes jsonb;
  note jsonb;
  block jsonb;
  heading text := '';
  preview text;
begin
  select bp.content, bp.editor_notes into post_content, notes
  from blog_posts bp where bp.id = target_post_id;

  if notes is null or jsonb_array_length(notes) = 0 then
    return;
  end if;

  for note in select * from jsonb_array_elements(notes)
  loop
    block_index := (note->>'blockIndex')::int;

    if block_index < jsonb_array_length(post_content) then
      block := post_content->block_index;
      block_type := block->>'type';
      preview := left(coalesce(block->>'text', block->>'title', ''), 80);
    else
      block_type := 'unknown';
      preview := '';
    end if;

    heading := '';
    for i in reverse block_index..0 loop
      if post_content->i->>'type' in ('heading', 'subheading') then
        heading := post_content->i->>'text';
        exit;
      end if;
    end loop;

    nearest_heading := heading;
    text_preview := preview;
    comment_text := note->>'text';
    author := note->>'author';
    created_at := note->>'createdAt';
    resolved := coalesce((note->>'resolved')::boolean, false);

    return next;
  end loop;
end;
$$;

-- ============================================================
-- Done! Your CMS database is ready.
-- ============================================================
