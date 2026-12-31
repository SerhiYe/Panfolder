# Panfolder

A two-panel file manager with cloud support, for Windows 10 and 11.

![Two panels with sample files: photos of Dubrovnik as thumbnails on the left, a list of files with details on the right](docs/images/panels.webp)

**[Try it in your browser](https://serhiye.github.io/Panfolder/)** with sample files. Nothing to
install, and nothing you do there is real.

The goal is an app that is:

- **Private.** It contacts only the services you connect. No telemetry, and no servers of
  ours in between.
- **Easy to use.** No installer, tips on the buttons, and sample files to try it with before
  you connect anything.
- **Secure.** It treats every file as untrusted, never opens files inside the app, and has
  no function for deleting anything for good.
- **Flexible.** List or thumbnails, keyboard or mouse. More views, tabs and your own
  shortcuts are planned.
- **Fast.** Folders with thousands of files stay smooth, and cloud files are moved and
  copied right in the cloud, without downloading them.

## Status

Early development.

- **Works today:** Google Drive. Browse, copy, move, rename, make folders and move things to
  the trash. Moved and renamed files keep their links, and changes made elsewhere show up
  within seconds.
- **Next:** the files on your PC. Then servers (FTP, SFTP, WebDAV) and other cloud services.

What's planned is in [docs/TASKS.md](docs/TASKS.md), and what's done in the
[changelog](CHANGELOG.md).

## Getting started

1. Build the app (see below) and start `Panfolder.exe`.
2. Click **Try it with sample files** to look around. Nothing connects to Google.
3. To use your Google Drive, follow the steps on the app's first page. You make your own free
   Google key once, which takes a few minutes: [docs/google-drive.md](docs/google-drive.md).

All keys are listed in [docs/keyboard-and-mouse.md](docs/keyboard-and-mouse.md).

**Settings:** press `Ctrl+,` or click **Settings** at the top right.

**Portable mode:** the app keeps everything (settings, sign-in and cache) in a folder called
`data` next to `Panfolder.exe`. Turn it on in the settings, or make that folder yourself.
Without it, they go to `%AppData%\Panfolder`.

## Build it yourself

1. Get the code: **Code → Download ZIP** on GitHub, or a Git clone.
2. Install [Go](https://go.dev/dl/), the only tool you need. Any recent version will do.
3. Run `build.bat`.

The app is then in the `dist` folder. The first build needs the internet: Go downloads the
three libraries, and its own exact version if you have a different one.

**Reproducible builds:** the same source always gives the same exe, byte for byte, so you can
check that a download was really built from this code. `build-info.txt`, next to the app,
lists everything needed to repeat the build.

## Easy to check

The code is kept small and simple, so that you can read it before you trust it: a few thousand
lines of Go and plain JavaScript, with no web framework and only three libraries.

- **It contacts only the services you connect,** today only Google, from a fixed list of
  addresses in [net.go](src/google/net.go). The app's windows are drawn by WebView2, a part of
  Windows that may contact Microsoft on its own, as the Edge browser does.
- **It can do only what's on one list,** in [api.go](src/api.go). On Google Drive that's
  looking, copying, moving, renaming, making folders and moving to the trash. It can't delete
  for good, change sharing or download your files.
- **Files never open inside the app.** They open in your browser. The app shows only their
  thumbnails, after checking that they're plain pictures.
- **Your sign-in stays on your PC.** It's scrambled but not encrypted, so keep that file to
  yourself, or turn off **Stay signed in**, and it isn't saved.
- **No surprises:** no admin rights, automatic updates, start with Windows or background
  programs.

How it all fits together is in [docs/architecture.md](docs/architecture.md).

**Written with AI:** most of the code and the documents are written by Claude, Anthropic's AI
model. SerhiYe decides what gets built and how it should work, and tries it out. Commits that
Claude worked on say so.

**Found a security problem?** Please report it privately, with
[this form](https://github.com/SerhiYe/Panfolder/security/advisories/new).

## License

Copyright © 2026 SerhiYe

Panfolder is free software under the [GNU General Public License](LICENSE), version 3 or any
later version. In short: you may use, change and share it, and if you share a changed version,
you share its source code under the same license. It comes without any warranty.

The libraries inside the exe have licenses of their own:
[THIRD-PARTY-LICENSES.txt](THIRD-PARTY-LICENSES.txt).
