# PADERU LIVE

**Know Before You Go.**

PADERU LIVE is an English and Telugu business directory for Alluri Sitharama Raju District, Andhra Pradesh. Search by shop, category, mandal or village, check scheduled hours and owner-reported availability, and find listings on an interactive map.

## Run the demo

Use Node.js 22.12 or newer in the versions supported by this project.

    npm ci
    npm run dev

Open the URL printed by Vite. On Windows PowerShell, use `npm.cmd` if script execution is disabled. `npm run build` produces the deployable app, `npm run preview` serves that build, and `npm test` runs the availability, search and sorting tests.

To preview with VS Code Live Server, open this project folder in VS Code and run `npm.cmd run build` in PowerShell or `npm run build` in another terminal. Start Live Server after the build, or restart it if it is already running. The workspace settings serve the compiled app from `dist` and support direct links to business pages and dashboards. Run the build again after editing the source, or use `npm run dev` for automatic updates while editing.

With both Supabase settings empty, the app opens a visibly labelled demo. The six businesses, phone placeholders, example updates and map markers are fictional. The owner and admin demo buttons let you add a listing, edit hours, upload a sample photo, report a status and try moderation on the same device. Use the sample listing detail pages to send an enquiry or report and see those entries appear in the dashboards.

## Connect Supabase

1. Apply the [directory migration](supabase/migrations/20261201000000_directory.sql) and then the [shop-status feedback migration](supabase/migrations/20261201000100_shop_status_feedback.sql) to a Supabase project. Use the SQL Editor or deploy the migrations with the Supabase CLI. The first migration creates the RLS policies, the private `directory-media` bucket, the Realtime publication entry and 17 categories. Apply the feedback migration to existing projects to enable the new report options. [Supabase database migrations](https://supabase.com/docs/guides/deployment/database-migrations)
2. Copy [.env.example](.env.example) to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Use the project's `sb_publishable_…` key. The build checks the key type. [Supabase API keys](https://supabase.com/docs/guides/api/api-keys)
3. Enable email/password authentication and email confirmation. Set your application URL and allow redirects to `/owner`, `/admin` and `/account`, plus the equivalent local routes for development. Production confirmation and password reset emails can use the project's custom SMTP configuration. [Supabase Auth redirects](https://supabase.com/docs/guides/auth/redirect-urls)
4. Register the first administrator through `/account` and confirm the account. From the Supabase SQL Editor, grant that specific account administrator access. Replace the example address with the confirmed administrator's email.

   ```sql
   insert into public.admin_users (user_id)
   select id from auth.users where email = 'admin@example.invalid'
   on conflict do nothing;
   ```

5. Submit a real business you are authorized to list through `/owner`. In `/admin`, approve the submission and verify its identity. The owner can then report availability from their dashboard. The connected public directory starts empty and grows as businesses are approved.

## Deploy to Vercel

Import this project into Vercel using the Vite preset. Use `npm run build` and `dist` for the build and output. Add the two publishable Supabase settings to your Vercel project and redeploy after changes to either setting. The included [Vercel configuration](vercel.json) supports direct links to business pages and dashboards. After the first deploy, use the resulting HTTPS origin in the Supabase Auth settings. [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite)

## Availability and privacy

- A public status comes from the owner of an approved, verified listing. The report expires four hours after the owner updates it. The last owner update stays visible alongside “Status not verified” after expiry or when the directory can't verify a live status.
- Choose a village or area to narrow the directory. Medical Shop Finder shows medical shops with a recent open report in the selected area. The listing detail page accepts customer observations about whether a shop is open or closed and sends them to moderators.
- Data saver loads text and contact details with fewer media requests. The browser saves the public catalog for browsing if the connection to the directory drops. Live status comes back after a successful refresh.
- Weekly hours are displayed in India Standard Time. The 24/7 filter identifies businesses scheduled for all-day service every day. The Open Now filter requires a current owner report.
- Changes to a listing's public identity, contact or location details clear its verification. Owner changes to those details send the listing back for review.
- Row-level policies scope private data to the account or business that owns it. Reports are visible to the reporter and administrators. Enquiries and their reply addresses are visible to the sender and the owning business. The public catalog exposes business contact details intended for customers.
- The media bucket is private and uses short-lived browser URLs. Photos are resized and re-encoded before upload. OpenStreetMap directions use the listing's pin or public address. After you grant location permission, the app uses browser coordinates for nearby sorting and can include them as the starting point in an OpenStreetMap directions link.

## Demo image credits

The built-in image generation tool made the illustrative landscape and business photographs. The optimized files are in [public/images](public/images). The hero is `eastern-ghats.jpg`. Listing and menu photos use `pharmacy.jpg`, `restaurant.jpg`, `grocery.jpg`, `coffee.jpg`, `bakery.jpg` and `guesthouse.jpg`.

<details>
<summary>Image prompts</summary>

**Landscape**

> Use case: photorealistic-natural. Premium travel editorial photograph for a very wide landscape hero. The Eastern Ghats near Paderu in Andhra Pradesh, seen from a high hillside just after sunrise: overlapping deep green rounded mountain ridges, morning mist pooling in the valley, small patchwork rice fields and a handful of tiny village houses below on the right. Right half holds the richest detail, a soft warm patch of clear sky at upper right and a gently winding road near the bottom right. Left half has darker shaded forested slopes and atmospheric low contrast for white headlines. Earthy forest and jade greens with natural golden daylight. Wide horizontal photo, camera pointed across the valley at slightly downward angle, real texture, composed, crisp foreground, distant hills recede softly. Focus important features in the central 50 percent of height for a panoramic crop. No text, letters, logos, frames, people, signs, or watermarks.

**Listing photographs**

> Use case: photorealistic-natural. Produce ONE landscape image as six completely independent realistic stock photographs in a strict edge-to-edge 2 columns by 3 rows contact sheet, exactly equal rectangular cells, absolutely no gaps, borders, overlays, captions, text or lettering. These six distinct photos will be cropped individually for clearly marked fictional demo listings of a small-town South Indian business directory. Row 1 left: welcoming modern neighborhood pharmacy interior with neat shelving of small medicine boxes and clean white checkout counter, white and sage natural light. Row 1 right: top-down close-up of an Andhra vegetable meals thali on a polished steel platter, golden curry, small bowls, banana leaf, on a dark rustic table. Row 2 left: colorful Indian town grocery stall full of neatly arranged stacks of tomatoes, citrus, gourds, bananas, wooden and woven produce baskets in late afternoon. Row 2 right: atmospheric Indian coffee shop with a ceramic cup of filter coffee on a walnut table in foreground and softly blurred plants and windows, warm afternoon light. Row 3 left: small independently owned bakery counter displaying fresh golden loaves and pastries, warm neutral tones. Row 3 right: simple guesthouse entrance in forested Andhra hills, brick and timber, with dark green foliage and facade arranged centrally. Natural photographic styling, objects composed inside the center of each tile, no people, readable packaging text, storefront signs or watermark. Make the tile edges meet exactly at the midpoints and the horizontal third positions. All six tiles equally important.

</details>
