package google

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"net"
	"net/http"
	"net/url"
	"strings"

	"golang.org/x/oauth2"
)

// driveScope is full Drive access. The app needs it to move and rename files
// it didn't create itself.
const driveScope = "https://www.googleapis.com/auth/drive"

var endpoint = oauth2.Endpoint{
	AuthURL:   "https://accounts.google.com/o/oauth2/v2/auth", // opened in the browser
	TokenURL:  "https://oauth2.googleapis.com/token",
	AuthStyle: oauth2.AuthStyleInParams,
}

const revokeURL = "https://oauth2.googleapis.com/revoke"

// ErrSignedOut means Google no longer accepts the saved sign-in: the user
// cancelled it, or it went unused for six months.
var ErrSignedOut = errors.New("your sign-in has expired or was cancelled, please sign in again")

// Key is the user's own Google key: the client ID and secret from the JSON file
// Google gives when you create a "Desktop app" client.
type Key struct {
	ClientID     string
	ClientSecret string
}

// ParseKeyFile reads the JSON file downloaded from Google Cloud.
func ParseKeyFile(data []byte) (Key, error) {
	type client struct {
		ClientID     string `json:"client_id"`
		ClientSecret string `json:"client_secret"`
	}
	var file struct {
		Installed *client `json:"installed"` // a Desktop app key
		Web       *client `json:"web"`       // a Web application key
	}
	if err := json.Unmarshal(data, &file); err != nil {
		return Key{}, errors.New("this isn't a Google key file (it should be a .json file from Google Cloud)")
	}
	switch {
	case file.Installed != nil && file.Installed.ClientID != "":
		return Key{file.Installed.ClientID, file.Installed.ClientSecret}, nil
	case file.Web != nil:
		return Key{}, errors.New(`this key is for a web application; create a "Desktop app" key instead`)
	default:
		return Key{}, errors.New("this file doesn't contain a Google key")
	}
}

func (k Key) config(redirectURL string) *oauth2.Config {
	return &oauth2.Config{
		ClientID:     k.ClientID,
		ClientSecret: k.ClientSecret,
		Endpoint:     endpoint,
		RedirectURL:  redirectURL,
		Scopes:       []string{driveScope},
	}
}

// withClient makes the oauth2 library use our Google-only HTTP client.
func withClient(ctx context.Context) context.Context {
	return context.WithValue(ctx, oauth2.HTTPClient, httpClient)
}

// SignIn opens Google's sign-in page in the default browser and waits until
// the user allows access, or ctx is cancelled. Google sends its answer to a
// temporary address on this PC (127.0.0.1 with a random port), which closes
// as soon as the answer arrives. It returns the refresh token: a long-lived
// pass for Drive, which Google always gives to desktop apps.
func SignIn(ctx context.Context, key Key, openBrowser func(url string) error) (string, error) {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return "", err
	}
	defer listener.Close()

	conf := key.config("http://" + listener.Addr().String() + "/")
	// PKCE: a one-time secret that proves the answer is for this app.
	verifier := oauth2.GenerateVerifier()
	// state: a random value that proves the answer belongs to this sign-in.
	state := oauth2.GenerateVerifier()

	type answer struct {
		code string
		err  error
	}
	answers := make(chan answer, 1)
	server := &http.Server{Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		if r.URL.Path != "/" || q.Get("state") != state {
			http.NotFound(w, r) // not Google's answer to this sign-in
			return
		}
		var a answer
		switch {
		case q.Get("code") != "":
			a.code = q.Get("code")
			writeBrowserPage(w, "You're signed in", "Panfolder is ready. You can close this tab.")
		case q.Get("error") == "access_denied":
			a.err = errors.New("sign-in was cancelled in the browser")
			writeBrowserPage(w, "Sign-in cancelled", "You can close this tab.")
		default:
			a.err = fmt.Errorf("Google refused the sign-in: %s", q.Get("error"))
			writeBrowserPage(w, "Sign-in failed", "Google said: "+q.Get("error"))
		}
		select {
		case answers <- a:
		default: // an answer already arrived
		}
	})}
	go server.Serve(listener)
	defer server.Close()

	authURL := conf.AuthCodeURL(state, oauth2.AccessTypeOffline, oauth2.S256ChallengeOption(verifier))
	if err := openBrowser(authURL); err != nil {
		return "", err
	}

	select {
	case <-ctx.Done():
		return "", errors.New("sign-in was cancelled")
	case a := <-answers:
		if a.err != nil {
			return "", a.err
		}
		token, err := conf.Exchange(withClient(ctx), a.code, oauth2.VerifierOption(verifier))
		if err != nil {
			return "", fmt.Errorf("couldn't finish signing in: %w", err)
		}
		if token.RefreshToken == "" {
			return "", errors.New("Google didn't return a refresh token")
		}
		return token.RefreshToken, nil
	}
}

// writeBrowserPage shows a short message in the browser tab that sign-in used,
// in the app's dark colors. A web page can't close a tab it didn't open, so the
// user closes it.
func writeBrowserPage(w http.ResponseWriter, title, text string) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	fmt.Fprintf(w, `<!doctype html><meta charset="utf-8"><title>%s</title>
<body style="color-scheme: dark; background: #1f1f1f; color: #d6d6d6; font: 16px 'Segoe UI', system-ui; margin: 3em">
<h1 style="font-weight: 600">%s</h1><p>%s</p>`,
		html.EscapeString(title), html.EscapeString(title), html.EscapeString(text))
}

// Revoke tells Google to cancel the refresh token, so it can't be used again.
func Revoke(ctx context.Context, refreshToken string) error {
	form := url.Values{"token": {refreshToken}}
	req, err := http.NewRequestWithContext(ctx, "POST", revokeURL, strings.NewReader(form.Encode()))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := httpClient.Do(req)
	if err != nil {
		return explain(err)
	}
	resp.Body.Close()
	// 400 means Google had already cancelled it, which is fine too.
	if resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusBadRequest {
		return fmt.Errorf("Google answered %s", resp.Status)
	}
	return nil
}
