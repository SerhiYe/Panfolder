package main

// The functions the page may call, and nothing else: the page reaches Go only
// through handleMessage below, which looks the name up in App.functions, and
// through image, for the thumbnails and icons it shows.
//
// On Google Drive the page can only list, read details, ask what changed, create
// folders, copy, rename, move and trash. Anything more, such as permanent delete,
// has to be added to App.functions, where a review sees it.

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/url"
	"strings"
	"sync"
	"time"

	"panfolder/config"
	"panfolder/google"
)

// App holds the app's state between calls from the page.
type App struct {
	store     *config.Store
	desktop   desktop
	functions map[string]apiFunc
	devMode   bool // the web view's developer tools are on

	mu           sync.Mutex // guards the fields below
	settings     *config.Settings
	key          *google.Key     // the user's Google key; nil until added
	refreshToken string          // the long-lived pass for Drive; empty when signed out
	switched     bool            // the files moved to the other data folder, and the app restarts
	session      *google.Session // nil when signed out
	cancelSignIn func()          // non-nil while a sign-in waits for the browser
}

// desktop is what the app needs from the code for its windows.
type desktop struct {
	openBrowser  func(address string) error
	bringToFront func()               // shows the main window over other apps
	tellPages    func(message string) // sends a message to the page in every window

	openSettings, closeSettings func() // the settings window

	otherCopy func(dataDir string) uintptr // a window of another copy that works on a data folder, or 0
	restart   func(arguments string) error // closes this copy too
}

// apiFunc is a function the page may call, with its arguments as JSON.
type apiFunc func(args json.RawMessage) (any, error)

func newApp(store *config.Store, desktop desktop) *App {
	a := &App{store: store, desktop: desktop, settings: store.OpenSettings()}
	a.functions = map[string]apiFunc{
		"status":           noArgs(a.status),
		"addKey":           withArgs(a.addKey),
		"signIn":           noArgs(a.signIn),
		"cancelSignIn":     noArgs(a.stopSignIn),
		"signOut":          noArgs(a.signOut),
		"settings":         noArgs(a.currentSettings),
		"changeSetting":    withArgs(a.changeSetting),
		"undoSettings":     noArgs(a.undoSettings),
		"dataFolder":       noArgs(a.dataFolder),
		"switchDataFolder": noArgs(a.switchDataFolder),
		"openSettings":     noArgs(func() (any, error) { a.desktop.openSettings(); return nil, nil }),
		"closeSettings":    noArgs(func() (any, error) { a.desktop.closeSettings(); return nil, nil }),
		"list":             withArgs(a.list),
		"listSharedWithMe": noArgs(a.listSharedWithMe),
		"listSharedDrives": noArgs(a.listSharedDrives),
		"startOfChanges":   noArgs(a.startOfChanges),
		"changesSince":     withArgs(a.changesSince),
		"createFolder":     withArgs(a.createFolder),
		"copy":             withArgs(a.copy),
		"rename":           withArgs(a.rename),
		"move":             withArgs(a.move),
		"trash":            withArgs(a.trash),
		"openInBrowser":    withArgs(a.openInBrowser),
	}

	// An unreadable sign-in file is treated like none: the user adds the key again.
	saved, _ := store.NewSignIn()
	if !a.settings.StaySignedIn() {
		saved.RefreshToken = ""
	}
	a.useSignIn(saved)
	return a
}

// tellPages sends an event to the page in every window, such as "settings".
// web/bridge.js hands it to the code that waits for it.
func (a *App) tellPages(event string, data any) {
	message, _ := json.Marshal(map[string]any{"event": event, "data": data})
	a.desktop.tellPages(string(message))
}

// handleMessage runs one call from the page. The message and the reply are JSON:
// {"id": 1, "name": "list", "args": {...}} and {"reply": 1, "result": ..., "error": "..."}.
func (a *App) handleMessage(message string) string {
	var call struct {
		ID   int             `json:"id"`
		Name string          `json:"name"`
		Args json.RawMessage `json:"args"`
	}
	var reply struct {
		Reply  int    `json:"reply"`
		Result any    `json:"result,omitempty"`
		Error  string `json:"error,omitempty"`
	}
	err := json.Unmarshal([]byte(message), &call)
	if err == nil {
		reply.Reply = call.ID
		if fn, ok := a.functions[call.Name]; ok {
			reply.Result, err = fn(call.Args)
		} else {
			err = fmt.Errorf("the page called an unknown function %q", call.Name)
		}
	}
	if err != nil {
		reply.Error = err.Error()
		log.Printf("%s failed: %v", call.Name, err)
	} else if call.Name != "changesSince" { // it runs every few seconds, and the log is a file on the disk
		log.Printf("%s done", call.Name) // never the arguments or results: they can hold secrets
	}
	out, _ := json.Marshal(reply)
	return string(out)
}

