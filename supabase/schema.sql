-- 졸업가운 사이즈 조사 — Supabase 스키마
-- 테이블은 모두 RLS로 잠그고, 아래 함수(RPC)로만 접근합니다.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.roster (
  cls  int  not null,
  num  int  not null,
  name text not null,
  primary key (cls, num)
);

create table if not exists public.responses (
  cls        int  not null,
  num        int  not null,
  size       text not null check (size in ('XXS','XS','S','M','L','XL','2XL','3XL','4XL')),
  updated_at timestamptz not null default now(),
  primary key (cls, num),
  foreign key (cls, num) references public.roster (cls, num) on delete cascade
);

create table if not exists public.admin_config (
  id      int  primary key default 1 check (id = 1),
  pw_hash text not null
);

create table if not exists public.admin_attempts (
  at timestamptz not null default now()
);

alter table public.roster         enable row level security;
alter table public.responses      enable row level security;
alter table public.admin_config   enable row level security;
alter table public.admin_attempts enable row level security;
revoke all on public.roster, public.responses, public.admin_config, public.admin_attempts from anon, authenticated;

-- 학생: 반·번호 → 이름 (한 명만)
create or replace function public.lookup_student(p_cls int, p_num int)
returns json language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  select name into v_name from roster where cls = p_cls and num = p_num;
  if v_name is null then return json_build_object('ok', false); end if;
  return json_build_object('ok', true, 'name', v_name,
    'answered', exists (select 1 from responses where cls = p_cls and num = p_num));
end $$;

-- 학생: 사이즈 제출 (같은 반·번호는 덮어씀)
create or replace function public.submit_size(p_cls int, p_num int, p_size text)
returns json language plpgsql security definer set search_path = public as $$
declare v_name text; v_updated boolean;
begin
  select name into v_name from roster where cls = p_cls and num = p_num;
  if v_name is null then return json_build_object('ok', false, 'error', '명렬표에 없는 반·번호입니다.'); end if;
  if p_size not in ('XXS','XS','S','M','L','XL','2XL','3XL','4XL') then
    return json_build_object('ok', false, 'error', '사이즈를 선택해 주세요.');
  end if;
  v_updated := exists (select 1 from responses where cls = p_cls and num = p_num);
  insert into responses (cls, num, size, updated_at) values (p_cls, p_num, p_size, now())
  on conflict (cls, num) do update set size = excluded.size, updated_at = now();
  return json_build_object('ok', true, 'name', v_name, 'size', p_size, 'updated', v_updated);
end $$;

-- 관리자: 비밀번호 확인 후 명렬표 전체 + 응답 (반·번호 순)
-- 10분 안에 10번 틀리면 잠시 잠김
create or replace function public.admin_results(p_password text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_hash text;
begin
  if (select count(*) from admin_attempts where at > now() - interval '10 minutes') >= 10 then
    return json_build_object('ok', false, 'error', '비밀번호를 여러 번 틀렸습니다. 10분 뒤 다시 시도하세요.');
  end if;
  select pw_hash into v_hash from admin_config where id = 1;
  if v_hash is null then return json_build_object('ok', false, 'error', '관리자 비밀번호가 설정되지 않았습니다.'); end if;
  if crypt(coalesce(p_password, ''), v_hash) <> v_hash then
    insert into admin_attempts default values;
    return json_build_object('ok', false, 'error', '비밀번호가 올바르지 않습니다.');
  end if;
  delete from admin_attempts where true;
  return json_build_object('ok', true,
    'sizes', json_build_array('XXS','XS','S','M','L','XL','2XL','3XL','4XL'),
    'rows', coalesce((
      select json_agg(json_build_object(
               'cls', r.cls, 'num', r.num, 'name', r.name, 'size', coalesce(a.size, ''),
               'time', coalesce(to_char(a.updated_at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI:SS'), ''))
             order by r.cls, r.num)
      from roster r left join responses a on a.cls = r.cls and a.num = r.num), '[]'::json));
end $$;

revoke all on function public.lookup_student(int, int), public.submit_size(int, int, text), public.admin_results(text) from public;
grant execute on function public.lookup_student(int, int), public.submit_size(int, int, text), public.admin_results(text) to anon, authenticated;
