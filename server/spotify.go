package main

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"
)

const (
	token_expiry_buffer  = 60 * time.Second
	error_body_bytes_max = 4096
)

type token struct {
	access  string
	expires time.Time
	mu      sync.Mutex
}

type spotify_client struct {
	cfg    config
	client *http.Client
	token  token
}

// SpotifyImage represents an image resource returned by the Spotify API.
type SpotifyImage struct {
	Height int    `json:"height"`
	URL    string `json:"url"`
	Width  int    `json:"width"`
}

// SpotifyArtist represents an artist resource returned by the Spotify API.
type SpotifyArtist struct {
	Name string `json:"name"`
}

type SpotifyTrack struct {
	Album struct {
		Images []SpotifyImage `json:"images"`
		Name   string         `json:"name"`
	} `json:"album"`
	Artists       []SpotifyArtist   `json:"artists"`
	External_urls map[string]string `json:"external_urls"`
	Name          string            `json:"name"`
}

// NowPlayingResponse is the JSON payload served by the now-playing endpoint.
type NowPlayingResponse struct {
	Album   string `json:"album"`
	Art     string `json:"art"`
	Artist  string `json:"artist"`
	Playing bool   `json:"playing"`
	Track   string `json:"track"`
	URL     string `json:"url"`
}

func artist_first(track *SpotifyTrack) string {
	assert(track != nil, "artist_first received no track")

	if len(track.Artists) > 0 {
		return track.Artists[0].Name
	}

	return ""
}

func close_body(body io.Closer) {
	assert(body != nil, "close_body received no body")

	if err := body.Close(); err != nil {
		slog.Error("body close error", "error", err)
	}
}

func image_first(track *SpotifyTrack) string {
	assert(track != nil, "image_first received no track")

	if len(track.Album.Images) > 0 {
		return track.Album.Images[0].URL
	}

	return ""
}

func new_spotify_client(cfg config) *spotify_client {
	assert(cfg.validate() == nil, "new_spotify_client received an invalid config")

	return &spotify_client{
		cfg: cfg,
		client: &http.Client{
			Timeout: 10 * time.Second,
		},
	}
}

func status_error(name string, status int, body io.Reader) error {
	assert(name != "", "status_error received no name")
	assert(status != http.StatusOK, "status_error received a successful status")
	assert(body != nil, "status_error received no body")

	raw, err := io.ReadAll(io.LimitReader(body, error_body_bytes_max))

	if err != nil {
		return fmt.Errorf("%s returned %d with an unreadable body: %w", name, status, err)
	}

	return fmt.Errorf("%s returned %d: %s", name, status, string(raw))
}

func (s *spotify_client) invalidate_token() {
	s.token.mu.Lock()
	s.token.access = ""
	s.token.expires = time.Time{}
	s.token.mu.Unlock()
}

func (s *spotify_client) handle_now_playing(
	writer http.ResponseWriter,
	request *http.Request,
) {
	assert(writer != nil, "handle_now_playing received no writer")
	assert(request != nil, "handle_now_playing received no request")

	ctx := request.Context()

	access, err := s.access_token(ctx)

	if err != nil {
		slog.Error("token error", "error", err)
		http.Error(writer, "token error", http.StatusInternalServerError)
		return
	}

	result, err := s.currently_playing(ctx, access)

	if err != nil {
		slog.Error("currently-playing error", "error", err)
		http.Error(writer, "spotify error", http.StatusBadGateway)
		return
	}

	if result == (NowPlayingResponse{}) {
		result, err = s.recently_played(ctx, access)

		if err != nil {
			slog.Error("recently-played error", "error", err)
			http.Error(writer, "spotify error", http.StatusBadGateway)
			return
		}
	}

	writer.Header().Set("Content-Type", "application/json")

	if result == (NowPlayingResponse{}) {
		if _, err := writer.Write([]byte(`{"playing":false}`)); err != nil {
			slog.Error("write error", "error", err)
		}

		return
	}

	writer.Header().Set("Cache-Control", "public, max-age=30")

	if err := json.NewEncoder(writer).Encode(result); err != nil {
		slog.Error("encode error", "error", err)
	}
}

