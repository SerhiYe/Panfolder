# Tasks

What's planned. The tables give the overview, and tasks that need more words are described
under [Details](#details) by their ID. Finished tasks are in the [changelog](../CHANGELOG.md).

- **ID:** never changes and is never used again, so there are gaps where tasks are finished.
  A new task gets the next free number.
- **Priority:** High, Medium, Low or Someday. "–" means not decided yet.
- **Size:** S is a small change in a place or two, M touches several parts, L is a new
  part of the app that takes several steps. "–" means not estimated yet.
- **Blocked by:** what has to be done first: other tasks, or a decision. What a task blocks
  isn't listed, since it follows from this.

## Panels and views

| ID | Task | Priority | Size | Blocked by |
|---|---|---|---|---|
| 1 | Views that are easy to add and reorder | – | M | |
| 2 | Tabs in both panels | – | M | |
| 3 | Remember the session | Medium | M | |
| 4 | A flexible layout with more than the two panels | – | L | |
| 5 | Miller columns as another view | – | M | |
| 6 | Customizable columns | – | M | |
| 7 | Folder sizes | Low | M | |
| 8 | A list of every place on Alt+F1 and Alt+F2 | – | M | 47 |
| 9 | Select with the right mouse button | – | S | 10 |
| 10 | A context menu | – | M | |
| 11 | Rows in two alternating shades | Low | S | |
| 12 | A zoom indicator | – | S | |
| 13 | A small popup while zooming | – | S | 12 |
| 47 | Each panel can show its own place | High | M | |
| 48 | Open with the panels, not Google's setup page | High | M | 29 |

## Settings and looks

| ID | Task | Priority | Size | Blocked by |
|---|---|---|---|---|
| 15 | A light theme | – | S | |
| 16 | A shortcut editor | – | M | |
| 18 | Remember the window's size and position | Low | S | |
| 19 | Password protection for the saved sign-in | – | M | |
| 49 | Protect the saved sign-in with Windows' own encryption | – | S | |
| 20 | Looks the user can change | – | M | a decision |
| 21 | Themes that can be downloaded | Low | M | 20 |
| 56 | Support for several languages | High | M | |

## Working with files

| ID | Task | Priority | Size | Blocked by |
|---|---|---|---|---|
| 22 | File search | – | L | |
| 23 | Undo for moves and renames | – | M | |
| 24 | Rename in place | Medium | M | |
| 25 | A tool that renames many files at once | Low | L | |
| 26 | View files inside the app | – | L | a decision |
| 27 | Archives that open like folders | – | L | 29 |
| 28 | Permanent delete (maybe) | – | S | |
| 57 | Drag-and-drop between the panels and with other apps | Medium | L | 29 |

## The PC's files

| ID | Task | Priority | Size | Blocked by |
|---|---|---|---|---|
| 29 | Work with the PC's own files | High | L | 47 |
| 30 | Show which program blocks a file, and free it | – | M | 29 |
| 31 | An image viewer | Someday | L | 29 |

## Cloud and network

| ID | Task | Priority | Size | Blocked by |
|---|---|---|---|---|
| 32 | Downloads and uploads | Medium | L | 29 |
| 33 | FTP, SFTP and WebDAV servers | – | L | 32 |
| 34 | Other cloud services | Someday | L | 32 |
| 35 | More Google Drive features | – | L | |
| 36 | View the Drive trash and restore from it | Low | S | |
| 37 | Several Google accounts at once | Low | L | 47 |
| 38 | Google Workspace accounts and shared drives | – | – | a Workspace account |
| 50 | Google setup without the "turn on Drive" step | – | S | a test sign-in |
| 51 | Find the downloaded Google key by itself | – | S | |

## The app itself

| ID | Task | Priority | Size | Blocked by |
|---|---|---|---|---|
| 39 | Sample files that are easy to reach | – | S | |
| 40 | macOS and Linux, and our own title bar | Medium | L | a decision |
| 42 | How the caches behave over time | – | S | |
| 43 | A check for new versions | – | S | the first release |
| 52 | The web view's developer tools don't open with `-dev` | Low | S | |
| 59 | Keep a backup of the settings files | Low | S | |
| 61 | Shortcuts with letters in every keyboard layout | – | S | |

## Publishing

| ID | Task | Priority | Size | Blocked by |
|---|---|---|---|---|
| 44 | An icon for the app | – | S | |
| 45 | The sample files as a live demo on GitHub Pages | – | S | |
| 53 | Review `build.bat` and the build instructions | Medium | S | |

## Details

### 1. Views that are easy to add and reorder

The user arranges the list of views in Settings by drag-and-drop, and Ctrl+Shift+1, 2, 3
and so on follow that order. The shortcut editor can change these keys too.

### 2. Tabs in both panels

Ctrl+T opens a new tab and Ctrl+W closes it, a middle-click closes the tab under the
mouse, and Ctrl+PgUp/PgDn switches tabs.

### 3. Remember the session

The open folders, and each panel's view and thumbnail size. Tabs too, once there are any.
Saved on exit: with several copies of the app, the last one to close wins.

### 4. A flexible layout with more than the two panels

Text and image previews, folder shortcuts and so on. The dividers between the parts can
be dragged, and a double-click on the divider between the two panels centers it.

### 5. Miller columns as another view

The folders of the path side by side, each in a column of its own.

### 6. Customizable columns

Choose which columns to show, and drag their headers left or right to reorder them.

### 7. Folder sizes

Space on a folder also adds up everything inside it. F3 does it for the selected folders,
or for the folder under the cursor. The size shows in the Size column and counts in the
status line. The app never freezes meanwhile, and a small animation fills the folder's
Size cell.

### 8. A list of every place on Alt+F1 and Alt+F2

A popup with every place a panel can show: each cloud account and its roots, the PC's
drives, servers.

### 9. Select with the right mouse button

A click toggles the item under the mouse. Dragging selects every item it passes, or
unselects them if the drag started on a selected item. A long press opens the context
menu. A setting turns this off, so the right button only opens the menu.

### 10. A context menu

Opens with the Menu key, Shift+F10 or the right mouse button. It shows what can be done
with the item (copy and move to the other panel, rename, trash and so on), with icons.
For the PC's own files it's Windows' own context menu.

### 11. Rows in two alternating shades

The two shades differ only slightly. Later it's a setting.

### 12. A zoom indicator

Near the window's top right corner, or in the title bar if we make our own, like the one
in browsers. It shows only when the zoom isn't 100%, and a click on it goes back to 100%.
Maybe with the monitor's scale beside it when that isn't 100% either, like
`[120% zoom] × 150% monitor scale`: only the first part is a button, the second just
informs.

Today the web view does Ctrl+wheel itself and tells the page only through
`devicePixelRatio`, which is the zoom times the monitor's scale. So the app has to set the
zoom itself: the web view's own zoom off, and one Go function that sets it. The monitor's
scale alone mustn't make the indicator appear, or it would always be there at 150%.

### 13. A small popup while zooming

It's gone once Ctrl is released, and doesn't darken the rest of the window. The shortcuts
it names come from the shortcut table, so they stay right after the user changes them.

- **Ctrl+wheel:** in the center of the window, with the zoom level and a hint that
  Ctrl+Shift+wheel changes just one panel's contents.
- **Ctrl+Shift+wheel:** in the center of that panel, with a hint that Ctrl+wheel zooms
  everything.

### 15. A light theme

The setting has three choices: follow Windows (the default), light or dark. The colors are
CSS variables already, so a light theme only needs other values.

### 16. A shortcut editor

Every action with its keys or mouse wheel (such as Ctrl+Shift+wheel), changed in Settings
and saved as the user's changes to the default table. Review the default keys too.
Candidates: Ctrl+1, 2, 3 for the places above a panel, and Alt+1, 2, 3 for tabs.

### 18. Remember the window's size and position

A setting, off by default.

### 19. Password protection for the saved sign-in

Optional, and real encryption, unlike today's scrambling.

### 20. Looks the user can change

Changing parts of the style (colors, fonts, sizes) and the icons, saved with the settings,
maybe with a visual editor. The colors are CSS variables in one place already, so, cheapest
first:

1. A part of Settings with a color picker or a size field for each variable. It shows its
   effect at once, and only what the user changed is saved. That is the visual editor.
2. Icons as CSS variables too, so any of them can be swapped.
3. The user's own CSS, for people who want more. CSS can't run scripts, but it can hide a
   warning or change what a button says. So the user can only type it, and it's never part of a
   downloaded theme.

### 21. Themes that can be downloaded

Each theme is a single JSON file: values for the variables of task 20, and pictures for icons.
The app checks both (known names only, real colors and sizes, plain pictures only). That's
data, not code, so a theme can't do more than recolor the app.

### 22. File search

Either one more panel in the main window, or a window of its own that can stay open (not
modal). Google Drive can search by name and by text inside files in one request; on the
PC the app has to look through the folders itself.

### 23. Undo for moves and renames

Easy on Google Drive, because a file's ID doesn't change.

### 24. Rename in place

F2 edits the name in the list, Enter saves, Esc cancels. The name is selected without its
extension; a setting makes F2 select all of it.

### 26. View files inside the app

Maybe with F3 on a file. A file's content must never run as code in the app's own page, since
that page can call Go. The proposal is one rule for all file types:

1. The app's own page shows file content only as plain text (`textContent`), or as pictures Go
   has checked, through `<img>`, as it does today.
2. Everything else is shown in one viewer frame with an address of its own, such as
   `https://view.invalid`: no scripts, no forms, no way out of the frame (`sandbox`), and no
   network (`default-src 'none'`). Go ignores messages from there. Whatever the file is, at
   worst it draws inside that frame.
3. Go serves content only for the open viewer, and decides its type itself instead of trusting
   the name.

### 27. Archives that open like folders

Files can be copied or moved out of them to the other panel, and so on. Mostly for the
PC's files; for files in the cloud as far as it works.

- Go reads ZIP, TAR and GZ without extra libraries. 7z and RAR need some, and RAR can only be
  read.
- A ZIP keeps its table of contents at its end, so the app could fetch only that part of a ZIP
  in the cloud to show what's inside. Changing an archive there means uploading it all again.
- Two known traps: names inside an archive that point outside the target folder ("zip slip"),
  and small archives that unpack to a huge size.

### 28. Permanent delete

Maybe, once the app works well. A separate, clearly labeled action with its own
safeguards.

### 29. Work with the PC's own files

The panels show the PC's own drives, so the app becomes a general-purpose file manager.
The direction is in [architecture.md](architecture.md), and a fast way to copy is in
[windows.md](windows.md). What comes with it:

- Rules and texts about Google Drive that sit in the shared code (`operations.js`,
  `file-actions.js`) move to the Drive provider. The PC has other rules, such as no two
  items with the same name in a folder, and other questions: Overwrite, Skip, Rename or
  Merge.
- Go tells the page when a folder on the PC changed and how far a copy got.
- Delete goes to the Recycle Bin.
- Show hidden direction marks in names. With one, `photo…gpj.exe` looks like a `.jpg`, which
  matters once the app can open programs.

### 30. Show which program blocks a file, and free it

Together with the PC's files, right from the start: when Windows won't move, rename or
delete something because another program has it open, show which program that is, and
offer ways to free it.

- Tried out, without admin rights: asking Windows which processes use a file
  (`NtQueryInformationFile` with `FileProcessIdsUsingFileInformation`) works for files and
  folders. Its Restart Manager, which installers use, doesn't take folders.
- Not tried: programs running as administrator, and a folder blocked by something open deeper
  inside it, which means asking for each item in it.
- To free it: ask the program to close, or end it after a clear warning about unsaved work.
  Closing just the file inside the other program can make it lose data, so we don't offer that.

### 31. An image viewer

For browsing large collections, with many image formats.

### 32. Downloads and uploads

Copying between a cloud panel and a PC panel is a download or an upload. Each gets its own
safeguards.

### 33. FTP, SFTP and WebDAV servers

SFTP is encrypted, and so is WebDAV over HTTPS. Plain FTP sends the password readable, so the
app should warn. Each server's password needs to be saved safely.

### 34. Other cloud services

Dropbox, OneDrive and so on.

### 35. More Google Drive features

Sharing, file info, activity, rename history.

### 36. View the Drive trash and restore from it

Restoring needs a new Go function (`files.update` with `trashed: false`), a safe action.

### 37. Several Google accounts at once

A different one in each panel if wanted, to copy, move, or share and add a shortcut
between them. Signing in to another account happens in a small window of its own, or in
the panel that shows it.

### 38. Google Workspace accounts and shared drives

Personal accounts can't have shared drives, so the code for them is untested. It needs an
account to test with.

### 39. Sample files that are easy to reach

Easy to open in the app, and a launch parameter that starts the app with them, for a
`.bat` file.

### 40. macOS and Linux, and our own title bar

To decide together, because each system needs its own windows: either our own code for each, or
[Wails](https://wails.io), a framework that covers all three.

Our own title bar would hold buttons and other controls, in place of Windows' bar and the bar
below it. On Windows:

- The window tells Windows it has no title area (`WM_NCCALCSIZE`), and the page draws the bar.
  CSS (`app-region: drag`) makes the empty parts of it work as a real title bar, once WebView2's
  setting for that is on (`IsNonClientRegionSupportEnabled`).
- The hard parts: resizing from the top edge, a maximized window, which Windows makes slightly
  larger than the screen, and Windows 11's layout menu over the maximize button.
- If the page hangs, its close button hangs too. Alt+F4 and the taskbar still work.

### 42. How the caches behave over time

Ours and WebView2's, so they don't waste space. Ours are in memory only. While the app is idle,
WebView2 writes nothing (checked, from about three minutes after the start). To look at: how its
folder grows over months, and whether its `settings_diagnostic.log` has a limit. Deleting the
`WebView2` folder is always safe.

### 43. A check for new versions

If it can be made safe and trustworthy. Start with an optional check that only points to
the new release; updating by itself may come later.

### 45. The sample files as a live demo on GitHub Pages

After each upload, GitHub puts the demo page together: the page from `src/web`, and the
pictures from the branch `demo-pictures` in a folder called `samples`. So the demo always
shows the newest code, and the pictures stay out of the code and the exe.

### 47. Each panel can show its own place

Today both panels show the same provider. A "place" is a cloud account, the PC or the
sample files, each with its own ID, and every panel (later every tab) has its own. This
is the groundwork for the PC's files and for several accounts.

### 48. Open with the panels, not Google's setup page

The app starts with the PC's files, and Google Drive is one more place the user can add.
Today it can't show anything before the Google setup, except the sample files. After this,
decide whether the app still needs them, or only the demo page does.

### 49. Protect the saved sign-in with Windows' own encryption

Only the same Windows user on the same PC can then read the file, with no password to
type. It doesn't suit portable mode, which keeps the scrambling. In Settings this becomes
one choice, how the sign-in is saved, which also covers turning the scrambling off.
Findings: [google-drive.md](google-drive.md).

### 50. Google setup without the "turn on Drive" step

Google's link may be able to turn on Drive by itself. The test needs a new key.
If it doesn't work, show the step only when Google says that Drive is
turned off. Findings: [google-drive.md](google-drive.md).

### 51. Find the downloaded Google key by itself

While the setup page is open, the app looks for the new key file in the Downloads folder
and asks whether to use it. Findings: [google-drive.md](google-drive.md).

### 53. Review `build.bat` and the build instructions

Today people have to install Go first. Maybe the script can download Go by itself and check it,
so that running `build.bat` is all it takes.

### 56. Support for several languages

A Language option: "As Windows" (the default) or a fixed one. It applies at once, and the
panels keep their folders and selection. Dates, numbers and sorting follow it too.

- **One file per language,** named by its code (`de.json`), with the English text on the left
  and the translation on the right. The code keeps its English texts, as in
  `t('Stay signed in')`, so it stays readable, and a missing translation shows in English.
- **Plurals:** a text with a number has one translation per plural form ("one", "few", "many"
  and so on). The web view knows which form each language needs (`Intl.PluralRules`).
- **Users add or correct a language** in a `languages` folder in the data folder. A button puts
  a file with all texts there and opens the folder, and each save shows in the app at once.
- **Plain text only:** language files come from anyone, so their texts never become HTML, and
  the app never downloads any.
- **A test fails** if a language we ship lacks a text. So each one costs work with every new
  feature: start with one or two that somebody can check.
- **Stays in English:** error details from Google and Windows, and the sample files' names.

Steps:
1. All texts (about 200 in the pages, 25 in Go) go through one function, and sentences built
   from pieces ("Copy" + "3 items" + "to") become whole ones. The biggest step.
2. Load the language files, also for the few messages Go shows itself.
3. The Language option.
4. The translations we ship.
5. The button for adding a language, and a short guide for translators.

**Right-to-left languages** aren't hard: tried on 2026-12-24, the web view mirrors nearly the
whole app by itself. What's left is about a dozen style rules, the arrow keys, and dates and
sizes, whose parts get swapped. Prepare the styles and texts, and do the rest when somebody
offers such a translation.

### 57. Drag-and-drop between the panels and with other apps

Files and folders, with the mouse, as people know it from other programs: between the
panels, onto a folder, and to and from File Explorer and any other app.

- **Between the panels:** the easy part.
- **From other apps:** the web view tells Go the paths of the dropped files, and our
  library supports that (seen in its code, not tried yet).
- **To other apps:** Go has to start Windows' own drag, which is the hard part.
- **Google Drive and other apps:** dropping a file onto a Drive panel is an upload, and
  dragging one out is a download, so this part waits for task 32.

### 59. Keep a backup of the settings files

Before a file is replaced, the previous version stays beside it (settings, session, history,
favorites and so on). If the file turns out to be damaged at the next start, the app uses
the previous one and says so. Today it quietly falls back to the defaults, and the next save
overwrites the damaged file, so nothing could be rescued from it.

### 61. Shortcuts with letters in every keyboard layout

In the code, Ctrl+A or Ctrl+R depend on the typed letter, so a layout with other letters, such as
a Cyrillic one, should break them. Not tested yet. The fix: when the typed letter isn't a Latin
one, go by the key's place.
