package main

// The app's windows on Windows: plain Windows windows, each filled by WebView2,
// the web view built into Windows. Only this file and web/bridge.js depend on the
// web view library, so it could be replaced later (for example by Wails).

import (
	"crypto/sha256"
	"errors"
	"fmt"
	"log"
	"os"
	"runtime"
	"runtime/debug"
	"strings"
	"sync"
	"syscall"
	"unsafe"

	"github.com/wailsapp/go-webview2/pkg/edge"
	"github.com/wailsapp/go-webview2/webviewloader"
	"golang.org/x/sys/windows"
)

func init() {
	// Windows sends a window's messages to the thread that created it, and the
	// web view may only be used from that thread. So the main goroutine stays
	// on the main thread, and all windows live there.
	runtime.LockOSThread()
}

// window is one of the app's windows. Each has a web view of its own.
type window struct {
	hwnd     uintptr
	chromium *edge.Chromium
	page     *edge.ICoreWebView2 // the web view's page, to send it messages
	app      *App
	ready    bool // the web view has started, and the window isn't closed

	mu    sync.Mutex
	queue []func() // work for the window's thread; see dispatch
}

// The open windows. Only their thread uses the map.
var (
	openWindows    = map[uintptr]*window{}
	mainWindow     *window
	settingsWindow *window // nil while it's closed
)

// background is the page's background color (--bg in web/style.css). The
// window and the web view start with it, so they don't flash white.
var background = edge.COREWEBVIEW2_COLOR{A: 255, R: 0x1f, G: 0x1f, B: 0x1f}

// runWindows opens the main window and returns when the user closes it.
func runWindows(app *App) error {
	if version, err := webviewloader.GetAvailableCoreWebView2BrowserVersionString(""); err != nil || version == "" {
		offerWebView2Download()
		return nil
	}
	setProcessDpiAwarenessContext.Call(dpiAwarenessPerMonitorV2) // sharp text on scaled screens

	if err := errors.Join(registerClass(mainClass(app.store.Dir)), registerClass(settingsClass)); err != nil {
		return err
	}
	mainWindow = &window{app: app}
	if err := mainWindow.open("Panfolder", "/", 1600, 950, 0); err != nil {
		return err
	}
	messageLoop()
	return nil
}

// open makes the window and shows one of the app's pages in it. A window with
// an owner stays above the owner, closes with it, and opens over its center.
func (w *window) open(title, page string, width, height int, owner uintptr) error {
	if err := w.create(title, width, height, owner); err != nil {
		return err
	}
	c := edge.NewChromium()
	w.chromium = c
	c.DataPath = w.app.store.WebViewDir() // the web view's own cache, one for all windows
	// Without this, Edge downloads some 24 MB of parts the app never uses into
	// that folder, such as speech recognition and ad filters. Microsoft may
	// change its switches at any time; the app works the same without this one.
	c.AdditionalBrowserArgs = []string{"--disable-component-update"}
	c.SetErrorCallback(func(err error) {
		log.Printf("web view error: %v\n%s", err, debug.Stack())
		showError("The window's web view stopped working: " + err.Error())
	})
	c.SetGlobalPermission(edge.CoreWebView2PermissionStateDeny) // no camera, location, notifications and so on
	c.WebResourceRequestedCallback = w.serve
	c.MessageCallback = func(message string, sender *edge.ICoreWebView2, args *edge.ICoreWebView2WebMessageReceivedEventArgs) {
		if source, _ := args.GetSource(); !strings.HasPrefix(source, pageOrigin+"/") {
			log.Printf("refused a call from %s", source)
			return // only the app's own page may call Go
		}
		// Run the call in the background, so slow Drive calls don't freeze the
		// window, then hand the reply to the page on the window's thread.
		go func() {
			reply := w.app.handleMessage(message)
			w.dispatch(func() { sender.PostWebMessageAsString(reply) })
		}()
	}
	if !c.Embed(w.hwnd) {
		return errors.New("couldn't start the web view")
	}
	webView, err := c.GetController().GetCoreWebView2()
	if err != nil {
		return err
	}
	w.page = webView
	if err := w.configure(w.app.devMode); err != nil {
		return err
	}
	c.AddWebResourceRequestedFilter("*", edge.COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL)
	w.ready = true
	w.fitToWindow()
	c.Navigate(pageOrigin + page)
	w.focus()
	return nil
}

