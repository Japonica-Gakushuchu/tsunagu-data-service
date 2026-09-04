begin;

alter table public.family_care_settings
  drop constraint if exists family_care_settings_call_frequency_check,
  drop constraint if exists family_care_settings_call_time_window_check,
  drop constraint if exists family_care_settings_no_answer_action_check;

update public.family_care_settings set call_frequency = case call_frequency
  when '豈取律' then '毎日'
  when '騾ｱ5蝗・' then '週5回'
  when '騾ｱ3蝗・' then '週3回'
  when '騾ｱ1蝗・' then '週1回'
  else call_frequency end;
update public.family_care_settings set call_time_window = case call_time_window
  when '9:00縲・1:00' then '9:00〜11:00'
  when '13:00縲・5:00' then '13:00〜15:00'
  when '17:00縲・9:00' then '17:00〜19:00'
  else call_time_window end;
update public.family_care_settings set no_answer_action = case no_answer_action
  when '10蛻・ｾ後↓蜀咲匱菫｡' then '10分後に再発信'
  when '縺昴・譌･縺ｯ蜀咲匱菫｡縺励↑縺・' then 'その日は再発信しない'
  when '螳ｶ譌上∈霑第ｳ√→縺励※騾夂衍' then '家族へ近況として通知'
  else no_answer_action end;

alter table public.family_care_settings
  alter column call_frequency set default '週3回',
  alter column call_time_window set default '9:00〜11:00',
  alter column no_answer_action set default '10分後に再発信',
  add constraint family_care_settings_call_frequency_check check (call_frequency in ('毎日','週5回','週3回','週1回')),
  add constraint family_care_settings_call_time_window_check check (call_time_window in ('9:00〜11:00','13:00〜15:00','17:00〜19:00')),
  add constraint family_care_settings_no_answer_action_check check (no_answer_action in ('10分後に再発信','その日は再発信しない','家族へ近況として通知'));

do $$
declare function_definition text;
begin
  select pg_get_functiondef(p.oid) into function_definition
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'update_family_settings';
  if function_definition is null then raise exception 'update_family_settings is missing'; end if;
  function_definition := replace(function_definition, '豈取律', '毎日');
  function_definition := replace(function_definition, '騾ｱ5蝗・', '週5回');
  function_definition := replace(function_definition, '騾ｱ3蝗・', '週3回');
  function_definition := replace(function_definition, '騾ｱ1蝗・', '週1回');
  function_definition := replace(function_definition, '9:00縲・1:00', '9:00〜11:00');
  function_definition := replace(function_definition, '13:00縲・5:00', '13:00〜15:00');
  function_definition := replace(function_definition, '17:00縲・9:00', '17:00〜19:00');
  function_definition := replace(function_definition, '10蛻・ｾ後↓蜀咲匱菫｡', '10分後に再発信');
  function_definition := replace(function_definition, '縺昴・譌･縺ｯ蜀咲匱菫｡縺励↑縺・', 'その日は再発信しない');
  function_definition := replace(function_definition, '螳ｶ譌上∈霑第ｳ√→縺励※騾夂衍', '家族へ近況として通知');
  execute function_definition;
end $$;

commit;
