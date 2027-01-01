# Google Drive

How to connect the app to your Drive, and below that, notes for developers.

## Connecting your Drive

A one-time setup of a few minutes. The app's setup page shows the same steps.

> Checked on Google's live pages in December 2026. Google renames its pages now and
> then, so the words may differ a little.

### Why you make your own key

Google lets an app reach your Drive only through a key registered in a Google Cloud
project. If the app shipped with its author's key, everyone would share it and its limits,
and Google would ask for a review and very likely a paid security check every year. So each
user makes their own key. It's free and needs no billing account.

### Steps

1. On the app's setup page, click **Open Google's key page**. It opens
   <https://console.cloud.google.com/auth/overview/personal?clientType=desktop>. Sign
   in with the Google account whose Drive you want to manage.
2. Leave **Create a new project** selected, and **Desktop app** as the application
   type. Leave **Use this client for an AI-powered agent** unticked; this app isn't
   one.
3. Agree to the terms and click **Continue**. Creating the project can take up to a
   minute.
4. In the **OAuth client created** dialog, click **Download JSON**. Google shows the
   key's secret only this once, so keep the file until the app has it.
5. Turn on Drive for the project: click **turn on Google Drive for the key** on the
   setup page, or open
   <https://console.cloud.google.com/apis/library/drive.googleapis.com>. Check that the
   new project is selected at the top, and click **Enable**.
6. Drop the JSON file onto the app's setup page and click **Sign in with Google**. In
   the browser, Google asks whether you trust the app with your Drive; that's your own
   key, so allow it. Then close the browser tab.

This is Google's *Personal mode*: a key that works only for the account that made it.
There's no "unverified app" warning, no weekly sign-in and no review. For another
Google account, make another key while signed in to that account.

### Signing out

- Click **Sign out** in the app, or remove the app at
  <https://myaccount.google.com/connections>. Changing your Google password doesn't sign the
  app out.
- While you're signed in, the app's data folder holds a long-lived pass for your Drive, not
  your password. It's scrambled but not encrypted: someone who copies that file could use
  your Drive from another PC until you sign out. With **Stay signed in** off, it isn't saved.

### If you can't use Personal mode

Some work or school accounts aren't allowed to create projects; ask your admin. The
classic setup also works: create a project, enable the Drive API, set up Google Auth
Platform with the audience **External**, add the scope
`https://www.googleapis.com/auth/drive`, create a **Desktop app** client and download
its JSON. Then click **Publish app** on the **Audience** page, or the sign-in expires
every 7 days. At sign-in Google warns that the app isn't verified; click
**Advanced → Go to (app name)**.

---

The rest is for developers. It was collected in December 2026 from Google's docs, our own
tests and other developers' public posts. *Checked* and *not tested* say what we tried
ourselves.

## How sign-in works

- **Google's OAuth for desktop apps.** Go opens the default browser at Google's sign-in page
  and listens on a random `127.0.0.1` port until Google sends the answer back, then stops
  listening. PKCE (a one-time secret code) makes sure only this app can use that answer.
  Google doesn't allow sign-in inside an app's own web view.
- **Scope:** `https://www.googleapis.com/auth/drive`, full access to Drive.
- **Personal mode:** no "unverified app" warning, also with full Drive access (checked). One
  Google account per project, and a project can't be switched to or from it later.
- **The setup link** must not include `isAgent=true`, which marks the key as one for an AI
  agent. Google's own example link has it.

## Drive API notes

- **Move:** `files.update` with `addParents` / `removeParents`. The ID doesn't change.
  Both accept the alias `root` for My Drive (checked).
- **Rename:** `files.update` with `{name}`.
- **Copy:** `files.copy`, which runs on Google's servers and creates a new ID. The app
  passes the name, so the copy keeps it. Drive can't copy a folder in one call, so
  recreate the folder tree and copy each file. Copy a shortcut as a shortcut, never
  what it points to. A request that makes something is retried only after "too fast"
  errors, never after a server error, which might have made it already.