// configure sets up the web view: the screen's scaling, the background color,
// and no browser features the app doesn't use.
func (w *window) configure(devMode bool) error {
	controller := w.chromium.GetController()
	if c3 := controller.GetICoreWebView2Controller3(); c3 != nil {
		// Let the web view follow the screen's scaling (150%, 200% and so on).
		// The library turns this off, and its PutRasterizationScale passes the
		// scale wrongly (v1.0.23), which made everything tiny.
		c3.PutShouldDetectMonitorScaleChanges(true)
		scale, _ := c3.GetRasterizationScale()
		log.Printf("screen scale %v", scale)
	}
	if c2 := controller.GetICoreWebView2Controller2(); c2 != nil {
		c2.PutDefaultBackgroundColor(background)
	}

	settings, err := w.chromium.GetSettings()
	if err != nil {
		return err
	}
	settings.PutAreDevToolsEnabled(devMode)
	settings.PutAreDefaultContextMenusEnabled(devMode) // the browser's right-click menu
	settings.PutIsStatusBarEnabled(false)              // the link preview in the corner
	if s := settings.GetICoreWebView2Settings3(); s != nil {
		// Browser shortcuts such as F5, Ctrl+R, Ctrl+F and Ctrl+P. Off, so the
		// page can use these keys itself. Developer mode keeps them, for F12.
		s.PutAreBrowserAcceleratorKeysEnabled(devMode)
	}
	if s := settings.GetICoreWebView2Settings4(); s != nil {
		s.PutIsPasswordAutosaveEnabled(false)
		s.PutIsGeneralAutofillEnabled(false)
	}
	if s := settings.GetICoreWebView2Settings6(); s != nil {
		s.PutIsSwipeNavigationEnabled(false) // swiping back and forward on touch screens
	}
	return nil
}

// serve answers every request the page makes: with a built-in file for the
// app's own address, with a Drive thumbnail or icon for an image address, and
// with "403 Forbidden" for anything else. So the window can only show the
// app's own page, and the page can't load anything from the internet.
func (w *window) serve(req *edge.ICoreWebView2WebResourceRequest, args *edge.ICoreWebView2WebResourceRequestedEventArgs) {
	address, _ := req.GetUri()
	if link, key, ok := imageLink(address); ok {
		w.serveImage(link, key, args)
		return
	}
	body, headers, ok := pageFile(address)
	if !ok {
		log.Printf("403 %s", address)
		w.respond(args, 403, "Forbidden", nothingAllowed, nil)
		return
	}
	log.Printf("200 %s", address)
	w.respond(args, 200, "OK", headers, body)
}

// serveImage answers an image request once Go has fetched the image. The web
// view waits for it (a "deferral") while the window carries on.
func (w *window) serveImage(link, key string, args *edge.ICoreWebView2WebResourceRequestedEventArgs) {
	deferral, err := args.GetDeferral()
	if err != nil {
		w.respond(args, 500, "Internal Server Error", nothingAllowed, nil)
		return
	}
	args.AddRef() // keep the request until it's answered
	go func() {
		image, contentType, err := w.app.image(link, key)
		w.dispatch(func() {
			if err != nil {
				log.Printf("image failed: %v", err) // never the link, which works as a pass to the picture
				w.respond(args, 404, "Not Found", nothingAllowed, nil)
			} else {
				log.Printf("200 image")
				w.respond(args, 200, "OK", imageHeaders(contentType), image)
			}
			deferral.Complete()
			deferral.Release()
			args.Release()
		})
	}()
}

