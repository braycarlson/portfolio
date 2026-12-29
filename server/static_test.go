package main

import (
	"io/fs"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
	"time"
)

const (
	browser_encodings = "gzip, deflate, br, zstd"
	headers_max       = 4
	page_policy       = "no-cache"
	asset_policy      = "public, max-age=31536000, immutable"
)

type broken_disk struct {
	failure error
}

func (d broken_disk) Open(name string) (http.File, error) {
	assert(d.failure != nil, "Open received no failure to report")
	assert(name != "", "Open received no name")

	return nil, &fs.PathError{Op: "open", Path: name, Err: d.failure}
}

func ask(
	site http.Handler,
	target string,
	headers map[string]string,
) *httptest.ResponseRecorder {
	assert(site != nil, "ask received no site")
	assert(strings.HasPrefix(target, "/"), "ask received a relative target")
	assert(len(headers) <= headers_max, "ask received too many headers")

	request := httptest.NewRequest(http.MethodGet, target, nil)

	for name, value := range headers {
		request.Header.Set(name, value)
	}

	recorder := httptest.NewRecorder()
	site.ServeHTTP(recorder, request)

	return recorder
}

func site_of(t *testing.T, directory string) http.Handler {
	assert(t != nil, "site_of received no test")
	assert(directory != "", "site_of received no directory")

	t.Helper()

	files := map[string]string{
		"assets/app.js":         "script",
		"assets/app.js.br":      "packed script",
		"assets/photo.avif":     "photo",
		"index.html":            "home",
		"index.html.br":         "packed home",
		"resume.pdf":            "document",
		"shell.html":            "shell",
		"tigerstyle/index.html": "tigerstyle",
	}

	for name, content := range files {
		file := filepath.Join(directory, name)

		if err := os.MkdirAll(filepath.Dir(file), 0o755); err != nil {
			t.Fatal(err)
		}

		if err := os.WriteFile(file, []byte(content), 0o644); err != nil {
			t.Fatal(err)
		}
	}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /", new_static_site(directory).handle)

	return mux
}

func Test_static_site(t *testing.T) {
	assert(t != nil, "Test_static_site received no test")

	cases := []struct {
		name     string
		target   string
		encoding string
		body     string
		cache    string
	}{
		{"home", "/", browser_encodings, "packed home", page_policy},
		{"home without brotli", "/", "gzip", "home", page_policy},
		{"home with brotli refused", "/", "br;q=0, gzip", "home", page_policy},
		{"home with brotli in capitals", "/", "BR", "packed home", page_policy},
		{"home with brotli refused in capitals", "/", "br;Q=0, gzip", "home", page_policy},
		{"home with brotli weighted", "/", "gzip;q=0.5, br; q=0.8", "packed home", page_policy},
		{"asset", "/assets/app.js", browser_encodings, "packed script", asset_policy},
		{"asset with one copy", "/assets/photo.avif", browser_encodings, "photo", asset_policy},
		{"document", "/resume.pdf", browser_encodings, "document", page_policy},
		{"client route", "/resume", browser_encodings, "shell", page_policy},
		{"unknown path", "/no/such/page", browser_encodings, "shell", page_policy},
		{"nested page", "/tigerstyle/", browser_encodings, "tigerstyle", page_policy},
		{"name with a null byte", "/%00", browser_encodings, "shell", page_policy},
		{"name with a broken letter", "/%ff", browser_encodings, "shell", page_policy},
		{"name too long for a disk", "/" + strings.Repeat("a", 300), "br", "shell", page_policy},
	}

	site := site_of(t, t.TempDir())

	for _, test := range cases {
		t.Run(test.name, func(t *testing.T) {
			answer := ask(site, test.target, map[string]string{"Accept-Encoding": test.encoding})
			packed := strings.HasPrefix(test.body, "packed")

			if answer.Code != http.StatusOK {
				t.Fatalf("status %d", answer.Code)
			}

			if answer.Body.String() != test.body {
				t.Fatalf("body %q, want %q", answer.Body.String(), test.body)
			}

			if got := answer.Header().Get("Cache-Control"); got != test.cache {
				t.Fatalf("Cache-Control %q, want %q", got, test.cache)
			}

			if got := answer.Header().Get("Content-Encoding") == "br"; got != packed {
				t.Fatalf("brotli %v, want %v", got, packed)
			}
		})
	}
}

