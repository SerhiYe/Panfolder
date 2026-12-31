// Package google signs in to Google and makes the Drive calls the app uses.
// It's the only Go package that knows about Google.
package google

import (
	"fmt"
	"net/http"
	"slices"
	"time"
)

// allowedHosts are the only internet addresses this package contacts, and no
// other part of the app contacts any. This is the one place that enforces it:
// every request goes through httpClient, which refuses any other address before
// connecting.
var allowedHosts = []string{
	"oauth2.googleapis.com", // sign-in: getting, renewing and cancelling passes
	"www.googleapis.com",    // the Drive API
	// Drive's thumbnails and file-type icons (see images.go)
	"lh3.googleusercontent.com", "lh4.googleusercontent.com", "lh5.googleusercontent.com", "lh6.googleusercontent.com",
	"drive-thirdparty.googleusercontent.com",
}

var httpClient = &http.Client{
	Transport: googleOnly{http.DefaultTransport},
	Timeout:   2 * time.Minute,
}

type googleOnly struct{ next http.RoundTripper }

func (t googleOnly) RoundTrip(req *http.Request) (*http.Response, error) {
	if req.URL.Scheme != "https" || !slices.Contains(allowedHosts, req.URL.Hostname()) {
		return nil, fmt.Errorf("refused to contact %s: the app only contacts Google", req.URL.Host)
	}
	return t.next.RoundTrip(req)
}
