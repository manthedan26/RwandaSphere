-- RwandaSphere Admin Dashboard: protected registered-user directory.
-- Run this in Supabase SQL Editor while logged in as the project owner.
-- The function itself only returns data to callers accepted by public.is_admin().

CREATE OR REPLACE FUNCTION public.admin_list_users()
RETURNS TABLE (
    user_id UUID,
    email TEXT,
    display_name TEXT,
    role TEXT,
    created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Only platform administrators can list registered users.';
    END IF;

    RETURN QUERY
    SELECT
        u.id,
        u.email::TEXT,
        p.display_name,
        p.role,
        u.created_at
    FROM auth.users AS u
    LEFT JOIN public.profiles AS p
        ON p.id = u.id
    ORDER BY u.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_users() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_list_users() TO authenticated;