func noArgs(fn func() (any, error)) apiFunc {
	return func(json.RawMessage) (any, error) { return fn() }
}

func withArgs[T any](fn func(T) (any, error)) apiFunc {
	return func(raw json.RawMessage) (any, error) {
		var args T
		if len(raw) > 0 {
			if err := json.Unmarshal(raw, &args); err != nil {
				return nil, fmt.Errorf("bad arguments: %w", err)
			}
		}
		return fn(args)
	}
}

// Status is what the setup page shows.
type Status struct {
	HasKey    bool   `json:"hasKey"`
	KeyNumber string `json:"keyNumber"` // the start of the client ID, to recognize the key
	SignedIn  bool   `json:"signedIn"`
	SigningIn bool   `json:"signingIn"`
	DataDir   string `json:"dataDir"`
	Portable  bool   `json:"portable"`
}

func (a *App) status() (any, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.statusLocked(), nil
}

func (a *App) statusLocked() Status {
	s := Status{
		HasKey:    a.key != nil,
		SignedIn:  a.session != nil,
		SigningIn: a.cancelSignIn != nil,
		DataDir:   a.store.Dir,
		Portable:  a.store.Portable,
	}
	if a.key != nil {
		s.KeyNumber, _, _ = strings.Cut(a.key.ClientID, "-")
	}
	return s
}