// respond gives the web view the answer to a request.
func (w *window) respond(args *edge.ICoreWebView2WebResourceRequestedEventArgs, status int, reason, headers string, body []byte) {
	// The body is added separately: in go-webview2 v1.0.23, CreateWebResourceResponse
	// drops it (its "stream" variable is shadowed).
	resp, err := w.chromium.Environment().CreateWebResourceResponse(nil, status, reason, headers)
	if err != nil {
		return
	}
	defer resp.Release()
	if resp.PutByteContent(body) == nil {
		args.PutResponse(resp)
	}
}

// dispatch runs fn on the window's thread, the only thread allowed to use the
// web view. Background goroutines use it to hand their results to the page.
func (w *window) dispatch(fn func()) {
	w.mu.Lock()
	w.queue = append(w.queue, fn)
	w.mu.Unlock()
	postMessage.Call(w.hwnd, wmRunQueue, 0, 0)
}

func (w *window) runQueue() {
	w.mu.Lock()
	queue := w.queue
	w.queue = nil
	w.mu.Unlock()
	for _, fn := range queue {
		fn()
	}
}

// openSettings opens the settings window, or brings it to the front.
func openSettings() {
	mainWindow.dispatch(func() {
		if settingsWindow != nil {
			setForegroundWindow.Call(settingsWindow.hwnd)
			return
		}
		settingsWindow = &window{app: mainWindow.app}
		if err := settingsWindow.open("Panfolder settings", "/settings.html", 800, 640, mainWindow.hwnd); err != nil {
			showError("Couldn't open the settings window: " + err.Error())
			destroyWindow.Call(settingsWindow.hwnd)
			settingsWindow = nil
		}
	})
}

func closeSettings() {
	mainWindow.dispatch(func() {
		if settingsWindow != nil {
			destroyWindow.Call(settingsWindow.hwnd)
		}
	})
}

// tellPages sends a message to the page in every window.
func tellPages(message string) {
	if mainWindow == nil {
		return // the app is still starting, and the page asks for everything it needs
	}
	mainWindow.dispatch(func() {
		for _, w := range openWindows {
			if w.ready {
				w.page.PostWebMessageAsString(message)
			}
		}
	})
}

// focus gives the keyboard to the page, so keys work at once. It can fail
// while a dialog is closing; that's harmless, so the error is ignored. (The
// library's own Focus would end the app on such an error.)
func (w *window) focus() {
	if w.ready {
		w.chromium.GetController().MoveFocus(edge.COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC)
	}
}

// fitToWindow sizes the web view to the window.
func (w *window) fitToWindow() {
	if w.ready {
		w.chromium.Resize()
	}
}

// bringToFront shows the window over other apps, for example when sign-in
// finishes in the browser. While the user works in another app, Windows
// doesn't allow that and flashes the app's taskbar button instead.
func bringToFront() {
	mainWindow.dispatch(func() { toFront(mainWindow.hwnd) })
}

func toFront(hwnd uintptr) {
	if minimized, _, _ := isIconic.Call(hwnd); minimized != 0 {
		showWindowAsync.Call(hwnd, swRestore) // doesn't wait, in case it's another copy's window and that copy hangs
	}
	setForegroundWindow.Call(hwnd)
}

// otherCopy finds the main window of another running copy of the app that works
// on a data folder. It returns 0 if there's none.
func otherCopy(dataDir string) (hwnd uintptr) {
	class := windows.StringToUTF16Ptr(mainClass(dataDir))
	for {
		hwnd, _, _ = findWindowEx.Call(0, hwnd, uintptr(unsafe.Pointer(class)), 0) // the next one after hwnd
		if hwnd == 0 || mainWindow == nil || hwnd != mainWindow.hwnd {
			return hwnd
		}
	}
}

// showOtherCopy brings another running copy of the app to the front, if there's one.
func showOtherCopy(dataDir string) bool {
	hwnd := otherCopy(dataDir)
	if hwnd != 0 {
		toFront(hwnd)
	}
	return hwnd != 0
}

