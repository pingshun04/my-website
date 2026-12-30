# Production deployment

The site uses a Cloudflare Worker for its API, D1 for vehicle and admin records, and Cloudinary for uploaded photos. Initially seeded photos can be moved from static assets to Cloudinary by the superadmin. Admin passwords are stored as PBKDF2-SHA-256 hashes; public registration is disabled. Wrangler 4.177.0 requires Node.js 22.19 or newer.

Run commands from this project directory in a new VS Code PowerShell terminal. Never send passwords, Cloudinary API secrets, bootstrap tokens, or Cloudflare credentials in chat.

## 1. Upgrade Node.js

This Windows machine uses NVM for Windows:

```powershell
nvm install 22.19.0
nvm use 22.19.0
node --version
```

Confirm the output is `v22.19.0` or newer. Reopen the VS Code terminal if it still reports an older version.

## 2. Install dependencies and verify Wrangler account

```powershell
npm install
npx wrangler whoami
```

If Wrangler is not logged in, run `npx wrangler login`, sign in to the Cloudflare account that owns `my-website`, and approve Wrangler. Check `npx wrangler whoami` again before continuing.

## 3. Create a Cloudinary account and add Worker secrets

Create a Cloudinary Image and Video API account on the free plan. In the Cloudinary Console, find the product environment's **Cloud name**, **API Key**, and **API Secret**. Do not put these values in source files; in particular, never expose the API Secret to the browser.

From the project terminal, run each command. Wrangler prompts for the value; enter the matching Cloudinary value:

```powershell
npx wrangler secret put CLOUDINARY_CLOUD_NAME
npx wrangler secret put CLOUDINARY_API_KEY
npx wrangler secret put CLOUDINARY_API_SECRET
```

The Worker signs upload/delete requests server-side. The API Secret is never returned to the admin page. The Worker accepts JPEG, PNG, and WebP files up to 8 MB each.

## 4. Apply the D1 migration

The D1 database `my-website` has already been created. Confirm its real UUID is present in `wrangler.toml` under the `DB` binding. Then run:

```powershell
npm run db:migrate:remote
```

Wrangler applies only migrations not already recorded. `0001_init.sql` creates and seeds the admin, vehicle, and legacy-photo tables when needed. `0002_cloudinary_photos.sql` adds the Cloudinary asset ID used for deletion; `0003_admin_roles.sql` adds account roles; `0004_remove_vehicle_prices.sql` removes vehicle price data; `0005_add_vehicle_details.sql` adds vehicle detail cards; `0006_add_history_items.sql` creates and seeds History milestones; `0007_add_history_photos.sql` adds their photo records and references the existing static milestone image; `0008_allow_cloudinary_history_photos.sql` stores each photo URL together with its Cloudinary ID. No R2 bucket is required.

## 5. Deploy the Worker and site

Check `npx wrangler whoami` and make sure `wrangler.toml` still names the intended Worker `my-website`. Then:

```powershell
npm run deploy
```

This updates the production Worker. Find its URL under **Workers & Pages → my-website → Visit**.

## 6. Create the first admin

There is no public registration page. From the project directory, run:

```powershell
.\scripts\create-admin.ps1
```

The script securely prompts for the username and password, hashes the password with PBKDF2-SHA-256 (100,000 iterations, the maximum supported by Cloudflare Workers' Web Crypto implementation), and inserts the account directly into the remote D1 database. Use `-GeneratePassword` to create a strong random password and put it on the local clipboard instead. The password is not sent to the Worker or stored as plain text. If an `ADMIN_BOOTSTRAP_TOKEN` secret was previously configured, remove it because this direct D1 setup does not need it:

```powershell
npx wrangler secret delete ADMIN_BOOTSTRAP_TOKEN
```

## 7. Admin account management

Only the `YLMOTOR` account receives the superadmin role. After applying migrations, create or promote it from PowerShell with a random password:

```powershell
.\scripts\create-admin.ps1 -Username YLMOTOR -Role superadmin -GeneratePassword
```

The generated password is placed on the local clipboard. Sign in at `/admin/login`, then open **Manage admins** or `/admin/accounts` to create ordinary admins, reset their passwords, and activate or deactivate them. Other accounts cannot access that page or its API. Admin passwords are never stored as plain text.

## 8. Verify

Open `https://<your-site-domain>/admin/login`, sign in, and verify that vehicle listings load, a new vehicle can be saved, and JPEG/PNG/WebP photos can be uploaded, reordered, and removed. In the History section, verify that an item can be added, edited, and deleted, and that its photos can be uploaded to Cloudinary, reordered, and removed. The existing milestone image is retained as a static photo entry and can be removed or reordered from its History editor. The initially seeded vehicle photos have been migrated to Cloudinary. Draft and archived vehicles must remain hidden from the public site.

Check the Cloudinary dashboard for credit usage. The free plan's storage, delivered bandwidth, and transformations share its credit allowance. Review Cloudinary and Cloudflare plan limits before enabling paid overages.
