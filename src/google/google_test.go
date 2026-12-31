package google

import (
	"context"
	"errors"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"testing"

	"golang.org/x/oauth2"
)

func TestParseKeyFile(t *testing.T) {
	key, err := ParseKeyFile([]byte(`{"installed":{"client_id":"1-a.apps.googleusercontent.com","client_secret":"s"}}`))
	if err != nil || key.ClientID != "1-a.apps.googleusercontent.com" || key.ClientSecret != "s" {
		t.Fatalf("got %+v, %v", key, err)
	}
	for _, bad := range []string{`{"web":{"client_id":"x"}}`, `{}`, `not json`} {
		if _, err := ParseKeyFile([]byte(bad)); err == nil {
			t.Errorf("accepted %s", bad)
		}
	}
}

func TestOnlyGoogleIsContacted(t *testing.T) {
	for _, address := range []string{"https://example.com/", "http://www.googleapis.com/"} {
		_, err := httpClient.Get(address)
		if err == nil || !strings.Contains(err.Error(), "only contacts Google") {
			t.Errorf("%s: want a refusal, got %v", address, err)
		}
	}
}

func TestValidID(t *testing.T) {
	for _, id := range []string{"root", "1AbC-_x9"} {
		if !validID(id) {
			t.Errorf("%q should be valid", id)
		}
	}
	for _, id := range []string{"", "a' or 'b", "a b", "a/b"} {
		if validID(id) {
			t.Errorf("%q should be invalid", id)
		}
	}
}

func TestChangesCheckIDs(t *testing.T) {
	s := &Session{} // no connection: a request would crash, so the refusal must come first
	ctx := context.Background()
	if _, err := s.Move(ctx, "a'b", "root", "x"); err == nil {
		t.Error("Move accepted a bad ID")
	}
	if _, err := s.Copy(ctx, "x", "name", "../y"); err == nil {
		t.Error("Copy accepted a bad folder ID")
	}
	if err := s.Trash(ctx, ""); err == nil {
		t.Error("Trash accepted an empty ID")
	}
}

func TestRetries(t *testing.T) {
	rateLimit := []byte(`{"error":{"errors":[{"reason":"rateLimitExceeded"}]}}`)
	cases := []struct {
		method string
		status int
		answer []byte
		want   bool
	}{
		{"GET", 503, nil, true},
		{"PATCH", 500, nil, true},
		{"POST", 500, nil, false}, // the copy may exist already
		{"POST", 429, nil, true},
		{"POST", 403, rateLimit, true},
		{"PATCH", 403, []byte(`{"error":{"message":"no permission"}}`), false},
		{"GET", 404, nil, false},
	}
	for _, c := range cases {
		if got := shouldRetry(c.method, c.status, c.answer); got != c.want {
			t.Errorf("%s %d: retry %v, want %v", c.method, c.status, got, c.want)
		}
	}
}

func TestSignInCancelledInBrowser(t *testing.T) {
	// Play the browser: check the sign-in address, then answer the way Google
	// does when the user clicks Cancel.
	openBrowser := func(authURL string) error {
		q := mustParse(t, authURL).Query()
		if !strings.HasPrefix(q.Get("redirect_uri"), "http://127.0.0.1:") || q.Get("code_challenge_method") != "S256" {
			t.Errorf("unexpected sign-in address %s", authURL)
		}
		go http.Get(q.Get("redirect_uri") + "?error=access_denied&state=" + url.QueryEscape(q.Get("state")))
		return nil
	}
	_, err := SignIn(context.Background(), Key{ClientID: "id"}, openBrowser)
	if err == nil || !strings.Contains(err.Error(), "cancelled") {
		t.Fatalf("want a cancelled sign-in, got %v", err)
	}
}

func mustParse(t *testing.T, s string) *url.URL {
	u, err := url.Parse(s)
	if err != nil {
		t.Fatal(err)
	}
	return u
}

func TestImagesOnlyFromDrive(t *testing.T) {
	s := &Session{client: httpClient}
	for _, link := range []string{
		"https://example.com/a.png",
		"http://lh3.googleusercontent.com/a=s220", // not https
		"https://user@lh3.googleusercontent.com/a=s220",
		"https://www.googleapis.com/drive/v3/files",
		"not a link",
	} {
		if _, _, err := s.Image(context.Background(), link, ""); err == nil || !strings.Contains(err.Error(), "refused") {
			t.Errorf("%s: want a refusal, got %v", link, err)
		}
	}
	for _, host := range append(thumbnailHosts, iconHost) {
		if !slices.Contains(allowedHosts, host) {
			t.Errorf("%s is missing from allowedHosts", host)
		}
	}
}

func TestOnlyPlainPictures(t *testing.T) {
	png := []byte("\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR")
	if kind, err := checkImage(png); kind != "image/png" || err != nil {
		t.Errorf("PNG: got %q, %v", kind, err)
	}
	for _, bad := range []string{
		"<html><script>alert(1)</script></html>",
		`<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`,
		"%PDF-1.7",
		"",
	} {
		if kind, err := checkImage([]byte(bad)); err == nil {
			t.Errorf("accepted %q as %s", bad, kind)
		}
	}
	if _, err := checkImage(make([]byte, maxImageSize+1)); err == nil {
		t.Error("accepted an image that's too large")
	}
}

func TestImageCacheKeepsTheNewest(t *testing.T) {
	c := &imageCache{limit: 10, images: map[string]image{}}
	c.put("a", image{data: make([]byte, 4)})
	c.put("b", image{data: make([]byte, 4)})
	c.put("", image{data: make([]byte, 1)})  // no key: not kept
	c.put("c", image{data: make([]byte, 4)}) // over the limit: "a" goes
	for key, want := range map[string]bool{"a": false, "b": true, "c": true, "": false} {
		if _, ok := c.get(key); ok != want {
			t.Errorf("%q kept: %v, want %v", key, ok, want)
		}
	}
	if c.size != 8 {
		t.Errorf("size %d, want 8", c.size)
	}
}

func TestErrorsLeaveOutTheAddress(t *testing.T) {
	failed := &url.Error{Op: "Get", URL: "https://lh3.googleusercontent.com/private-link", Err: errors.New("no such host")}
	if got := explain(failed).Error(); got != "couldn't reach Google: no such host" {
		t.Errorf("got %q", got)
	}
	signedOut := &url.Error{Op: "Get", URL: "https://www.googleapis.com/", Err: &oauth2.RetrieveError{ErrorCode: "invalid_grant"}}
	if got := explain(signedOut); got != ErrSignedOut {
		t.Errorf("got %v, want ErrSignedOut", got)
	}
}
