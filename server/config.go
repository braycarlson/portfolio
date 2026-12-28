package main

import (
	"errors"
	"os"
	"strings"
)

type config struct {
	client_id     string
	client_secret string
	refresh_token string
	origin        string
	port          string
	static_dir    string
}

func load_config() config {
	port := os.Getenv("PORT")

	if port == "" {
		port = "8080"
	}

	static := os.Getenv("STATIC_DIR")

	if static == "" {
		static = "dist"
	}

	return config{
		client_id:     os.Getenv("SPOTIFY_CLIENT_ID"),
		client_secret: os.Getenv("SPOTIFY_CLIENT_SECRET"),
		refresh_token: os.Getenv("SPOTIFY_REFRESH_TOKEN"),
		origin:        strings.TrimSpace(os.Getenv("CORS_ORIGIN")),
		port:          port,
		static_dir:    static,
	}
}

func (c config) validate() error {
	assert(c.origin == strings.TrimSpace(c.origin), "validate received an untrimmed origin")

	if c.client_id == "" {
		return errors.New("SPOTIFY_CLIENT_ID is required")
	}

	if c.client_secret == "" {
		return errors.New("SPOTIFY_CLIENT_SECRET is required")
	}

	if c.refresh_token == "" {
		return errors.New("SPOTIFY_REFRESH_TOKEN is required")
	}

	return nil
}
