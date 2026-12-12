# RwandaSphere Admin Dashboard

A standalone admin area designed to be added to the existing RwandaSphere HTML/CSS/JavaScript project.

## Included files

- `admin.html` — dashboard page
- `admin.css` — responsive visual design
- `admin.js` — Supabase login, institutions, managers, photos and review moderation
- `supabase-config.js` — public Supabase URL and anon key placeholders
- `admin-dashboard-setup.sql` — adds a protected RPC to list registered users
- `README.md` — setup guide

## 1. Add the files to GitHub

Upload these files into a folder named `admin` in your existing repository.

Recommended structure:

```text
your-rwandasphere-repository/
  admin/
    admin.html
    admin.css
    admin.js
    supabase-config.js
    admin-dashboard-setup.sql
    README.md
```

If your repository uses a different folder structure, keep the four frontend files together in the same folder.

## 2. Configure Supabase

Open `supabase-config.js` and replace the two placeholders:

- `YOUR_SUPABASE_PROJECT_URL`
- `YOUR_SUPABASE_ANON_KEY`

Find these in Supabase → Project Settings → API.

Use the **publishable/anon public key only**. Never put a `service_role` or secret key in browser JavaScript.

## 3. Run the SQL setup

Open Supabase → SQL Editor, paste the contents of `admin-dashboard-setup.sql`, and run it.

This adds `admin_list_users()`. It only returns account details when `public.is_admin()` confirms that the caller is a platform administrator.

The dashboard also uses the existing `assign_place_manager(UUID, UUID, TEXT)` function and the existing RLS policies.

## 4. Confirm existing database requirements

The dashboard expects the schema previously audited:

- `categories(id, name, slug, ...)`
- `places(id, name, slug, category_id, description, city, district, address, phone, website, email, cover_photo_path, status, ...)`
- `profiles(id, display_name, role, ...)`
- `platform_admins(user_id, ...)`
- `place_managers(id, place_id, manager_id, assigned_by, permission, status, created_at)`
- `place_photos(id, place_id, storage_path, caption, is_cover, display_order, uploaded_by, created_at)`
- `reviews(id, place_id, reviewer_id, rating, title, comment, status, created_at, updated_at)`

Storage bucket: `place-photos` (public read, authenticated admin upload/update/delete).

Storage object paths must follow:

`places/<PLACE_UUID>/<filename>`

The dashboard stores relative paths in `places.cover_photo_path` and `place_photos.storage_path`, then creates public URLs using Supabase Storage.

## 5. Important checks before launch

1. Sign in with the administrator account.
2. Confirm the account is in `platform_admins`.
3. Confirm `public.is_admin()` checks `platform_admins`.
4. Confirm admin RLS policies use `public.is_admin()`.
5. Test with a second ordinary account. It must not open the admin dashboard.
6. Do not give managers platform administrator access.
7. The manager assignment selector lists registered users through the protected `admin_list_users()` function.

## 6. Open the dashboard

After deployment, visit:

`https://YOUR-DOMAIN/admin/admin.html`

If using Vercel, pushing the new files to the connected GitHub branch should trigger a deployment.

## Notes

- This is an add-on admin area; it does not replace your public RwandaSphere website.
- The code does not create or approve institutions without an administrator session.
- Review moderation changes review status to `approved` or `rejected`.
- A manager can only be assigned to an existing profile and institution.
- For production, test all flows on a preview deployment before making the admin page public.