- **New folder:** `files.create` with `mimeType: application/vnd.google-apps.folder`.
- **Delete:** `files.update` with `{trashed: true}`.
- **Shortcuts:** `mimeType: application/vnd.google-apps.shortcut`; the target is in
  `shortcutDetails.targetId`. Move and rename them like any other file.
- **Listing:** `files.list` with `q="'<id>' in parents and trashed=false"`,
  `pageSize=1000`, following page tokens. Fields to request: `id, name, mimeType, size,
  modifiedTime, createdTime, owners, shared, thumbnailLink, iconLink, webViewLink,
  parents, capabilities, shortcutDetails`.
- **Changes:** `changes.getStartPageToken` once, then `changes.list` with the token
  from the last answer (100 units, about 0.3 s). A change arrives about 2 seconds after
  it's made (checked). Moved, renamed and trashed files come with their current
  `parents`, so not the folder they left; what's inside a trashed folder comes a few
  seconds later. My Drive appears under its real ID, not `root`. Not checked: whether
  shared drives' files appear in this list for all members.
- **Roots:** My Drive (`root`), Shared with me (`sharedWithMe=true`), Shared drives
  (`drives.list`; pass `supportsAllDrives=true` and `includeItemsFromAllDrives=true`).
- **Same names:** Drive allows several items with the same name in one folder, so a move
  or copy never overwrites anything; it leaves two items with the same name. Check the
  target folder first and let the user choose: skip or keep both.
- **Moves can change sharing:** an item gets its access from the folder it's in. Warn
  when the source or target folder is shared.
- **Shared drives:** the API can't move a folder from My Drive into a shared drive.
  Disable that and say why.
- **Missing sizes:** Google Docs, Sheets and other native files have no `size`.
- **Permissions:** use the `capabilities` field (canRename, canTrash,
  canMoveItemWithinDrive, …) to disable actions that aren't allowed.
