# Windows notes

What we learned about Windows and WebView2, for developers. All of it was tried out.

## The web view library

Quirks of go-webview2 v1.0.23. Check them again when updating the library:

- `CreateWebResourceResponse` drops the body (a shadowed variable), so `serve` adds it with
  `PutByteContent`.
- Many library methods, such as `Chromium.Focus`, end the app on any error. Call the
  controller directly where an error is harmless.
- `PutRasterizationScale` passes the scale wrongly, which made the page tiny, so `configure`
  lets the web view follow the screen's scaling itself.
- It can't close a single web view, so `closeWebView` calls the controller's own `Close`. The
  half of the library that offers it, `pkg/webview2`, crashes as soon as it's imported.
- Browser switches the app sets replace those from the variable
  `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS`.

## Several windows, several copies

- A second web view on the same data folder shares the first one's processes. It opens in
  under 0.05 seconds and takes about 26 MB more.
- Windows refuses to replace a file at the moment another program reads it ("Access is
  denied"), and to read it while it's being replaced. So both are tried again for up to 0.2
  seconds.
- Asking for a file's time stamp takes about 0.02 ms.
- The web view lets go of its folder about 0.3 seconds after the app closed.
- The main window's class name holds a hash of the data folder. That's how a new copy of the app
  finds the running one, with no pipe, port or lock file.

## Copying many small files fast

Measured on 2026-12-22 and 23, for the time when the app works with the PC's own files. Two
things make it about 12 times faster than Windows' own copy engine, the one behind File
Explorer:

1. **Call the basic function `CopyFileExW` for each file** instead of the engine: about 6
   times faster.
2. **Copy 4 files at once** between SSDs: about 2 times more.

It takes a few dozen lines of plain Go, with no C code and no library.

### Measurements

10,000 files of up to 8 KB in 100 folders (about 40 MB, 59 MB on disk), copied within one
drive. Each method ran two to four times.

| Method | Time |
|---|---|
| Windows' own copy engine, without its window (`SHFileOperationW`) | 22.9–23.5 s |
| `CopyFileExW`, one file at a time | 3.6–4.1 s |
| `CopyFileExW`, 4 at once | 1.9–2.1 s |
| `CopyFileExW`, 8 at once | 2.1–2.2 s |
| `CopyFileExW`, 16 at once | 2.1–2.2 s |
| Windows' `robocopy`, 4 at once | 2.1–2.2 s |

**Limits of this test:** one PC and one drive. The files were freshly made, so Windows still
had them in memory; files not used for a while will copy slower. File Explorer itself wasn't
timed, only its engine. Hard disks, USB sticks and network folders weren't tested.

### How to build it

- **In Go, not in the page:** one goroutine walks the source folder, creates the folders, asks
  about files that already exist, and sends file pairs into a channel. The others read from it
  and call `CopyFileExW`. `golang.org/x/sys/windows` helps with the types.
- **How many at once:** 4 when both sides are an SSD or a network folder. One at a time when
  either side is a hard disk, a USB stick, a memory card or unknown, since jumping between
  files only slows a hard disk down. Maybe a setting, from 1 to 8.
- **Telling the drives apart:** ask Windows whether the drive has a "seek penalty" (yes means a
  hard disk) and what bus it's on (USB, SD). Both come from `IOCTL_STORAGE_QUERY_PROPERTY` and
  need no administrator rights.
- **Big files, from about 256 MB:** copy past Windows' cache (`COPY_FILE_NO_BUFFERING`), so
  they don't push everything else out of memory. If that fails, try again the normal way.
- **Moving** within one drive is only a rename, so it's instant. To another drive, copy each
  file, then delete the original. The source folders go last, and only if they're empty.
- **Before starting,** count the files and compare their size with the free space.
- **When a file fails,** ask: Retry, Skip, Skip all like this, Cancel. Only one question at a
  time. List the skipped files at the end.
- **Progress, pause and cancel** use the callback of `CopyFileExW`, which Windows calls during
  each file.
- **Never** overwrite without asking, or delete an original before its copy succeeded.
- Running `robocopy` instead was as fast, but then progress and errors have to be read from
  its text output.

### To find out first

- What gets lost compared with File Explorer: folder dates, permissions, hidden and system
  attributes, extra data streams.
- What to do with links and junctions, so a copy doesn't follow them by mistake.
- Paths longer than 260 characters.
- How many at once is best on other PCs, on network folders and with a slow antivirus.
