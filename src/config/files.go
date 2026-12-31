package config

import (
	"bytes"
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"time"
)

// Several copies of the app may run on one data folder, so its files are read
// and written with some care: a file is always whole, and every copy can tell
// when another one changed it.

func (s *Store) path(name string) string {
	return filepath.Join(s.Dir, name)
}

func (s *Store) readFile(name string) (data []byte, err error) {
	err = retry(func() error {
		data, err = os.ReadFile(s.path(name))
		return err
	})
	return data, err
}

// writeFile replaces a file in one step: it writes a second file, makes sure
// it's on the disk, and swaps the two. So neither a crash nor a power cut can
// leave half a file. A file that already holds the data isn't written again.
func (s *Store) writeFile(name string, data []byte) error {
	if old, err := s.readFile(name); err == nil && bytes.Equal(old, data) {
		return nil
	}
	f, err := os.CreateTemp(s.Dir, name+".*.tmp") // a name of its own, in case two copies save at once
	if err != nil {
		return err
	}
	_, err = f.Write(data)
	err = errors.Join(err, f.Sync(), f.Close())
	if err == nil {
		err = retry(func() error { return os.Rename(f.Name(), s.path(name)) })
	}
	if err != nil {
		os.Remove(f.Name())
	}
	return err
}

// retry runs a file operation again if it fails, for up to a fifth of a second.
// Windows refuses to replace a file at the moment another copy of the app reads
// it, and to read it while it's being replaced.
func retry(operation func() error) error {
	var err error
	for range 20 {
		if err = operation(); err == nil || errors.Is(err, fs.ErrNotExist) {
			return err
		}
		time.Sleep(10 * time.Millisecond)
	}
	return err
}

// changed reports whether a file was written since the last look at it, which
// seen remembers. It only asks for the file's time and size, so it costs next to
// nothing.
func (s *Store) changed(name string, seen *fs.FileInfo) bool {
	info, err := os.Stat(s.path(name))
	if err != nil {
		return false // there's no such file yet, or it's being replaced right now
	}
	last := *seen
	*seen = info
	return last == nil || !info.ModTime().Equal(last.ModTime()) || info.Size() != last.Size()
}
