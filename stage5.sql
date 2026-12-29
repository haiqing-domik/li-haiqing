-- Для базы с этапами 1–4. Выполнять в Supabase SQL Editor.
BEGIN;
SET LOCAL search_path = public, pg_catalog;
ALTER TABLE books ADD COLUMN IF NOT EXISTS covers jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS email text;
UPDATE profiles p SET email = au.email FROM auth.users au WHERE p.id = au.id AND p.email IS DISTINCT FROM au.email;
UPDATE public.books SET covers=jsonb_build_array(cover_url)
WHERE covers='[]'::jsonb AND nullif(cover_url,'') IS NOT NULL;
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('reader','beta','coauthor','author'));
CREATE INDEX IF NOT EXISTS profiles_email_lookup ON public.profiles(lower(email));
-- Существующие права чтения профиля ограничены id, username и avatar_url.
REVOKE SELECT(email), UPDATE(email,role) ON public.profiles FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION library_private.new_profile() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  INSERT INTO public.profiles(id,username,email)
  VALUES (new.id,coalesce(nullif(left(trim(new.raw_user_meta_data->>'username'),48),''),'Читатель'),new.email)
  ON CONFLICT(id) DO UPDATE SET email=excluded.email;
  RETURN new;
END;
$$;
REVOKE ALL ON FUNCTION library_private.new_profile() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS library_profile ON auth.users;
CREATE TRIGGER library_profile AFTER INSERT OR UPDATE OF email ON auth.users
FOR EACH ROW EXECUTE FUNCTION library_private.new_profile();

CREATE OR REPLACE FUNCTION library_private.writer_ok() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT EXISTS(SELECT FROM public.profiles WHERE id=auth.uid() AND NOT is_banned
    AND role IN ('author','coauthor') AND library_private.can_read())
$$;
CREATE OR REPLACE FUNCTION library_private.editor_ok() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT EXISTS(SELECT FROM public.profiles WHERE id=auth.uid() AND NOT is_banned
    AND role IN ('author','coauthor','beta') AND library_private.can_read())
$$;
REVOKE ALL ON FUNCTION library_private.writer_ok(),library_private.editor_ok() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION library_private.writer_ok(),library_private.editor_ok() TO anon,authenticated;

-- Снимаем только устаревшие политики проекта.
DROP POLICY IF EXISTS books_author ON public.books;
DROP POLICY IF EXISTS chapters_author ON public.chapters;
DROP POLICY IF EXISTS beta_books ON public.books;
DROP POLICY IF EXISTS beta_chapters ON public.chapters;
ALTER TABLE public.books ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chapters ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.books,public.chapters FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.books,public.chapters TO anon,authenticated;
GRANT INSERT,UPDATE,DELETE ON public.books,public.chapters TO authenticated;
DROP POLICY IF EXISTS books_read ON public.books;
CREATE POLICY books_read ON public.books FOR SELECT TO anon,authenticated
  USING ((SELECT library_private.can_read()));
DROP POLICY IF EXISTS chapters_read ON public.chapters;
CREATE POLICY chapters_read ON public.chapters FOR SELECT TO anon,authenticated
  USING (is_published AND (SELECT library_private.can_read()));
DROP POLICY IF EXISTS chapters_staff ON public.chapters;
CREATE POLICY chapters_staff ON public.chapters FOR SELECT TO authenticated
  USING ((SELECT library_private.writer_ok()) OR (book_id IS NOT NULL AND (SELECT library_private.editor_ok())));
DROP POLICY IF EXISTS book_create ON public.books;
CREATE POLICY book_create ON public.books FOR INSERT TO authenticated WITH CHECK ((SELECT library_private.writer_ok()));
DROP POLICY IF EXISTS book_edit ON public.books;
CREATE POLICY book_edit ON public.books FOR UPDATE TO authenticated
  USING ((SELECT library_private.writer_ok())) WITH CHECK ((SELECT library_private.writer_ok()));
DROP POLICY IF EXISTS book_remove ON public.books;
CREATE POLICY book_remove ON public.books FOR DELETE TO authenticated USING ((SELECT library_private.author_ok()));
DROP POLICY IF EXISTS chapter_create ON public.chapters;
CREATE POLICY chapter_create ON public.chapters FOR INSERT TO authenticated WITH CHECK ((SELECT library_private.writer_ok()));
DROP POLICY IF EXISTS chapter_edit ON public.chapters;
CREATE POLICY chapter_edit ON public.chapters FOR UPDATE TO authenticated
  USING ((SELECT library_private.writer_ok())) WITH CHECK ((SELECT library_private.writer_ok()));
DROP POLICY IF EXISTS chapter_remove ON public.chapters;
CREATE POLICY chapter_remove ON public.chapters FOR DELETE TO authenticated USING ((SELECT library_private.author_ok()));

INSERT INTO storage.buckets(id,name,public) VALUES ('covers','covers',true)
  ON CONFLICT(id) DO UPDATE SET public=true;
DROP POLICY IF EXISTS covers_writer_insert ON storage.objects;
CREATE POLICY covers_writer_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id='covers' AND (storage.foldername(name))[1]=auth.uid()::text
    AND (SELECT library_private.writer_ok()));
DROP POLICY IF EXISTS covers_writer_cleanup ON storage.objects;
CREATE POLICY covers_writer_cleanup ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id='covers' AND (storage.foldername(name))[1]=auth.uid()::text
    AND (SELECT library_private.writer_ok()));

CREATE OR REPLACE FUNCTION public.reader_state() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('id',auth.uid(),'allowed',library_private.can_read(),
   'author',library_private.author_ok(),'active',library_private.active_user(),
   'writer',library_private.writer_ok(),'editor',library_private.editor_ok(),
   'username',(SELECT username FROM public.profiles WHERE id=auth.uid()),
   'pending',EXISTS(SELECT FROM public.access_requests WHERE user_id=auth.uid()))
$$;
CREATE OR REPLACE FUNCTION public.set_library_role(reader_email text,new_role text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE target uuid; verified boolean;
BEGIN
  IF NOT library_private.author_ok() THEN RAISE insufficient_privilege; END IF;
  IF new_role IS NULL OR new_role NOT IN ('reader','beta','coauthor') THEN
    RAISE EXCEPTION 'Недопустимая роль';
  END IF;
  SELECT p.id,u.email_confirmed_at IS NOT NULL INTO STRICT target,verified
    FROM public.profiles p JOIN auth.users u ON u.id=p.id AND lower(u.email)=lower(p.email)
    WHERE lower(p.email)=lower(trim(reader_email)) FOR UPDATE OF p;
  IF NOT verified AND new_role<>'reader' THEN RAISE EXCEPTION 'Сначала подтвердите email'; END IF;
  UPDATE public.profiles SET role=new_role
    WHERE id=target AND role<>'author' AND (NOT is_banned OR new_role='reader');
  IF NOT FOUND THEN RAISE EXCEPTION 'Нельзя изменить роль владельца или назначить заблокированного пользователя'; END IF;
EXCEPTION
  WHEN no_data_found THEN RAISE EXCEPTION 'Пользователь с таким email не найден, сначала создайте его или попросите зарегистрироваться';
  WHEN too_many_rows THEN RAISE EXCEPTION 'Найдено несколько профилей с этим email';
END;
$$;
CREATE OR REPLACE FUNCTION public.assign_beta(reader_email text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 SELECT public.set_library_role(reader_email,'beta')
$$;
REVOKE ALL ON FUNCTION public.set_library_role(text,text),public.assign_beta(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.set_library_role(text,text),public.assign_beta(text) TO authenticated;
COMMIT;
