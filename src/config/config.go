// Package config keeps the app's files in its data folder: the settings and
// the saved sign-in.
//
// The data folder is a "data" folder next to the exe if one exists (portable
// mode), otherwise the user's settings folder, such as %AppData%\Panfolder.
package config

import (
	"encoding/json"
	"errors"
	"io/fs"
	"os"
)

// Store reads and writes the files in the data folder.
type Store struct {
	Dir      string // the data folder
	Portable bool   // true if Dir is the "data" folder next to the exe

	signInSeen fs.FileInfo // the saved sign-in at the last look
}

// Open finds the data folder and makes sure it exists. After a switch,
// switchedTo says which one to use: "portable" or "normal" (see switch.go).
func Open(switchedTo string) (*Store, error) {
	if portable, err := portableStore(); err == nil && switchedTo != "normal" {
		if info, err := os.Stat(portable.Dir); err == nil && info.IsDir() {
			return portable, nil
		}
	}
	normal, err := normalStore()
	if err != nil {
		return nil, err
	}
	return normal, os.MkdirAll(normal.Dir, 0o700)
}

// WebViewDir is where the web view keeps its cache.
func (s *Store) WebViewDir() string { return s.path("WebView2") }

// SignIn is what the app needs to reach Drive at the next start without asking
// again: the Google key (client ID and secret) and the refresh token, a
// long-lived pass for Drive. RefreshToken is empty when the user isn't signed
// in or chose not to stay signed in.
type SignIn struct {
	ClientID     string `json:"clientId"`
	ClientSecret string `json:"clientSecret"`
	RefreshToken string `json:"refreshToken,omitempty"`
}

const signInFile = "signin.dat"

// NewSignIn returns the saved sign-in if another copy of the app may have
// changed it: if the file was written since the last look.
func (s *Store) NewSignIn() (signIn SignIn, ok bool) {
	if !s.changed(signInFile, &s.signInSeen) {
		return signIn, false
	}
	signIn, err := s.LoadSignIn()
	if err != nil {
		s.signInSeen = nil // look again next time
	}
	return signIn, err == nil
}

// LoadSignIn reads the saved sign-in. If there is none, it returns an empty one.
func (s *Store) LoadSignIn() (SignIn, error) {
	var signIn SignIn
	data, err := s.readFile(signInFile)
	if errors.Is(err, fs.ErrNotExist) {
		return signIn, nil
	}
	if err != nil {
		return signIn, err
	}
	plain, err := unscramble(data)
	if err != nil {
		return signIn, err
	}
	return signIn, json.Unmarshal(plain, &signIn)
}

// SaveSignIn writes the sign-in, scrambled (see scramble.go).
func (s *Store) SaveSignIn(signIn SignIn) error {
	plain, err := json.Marshal(signIn)
	if err != nil {
		return err
	}
	return s.writeFile(signInFile, scramble(plain))
}
