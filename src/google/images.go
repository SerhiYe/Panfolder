package google

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"slices"
	"sync"
)

// Where Drive keeps thumbnails (thumbnailLink) and file-type icons (iconLink).
// These hosts are in allowedHosts too.
var (
	thumbnailHosts = []string{"lh3.googleusercontent.com", "lh4.googleusercontent.com",
		"lh5.googleusercontent.com", "lh6.googleusercontent.com"}
	iconHost = "drive-thirdparty.googleusercontent.com"
)

// imageTypes are the only kinds of image passed on to the page: plain
// pictures, which can't hold scripts. A file's owner can set its thumbnail to
// anything, so the kind is judged from the bytes, not from Google's label.
var imageTypes = []string{"image/png", "image/jpeg", "image/gif", "image/webp"}

// maxImageSize is the most an image may weigh. Thumbnails take a few KB.
const maxImageSize = 10 << 20

// recent keeps the images fetched lately, so a folder shown again gets them
// at once instead of from Google.
var recent = &imageCache{limit: 32 << 20, images: map[string]image{}}

// Image fetches a thumbnail or a file-type icon from an address Drive gave
// (thumbnailLink or iconLink), and returns it with its type ("image/png" and
// so on). It refuses any other address, and anything that isn't a plain picture.
//
// Drive gives a new thumbnail address with every listing, so a thumbnail is
// kept by the key the page gives (its file, version and size); an icon by
// its address, which stays the same.
func (s *Session) Image(ctx context.Context, link, key string) ([]byte, string, error) {
	u, err := url.Parse(link)
	if err != nil || u.Scheme != "https" || u.User != nil {
		return nil, "", errors.New("refused an image: not a Drive image address")
	}
	client := s.client // thumbnails of private files may need the sign-in
	switch host := u.Hostname(); {
	case host == iconHost:
		client = httpClient // icons are public: no need to send the sign-in
		key = link
	case !slices.Contains(thumbnailHosts, host):
		return nil, "", fmt.Errorf("refused an image from %s: not a Drive image address", host)
	}
	if kept, ok := recent.get(key); ok {
		return kept.data, kept.contentType, nil
	}

	req, err := http.NewRequestWithContext(ctx, "GET", link, nil)
	if err != nil {
		return nil, "", err
	}
	resp, err := client.Do(req)
	if err != nil {
		return nil, "", explain(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, "", fmt.Errorf("Drive answered %s for an image", resp.Status)
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, maxImageSize+1))
	if err != nil {
		return nil, "", err
	}
	contentType, err := checkImage(data)
	if err != nil {
		return nil, "", err
	}
	recent.put(key, image{data, contentType})
	return data, contentType, nil
}

type image struct {
	data        []byte
	contentType string
}

// imageCache keeps images by key, up to a total size. When full, it drops the
// ones it got first. Images without a key aren't kept.
type imageCache struct {
	mu     sync.Mutex
	limit  int // bytes
	size   int
	images map[string]image
	order  []string // the keys, oldest first
}

func (c *imageCache) get(key string) (image, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	img, ok := c.images[key]
	return img, ok && key != ""
}

func (c *imageCache) put(key string, img image) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if _, ok := c.images[key]; ok || key == "" {
		return
	}
	c.images[key] = img
	c.order = append(c.order, key)
	c.size += len(img.data)
	for c.size > c.limit {
		oldest := c.order[0]
		c.order = c.order[1:]
		c.size -= len(c.images[oldest].data)
		delete(c.images, oldest)
	}
}

// checkImage returns the kind of a picture, judged from its first bytes, or an
// error if it's too large or not a PNG, JPEG, GIF or WebP picture.
func checkImage(data []byte) (string, error) {
	if len(data) > maxImageSize {
		return "", errors.New("refused an image: too large")
	}
	contentType := http.DetectContentType(data)
	if !slices.Contains(imageTypes, contentType) {
		return "", fmt.Errorf("refused an image: it's %s, not a plain picture", contentType)
	}
	return contentType, nil
}
