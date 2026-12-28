package main

import (
	"errors"
	"fmt"
	"io/fs"
	"log/slog"
	"mime"
	"net/http"
	"path"
	"strconv"
	"strings"
	"syscall"
)

const (
	asset_prefix     = "/assets/"
	brotli_extension = ".br"
	cache_immutable  = "public, max-age=31536000, immutable"
	cache_revalidate = "no-cache"
	index_name       = "/index.html"
	shell_name       = "/shell.html"
)

type static_site struct {
	files http.Handler
	root  http.FileSystem
}

func accepts_brotli(request *http.Request) bool {
	assert(request != nil, "accepts_brotli received no request")

	accepted := strings.ToLower(request.Header.Get("Accept-Encoding"))

	for entry := range strings.SplitSeq(accepted, ",") {
		coding, parameter, _ := strings.Cut(entry, ";")

		if strings.TrimSpace(coding) != "br" {
			continue
		}

		_, quality, weighted := strings.Cut(parameter, "q=")

		if !weighted {
			return true
		}

		weight, err := strconv.ParseFloat(strings.TrimSpace(quality), 64)

		return err == nil && weight > 0
	}

	return false
}

func cache_policy(name string) string {
	assert(strings.HasPrefix(name, "/"), "cache_policy received a relative name")

	if strings.HasPrefix(name, asset_prefix) {
		return cache_immutable
	}

	return cache_revalidate
}

func close_file(file http.File) {
	assert(file != nil, "close_file received no file")

	if err := file.Close(); err != nil {
		slog.Error("file close error", "error", err)
	}
}

func entity_tag(info fs.FileInfo) string {
	assert(info != nil, "entity_tag received no file information")
	assert(!info.IsDir(), "entity_tag received a directory")

	return fmt.Sprintf(`W/"%x-%x"`, info.ModTime().UnixNano(), info.Size())
}

func has_precondition(request *http.Request) bool {
	assert(request != nil, "has_precondition received no request")

	if request.Header.Get("If-Match") != "" {
		return true
	}

	return request.Header.Get("If-Unmodified-Since") != ""
}

func is_absent(err error) bool {
	assert(err != nil, "is_absent received no error")

	if errors.Is(err, fs.ErrNotExist) {
		return true
	}

	if errors.Is(err, syscall.ENAMETOOLONG) {
		return true
	}

	_, failed := errors.AsType[*fs.PathError](err)

	return !failed
}

func new_static_site(directory string) *static_site {
	assert(directory != "", "new_static_site received no directory")

	root := http.Dir(directory)

	return &static_site{files: http.FileServer(root), root: root}
}

func (s *static_site) handle(writer http.ResponseWriter, request *http.Request) {
	assert(s != nil, "handle received no site")
	assert(writer != nil, "handle received no writer")
	assert(request != nil, "handle received no request")

	name := request.URL.Path

	if strings.HasSuffix(name, index_name) {
		s.files.ServeHTTP(writer, request)
		return
	}

	if strings.HasSuffix(name, "/") {
		name = path.Join(name, index_name)
	}

	if s.serve_file(writer, request, name) {
		return
	}

	if strings.HasPrefix(name, asset_prefix) {
		http.NotFound(writer, request)
		return
	}

	if s.is_directory(name) {
		s.files.ServeHTTP(writer, request)
		return
	}

	if !s.serve_file(writer, request, shell_name) {
		http.NotFound(writer, request)
	}
}

func (s *static_site) is_directory(name string) bool {
	assert(s != nil, "is_directory received no site")
	assert(strings.HasPrefix(name, "/"), "is_directory received a relative name")

	file, err := s.root.Open(name)

	if err != nil {
		return false
	}

	defer close_file(file)

	info, err := file.Stat()

	return err == nil && info.IsDir()
}

func (s *static_site) open_file(name string) (http.File, fs.FileInfo, error) {
	assert(s != nil, "open_file received no site")
	assert(strings.HasPrefix(name, "/"), "open_file received a relative name")

	file, err := s.root.Open(name)

	if err != nil {
		return nil, nil, fmt.Errorf("opening %s: %w", name, err)
	}

	info, err := file.Stat()

	if err != nil {
		close_file(file)
		return nil, nil, fmt.Errorf("reading the size of %s: %w", name, err)
	}

	if info.IsDir() {
		close_file(file)
		return nil, nil, fmt.Errorf("%s is a directory", name)
	}

	return file, info, nil
}

func (s *static_site) serve_file(
	writer http.ResponseWriter,
	request *http.Request,
	name string,
) bool {
	assert(s != nil, "serve_file received no site")
	assert(writer != nil, "serve_file received no writer")
	assert(request != nil, "serve_file received no request")
	assert(strings.HasPrefix(name, "/"), "serve_file received a relative name")

	file, info, err := s.open_file(name)

	if err != nil {
		if is_absent(err) {
			return false
		}

		slog.Error("file error", "error", err)
		http.Error(writer, "file error", http.StatusInternalServerError)
		return true
	}

	defer close_file(file)

	header := writer.Header()
	header.Set("Cache-Control", cache_policy(name))
	header.Set("ETag", entity_tag(info))

	if has_precondition(request) {
		header.Set("Cache-Control", cache_revalidate)
		http.ServeContent(writer, request, name, info.ModTime(), file)
		return true
	}

	encoded, encoded_info, err := s.open_file(name + brotli_extension)

	if err != nil {
		if !is_absent(err) {
			slog.Error("file error", "error", err)
		}

		http.ServeContent(writer, request, name, info.ModTime(), file)
		return true
	}

	defer close_file(encoded)

	header.Set("Vary", "Accept-Encoding")

	if !accepts_brotli(request) {
		http.ServeContent(writer, request, name, info.ModTime(), file)
		return true
	}

	header.Set("Content-Encoding", "br")
	header.Set("Content-Length", strconv.FormatInt(encoded_info.Size(), 10))
	header.Set("Content-Type", mime.TypeByExtension(path.Ext(name)))

	http.ServeContent(writer, request, name, info.ModTime(), encoded)

	return true
}