// restart starts the app anew with some arguments, and closes this copy.
func restart(arguments string) error {
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	err = windows.ShellExecute(0, windows.StringToUTF16Ptr("open"), windows.StringToUTF16Ptr(exe),
		windows.StringToUTF16Ptr(arguments), nil, windows.SW_SHOWNORMAL)
	if err == nil {
		mainWindow.dispatch(func() { destroyWindow.Call(mainWindow.hwnd) })
	}
	return err
}

// closed tidies up after a window the user closed. Closing the main window
// ends the app, and Windows closes the windows it owns first.
func (w *window) closed() {
	delete(openWindows, w.hwnd)
	if w.ready {
		w.ready = false
		closeWebView(w.chromium.GetController())
	}
	switch w {
	case settingsWindow:
		settingsWindow = nil
	case mainWindow:
		postQuitMessage.Call(0)
	}
}

// closeWebView ends a web view. go-webview2 v1.0.23 can't do that: its
// pkg/webview2, which could, crashes as soon as it's imported. So this calls the
// controller's Close, the 25th function in its table (WebView2.h), directly.
func closeWebView(controller *edge.ICoreWebView2Controller) {
	functions := *(**[25]uintptr)(unsafe.Pointer(controller))
	syscall.SyscallN(functions[24], uintptr(unsafe.Pointer(controller)))
}

// Every window belongs to a named class. The main window's name tells which
// data folder it works on, so another copy of the app can find it.

const settingsClass = "Panfolder settings"

func mainClass(dataDir string) string {
	return fmt.Sprintf("Panfolder %x", sha256.Sum256([]byte(strings.ToLower(dataDir))))
}

func registerClass(name string) error {
	instance := moduleHandle()
	icon, _, _ := loadIcon.Call(0, idiApplication)
	cursor, _, _ := loadCursor.Call(0, idcArrow)
	brush, _, _ := createSolidBrush.Call(uintptr(background.R) | uintptr(background.G)<<8 | uintptr(background.B)<<16)
	class := wndClassEx{
		WndProc:    windows.NewCallback(wndProc),
		Instance:   instance,
		Icon:       icon,
		Cursor:     cursor,
		Background: brush,
		ClassName:  windows.StringToUTF16Ptr(name),
		IconSmall:  icon,
	}
	class.Size = uint32(unsafe.Sizeof(class))
	if r, _, err := registerClassEx.Call(uintptr(unsafe.Pointer(&class))); r == 0 {
		return fmt.Errorf("couldn't register the window class: %w", err)
	}
	return nil
}

func moduleHandle() uintptr {
	var instance windows.Handle
	windows.GetModuleHandleEx(0, nil, &instance)
	return uintptr(instance)
}

// create makes the empty window. Its size is given for a screen at 100%
// scaling, and kept within the screen's free area (without the taskbar).
func (w *window) create(title string, width, height int, owner uintptr) error {
	free := rect{Right: 1 << 16, Bottom: 1 << 16} // stays this large if Windows can't tell
	systemParametersInfo.Call(spiGetWorkArea, 0, uintptr(unsafe.Pointer(&free)), 0)
	dpi, _, _ := getDpiForSystem.Call()
	if owner != 0 {
		dpi, _, _ = getDpiForWindow.Call(owner)
	}
	wide := min(int32(width*int(dpi)/96), free.Right-free.Left)
	high := min(int32(height*int(dpi)/96), free.Bottom-free.Top)

	class, style, x, y := mainClass(w.app.store.Dir), uintptr(wsOverlappedWindow), uintptr(cwUseDefault), uintptr(cwUseDefault)
	if owner != 0 {
		class = settingsClass
		style &^= wsMinimizeBox // it has no taskbar button to come back from
		var over rect
		getWindowRect.Call(owner, uintptr(unsafe.Pointer(&over)))
		x = uintptr(over.Left + max(0, (over.Right-over.Left-wide)/2))
		y = uintptr(over.Top + max(0, (over.Bottom-over.Top-high)/2))
	}
	hwnd, _, err := createWindowEx.Call(0,
		uintptr(unsafe.Pointer(windows.StringToUTF16Ptr(class))), uintptr(unsafe.Pointer(windows.StringToUTF16Ptr(title))),
		style, x, y, uintptr(wide), uintptr(high), owner, 0, moduleHandle(), 0)
	if hwnd == 0 {
		return fmt.Errorf("couldn't create the window: %w", err)
	}
	w.hwnd = hwnd
	openWindows[hwnd] = w
	// A dark title bar, to match the page. Older Windows 10 versions ignore it.
	dark := int32(1)
	dwmSetWindowAttribute.Call(hwnd, dwmwaUseImmersiveDarkMode, uintptr(unsafe.Pointer(&dark)), unsafe.Sizeof(dark))
	showWindow.Call(hwnd, swShowNormal)
	updateWindow.Call(hwnd)
	return nil
}