// addKey reads the key file the user dropped on the setup page.
func (a *App) addKey(args struct {
	FileText string `json:"fileText"`
}) (any, error) {
	key, err := google.ParseKeyFile([]byte(args.FileText))
	if err != nil {
		return nil, err
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.key != nil && a.key.ClientID != key.ClientID {
		a.forgetSignIn() // the old sign-in belongs to the old key
	}
	a.key = &key
	return a.statusLocked(), a.saveSignIn()
}

// signIn waits until the user allows access in the browser, for up to 10 minutes.
func (a *App) signIn() (any, error) {
	a.mu.Lock()
	if a.key == nil {
		a.mu.Unlock()
		return nil, errors.New("add your Google key first")
	}
	if a.cancelSignIn != nil {
		a.mu.Unlock()
		return nil, errors.New("a sign-in is already waiting in the browser")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()
	a.cancelSignIn = cancel
	key := *a.key
	a.mu.Unlock()

	refreshToken, err := google.SignIn(ctx, key, a.desktop.openBrowser)

	a.mu.Lock()
	defer a.mu.Unlock()
	a.cancelSignIn = nil
	if err != nil {
		return nil, err
	}
	a.refreshToken = refreshToken
	a.session = google.NewSession(key, refreshToken)
	a.desktop.bringToFront() // back from the browser
	return a.statusLocked(), a.saveSignIn()
}

func (a *App) stopSignIn() (any, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.cancelSignIn != nil {
		a.cancelSignIn()
	}
	return a.statusLocked(), nil
}

// signOut forgets the sign-in on this PC and asks Google to cancel it.
func (a *App) signOut() (any, error) {
	a.mu.Lock()
	refreshToken := a.refreshToken
	a.forgetSignIn()
	err := a.saveSignIn()
	status := a.statusLocked()
	a.mu.Unlock()
	if err != nil {
		return nil, err
	}
	if refreshToken != "" {
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()
		if err := google.Revoke(ctx, refreshToken); err != nil {
			return nil, fmt.Errorf("signed out on this PC, but couldn't cancel the sign-in at Google (%w); "+
				"you can remove the app at myaccount.google.com/connections", err)
		}
	}
	return status, nil
}

func (a *App) currentSettings() (any, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.settings.State(), nil
}

// changeSetting sets one option. No value (null) means its default.
func (a *App) changeSetting(args struct {
	Name  string `json:"name"`
	Value any    `json:"value"`
}) (any, error) {
	return a.editSettings(func() error { return a.settings.Change(args.Name, args.Value) })
}

func (a *App) undoSettings() (any, error) {
	return a.editSettings(a.settings.Undo)
}

// editSettings makes a change to the settings and tells every window about it.
func (a *App) editSettings(edit func() error) (any, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	stay := a.settings.StaySignedIn()
	err := edit()
	if a.settings.StaySignedIn() != stay {
		err = errors.Join(err, a.saveSignIn())
	}
	a.tellPages("settings", a.settings.State())
	return a.settings.State(), err
}

// DataFolder is what the settings window shows about the data folder.
type DataFolder struct {
	Portable      bool   `json:"portable"`
	Dir           string `json:"dir"`
	OtherDir      string `json:"otherDir"`      // the one to switch to
	OtherHasFiles bool   `json:"otherHasFiles"` // a switch would replace them
}

func (a *App) dataFolder() (any, error) {
	other, err := a.store.Other()
	if err != nil {
		return nil, err
	}
	return DataFolder{a.store.Portable, a.store.Dir, other.Dir, other.HasFiles()}, nil
}

// switchDataFolder moves the settings and the sign-in to the other data
// folder, the portable or the normal one, and restarts the app there.
func (a *App) switchDataFolder() (any, error) {
	other, err := a.store.Other()
	if err != nil {
		return nil, err
	}
	if a.desktop.otherCopy(a.store.Dir) != 0 || a.desktop.otherCopy(other.Dir) != 0 {
		return nil, errors.New("another copy of Panfolder is running, please close it first")
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	if err := errors.Join(a.settings.SaveAtExit(), a.saveSignIn()); err != nil {
		return nil, err
	}
	if err := a.store.CopyTo(other); err != nil {
		return nil, fmt.Errorf("couldn't move your settings to %s: %w", other.Dir, err)
	}
	arguments := "-switched-to=normal"
	if other.Portable {
		arguments = "-switched-to=portable"
	}
	if a.devMode {
		arguments += " -dev"
	}
	a.switched = true
	return nil, a.desktop.restart(arguments)
}

// followOtherCopies looks once a second for changes that other running copies
// of the app saved, and takes them over.
func (a *App) followOtherCopies() {
	for range time.Tick(time.Second) {
		a.mu.Lock()
		a.follow()
		a.mu.Unlock()
	}
}

// follow takes over the settings and the sign-in other copies saved since the
// last look. The caller holds a.mu.
func (a *App) follow() {
	// The sign-in is read first: a copy that turns off Stay signed in saves the
	// setting first, so a sign-in missing for that reason is always recognized.
	saved, signInChanged := a.store.NewSignIn()
	stay := a.settings.StaySignedIn()
	if a.settings.Follow() {
		a.tellPages("settings", a.settings.State())
	}
	missingOnPurpose := saved.RefreshToken == "" && !a.settings.StaySignedIn()
	if signInChanged && saved != a.currentSignIn() && !missingOnPurpose {
		if a.cancelSignIn != nil && saved.RefreshToken != "" {
			a.cancelSignIn() // no need to wait for the browser any more
		}
		a.useSignIn(saved)
		a.tellPages("signIn", nil)
	}
	if !stay && a.settings.StaySignedIn() && a.session != nil {
		a.saveSignIn() // this copy's sign-in may be the only one
	}
}

// saveAtExit saves what waits until the app closes.
func (a *App) saveAtExit() error {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.switched {
		return nil // already saved, and nothing may be written to the old folder any more
	}
	return a.settings.SaveAtExit()
}

// list returns the items in a Drive folder, as Drive describes them. DriveID
// is set for folders in a shared drive.
func (a *App) list(args struct {
	FolderID string `json:"folderId"`
	DriveID  string `json:"driveId"`
}) (any, error) {
	return a.withDrive(func(ctx context.Context, s *google.Session) (any, error) {
		return s.List(ctx, args.FolderID, args.DriveID)
	})
}

// listSharedWithMe returns what other people shared with the user.
func (a *App) listSharedWithMe() (any, error) {
	return a.withDrive(func(ctx context.Context, s *google.Session) (any, error) {
		return s.ListSharedWithMe(ctx)
	})
}

// listSharedDrives returns the shared drives the user is a member of.
func (a *App) listSharedDrives() (any, error) {
	return a.withDrive(func(ctx context.Context, s *google.Session) (any, error) {
		return s.ListDrives(ctx)
	})
}

// startOfChanges returns where to start asking what changed on Drive.
func (a *App) startOfChanges() (any, error) {
	return a.withDrive(func(ctx context.Context, s *google.Session) (any, error) {
		return s.StartOfChanges(ctx)
	})
}

// changesSince returns what changed on Drive since a token.
func (a *App) changesSince(args struct {
	Token string `json:"token"`
}) (any, error) {
	return a.withDrive(func(ctx context.Context, s *google.Session) (any, error) {
		return s.ChangesSince(ctx, args.Token)
	})
}

// createFolder makes a new folder and returns it.
func (a *App) createFolder(args struct {
	Name     string `json:"name"`
	ParentID string `json:"parentId"`
}) (any, error) {
	return a.withDrive(func(ctx context.Context, s *google.Session) (any, error) {
		return s.CreateFolder(ctx, args.Name, args.ParentID)
	})
}

// copy copies a file into a folder and returns the copy.
func (a *App) copy(args struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	ParentID string `json:"parentId"`
}) (any, error) {
	return a.withDrive(func(ctx context.Context, s *google.Session) (any, error) {
		return s.Copy(ctx, args.ID, args.Name, args.ParentID)
	})
}

// rename gives an item a new name and returns it.
func (a *App) rename(args struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}) (any, error) {
	return a.withDrive(func(ctx context.Context, s *google.Session) (any, error) {
		return s.Rename(ctx, args.ID, args.Name)
	})
}

// move moves an item from one folder to another, keeping its ID.
func (a *App) move(args struct {
	ID     string `json:"id"`
	FromID string `json:"fromId"`
	ToID   string `json:"toId"`
}) (any, error) {
	return a.withDrive(func(ctx context.Context, s *google.Session) (any, error) {
		return s.Move(ctx, args.ID, args.FromID, args.ToID)
	})
}

// trash moves an item to Drive's trash. Nothing here deletes for good.
func (a *App) trash(args struct {
	ID string `json:"id"`
}) (any, error) {
	return a.withDrive(func(ctx context.Context, s *google.Session) (any, error) {
		return nil, s.Trash(ctx, args.ID)
	})
}

// withDrive runs Drive requests with the signed-in session. If Google no
// longer accepts the sign-in, the app forgets it, and the page then shows the
// setup page. But if another copy of the app has signed in again meanwhile, it
// carries on with that sign-in.
func (a *App) withDrive(request func(context.Context, *google.Session) (any, error)) (any, error) {
	a.mu.Lock()
	session := a.session
	a.mu.Unlock()
	if session == nil {
		return nil, errors.New("not signed in")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()
	result, err := request(ctx, session)
	if errors.Is(err, google.ErrSignedOut) {
		a.mu.Lock()
		a.follow()
		if a.session == session {
			a.forgetSignIn()
			a.saveSignIn()
		}
		signedInAgain := a.session != nil
		a.mu.Unlock()
		if signedInAgain {
			return a.withDrive(request)
		}
	}
	return result, err
}

// imageSlots limits how many images are fetched at once, so a folder full of
// pictures doesn't send hundreds of requests together.
var imageSlots = make(chan struct{}, 6)

// image fetches a thumbnail or file-type icon Drive linked to, for an <img> in
// the page: the window passes it the link and key from each address like
// https://app.invalid/image?link=…&key=… (see page.go). google.Session.Image
// accepts only Drive's image addresses and returns only plain PNG, JPEG, GIF
// or WebP pictures, which can't run scripts.
func (a *App) image(link, key string) (data []byte, contentType string, err error) {
	imageSlots <- struct{}{}
	defer func() { <-imageSlots }()
	_, err = a.withDrive(func(ctx context.Context, s *google.Session) (any, error) {
		data, contentType, err = s.Image(ctx, link, key)
		return nil, err
	})
	return data, contentType, err
}

// openInBrowser opens a Google page, such as a Drive file or the Google Cloud
// console, in the default browser. Only https addresses at google.com are
// allowed, so the page can't make Windows open anything else.
func (a *App) openInBrowser(args struct {
	URL string `json:"url"`
}) (any, error) {
	u, err := url.Parse(args.URL)
	host := ""
	if err == nil {
		host = u.Hostname()
	}
	if err != nil || u.Scheme != "https" || u.User != nil ||
		!(host == "google.com" || strings.HasSuffix(host, ".google.com")) {
		return nil, fmt.Errorf("refused to open %q: the app only opens Google pages", args.URL)
	}
	return nil, a.desktop.openBrowser(u.String())
}

// forgetSignIn drops the sign-in from memory. The caller holds a.mu.
func (a *App) forgetSignIn() {
	a.refreshToken = ""
	a.session = nil
}

// useSignIn takes a saved sign-in as this copy's own. The caller holds a.mu.
func (a *App) useSignIn(saved config.SignIn) {
	a.key = nil
	a.forgetSignIn()
	if saved.ClientID != "" {
		a.key = &google.Key{ClientID: saved.ClientID, ClientSecret: saved.ClientSecret}
	}
	if a.key != nil && saved.RefreshToken != "" {
		a.refreshToken = saved.RefreshToken
		a.session = google.NewSession(*a.key, saved.RefreshToken)
	}
}

// currentSignIn is what this copy of the app is signed in with. The caller holds a.mu.
func (a *App) currentSignIn() config.SignIn {
	signIn := config.SignIn{RefreshToken: a.refreshToken}
	if a.key != nil {
		signIn.ClientID, signIn.ClientSecret = a.key.ClientID, a.key.ClientSecret
	}
	return signIn
}

// saveSignIn writes the key, and the sign-in if the user wants to stay signed
// in. The caller holds a.mu.
func (a *App) saveSignIn() error {
	signIn := a.currentSignIn()
	if !a.settings.StaySignedIn() {
		signIn.RefreshToken = ""
	}
	return a.store.SaveSignIn(signIn)
}