func Test_static_site_asset_that_is_gone(t *testing.T) {
	assert(t != nil, "Test_static_site_asset_that_is_gone received no test")

	site := site_of(t, t.TempDir())

	for _, target := range []string{"/assets/", "/assets/old.js"} {
		t.Run(target, func(t *testing.T) {
			answer := ask(site, target, map[string]string{"Accept-Encoding": browser_encodings})

			if answer.Code != http.StatusNotFound {
				t.Fatalf("status %d", answer.Code)
			}

			if got := answer.Header().Get("Cache-Control"); got != "" {
				t.Fatalf("Cache-Control %q", got)
			}
		})
	}
}

func Test_static_site_broken_disk(t *testing.T) {
	assert(t != nil, "Test_static_site_broken_disk received no test")

	failures := []error{syscall.EACCES, syscall.EIO, syscall.EMFILE}

	for _, failure := range failures {
		t.Run(failure.Error(), func(t *testing.T) {
			site := new_static_site(t.TempDir())
			site.root = broken_disk{failure}

			for _, target := range []string{"/", "/assets/app.js", "/resume"} {
				answer := ask(http.HandlerFunc(site.handle), target, nil)

				if answer.Code != http.StatusInternalServerError {
					t.Fatalf("status %d for %s", answer.Code, target)
				}

				if got := answer.Header().Get("Cache-Control"); got != "" {
					t.Fatalf("Cache-Control %q for %s", got, target)
				}
			}
		})
	}
}

func Test_static_site_content_type_is_the_original(t *testing.T) {
	assert(t != nil, "Test_static_site_content_type_is_the_original received no test")

	site := site_of(t, t.TempDir())
	answer := ask(site, "/assets/app.js", map[string]string{"Accept-Encoding": "br"})

	if got := answer.Header().Get("Content-Type"); got != "text/javascript; charset=utf-8" {
		t.Fatalf("Content-Type %q", got)
	}

	if got := answer.Header().Get("Vary"); got != "Accept-Encoding" {
		t.Fatalf("Vary %q", got)
	}

	if got := answer.Header().Get("Content-Length"); got != "13" {
		t.Fatalf("Content-Length %q", got)
	}
}

func Test_static_site_failed_precondition(t *testing.T) {
	assert(t != nil, "Test_static_site_failed_precondition received no test")

	conditions := map[string]string{
		"If-Match":            `"other"`,
		"If-Unmodified-Since": "Thu, 01 Jan 2015 00:00:00 GMT",
	}

	server := httptest.NewServer(site_of(t, t.TempDir()))
	t.Cleanup(server.Close)

	for name, value := range conditions {
		t.Run(name, func(t *testing.T) {
			request, err := http.NewRequest(http.MethodGet, server.URL+"/assets/app.js", nil)

			if err != nil {
				t.Fatal(err)
			}

			request.Header.Set("Accept-Encoding", "br")
			request.Header.Set(name, value)

			answer, err := server.Client().Do(request)

			if err != nil {
				t.Fatal(err)
			}

			defer close_body(answer.Body)

			if answer.StatusCode != http.StatusPreconditionFailed {
				t.Fatalf("status %d", answer.StatusCode)
			}

			if answer.ContentLength != 0 {
				t.Fatalf("Content-Length %d", answer.ContentLength)
			}

			if got := answer.Header.Get("Cache-Control"); got != page_policy {
				t.Fatalf("Cache-Control %q", got)
			}
		})
	}
}