// wndProc handles the messages Windows sends to the app's windows.
func wndProc(hwnd, msg, wParam, lParam uintptr) uintptr {
	w := openWindows[hwnd]
	if w == nil { // still being made, or already closed
		r, _, _ := defWindowProc.Call(hwnd, msg, wParam, lParam)
		return r
	}
	switch msg {
	case wmSize:
		if w.ready { // a minimized window's page rests, and stops asking Drive for changes
			w.chromium.GetController().PutIsVisible(wParam != sizeMinimized)
		}
		w.fitToWindow()
	case wmMove:
		if w.ready {
			w.chromium.NotifyParentWindowPositionChanged()
		}
	case wmActivate:
		if wParam&0xFFFF != waInactive {
			w.focus()
		}
	case wmDpiChanged:
		// The window moved to a screen with different scaling: take the size
		// Windows suggests and redraw at the new scale.
		r := *(**rect)(unsafe.Pointer(&lParam)) // lParam points to the suggested position and size
		setWindowPos.Call(hwnd, 0, uintptr(r.Left), uintptr(r.Top),
			uintptr(r.Right-r.Left), uintptr(r.Bottom-r.Top), swpNoZOrder|swpNoActivate)
		w.fitToWindow()
	case wmRunQueue:
		w.runQueue()
	case wmEndSession:
		if wParam != 0 { // Windows is shutting down, and ends the app right after this
			w.app.saveAtExit()
		}
	case wmDestroy:
		w.closed()
	default:
		r, _, _ := defWindowProc.Call(hwnd, msg, wParam, lParam)
		return r
	}
	return 0
}

// messageLoop passes Windows' messages to the windows until the main one closes.
func messageLoop() {
	var m struct {
		Hwnd    uintptr
		Message uint32
		WParam  uintptr
		LParam  uintptr
		Time    uint32
		X, Y    int32
		Private uint32
	}
	for {
		r, _, _ := getMessage.Call(uintptr(unsafe.Pointer(&m)), 0, 0, 0)
		if int32(r) <= 0 {
			return // the main window closed (or Windows reported an error)
		}
		translateMessage.Call(uintptr(unsafe.Pointer(&m)))
		dispatchMessage.Call(uintptr(unsafe.Pointer(&m)))
	}
}

// openBrowser opens an address in the user's default browser.
func openBrowser(address string) error {
	return windows.ShellExecute(0, windows.StringToUTF16Ptr("open"), windows.StringToUTF16Ptr(address),
		nil, nil, windows.SW_SHOWNORMAL)
}

func showError(text string) {
	windows.MessageBox(0, windows.StringToUTF16Ptr(text), windows.StringToUTF16Ptr("Panfolder"),
		windows.MB_OK|windows.MB_ICONERROR)
}

