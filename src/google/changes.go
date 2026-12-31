package google

import (
	"context"
	"encoding/json"
	"net/url"
)

// Drive keeps a list of everything that changes in it. The app reads the new
// part of that list every few seconds, to show changes made elsewhere. Reading
// it changes nothing on Drive. A token marks a place in the list.

// ChangesStart is where to start reading the list of changes.
type ChangesStart struct {
	Token     string `json:"token"`     // marks now
	MyDriveID string `json:"myDriveId"` // changes call My Drive by this ID, not "root"
}

// StartOfChanges returns the token for now.
func (s *Session) StartOfChanges(ctx context.Context) (ChangesStart, error) {
	var now struct {
		Token string `json:"startPageToken"`
	}
	var myDrive struct {
		ID string `json:"id"`
	}
	err := s.call(ctx, "GET", "changes/startPageToken", url.Values{"supportsAllDrives": {"true"}}, nil, &now)
	if err == nil {
		err = s.call(ctx, "GET", "files/root", url.Values{"fields": {"id"}}, nil, &myDrive)
	}
	return ChangesStart{now.Token, myDrive.ID}, err
}

// Changes is what changed since a token was given.
type Changes struct {
	Token   string            `json:"token"` // marks the end of these changes, for the next call
	Changes []json.RawMessage `json:"changes"`
}

// ChangesSince returns what changed since a token: for each change, which item
// it was and the folders it's in now. Items in the trash count as changed too.
func (s *Session) ChangesSince(ctx context.Context, token string) (Changes, error) {
	all := Changes{Changes: []json.RawMessage{}} // not nil, so no changes give [] rather than null
	params := url.Values{
		"pageToken":                 {token},
		"fields":                    {"nextPageToken,newStartPageToken,changes(changeType,fileId,driveId,file(parents,ownedByMe))"},
		"pageSize":                  {"1000"},
		"supportsAllDrives":         {"true"},
		"includeItemsFromAllDrives": {"true"},
	}
	for {
		var page struct {
			Changes       []json.RawMessage `json:"changes"`
			NextPageToken string            `json:"nextPageToken"`
			NewToken      string            `json:"newStartPageToken"` // only on the last page
		}
		if err := s.call(ctx, "GET", "changes", params, nil, &page); err != nil {
			return Changes{}, err
		}
		all.Changes = append(all.Changes, page.Changes...)
		if page.NextPageToken == "" {
			all.Token = page.NewToken
			return all, nil
		}
		params.Set("pageToken", page.NextPageToken)
	}
}
