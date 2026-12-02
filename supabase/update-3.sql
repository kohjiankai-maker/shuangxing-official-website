-- 第三次更新：LINE、系列、活動、彈窗、購物車詢問
-- 用法：Supabase → SQL Editor → New query → 整段貼上 → Run。只會新增，不會刪掉任何資料。

-- 1. LINE ID、QR Code，免運門檻，彈窗
alter table public.settings add column if not exists line_id text;
alter table public.settings add column if not exists line_qr_url text;
alter table public.settings add column if not exists free_ship_min integer;          -- 滿多少免運，空白＝不顯示
alter table public.settings add column if not exists popup_on boolean not null default false;
alter table public.settings add column if not exists popup_title text;
alter table public.settings add column if not exists popup_text text;
alter table public.settings add column if not exists popup_img_url text;
alter table public.settings add column if not exists popup_btn_text text;
alter table public.settings add column if not exists popup_btn_link text;
alter table public.settings add column if not exists popup_ver integer not null default 1; -- 每次儲存彈窗 +1，客人會再看到一次
alter table public.settings add column if not exists popup_every_min integer;            -- 客人關掉後隔幾分鐘再跳，空白＝只跳一次

-- 2. 系列（例：冬季外套、古著襯衫）。可以選要不要放在網站最上面的選單
create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 20),
  in_nav boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.collections enable row level security;
drop policy if exists "anyone reads collections" on public.collections;
create policy "anyone reads collections" on public.collections for select using (true);
drop policy if exists "admin writes collections" on public.collections;
create policy "admin writes collections" on public.collections
  for all using (public.is_admin()) with check (public.is_admin());
grant select on public.collections to anon, authenticated;
grant insert, update, delete on public.collections to authenticated;

-- 商品可以放進好幾個系列
alter table public.products add column if not exists series uuid[] not null default '{}';
grant select (series) on public.products to anon;

-- 3. 活動：A 系列 + B 系列各一件打折（A、B 選同一個＝這個系列任選兩件）
create table if not exists public.promos (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 30),  -- 例：外套＋褲子 88 折
  coll_a uuid references public.collections on delete cascade,      -- 空白＝全店
  coll_b uuid references public.collections on delete cascade,
  rate numeric(3,2) not null check (rate > 0 and rate < 1),         -- 0.88 ＝ 88 折
  active boolean not null default true,
  starts_on date,
  ends_on date,
  created_at timestamptz not null default now()
);
alter table public.promos enable row level security;
drop policy if exists "anyone reads promos" on public.promos;
create policy "anyone reads promos" on public.promos for select using (true);
drop policy if exists "admin writes promos" on public.promos;
create policy "admin writes promos" on public.promos
  for all using (public.is_admin()) with check (public.is_admin());
grant select on public.promos to anon, authenticated;
grant insert, update, delete on public.promos to authenticated;

-- 4. 購物車詢問：客人按「送出詢問」時存一份，你在後台看得到。
--    只存商品和金額，不存客人的任何個人資料。客人看不到別人的。
create table if not exists public.inquiries (
  id bigint generated always as identity primary key,
  code text not null unique check (code ~ '^[A-Z0-9]{4,6}$'),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 30),
  subtotal integer not null default 0,
  discount integer not null default 0,
  total integer not null default 0,
  done boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.inquiries enable row level security;
drop policy if exists "anyone sends inquiry" on public.inquiries;
create policy "anyone sends inquiry" on public.inquiries for insert with check (done = false);
drop policy if exists "admin reads inquiries" on public.inquiries;
create policy "admin reads inquiries" on public.inquiries for select using (public.is_admin());
drop policy if exists "admin updates inquiries" on public.inquiries;
create policy "admin updates inquiries" on public.inquiries for update using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin deletes inquiries" on public.inquiries;
create policy "admin deletes inquiries" on public.inquiries for delete using (public.is_admin());
grant insert on public.inquiries to anon, authenticated;
grant select, update, delete on public.inquiries to authenticated;

-- 5. 免運門檻先照原本的 NT$2,000（之後可以在後台「活動與彈窗」改）
update public.settings set free_ship_min = 2000 where id = 1 and free_ship_min is null;
