package config

import (
	"bytes"
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"testing"
)

func TestScrambleHidesTokenAndRoundTrips(t *testing.T) {
	plain := []byte(`{"refreshToken":"1//secret-token"}`)
	scrambled := scramble(plain)
	if bytes.Contains(scrambled, []byte("secret")) || bytes.Contains(scrambled, []byte("1//")) {
		t.Fatalf("the scrambled file still shows the token: %s", scrambled)
	}
	back, err := unscramble(scrambled)
	if err != nil || !bytes.Equal(back, plain) {
		t.Fatalf("unscramble gave %q, %v", back, err)
	}
}

func TestStoreSavesTheSignIn(t *testing.T) {
	s := &Store{Dir: t.TempDir()}
	want := SignIn{ClientID: "id", ClientSecret: "secret", RefreshToken: "token"}
	if err := s.SaveSignIn(want); err != nil {
		t.Fatal(err)
	}
	if got, err := s.LoadSignIn(); err != nil || got != want {
		t.Fatalf("LoadSignIn gave %+v, %v", got, err)
	}
}

func TestSwitchingTheDataFolder(t *testing.T) {
	// The test program's own folder plays the part of the exe's folder.
	t.Setenv("AppData", t.TempDir())
	portable, err := portableStore()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { os.RemoveAll(portable.Dir) })

	normal, err := Open("")
	if err != nil || normal.Portable {
		t.Fatalf("without a data folder next to the exe, the normal one should be used: %+v, %v", normal, err)
	}
	signIn := SignIn{ClientID: "id", RefreshToken: "pass"}
	if err := normal.SaveSignIn(signIn); err != nil {
		t.Fatal(err)
	}
	cache := filepath.Join(normal.WebViewDir(), "cache")
	if err := os.MkdirAll(cache, 0o700); err != nil {
		t.Fatal(err)
	}

	// To portable: everything moves, and the old folder goes away.
	if err := normal.CopyTo(portable); err != nil {
		t.Fatal(err)
	}
	now, err := Open("portable")
	if err != nil || !now.Portable {
		t.Fatalf("got %+v, %v", now, err)
	}
	if err := now.RemoveOld(); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(normal.Dir); !errors.Is(err, fs.ErrNotExist) {
		t.Errorf("the old folder should be gone: %v", err)
	}
	if got, err := now.LoadSignIn(); err != nil || got != signIn {
		t.Errorf("the sign-in should have moved: %+v, %v", got, err)
	}

	// Back to normal, with something in the old folder that wasn't copied.
	if err := now.CopyTo(normal); err != nil {
		t.Fatal(err)
	}
	if err := now.SaveSignIn(SignIn{ClientID: "a newer one"}); err != nil {
		t.Fatal(err)
	}
	back, err := Open("normal")
	if err != nil || back.Portable {
		t.Fatalf("the portable folder still exists, but shouldn't be used: %+v, %v", back, err)
	}
	if err := back.RemoveOld(); err == nil {
		t.Error("a file that wasn't copied should stop the clean-up")
	}
	if got, _ := now.LoadSignIn(); got.ClientID != "a newer one" {
		t.Error("a file that wasn't copied was deleted")
	}
}
