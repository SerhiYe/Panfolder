package config

import (
	"bytes"
	"encoding/base64"
	"errors"
)

// The saved sign-in is scrambled so that the file doesn't contain anything
// that looks like a Google token. That stops malware that searches files for
// such text. It is NOT encryption: the key below is public, so a program
// written for this app can unscramble the file. The docs say so too.

const scrambledHeader = "Panfolder scrambled sign-in, version 1\n"

var scrambleKey = []byte("Scrambled, not encrypted: see config/scramble.go")

// scramble XORs the data with the fixed key and encodes it as text.
func scramble(plain []byte) []byte {
	encoded := base64.StdEncoding.EncodeToString(xorWithKey(plain))
	return []byte(scrambledHeader + encoded + "\n")
}

// unscramble reverses scramble.
func unscramble(data []byte) ([]byte, error) {
	rest, ok := bytes.CutPrefix(data, []byte(scrambledHeader))
	if !ok {
		return nil, errors.New("the saved sign-in file isn't in a known format")
	}
	mixed, err := base64.StdEncoding.DecodeString(string(bytes.TrimSpace(rest)))
	if err != nil {
		return nil, err
	}
	return xorWithKey(mixed), nil
}

func xorWithKey(data []byte) []byte {
	out := make([]byte, len(data))
	for i, b := range data {
		out[i] = b ^ scrambleKey[i%len(scrambleKey)]
	}
	return out
}
