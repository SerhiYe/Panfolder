package google

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/rand/v2"
	"net/http"
	"net/url"
	"strings"
	"time"

	"golang.org/x/oauth2"
)

const driveAPI = "https://www.googleapis.com/drive/v3/"

// fileFields are the details the app asks Drive for, for each item.
const fileFields = "id,name,mimeType,size,modifiedTime,createdTime,driveId," +
	"owners(displayName,emailAddress,me),shared,thumbnailLink,iconLink,webViewLink,parents," +
	"capabilities(canRename,canTrash,canMoveItemWithinDrive,canAddChildren,canCopy)," +
	"shortcutDetails(targetId,targetMimeType)"

// Session is a signed-in connection to Drive. It's safe to use from several
// goroutines at once.
type Session struct {
	client *http.Client // adds the sign-in to each request and renews it when needed
}

// NewSession starts a session from a refresh token. The first request gets a
// fresh one-hour pass from Google; later ones renew it when it runs out.
func NewSession(key Key, refreshToken string) *Session {
	ctx := withClient(context.Background())
	tokens := key.config("").TokenSource(ctx, &oauth2.Token{RefreshToken: refreshToken})
	return &Session{client: oauth2.NewClient(ctx, tokens)}
}

// List returns everything in a folder, except items in the trash. For a
// folder in a shared drive, driveID names the drive; otherwise it's empty.
func (s *Session) List(ctx context.Context, folderID, driveID string) ([]json.RawMessage, error) {
	if !validID(folderID) || driveID != "" && !validID(driveID) {
		return nil, fmt.Errorf("%q isn't a valid Drive folder ID", folderID)
	}
	params := searchParams(fmt.Sprintf("'%s' in parents and trashed=false", folderID))
	if driveID != "" {
		params.Set("corpora", "drive") // search that shared drive, as Google's guide says
		params.Set("driveId", driveID)
	}
	return s.listAll(ctx, "files", params)
}

// ListSharedWithMe returns the items other people shared with the user.
func (s *Session) ListSharedWithMe(ctx context.Context) ([]json.RawMessage, error) {
	return s.listAll(ctx, "files", searchParams("sharedWithMe=true and trashed=false"))
}

// ListDrives returns the shared drives the user is a member of.
func (s *Session) ListDrives(ctx context.Context) ([]json.RawMessage, error) {
	params := url.Values{"fields": {"nextPageToken,drives(id,name,createdTime)"}, "pageSize": {"100"}}
	return s.listAll(ctx, "drives", params)
}

// CreateFolder makes a new folder inside parentID and returns it.
func (s *Session) CreateFolder(ctx context.Context, name, parentID string) (json.RawMessage, error) {
	body := map[string]any{"name": name, "mimeType": "application/vnd.google-apps.folder", "parents": []string{parentID}}
	return s.change(ctx, "POST", "files", nil, body, parentID)
}

// Copy copies a file into a folder, on Google's servers, and returns the copy.
// The copy gets a new ID. Drive can't copy folders; the page makes them anew.
func (s *Session) Copy(ctx context.Context, fileID, name, parentID string) (json.RawMessage, error) {
	body := map[string]any{"name": name, "parents": []string{parentID}}
	return s.change(ctx, "POST", "files/"+fileID+"/copy", nil, body, fileID, parentID)
}

// Rename gives an item a new name. Its ID stays the same.
func (s *Session) Rename(ctx context.Context, id, name string) (json.RawMessage, error) {
	return s.change(ctx, "PATCH", "files/"+id, nil, map[string]any{"name": name}, id)
}

// Move moves an item from one folder to another. Its ID stays the same, so
// links to it keep working.
func (s *Session) Move(ctx context.Context, id, fromID, toID string) (json.RawMessage, error) {
	params := url.Values{"addParents": {toID}, "removeParents": {fromID}}
	return s.change(ctx, "PATCH", "files/"+id, params, map[string]any{}, id, fromID, toID)
}

// Trash moves an item to the trash, where the user can restore it for 30 days.
func (s *Session) Trash(ctx context.Context, id string) error {
	_, err := s.change(ctx, "PATCH", "files/"+id, nil, map[string]any{"trashed": true}, id)
	return err
}

// change sends a request that changes one item, after checking the IDs it
// uses, and returns the item as it is afterwards.
func (s *Session) change(ctx context.Context, method, path string, params url.Values, body any, ids ...string) (json.RawMessage, error) {
	for _, id := range ids {
		if !validID(id) {
			return nil, fmt.Errorf("%q isn't a valid Drive ID", id)
		}
	}
	if params == nil {
		params = url.Values{}
	}
	params.Set("fields", fileFields)
	params.Set("supportsAllDrives", "true")
	var item json.RawMessage
	err := s.call(ctx, method, path, params, body, &item)
	return item, err
}