func (s *spotify_client) access_token(
	ctx context.Context,
) (string, error) {
	assert(ctx != nil, "access_token received no context")

	s.token.mu.Lock()
	defer s.token.mu.Unlock()

	if s.token.access != "" {
		if time.Now().Before(s.token.expires) {
			return s.token.access, nil
		}
	}

	credentials := base64.StdEncoding.EncodeToString(
		[]byte(s.cfg.client_id + ":" + s.cfg.client_secret),
	)

	body := url.Values{}
	body.Set("grant_type", "refresh_token")
	body.Set("refresh_token", s.cfg.refresh_token)

	request, err := http.NewRequestWithContext(
		ctx,
		http.MethodPost,
		"https://accounts.spotify.com/api/token",
		strings.NewReader(body.Encode()),
	)

	if err != nil {
		return "", fmt.Errorf("building token request: %w", err)
	}

	request.Header.Set("Authorization", "Basic "+credentials)
	request.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	response, err := s.client.Do(request)

	if err != nil {
		return "", fmt.Errorf("executing token request: %w", err)
	}

	defer close_body(response.Body)

	if response.StatusCode != http.StatusOK {
		return "", status_error("token request", response.StatusCode, response.Body)
	}

	var result struct {
		Access_token string `json:"access_token"`
		Expires_in   int    `json:"expires_in"`
	}

	if err := json.NewDecoder(response.Body).Decode(&result); err != nil {
		return "", fmt.Errorf("decoding token response: %w", err)
	}

	if result.Access_token == "" {
		return "", errors.New("token response carries no access token")
	}

	s.token.access = result.Access_token
	s.token.expires = time.Now().Add(
		time.Duration(result.Expires_in)*time.Second - token_expiry_buffer,
	)

	return s.token.access, nil
}

func (s *spotify_client) spotify_get(
	ctx context.Context,
	access string,
	endpoint string,
) (http.Response, error) {
	assert(ctx != nil, "spotify_get received no context")
	assert(access != "", "spotify_get received an empty access token")
	assert(strings.HasPrefix(endpoint, "https://"), "spotify_get received a bad endpoint")

	request, err := http.NewRequestWithContext(
		ctx,
		http.MethodGet,
		endpoint,
		nil,
	)

	if err != nil {
		return http.Response{}, fmt.Errorf("building request for %s: %w", endpoint, err)
	}

	request.Header.Set("Authorization", "Bearer "+access)

	response, err := s.client.Do(request)

	if err != nil {
		return http.Response{}, fmt.Errorf("executing request for %s: %w", endpoint, err)
	}

	if response.StatusCode == http.StatusUnauthorized {
		close_body(response.Body)
		s.invalidate_token()
		return http.Response{}, fmt.Errorf("spotify returned 401 for %s", endpoint)
	}

	return *response, nil
}

func (s *spotify_client) currently_playing(
	ctx context.Context,
	access string,
) (NowPlayingResponse, error) {
	assert(ctx != nil, "currently_playing received no context")
	assert(access != "", "currently_playing received an empty access token")

	response, err := s.spotify_get(
		ctx,
		access,
		"https://api.spotify.com/v1/me/player/currently-playing",
	)

	if err != nil {
		return NowPlayingResponse{}, err
	}

	defer close_body(response.Body)

	if response.StatusCode == http.StatusNoContent {
		return NowPlayingResponse{}, nil
	}

	if response.StatusCode == http.StatusAccepted {
		return NowPlayingResponse{}, nil
	}

	if response.StatusCode != http.StatusOK {
		return NowPlayingResponse{}, status_error("spotify", response.StatusCode, response.Body)
	}

	var data struct {
		Is_playing bool         `json:"is_playing"`
		Item       SpotifyTrack `json:"item"`
	}

	if err := json.NewDecoder(response.Body).Decode(&data); err != nil {
		return NowPlayingResponse{}, fmt.Errorf("decoding currently-playing response: %w", err)
	}

	if data.Item.Name == "" {
		return NowPlayingResponse{}, nil
	}

	return NowPlayingResponse{
		Album:   data.Item.Album.Name,
		Art:     image_first(&data.Item),
		Artist:  artist_first(&data.Item),
		Playing: data.Is_playing,
		Track:   data.Item.Name,
		URL:     data.Item.External_urls["spotify"],
	}, nil
}

func (s *spotify_client) recently_played(
	ctx context.Context,
	access string,
) (NowPlayingResponse, error) {
	assert(ctx != nil, "recently_played received no context")
	assert(access != "", "recently_played received an empty access token")

	response, err := s.spotify_get(
		ctx,
		access,
		"https://api.spotify.com/v1/me/player/recently-played?limit=1",
	)

	if err != nil {
		return NowPlayingResponse{}, err
	}

	defer close_body(response.Body)

	if response.StatusCode != http.StatusOK {
		return NowPlayingResponse{}, status_error("spotify", response.StatusCode, response.Body)
	}

	var data struct {
		Items []struct {
			Track SpotifyTrack `json:"track"`
		} `json:"items"`
	}

	if err := json.NewDecoder(response.Body).Decode(&data); err != nil {
		return NowPlayingResponse{}, fmt.Errorf("decoding recently-played response: %w", err)
	}

	if len(data.Items) == 0 {
		return NowPlayingResponse{}, nil
	}

	track := data.Items[0].Track

	return NowPlayingResponse{
		Album:   track.Album.Name,
		Art:     image_first(&track),
		Artist:  artist_first(&track),
		Playing: false,
		Track:   track.Name,
		URL:     track.External_urls["spotify"],
	}, nil
}