// offerWebView2Download explains that WebView2 is missing and offers
// Microsoft's download page. Most Windows 10 PCs and all Windows 11 PCs have it.
func offerWebView2Download() {
	text := "Panfolder needs Microsoft Edge WebView2, a free part of Windows that's missing on this PC.\n\n" +
		"Open Microsoft's download page? There, choose the \"Evergreen Bootstrapper\"."
	answer, _ := windows.MessageBox(0, windows.StringToUTF16Ptr(text), windows.StringToUTF16Ptr("Panfolder"),
		windows.MB_YESNO|windows.MB_ICONWARNING)
	if answer == idYes {
		openBrowser("https://developer.microsoft.com/microsoft-edge/webview2/")
	}
}

// Windows functions and values used above.

var (
	user32                        = windows.NewLazySystemDLL("user32.dll")
	createWindowEx                = user32.NewProc("CreateWindowExW")
	defWindowProc                 = user32.NewProc("DefWindowProcW")
	destroyWindow                 = user32.NewProc("DestroyWindow")
	dispatchMessage               = user32.NewProc("DispatchMessageW")
	findWindowEx                  = user32.NewProc("FindWindowExW")
	getDpiForSystem               = user32.NewProc("GetDpiForSystem")
	getDpiForWindow               = user32.NewProc("GetDpiForWindow")
	getMessage                    = user32.NewProc("GetMessageW")
	getWindowRect                 = user32.NewProc("GetWindowRect")
	isIconic                      = user32.NewProc("IsIconic")
	loadCursor                    = user32.NewProc("LoadCursorW")
	loadIcon                      = user32.NewProc("LoadIconW")
	postMessage                   = user32.NewProc("PostMessageW")
	postQuitMessage               = user32.NewProc("PostQuitMessage")
	registerClassEx               = user32.NewProc("RegisterClassExW")
	setForegroundWindow           = user32.NewProc("SetForegroundWindow")
	setProcessDpiAwarenessContext = user32.NewProc("SetProcessDpiAwarenessContext")
	setWindowPos                  = user32.NewProc("SetWindowPos")
	showWindow                    = user32.NewProc("ShowWindow")
	showWindowAsync               = user32.NewProc("ShowWindowAsync")
	systemParametersInfo          = user32.NewProc("SystemParametersInfoW")
	translateMessage              = user32.NewProc("TranslateMessage")
	updateWindow                  = user32.NewProc("UpdateWindow")

	createSolidBrush      = windows.NewLazySystemDLL("gdi32.dll").NewProc("CreateSolidBrush")
	dwmSetWindowAttribute = windows.NewLazySystemDLL("dwmapi.dll").NewProc("DwmSetWindowAttribute")
)

const (
	wmDestroy    = 0x0002
	wmMove       = 0x0003
	wmSize       = 0x0005
	wmActivate   = 0x0006
	wmEndSession = 0x0016
	wmDpiChanged = 0x02E0
	wmRunQueue   = 0x8000 // WM_APP: our own message, see dispatch

	sizeMinimized             = 1
	waInactive                = 0
	wsOverlappedWindow        = 0x00CF0000
	wsMinimizeBox             = 0x00020000
	cwUseDefault              = 0x80000000
	swShowNormal              = 1
	swRestore                 = 9
	swpNoZOrder               = 0x0004
	swpNoActivate             = 0x0010
	idiApplication            = 32512
	idcArrow                  = 32512
	dwmwaUseImmersiveDarkMode = 20
	idYes                     = 6
	spiGetWorkArea            = 0x0030
	dpiAwarenessPerMonitorV2  = ^uintptr(3) // DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2, which is -4
)

type wndClassEx struct {
	Size       uint32
	Style      uint32
	WndProc    uintptr
	ClsExtra   int32
	WndExtra   int32
	Instance   uintptr
	Icon       uintptr
	Cursor     uintptr
	Background uintptr
	MenuName   *uint16
	ClassName  *uint16
	IconSmall  uintptr
}

type rect struct{ Left, Top, Right, Bottom int32 }
