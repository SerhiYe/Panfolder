# Architecture

```
Panfolder.exe
  window (web view)          <-- function calls -->  Go                  <-- internet -->  the services
  panels, dialogs, keyboard                          sign-in, file                         the user connects
                                                     operations, settings                  (today Google Drive)
```

**One Go program with its own windows.** The screen is HTML, CSS and plain JavaScript, shown
by the operating system's web view: WebView2 on Windows, the engine behind Edge. Go does
everything outside the screen. There's no browser tab, tray icon or background server, and
closing the main window quits the app.

## The parts

### The windows and their pages

- **A window** shows only the pages built into the exe, and never goes anywhere else. Links and
  cloud files open in the default browser. The web view's own shortcuts (F5 reload, Ctrl+F
  find, Ctrl+P print and so on) are off.
- **Two windows so far:** the main one, and the settings, which stay above it and close with
  it. Each has a web view and a page of its own.
- **Page and Go** talk only through `web/bridge.js` on one side and `api.go` on the other.
  `api.go` lists every function a page may call. Go also sends events to the pages by itself,
  such as "the settings changed".
- **JavaScript:** plain ES modules, no framework and no build step. JSDoc comments let
  editors check types.
- **WebView2** is built into Windows 11 and most Windows 10 PCs. On the few without it, the
  app shows a link to Microsoft's free download.
- **The web view stores little:** Edge would download about 24 MB of parts the app never
  uses (speech recognition, ad filters and so on). One browser switch in
  `window_windows.go` turns that off. Microsoft may change its switches at any time, so the
  app must never depend on one.

### The demo page

<https://serhiye.github.io/Panfolder/> is the app's own page in a plain browser. There's no Go
there, so it shows only the sample files. After each change to `src/web`, GitHub publishes it again
(`.github/workflows/demo.yml`), with the sample pictures from the branch `demo-pictures`. They're in
a branch of their own to stay out of the code and the exe; in the app, the sample files show icons.

### Files and folders

- **Providers** are the places files come from: today Google Drive and the sample files.
  Each offers what `web/providers/types.js` lists: list, open, createFolder, copy, rename,
  move, trash and, if it can, imageUrl and changes.
- **Folder contents** live in one store all panels share (`web/model/folders.js`). A panel
  asks it to list a folder and shows what it knows, so two panels never show the same
  folder differently.
- **Automatic refresh:** every 4 seconds the store asks the provider what changed, and lists
  anew the folders on screen that a change touched. New and changed items flash
  (`web/ui/flash.js`). A minimized window doesn't ask, and catches up afterwards. Nothing is
  written to disk.
- **Thumbnails and icons:** the page shows them at `https://app.invalid/image?link=…`. Go
  fetches them from the service, passes on only plain PNG, JPEG, GIF and WebP pictures with
  a header that forbids scripts, and keeps recent ones in memory. File-type icons are the
  service's own, so they follow its design; the sample files get simple built-in shapes.
- **Speed:** only the rows on screen are drawn. A folder's last known contents show at once
  and are refreshed in the background. Operations send several requests at a time.

### Data and settings

- **Data folder:** a `data` folder next to the exe if one exists (portable mode), otherwise
  `%AppData%\Panfolder`. It holds the settings, the saved sign-in and the web view's cache. The
  user can switch between the two in the settings, which restarts the app (`config/switch.go`).
- **Options:** `web/model/options.js` lists every option with its texts and default. The settings
  window builds itself from that list, so a new option is one entry there, and the code that
  uses it calls `settings.get()`. `settings.json` holds only what the user changed.
- **When settings are saved** is the user's choice. *Right away:* each change is saved at once,
  and all running copies of the app follow it. *On exit:* changes stay in the copy they were made
  in, and the last copy to close wins. Options about all copies, such as this one, are always
  saved right away.
- **Several copies of the app** can run on one data folder. Once a second each one looks at the
  time stamps of the settings and the saved sign-in, and takes over what another copy changed.
  The copies don't talk to each other in any other way.
- **Safe saving:** a file is written beside the old one, flushed to the disk, and then the two are
  swapped, so a crash or a power cut can't leave half a file. Nothing is written when nothing
  changed.
- **Saved sign-in:** one file with the user's Google key and a long-lived pass for Drive,
  not the password. It's scrambled with a fixed key so it doesn't look like a Google pass to
  malware searching for one. That's "scrambled, not encrypted", and the docs say so. With
  **Stay signed in** off, the pass isn't saved.
- How the sign-in works is in [google-drive.md](google-drive.md).

## Code layout

