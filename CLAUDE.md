# Panfolder

A general-purpose two-panel file manager with cloud support: private, easy to use, secure,
flexible and fast. One program with its own windows, Windows first.

**Today** it works with Google Drive: it copies, moves and renames files on Google's
servers without downloading anything. **Next** come the PC's own files, then servers (FTP,
SFTP, WebDAV) and other cloud services. Google Drive is one feature among others, so
nothing in the shared code should depend on it.

## Where things are

| Path | What's there |
|---|---|
| `docs/TASKS.md` | What's planned |
| `CHANGELOG.md` | What's done |
| `docs/architecture.md` | How the app is built, the code layout, security and direction. Read it before changing code |
| `docs/google-drive.md` | Connecting to Drive, sign-in, limits, the Drive API |
| `docs/windows.md` | Quirks of Windows and of the web view library |
| `docs/keyboard-and-mouse.md` | What each key and mouse action does |
| `src/` | The code |
| `dist/` | The built app (not in git) |

## Rules

- **Safe file operations.** Delete means the trash or the Recycle Bin. Permanent delete, if
  added later, must be a separate, clearly labeled action.
- **A move or rename within one place is never a copy and a delete:** on Google Drive that
  would change the file's ID, and so its link. Between two disks or services there's no
  other way; then delete the original only after its copy succeeded.
- **Test on the sample files.** Never touch a real account (Google or any other) without the
  explicit permission of the person it belongs to.
- **Nothing private in the repo:** no absolute paths, and nothing about anyone's PC or accounts,
  in any file git tracks or in a commit message.
- **Protect unfinished work:** look at `git status` before a new task. Never overwrite, revert or
  commit changes that belong to something else.
- **Small logical commits** with clear messages. When something changes, update the docs in the
  same commit or right after it, and the changelog when users can notice it. A finished task
  leaves `docs/TASKS.md`.
- **Keep file history:** move or rename a file with `git mv` in a commit of its own, before
  editing it.

## Design principles

- **Simple code first.** Brief, neat, easy for a person to read and audit, with
  well-written comments. This and ease of further development come before performance,
  which is still very important.
- **Modular where it makes sense,** so each part can be reviewed, worked on and
  extended separately.
- **Easy for new users.** Convenient, quick to learn, and as little setup as possible.
  Every button and setting has a helpful tip. Settings and setup are single pages with
  everything on them, not multi-step wizards.
- **Flexible.** Views, columns, shortcuts and looks can be arranged to the user's taste,
  with defaults that already work well.
- **Private.** The app contacts only the services the user connects. No telemetry, and no
  servers of ours.
- **No surprises.** The app does only what users expect, says openly what it does, and
  is easy to audit.
- **Secure.** Always look out for security hazards and possible vulnerabilities, in
  new code and old. Treat everything from outside the app as untrusted: file names,
  file contents, thumbnails, anything from the web.
- **Easy on the disk.** The app writes to storage only when something changed, never
  on a timer or in a loop while nothing happens: needless writes wear out SSDs.
  Caches have limits and don't pile up obsolete data.
- **Easy to build from source,** even for people who aren't developers: run one short
  script and find the app in a known folder.
- **Reproducible builds:** the same source gives a byte-identical app, so anyone can check
  that a release was built from the published code. Use as few build tools and libraries as
  possible.
- **The sample files keep working,** in the app and in a plain browser. Not a strict rule:
  the app's quality comes first, and a feature may be missing there when supporting it
  would cost too much.

## Developing

- **Build:** run `build.bat`. The app appears in `dist`.
- **Before a commit,** in `src`: `go test ./...` and `go vet ./...` pass, and `gofmt -l .`
  lists nothing.
- **Developer mode:** `Panfolder.exe -dev` writes `debug.log` to the data folder: each
  served address, each call's name, and errors. Never arguments or results, which can hold
  secrets.
- **Test data:** test in portable mode, with the data in `dist\data`. Use `%AppData%` only
  when testing that mode itself.

### Testing the page in a browser

`.claude/launch.json` serves `src/web/` at `http://localhost:8137` with Python's built-in
web server. Without Go, it shows only the sample files, like the
[demo page](https://serhiye.github.io/Panfolder/), but without their pictures: those are in the
branch `demo-pictures`.

- Claude's built-in browser can't press Num* and drops Shift and Ctrl on clicks. Send those
  events from JavaScript instead.
- Its tab runs in the background, so the screen can lag a second behind a key. Wait for
  the change before reading it.

### Testing the app's windows

- Scripts can work in the windows in the background: build a copy of the source outside the
  project, with `--remote-debugging-port=9333` and `--remote-allow-origins=*` added to
  `AdditionalBrowserArgs`, and drive it through the browser's developer protocol. Give the test
  exe a data folder of its own. Only ever do this in such a throwaway copy, never in the
  project's code: these switches let any program on the PC control the app.
- Claude's computer use needs access to `panfolder.exe` and to `msedgewebview2.exe`, which owns
  menus and dialogs. It can't press Insert or the number pad's keys, and drops Ctrl and Shift on
  the mouse wheel. Post `WM_MOUSEWHEEL` to the app's `Chrome_RenderWidgetHostHWND` window
  instead.
- Start the app with `Start-Process ... -WindowStyle Normal`, or it may stay hidden.
