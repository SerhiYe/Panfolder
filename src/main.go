// Panfolder is a two-panel file manager with cloud support.
//
// This file starts the app. The windows (window_windows.go) show the pages made
// from the files in web/, and the pages call the functions in api.go.
package main

import (
	"flag"
	"io"
	"log"
	"os"
	"path/filepath"

	"panfolder/config"
)

func main() {
	devMode := flag.Bool("dev", false, "developer mode: turns on the web view's developer tools (F12) "+
		"and writes debug.log in the data folder")
	switchedTo := flag.String("switched-to", "", "for the app itself, when it restarts after a switch: the data folder "+
		"to use, \"portable\" or \"normal\". Removes the app's files from the other one")
	flag.Parse()

	store, err := config.Open(*switchedTo)
	if err != nil {
		showError("Couldn't open the app's data folder: " + err.Error())
		return
	}
	app := newApp(store, desktop{openBrowser, bringToFront, tellPages, openSettings, closeSettings, otherCopy, restart})
	app.devMode = *devMode
	if app.settings.OneCopy() && showOtherCopy(store.Dir) {
		return
	}
	startLog(store.Dir, *devMode)
	go app.followOtherCopies()
	if *switchedTo != "" {
		go removeOldData(store)
	}
	if err := runWindows(app); err != nil {
		showError(err.Error())
	}
	if err := app.saveAtExit(); err != nil {
		showError("Couldn't save your settings: " + err.Error())
	}
}

// removeOldData cleans up after a switch of the data folder.
func removeOldData(store *config.Store) {
	err := store.RemoveOld()
	if err == nil {
		return
	}
	log.Printf("couldn't remove the old data folder: %v", err)
	if old, _ := store.Other(); old.Portable { // while it's there, the app starts in portable mode
		showError("Panfolder now keeps its data in " + store.Dir + ", but it couldn't remove the old folder:\n\n" +
			old.Dir + "\n\nPlease delete or rename that folder yourself. Otherwise Panfolder uses it again at the next start.")
	}
}

// startLog sends log messages to debug.log in developer mode, and nowhere
// otherwise. The log never holds file contents or sign-in details.
func startLog(dataDir string, devMode bool) {
	log.SetOutput(io.Discard)
	if devMode {
		if f, err := os.Create(filepath.Join(dataDir, "debug.log")); err == nil {
			log.SetOutput(f)
		}
	}
}