```
build.bat             Builds the app into dist/
.github/workflows/    What GitHub does by itself: publishing the demo page
src/
  main.go             Start-up and shutdown
  window_windows.go   The windows on Windows (WebView2)
  api.go              The functions a page may call. Nothing else is exposed
  page.go             The page's files built into the exe, and the private address they're served at
  google/             Sign-in and the Drive calls the app uses. The only Go code that knows Google
  config/             The data folder (portable or not), settings, the saved sign-in
  web/                The page, built into the exe
    index.html, app.js          The main window: the setup page, then Drive or the sample files.
                                In a plain browser, only the sample files: the demo page
    settings.html, settings.js  The settings window
    style.css
    bridge.js         The only file that calls Go
    providers/        Where files come from
      types.js          what every provider offers
      google-drive.js   Google Drive
      demo.js           the sample files
    model/            What the panels show and do. No screen code
      panel.js          one panel's folder, items, cursor and selection
      folders.js        what's known of each folder, shared by all panels
      operations.js     copy, move and so on, with progress, and why one can't be done
      sort.js, mask.js  sorting, and selecting by mask
      quote.js          file names inside sentences
      options.js        every option, with its texts and default
      settings.js       the options' values
    ui/               The screen
      setup.js          the setup page
      settings-page.js  the settings window: search, categories, options
      settings-controls.js   a control for each kind of option
      commander.js      the two panels, and what each key does
      panel-view.js     one panel: roots, views, path, status
      list-layout.js, grid-layout.js   the two views of its items
      columns.js        item details and the sort header
      icons.js          icons and thumbnails
      flash.js          new and changed items light up
      keyboard.js       the shortcut table
      file-actions.js   F2 and F5–F8: ask, run, report
      dialogs.js        every dialog
      arrow-keys.js     arrow keys in groups of buttons
      stay-on-page.js   links and dropped files can't replace a window's page
      format.js         dates and sizes
```

- `ui` uses `model`, and `model` uses `providers`. Never the other way around.
- Everything about one service stays in its provider and its Go package.
- All keyboard shortcuts are in one table, so they're easy to find and change.
- Every group of buttons (dialogs, root buttons, the settings' categories, later menus and
  tabs) gets its arrow keys from `ui/arrow-keys.js`, so they all behave alike.
- File names and other data reach the screen only as text (`textContent`), never as HTML.

## Security

Each promise is enforced in one place in the code, so it's easy to check. The README tells
users about them.

- **Only the services you connect.** Go refuses to contact any address that isn't on a fixed
  list, which today holds only Google's (`google/net.go`). WebView2 itself, a part of Windows,
  may contact Microsoft on its own, as Edge does.
- **The page is shut in.** It can't load anything from the internet or open other windows: Go
  answers all its requests, and sends a policy with each page that the web view enforces
  (`page.go`). Two small gaps are left, which a policy can't close: a hostile script inside the
  page could still connect to a server by WebRTC, made for video calls, or by asking the web view
  to prepare a connection. So no such script may ever get in, which is why names and other data
  never become HTML.
- **Only safe actions.** On Google Drive the page can list, read details, ask what changed,
  create a folder, copy, rename, move and trash. It can't delete for good, empty the trash,
  change sharing or download files.
- **The page never sees the sign-in.**
- **The windows show only the app's own pages.**
- **Pictures only.** The one thing made from a file's content that reaches the page is its
  thumbnail: a plain picture, checked by Go and shown through `<img>`, where scripts never
  run.
- **Nothing hidden.** No admin rights, telemetry, automatic updates, start with Windows or
  background server.

These describe the app as it is now. A new feature may need a new action or address: it's
then a new function in `api.go` or a new entry in a list, and the README changes with it.

## Direction

The design was reviewed for a general-purpose file manager and an image viewer, and holds.
These are the directions to keep:

- **The PC is one more provider.** Each panel, and later each tab, gets a "place" of its own:
  a cloud account, the PC, a server or the sample files, each with its own ID.
- **File contents never pass through the page.** Transfers between places (upload, download,
  one account to another) run in Go, which gets a provider interface of its own. Whether the
  page or Go decides the steps is chosen for the app's sake, not the demo's.
- **Go sends events on its own,** as it does for settings: a folder changed, a big copy's
  progress.
- **Pictures reach the page by address,** served by Go straight into `<img>`.
- **Views show a panel.** The list, the grid and later the viewer each decide how the cursor
  moves. A tab is a panel.
- **Never show a file's content inside the app's own page:** pictures only through `<img>`,
  other previews in a sandboxed frame or as plain text. Whatever runs inside the page could
  call Go.
- **No C libraries.** Picture formats the web view can't show come from small pure-Go
  decoders and Windows' own imaging component (WIC), called from plain Go.
- **macOS and Linux:** each gets its own window file (Go picks the right one per system) and
  needs a C compiler to build, or the app moves to Wails. Only `window_windows.go` and
  `bridge.js` depend on the web view library, so either way the rest stays.

## Building

- **`build.bat`** builds `dist\Panfolder.exe` and `dist\build-info.txt`.
- **Exact Go version:** the script reads it from `src\go.mod`. Any recent Go then downloads
  that version and checks it against Google's public checksums.
- **The same exe from a ZIP download or a git clone:** `-trimpath` leaves out local folder
  names and `-buildvcs=false` leaves out git details. No C compiler (`CGO_ENABLED=0`).
- **Small exe:** `-s -w` leaves out data only debuggers use.
- **`build-info.txt`:** the source revision, Go version, build settings, each library's
  version and checksum, and the exe's own checksum.
- **Libraries:** `github.com/wailsapp/go-webview2` (the web view, loaded in plain Go),
  `golang.org/x/oauth2` and `golang.org/x/sys`. Nothing else is built into the exe. They're
  pinned with checksums in `go.sum`. Prefer libraries without prebuilt binary files.