- **Rate limits:** see [Limits and prices](#limits-and-prices). On a 403 rate limit error or
  429, retry with exponential backoff (wait longer after each failure).
- **Thumbnails:** `thumbnailLink` URLs last a few hours. Private files need a signed-in
  request (Google's docs; our own files worked without). The link ends in `=s220`,
  the longer side in pixels; another number gives another size (checked 64 to 800).
  The app asks only for 220, 400 or 800, so a small change of size needs no new ones.
  Every listing gives a new link for the same thumbnail (checked), so Go keeps
  thumbnails by file, modified time and size. Docs and Sheets get thumbnails only
  after Drive has made them, which can take a while. Pictures with a transparent
  background come on black (checked).
- **Icons:** `iconLink` looks like `…/16/type/<mime type>`; 16, 32, 64, 128 and 256
  work (checked). They're public, so Go fetches them without the sign-in.

## Limits and prices

- **Our users pay nothing.** A new key is on Google's *Standard Tier*: no bank card, and never
  a charge. Over the limit, Google only slows requests down.
- **Limits per minute:** 1,000,000 units per key and 325,000 per user. A folder listing or a
  "what changed" request costs 100, an edit 50, reading one item's details 5. So one user can
  make about 6,500 edits a minute.
- **From April 1, 2027** Google enforces these limits for every key. Higher ones need the paid
  *Scaled Tier*. A limit of 1 TB of downloads a day per key is planned.
- **Automatic refresh** uses 15 requests a minute, 1,500 units: under 0.5% of a user's limit.

## Other ways to get access

We looked for a plain "Sign in with Google" with nothing to set up. It needs one key shared by
all our users, which isn't realistic for a free app now. Personal mode is the best way
available, and Google's own command-line tool for Workspace uses the same setup.

| Way | What the user does | Catch |
|---|---|---|
| Own key, Personal mode (ours) | Creates a key on one Google page | A few steps. One Google account per key |
| Own key, the classic way | Creates a project, turns on Drive, fills in a consent screen, creates a key | Long. Sign-in expires every 7 days until the project is published |
| Shared key, reviewed by Google | Just signs in | Review, yearly cost, shared limits |
| Shared key, not reviewed | Signs in and clicks through a warning | 100 users in total, ever |
| Limited permission (`drive.file`) with Google's file picker | Signs in, then picks files | The app sees only what the user picked or the app created. Picking a folder reportedly doesn't include the files in it (not tested) |
| Google Drive for desktop | Installs Google's app, which shows Drive as a disk | Works once the app supports the PC's files. No owner or sharing columns, Google Docs are small stub files, and thumbnails and copies go through the PC. Whether moved files keep their links: not tested |

**What a shared key would take:**
- Full Drive access is a "restricted" permission, so Google must review the app. It needs a
  home page and a privacy policy on our own domain, and a demo video. A file manager isn't on
  the list of allowed kinds of apps by name; "productivity" is the closest.
- A security check every year by a paid lab (called CASA). Google's docs ask for it when an
  app handles the data on or through a server. We have none, but two desktop apps without a
  server had to do it anyway in 2024.
- Its price in recent reports is $540–720 a year. Some developers were quoted $15,000–75,000,
  which looks outdated. One waited three months for it.
- Approval isn't guaranteed, and Google can block the app for all users at once.
- All users share the key's limits. With today's automatic refresh, about 660 open windows
  would use them up while doing nothing. On the paid tier, 4,000,000 "list" and "what changed"
  requests a day are free for all users together, then it's $0.25 per 1,000. One window open
  for 8 hours makes 7,200. A popular sync tool is retiring its shared key in 2026 because of
  these charges.

## A shorter setup (ideas)

**Drop the "turn on Google Drive" step** (task 50). Google's guide says its Personal mode link
turns on the needed services by itself. It has an `apis` part that ours lacks:
- Google's: `https://console.cloud.google.com/auth/overview/personal?apis=ws,wsmcp,tasksmcp&clientType=desktop&isAgent=true`
- Ours: `https://console.cloud.google.com/auth/overview/personal?clientType=desktop`
- To try: `https://console.cloud.google.com/auth/overview/personal?apis=ws&clientType=desktop`

Not tested. `ws` seems to mean all Workspace services, so Gmail, Calendar and others would be
turned on in the user's own project too, though the app would still ask only for Drive. A
value for Drive alone would be better, if there is one. To test, make a new key through the
new link, skip the step, sign in and see whether My Drive opens. It must be a new project,
because an existing one may have Drive turned on already.

If it doesn't work, show the step only when it's needed: after sign-in the app tries Drive,
and only if Google answers that it's turned off, shows the link and a **Try again** button.

**Find the downloaded key by itself** (task 51, not built). While the setup page is open, the app
would look in the Downloads folder for a new `client_secret*.json` and ask: "Found the key you
just downloaded. Use it?" After "yes" it would go straight to Google's sign-in. The page would
say openly that the app does this. The app would look only at files with that name, only while
the page is open, and always ask first. Dropping the file stays, for browsers that save
elsewhere.

With both, the setup is: open the key page and accept the terms, download the file, confirm it
in the app, allow access.

## Encrypting the saved sign-in (idea)

Windows can encrypt it for us (DPAPI, `CryptProtectData`), with no password to type (task 49).
Only the same Windows user on the same PC can then read the file. That helps when someone gets
a copy of the file, but not against a program already running as the same user. It doesn't
suit portable mode: on another PC the user would have to sign in again. So portable mode keeps
the scrambling, or it becomes a setting.

## Google's pages

- Personal mode and publishing: <https://support.google.com/cloud/answer/15549945>
- Personal mode link and setup: <https://developers.google.com/workspace/guides/workspace-cli>
- Review of restricted permissions: <https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification>
- Drive permissions, and which apps qualify: <https://developers.google.com/workspace/drive/api/guides/api-specific-auth>
- The warning and the 100-user limit: <https://support.google.com/cloud/answer/7454865>
- Drive limits: <https://developers.google.com/workspace/drive/api/guides/limits>
- Tiers and dates: <https://developers.google.com/workspace/guides/quota-usage-tiers>
- Prices: <https://developers.google.com/workspace/guides/quota-pricing>
