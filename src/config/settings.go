package config

import (
	"encoding/json"
	"errors"
	"io/fs"
	"maps"
	"reflect"
)

const settingsFile = "settings.json"

// Settings are the options the user changed, by name. The page knows all options
// with their texts and defaults (web/model/options.js). Go knows only the few it
// acts on, and treats a missing one as the default.
//
// The user chooses when they're saved:
//   - Right away: each change is saved at once, and every running copy of the app
//     follows it, so they all have the same settings.
//   - On exit: changes stay in this copy's memory until it closes. The last copy to
//     close wins.
type Settings struct {
	store   *Store
	values  map[string]any
	atStart map[string]any
	seen    fs.FileInfo // the file at the last look
}

// The options Go acts on.
const (
	saveSettings = "saveSettings" // "rightAway" or "onExit"
	staySignedIn = "staySignedIn" // save the sign-in between runs
	startAgain   = "startAgain"   // what starting the app again does: "newCopy" or "bringToFront"
)

// shared are the options that concern all copies of the app at once. They're
// saved right away, and every copy follows them, in both ways of saving.
var shared = []string{saveSettings, staySignedIn, startAgain}

// OpenSettings reads the settings. A missing or damaged file gives the defaults.
func (s *Store) OpenSettings() *Settings {
	settings := &Settings{store: s, values: map[string]any{}}
	s.changed(settingsFile, &settings.seen)
	if values, err := settings.read(); err == nil {
		settings.values = values
	}
	settings.atStart = maps.Clone(settings.values)
	return settings
}

// StaySignedIn tells whether the sign-in is saved between runs, the default.
func (s *Settings) StaySignedIn() bool { return s.values[staySignedIn] != false }

// OneCopy tells whether starting the app again only brings the running one to the front.
func (s *Settings) OneCopy() bool { return s.values[startAgain] == "bringToFront" }

func onExit(values map[string]any) bool { return values[saveSettings] == "onExit" }

// SettingsState is what the page gets.
type SettingsState struct {
	Values  map[string]any `json:"values"`
	CanUndo bool           `json:"canUndo"` // something changed since the app started
}

// State returns the settings for the page.
func (s *Settings) State() SettingsState {
	return SettingsState{Values: maps.Clone(s.values), CanUndo: !reflect.DeepEqual(s.values, s.atStart)}
}

// Change sets an option. A nil value puts it back to its default.
func (s *Settings) Change(name string, value any) error {
	s.Follow() // so what another copy saved a moment ago isn't undone
	s.values[name] = value
	if value == nil {
		delete(s.values, name)
	}
	return s.save()
}

// Undo puts back the settings this copy of the app started with.
func (s *Settings) Undo() error {
	s.values = maps.Clone(s.atStart)
	return s.save()
}

// Follow takes over what another copy of the app saved since the last look: all
// settings, or only the shared ones if that copy saves them on exit. It reports
// whether anything here changed.
func (s *Settings) Follow() bool {
	if !s.store.changed(settingsFile, &s.seen) {
		return false
	}
	file, err := s.read()
	if err != nil {
		s.seen = nil // look again next time
		return false
	}
	before := maps.Clone(s.values)
	if onExit(file) {
		copyShared(s.values, file)
	} else {
		s.values = file
	}
	return !reflect.DeepEqual(before, s.values)
}

// SaveAtExit saves everything when the app closes, if the user chose that.
func (s *Settings) SaveAtExit() error {
	s.Follow()
	if !onExit(s.values) {
		return nil // already saved
	}
	return s.write(s.values)
}

// save writes what has to be on the disk now: everything, or only the shared
// options if the rest is saved on exit.
func (s *Settings) save() error {
	if !onExit(s.values) {
		return s.write(s.values)
	}
	file, err := s.read()
	if err != nil {
		file = map[string]any{}
	}
	copyShared(file, s.values)
	return s.write(file)
}

func copyShared(to, from map[string]any) {
	for _, name := range shared {
		if value, ok := from[name]; ok {
			to[name] = value
		} else {
			delete(to, name)
		}
	}
}

func (s *Settings) read() (map[string]any, error) {
	values := map[string]any{}
	data, err := s.store.readFile(settingsFile)
	if errors.Is(err, fs.ErrNotExist) {
		return values, nil
	}
	if err == nil {
		err = json.Unmarshal(data, &values)
	}
	if err == nil && values == nil { // the file says "null"
		err = errors.New("the settings file holds no settings")
	}
	return values, err
}

func (s *Settings) write(values map[string]any) error {
	data, err := json.MarshalIndent(values, "", "  ")
	if err != nil {
		return err
	}
	return s.store.writeFile(settingsFile, data)
}