func Test_static_site_files_outside_the_directory(t *testing.T) {
	assert(t != nil, "Test_static_site_files_outside_the_directory received no test")

	outside := t.TempDir()
	inside := filepath.Join(outside, "site")
	site := site_of(t, inside)

	for _, name := range []string{"secret", "secret.br"} {
		if err := os.WriteFile(filepath.Join(outside, name), []byte("secret"), 0o644); err != nil {
			t.Fatal(err)
		}
	}

	targets := map[string]string{
		"/..%2fsecret":                   "shell",
		"/..%2f..%2f..%2fsecret":         "shell",
		"/assets/..%2f..%2fsecret":       "404 page not found\n",
		"/tigerstyle/..%2f..%2fsecret":   "shell",
		"/tigerstyle%2f..%2f..%2fsecret": "shell",
		"/%2e%2e%2fsecret":               "shell",
		"/..%2fsite%2f..%2f..%2fsecret/": "shell",
	}

	for target, body := range targets {
		t.Run(target, func(t *testing.T) {
			answer := ask(site, target, map[string]string{"Accept-Encoding": "br"})

			if answer.Body.String() != body {
				t.Fatalf("status %d, body %q, want %q", answer.Code, answer.Body.String(), body)
			}
		})
	}
}

func Test_static_site_range_of_a_brotli_copy(t *testing.T) {
	assert(t != nil, "Test_static_site_range_of_a_brotli_copy received no test")

	answer := ask(site_of(t, t.TempDir()), "/assets/app.js", map[string]string{
		"Accept-Encoding": "br",
		"Range":           "bytes=0-5",
	})

	if answer.Code != http.StatusPartialContent {
		t.Fatalf("status %d", answer.Code)
	}

	if answer.Body.String() != "packed" {
		t.Fatalf("body %q", answer.Body.String())
	}

	if got := answer.Header().Get("Content-Length"); got != "6" {
		t.Fatalf("Content-Length %q", got)
	}
}

func Test_static_site_redirects(t *testing.T) {
	assert(t != nil, "Test_static_site_redirects received no test")

	cases := map[string]string{
		"/index.html": "./",
		"/tigerstyle": "tigerstyle/",
	}

	site := site_of(t, t.TempDir())

	for target, location := range cases {
		t.Run(target, func(t *testing.T) {
			answer := ask(site, target, nil)

			if answer.Code != http.StatusMovedPermanently {
				t.Fatalf("status %d", answer.Code)
			}

			if got := answer.Header().Get("Location"); got != location {
				t.Fatalf("Location %q, want %q", got, location)
			}
		})
	}
}

func Test_static_site_after_a_rollback(t *testing.T) {
	assert(t != nil, "Test_static_site_after_a_rollback received no test")

	directory := t.TempDir()
	site := site_of(t, directory)
	first := ask(site, "/", nil)

	page := filepath.Join(directory, "index.html")
	older := time.Now().Add(-24 * time.Hour)

	if err := os.WriteFile(page, []byte("HOME"), 0o644); err != nil {
		t.Fatal(err)
	}

	if err := os.Chtimes(page, older, older); err != nil {
		t.Fatal(err)
	}

	second := ask(site, "/", map[string]string{
		"If-Modified-Since": first.Header().Get("Last-Modified"),
		"If-None-Match":     first.Header().Get("ETag"),
	})

	if second.Code != http.StatusOK {
		t.Fatalf("status %d", second.Code)
	}

	if second.Body.String() != "HOME" {
		t.Fatalf("body %q", second.Body.String())
	}
}

func Test_static_site_revalidates(t *testing.T) {
	assert(t != nil, "Test_static_site_revalidates received no test")

	site := site_of(t, t.TempDir())
	first := ask(site, "/", map[string]string{"Accept-Encoding": "br"})

	second := ask(site, "/", map[string]string{
		"Accept-Encoding": "br",
		"If-None-Match":   first.Header().Get("ETag"),
	})

	if second.Code != http.StatusNotModified {
		t.Fatalf("status %d", second.Code)
	}

	if second.Body.Len() != 0 {
		t.Fatalf("body of %d bytes", second.Body.Len())
	}
}
