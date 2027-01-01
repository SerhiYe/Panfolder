package main

import (
	"slices"
	"strings"
	"testing"

	"panfolder/config"
)

func TestPageFileServesOnlyTheAppsOwnFiles(t *testing.T) {
	for _, address := range []string{"https://app.invalid/", "https://app.invalid/app.js"} {
		if _, headers, ok := pageFile(address); !ok || strings.HasPrefix(headers, "Content-Type: \n") {
			t.Errorf("%s should be served with its type, not %q", address, headers)
		}
	}
	for _, address := range []string{
		"https://example.com/", "http://app.invalid/", "https://app.invalid.example.com/",
		"https://app.invalid/missing.js", "https://app.invalid/../main.go",
	} {
		if _, _, ok := pageFile(address); ok {
			t.Errorf("%s should be refused", address)
		}
	}
}

func TestPagesCantOpenWindows(t *testing.T) {
	_, headers, _ := pageFile(pageOrigin + "/")
	if !strings.Contains(headers, "; sandbox ") || strings.Contains(headers, "allow-popups") {
		t.Errorf("the page could open other windows: %q", headers)
	}
}

func TestImageLink(t *testing.T) {
	link, key, ok := imageLink("https://app.invalid/image?link=https%3A%2F%2Flh3.googleusercontent.com%2Fa%3Ds220&key=f1%3A2026%3A186")
	if !ok || link != "https://lh3.googleusercontent.com/a=s220" || key != "f1:2026:186" {
		t.Errorf("got %q, %q, %v", link, key, ok)
	}
	for _, address := range []string{
		"https://app.invalid/image", "https://app.invalid/image?link=", "https://example.com/image?link=x",
		"https://app.invalid/images?link=x",
	} {
		if _, _, ok := imageLink(address); ok {
			t.Errorf("%s isn't an image address", address)
		}
	}
	if headers := imageHeaders("image/png"); !strings.Contains(headers, "sandbox") || !strings.Contains(headers, "nosniff") {
		t.Errorf("images must be sent with sandbox and nosniff: %q", headers)
	}
}

func TestOpenInBrowserOpensOnlyGooglePages(t *testing.T) {
	var opened []string
	a := &App{desktop: desktop{openBrowser: func(address string) error { opened = append(opened, address); return nil }}}
	allowed := []string{"https://drive.google.com/file/d/x/view", "https://console.cloud.google.com/apis"}
	refused := []string{
		"http://drive.google.com/", "https://example.com/", "https://drive.google.com.example.com/",
		"https://drive.google.com@example.com/", "file:///notepad.exe", "ms-settings:",
	}
	for _, address := range append(allowed, refused...) {
		a.openInBrowser(struct {
			URL string `json:"url"`
		}{address})
	}
	if strings.Join(opened, " ") != strings.Join(allowed, " ") {
		t.Fatalf("opened %v, want only %v", opened, allowed)
	}
}

func TestPageCanCallOnlyListedFunctions(t *testing.T) {
	a := newApp(&config.Store{Dir: t.TempDir()}, desktop{})
	reply := a.handleMessage(`{"id":7,"name":"deleteForever","args":{}}`)
	if !strings.Contains(reply, `"reply":7`) || !strings.Contains(reply, "unknown function") {
		t.Fatalf("got %s", reply)
	}
}

// signedInCopy is a running copy of the app, signed in with a pass. It notes
// the events it sends to its pages.
func signedInCopy(t *testing.T, dir, pass string) (a *App, events *[]string) {
	t.Helper()
	events = new([]string)
	note := func(message string) { *events = append(*events, message) }
	a = newApp(&config.Store{Dir: dir}, desktop{tellPages: note})
	signInWith(t, a, pass)
	return a, events
}

func signInWith(t *testing.T, a *App, pass string) {
	t.Helper()
	a.useSignIn(config.SignIn{ClientID: "id", ClientSecret: "secret", RefreshToken: pass})
	if err := a.saveSignIn(); err != nil {
		t.Fatal(err)
	}
}

func TestCopiesFollowANewSignIn(t *testing.T) {
	dir := t.TempDir()
	first, _ := signedInCopy(t, dir, "old pass")
	second, events := signedInCopy(t, dir, "old pass")

	signInWith(t, first, "") // signs out
	second.follow()
	if second.session != nil {
		t.Error("the second copy should be signed out too")
	}
	signInWith(t, first, "a new pass")
	second.follow()
	if second.session == nil || second.refreshToken != "a new pass" {
		t.Errorf("the second copy should use the new sign-in, not %q", second.refreshToken)
	}
	if want := `{"data":null,"event":"signIn"}`; !slices.Equal(*events, []string{want, want}) {
		t.Errorf("the page should hear of both changes: %q", *events)
	}
	if saved, err := first.store.LoadSignIn(); err != nil || saved.RefreshToken != "a new pass" {
		t.Errorf("the saved sign-in should stay: %+v, %v", saved, err)
	}
}

func TestTurningOffStaySignedInSignsNoCopyOut(t *testing.T) {
	dir := t.TempDir()
	first, _ := signedInCopy(t, dir, "pass")
	second, _ := signedInCopy(t, dir, "pass")
	change := func(message string) {
		if reply := first.handleMessage(message); strings.Contains(reply, "error") {
			t.Fatal(reply)
		}
		second.follow()
		if first.session == nil || second.session == nil {
			t.Fatalf("both copies should stay signed in after %s", message)
		}
	}
	savedPass := func() string {
		saved, err := first.store.LoadSignIn()
		if err != nil {
			t.Fatal(err)
		}
		return saved.RefreshToken
	}

	change(`{"id":1,"name":"changeSetting","args":{"name":"staySignedIn","value":false}}`)
	if savedPass() != "" {
		t.Error("the pass shouldn't be on the disk any more")
	}
	change(`{"id":2,"name":"changeSetting","args":{"name":"staySignedIn","value":null}}`)
	if savedPass() != "pass" {
		t.Error("the pass should be saved again")
	}
}
