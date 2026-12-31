package google

import (
	"context"
	"io"
	"net/http"
	"strings"
	"testing"
)

// fakeDrive answers requests in place of Google.
type fakeDrive func(req *http.Request) string

func (f fakeDrive) RoundTrip(req *http.Request) (*http.Response, error) {
	return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(f(req))), Request: req}, nil
}

func TestChangesSinceReadsEveryPage(t *testing.T) {
	s := &Session{client: &http.Client{Transport: fakeDrive(func(req *http.Request) string {
		if req.Method != "GET" || req.URL.Path != "/drive/v3/changes" {
			t.Errorf("unexpected request %s %s", req.Method, req.URL)
		}
		switch token := req.URL.Query().Get("pageToken"); token {
		case "10":
			return `{"changes":[{"fileId":"a"}],"nextPageToken":"11"}`
		case "11":
			return `{"changes":[{"fileId":"b"}],"newStartPageToken":"12"}`
		default: // nothing new
			return `{"changes":[],"newStartPageToken":"` + token + `"}`
		}
	})}}
	got, err := s.ChangesSince(context.Background(), "10")
	if err != nil || len(got.Changes) != 2 || got.Token != "12" {
		t.Errorf("got %d changes, token %q, %v", len(got.Changes), got.Token, err)
	}
	got, err = s.ChangesSince(context.Background(), "12")
	if err != nil || got.Changes == nil || len(got.Changes) != 0 || got.Token != "12" {
		t.Errorf("nothing new: got %v, token %q, %v", got.Changes, got.Token, err)
	}
}

func TestStartOfChanges(t *testing.T) {
	s := &Session{client: &http.Client{Transport: fakeDrive(func(req *http.Request) string {
		return map[string]string{
			"/drive/v3/changes/startPageToken": `{"startPageToken":"10"}`,
			"/drive/v3/files/root":             `{"id":"my-drive"}`,
		}[req.URL.Path]
	})}}
	if got, err := s.StartOfChanges(context.Background()); err != nil || got != (ChangesStart{"10", "my-drive"}) {
		t.Errorf("got %+v, %v", got, err)
	}
}