// searchParams asks for the files that match a search query, including those
// in shared drives.
func searchParams(query string) url.Values {
	return url.Values{
		"q":                         {query},
		"fields":                    {"nextPageToken,files(" + fileFields + ")"},
		"pageSize":                  {"1000"},
		"supportsAllDrives":         {"true"},
		"includeItemsFromAllDrives": {"true"},
	}
}

// listAll gets a list of files or shared drives. Drive sends it a page at a
// time, so this asks until it has every item.
func (s *Session) listAll(ctx context.Context, path string, params url.Values) ([]json.RawMessage, error) {
	all := []json.RawMessage{} // not nil, so an empty folder gives [] rather than null
	for {
		var page struct {
			NextPageToken string            `json:"nextPageToken"`
			Files         []json.RawMessage `json:"files"`  // in answers about files
			Drives        []json.RawMessage `json:"drives"` // in answers about shared drives
		}
		if err := s.call(ctx, "GET", path, params, nil, &page); err != nil {
			return nil, err
		}
		all = append(append(all, page.Files...), page.Drives...)
		if page.NextPageToken == "" {
			return all, nil
		}
		params.Set("pageToken", page.NextPageToken)
	}
}

// validID checks that a Drive ID has only the characters Drive uses, so it
// can't change the meaning of a search query.
func validID(id string) bool {
	if id == "" {
		return false
	}
	for _, c := range id {
		if !(c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' || c >= '0' && c <= '9' || c == '-' || c == '_') {
			return false
		}
	}
	return true
}

// call sends one Drive API request and decodes the answer into result. When
// Google says it's busy or the app is going too fast, it waits and tries
// again, waiting twice as long each time.
func (s *Session) call(ctx context.Context, method, path string, params url.Values, body, result any) error {
	var bodyJSON []byte
	if body != nil {
		var err error
		if bodyJSON, err = json.Marshal(body); err != nil {
			return err
		}
	}
	wait := time.Second
	for attempt := 1; ; attempt++ {
		req, err := http.NewRequestWithContext(ctx, method, driveAPI+path+"?"+params.Encode(), bytes.NewReader(bodyJSON))
		if err != nil {
			return err
		}
		if body != nil {
			req.Header.Set("Content-Type", "application/json")
		}
		resp, err := s.client.Do(req)
		if err != nil {
			return explain(err)
		}
		answer, err := io.ReadAll(resp.Body)
		resp.Body.Close()
		if err != nil {
			return err
		}
		if resp.StatusCode < 300 {
			if result == nil {
				return nil
			}
			return json.Unmarshal(answer, result)
		}
		if attempt == 6 || !shouldRetry(method, resp.StatusCode, answer) {
			return driveError(resp.Status, answer)
		}
		select {
		case <-time.After(wait + rand.N(wait/2)):
			wait *= 2
		case <-ctx.Done():
			return ctx.Err()
		}
	}
}

// shouldRetry tells whether a failed request is worth trying again later.
// Requests that make something (POST) are tried again only when Google said
// the app went too fast: after a server error, the first try may have worked,
// and another would make a second copy.
func shouldRetry(method string, status int, answer []byte) bool {
	switch status {
	case 429:
		return true
	case 403: // Drive also uses 403 for "too many requests"
		return strings.Contains(strings.ToLower(string(answer)), "ratelimitexceeded")
	case 500, 502, 503, 504:
		return method != "POST"
	}
	return false
}

// driveError turns Drive's error answer into a readable error.
func driveError(status string, answer []byte) error {
	var e struct {
		Error struct {
			Message string `json:"message"`
		} `json:"error"`
	}
	if json.Unmarshal(answer, &e) == nil && e.Error.Message != "" {
		return fmt.Errorf("Drive: %s", e.Error.Message)
	}
	return fmt.Errorf("Drive answered %s", status)
}

// explain turns a failed request into an error for the user: ErrSignedOut if
// Google no longer accepts the refresh token, or else why Google couldn't be
// reached. It leaves out the address, which can be a private link to a picture.
func explain(err error) error {
	var re *oauth2.RetrieveError
	if errors.As(err, &re) && re.ErrorCode == "invalid_grant" {
		return ErrSignedOut
	}
	var failed *url.Error
	if errors.As(err, &failed) {
		return fmt.Errorf("couldn't reach Google: %w", failed.Err)
	}
	return err
}
