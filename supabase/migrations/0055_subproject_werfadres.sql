-- 0055 Werfadres per subproject (Tom 2026-11-28). Een project heeft al een
-- werfadres; een subproject kan optioneel een eigen werfadres hebben wanneer het
-- afwijkt van het project, bijvoorbeeld twee werven voor dezelfde klant. Leeg
-- betekent gelijk aan het werfadres van het project.
alter table subproject add column werfadres text;
comment on column subproject.werfadres is 'Eigen werfadres van het subproject; leeg betekent gelijk aan het project.';
