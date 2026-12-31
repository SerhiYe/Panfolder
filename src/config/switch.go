package config

import (
	"bytes"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"time"
)

// Switching between the normal and the portable data folder takes two copies of
// the app, because the web view keeps its cache in the folder open: the running
// copy copies the settings and the sign-in to the other folder (CopyTo) and starts
// the app again, and that new copy cleans up the old folder (RemoveOld).

// moved are the files that move. The web view's cache starts anew.
var moved = []string{settingsFile, signInFile}

// Other returns the data folder that's not in use: the normal one in portable
// mode, and the other way around.
func (s *Store) Other() (*Store, error) {
	if s.Portable {
		return normalStore()
	}
	return portableStore()
}

// HasFiles tells whether the folder holds settings or a sign-in already.
func (s *Store) HasFiles() bool {
	for _, name := range moved {
		if _, err := os.Stat(s.path(name)); err == nil {
			return true
		}
	}
	return false
}

// CopyTo copies the settings and the sign-in to another data folder, replacing
// what's there. If it can't, it removes a folder it has just made, because a
// "data" folder next to the exe turns on portable mode.
func (s *Store) CopyTo(other *Store) error {
	_, err := os.Stat(other.Dir)
	isNew := errors.Is(err, fs.ErrNotExist)
	err = os.MkdirAll(other.Dir, 0o700)
	for _, name := range moved {
		if err == nil {
			err = s.copyFile(name, other)
		}
	}
	if err != nil && isNew {
		os.RemoveAll(other.Dir)
	}
	return err
}

func (s *Store) copyFile(name string, other *Store) error {
	data, err := s.readFile(name)
	if errors.Is(err, fs.ErrNotExist) { // so there mustn't be one in the other folder either
		if err = os.Remove(other.path(name)); errors.Is(err, fs.ErrNotExist) {
			return nil
		}
		return err
	}
	if err != nil {
		return err
	}
	return other.writeFile(name, data)
}

// RemoveOld deletes the app's files from the data folder it has just switched
// from, and the folder itself if nothing else is in it. It waits up to 15
// seconds for the old copy of the app to close. Files that didn't make it to
// this folder are never deleted.
func (s *Store) RemoveOld() error {
	old, err := s.Other()
	if err != nil {
		return err
	}
	for _, name := range moved {
		was, err := old.readFile(name)
		if errors.Is(err, fs.ErrNotExist) {
			continue
		}
		if is, _ := s.readFile(name); err != nil || !bytes.Equal(was, is) {
			return fmt.Errorf("%s in %s isn't the same as in %s", name, old.Dir, s.Dir)
		}
	}
	for _, name := range moved {
		os.Remove(old.path(name))
	}
	for range 60 {
		os.Remove(old.path("debug.log"))
		os.RemoveAll(old.WebViewDir())
		if err = os.Remove(old.Dir); err == nil || errors.Is(err, fs.ErrNotExist) { // works only on an empty folder
			return nil
		}
		time.Sleep(250 * time.Millisecond)
	}
	return err
}

func portableStore() (*Store, error) {
	exe, err := os.Executable()
	return &Store{Dir: filepath.Join(filepath.Dir(exe), "data"), Portable: true}, err
}

func normalStore() (*Store, error) {
	base, err := os.UserConfigDir() // %AppData% on Windows
	return &Store{Dir: filepath.Join(base, "Panfolder")}, err
}
