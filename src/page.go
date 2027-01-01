package main

import (
	"embed"
	"net/url"
	"path"
	"strings"
)

// webFiles are the page's files, built into the exe.
//
//go:embed web
var webFiles embed.FS

// pageOrigin is the private address the window shows the page at. Requests to
// it never reach the network: the window answers them from webFiles. Names
// ending in ".invalid" are reserved and never lead to a real website.
const pageOrigin = "https://app.invalid"

// contentSecurityPolicy tells the web view that the page may only use its own
// built-in files: no outside scripts, styles, images or connections. "sandbox"
// forbids everything it doesn't name, above all opening other windows, which
// could show any website. Dialogs need "allow-forms" and "allow-modals". What a
// policy can't forbid is in docs/architecture.md, under Security.
const contentSecurityPolicy = "default-src 'self'; img-src 'self' data:; connect-src 'none'; " +
	"object-src 'none'; base-uri 'none'; form-action 'none'; " +
	"sandbox allow-scripts allow-same-origin allow-forms allow-modals"

// nothingAllowed is the header for answers that aren't pages, such as images and
// errors. Opened as a page, they couldn't run scripts or reach anything.
const nothingAllowed = "Content-Security-Policy: sandbox; default-src 'none'"

var contentTypes = map[string]string{
	".html": "text/html; charset=utf-8",
	".css":  "text/css; charset=utf-8",
	".js":   "text/javascript; charset=utf-8",
}

// pageFile returns the built-in file for an address at pageOrigin. ok is false
// for a missing file or any other address, which the window then refuses.
func pageFile(address string) (body []byte, headers string, ok bool) {
	u, err := url.Parse(address)
	if err != nil || u.Scheme+"://"+u.Host != pageOrigin {
		return nil, "", false
	}
	name := strings.TrimPrefix(path.Clean(u.Path), "/")
	if name == "" {
		name = "index.html"
	}
	body, err = webFiles.ReadFile("web/" + name)
	if err != nil {
		return nil, "", false
	}
	headers = "Content-Type: " + contentTypes[path.Ext(name)] +
		"\nContent-Security-Policy: " + contentSecurityPolicy
	return body, headers, true
}

// imageLink returns the Drive link in an image address the page uses in
// <img> elements, https://app.invalid/image?link=…&key=…, and the key to keep
// the image by, if any; see App.image.
func imageLink(address string) (link, key string, ok bool) {
	u, err := url.Parse(address)
	if err != nil || u.Scheme+"://"+u.Host != pageOrigin || u.Path != "/image" {
		return "", "", false
	}
	query := u.Query()
	link = query.Get("link")
	return link, query.Get("key"), link != ""
}

// imageHeaders go with each image Go passes to the page. "nosniff" stops the
// web view from guessing another type, and the web view may keep it an hour.
func imageHeaders(contentType string) string {
	return "Content-Type: " + contentType +
		"\n" + nothingAllowed +
		"\nX-Content-Type-Options: nosniff" +
		"\nCache-Control: private, max-age=3600"
}
