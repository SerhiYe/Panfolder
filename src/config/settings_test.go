package config

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"sync"
	"testing"
	"time"
)

type values = map[string]any

func change(t *testing.T, s *Settings, name string, value any) {
	t.Helper()
	if err := s.Change(name, value); err != nil {
		t.Fatal(err)
	}
}

func check(t *testing.T, what string, got, want values) {
	t.Helper()
	if !reflect.DeepEqual(got, want) {
		t.Errorf("%s: got %v, want %v", what, got, want)
	}
}

func onDisk(t *testing.T, dir string) values {
	t.Helper()
	data, err := os.ReadFile(filepath.Join(dir, settingsFile))
	if err != nil {
		t.Fatal(err)
	}
	var saved values
	if err := json.Unmarshal(data, &saved); err != nil {
		t.Fatal(err)
	}
	return saved
}

func TestRightAwayKeepsAllCopiesTheSame(t *testing.T) {
	dir := t.TempDir()
	first := (&Store{Dir: dir}).OpenSettings()
	second := (&Store{Dir: dir}).OpenSettings()
	if !first.StaySignedIn() || first.State().CanUndo {
		t.Error("without a file, the defaults should hold")
	}

	change(t, first, "dateFormat", "YYYY")
	change(t, second, staySignedIn, false) // before it had a look at the other change
	want := values{"dateFormat": "YYYY", staySignedIn: false}
	check(t, "on the disk", onDisk(t, dir), want)
	check(t, "in the second copy", second.values, want)
	if !first.Follow() || first.Follow() {
		t.Error("the first copy should notice the change, once")
	}
	check(t, "in the first copy", first.values, want)

	change(t, first, "dateFormat", nil)
	check(t, "after going back to the default", onDisk(t, dir), values{staySignedIn: false})
	if err := first.Undo(); err != nil {
		t.Fatal(err)
	}
	check(t, "after Undo", onDisk(t, dir), values{})
}

func TestOnExitTheLastCopyToCloseWins(t *testing.T) {
	dir := t.TempDir()
	first := (&Store{Dir: dir}).OpenSettings()
	second := (&Store{Dir: dir}).OpenSettings()
	change(t, first, "dateFormat", "YYYY")
	change(t, first, saveSettings, "onExit")
	second.Follow()

	change(t, first, "dateFormat", "a mess")
	if second.Follow() {
		t.Error("changes should stay in the copy they were made in")
	}
	change(t, first, staySignedIn, false)
	second.Follow()
	if second.StaySignedIn() {
		t.Error("shared options should reach every copy")
	}

	third := (&Store{Dir: dir}).OpenSettings() // starts from what's on the disk, not from the mess
	for _, s := range []*Settings{first, third} {
		if err := s.SaveAtExit(); err != nil {
			t.Fatal(err)
		}
	}
	check(t, "after the third copy closed last", onDisk(t, dir),
		values{saveSettings: "onExit", staySignedIn: false, "dateFormat": "YYYY"})

	change(t, first, saveSettings, nil) // back to right away: everything is saved, and followed
	third.Follow()
	check(t, "back to right away", third.values, first.values)
	check(t, "back to right away, on the disk", onDisk(t, dir), values{staySignedIn: false, "dateFormat": "a mess"})
}

func TestADamagedFileGivesTheDefaults(t *testing.T) {
	for _, content := range []string{"", "null", "{\"dateFormat\":", "[1]"} {
		dir := t.TempDir()
		if err := os.WriteFile(filepath.Join(dir, settingsFile), []byte(content), 0o600); err != nil {
			t.Fatal(err)
		}
		s := (&Store{Dir: dir}).OpenSettings()
		check(t, fmt.Sprintf("a file with %q", content), s.values, values{})
		change(t, s, "dateFormat", "YYYY")
		check(t, "the repaired file", onDisk(t, dir), values{"dateFormat": "YYYY"})
	}
}

func TestSavingWhileOtherCopiesRead(t *testing.T) {
	s := &Store{Dir: t.TempDir()}
	content := func(i int) []byte { return []byte(fmt.Sprintf("%d %s end", i, strings.Repeat("x", 3000))) }
	if err := s.writeFile("file", content(0)); err != nil {
		t.Fatal(err)
	}
	var copies sync.WaitGroup
	for range 3 { // each looks far more often than a running copy of the app does
		copies.Go(func() {
			for i := range 100 {
				data, err := s.readFile("file")
				if err != nil || !strings.HasSuffix(string(data), " end") {
					t.Errorf("read %d bytes, %v", len(data), err)
				}
				if err := s.writeFile("file", content(i)); err != nil {
					t.Errorf("couldn't save: %v", err)
				}
				time.Sleep(time.Millisecond)
			}
		})
	}
	copies.Wait()
	if files, _ := os.ReadDir(s.Dir); len(files) != 1 {
		t.Errorf("files left behind: %v", files)
	}
}
