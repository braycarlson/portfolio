package main

import (
	"context"
	"encoding/json"
	"net"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

const (
	close_wait_max  = 100
	recently_played = `{"items":[{"track":{"name":"Song","artists":[{"name":"Artist"}]}}]}`
	token_seconds   = 3600
	track_expected  = `"track":"Song"`
)

type address string

type fake_spotify struct {
	accepted    string
	connections atomic.Int64
	grants      []token_response
	refreshes   []string
	requests    []string
}

func (a address) dial(ctx context.Context, network string, _ string) (net.Conn, error) {
	assert(a != "", "dial received no address")
	assert(ctx != nil, "dial received no context")
	assert(network != "", "dial received no network")

	dialer := net.Dialer{}

	return dialer.DialContext(ctx, network, string(a))
}

func (f *fake_spotify) answer(writer http.ResponseWriter, request *http.Request) {
	assert(f != nil, "answer received no fake")
	assert(writer != nil, "answer received no writer")
	assert(request != nil, "answer received no request")

	access := strings.TrimPrefix(request.Header.Get("Authorization"), "Bearer ")
	f.requests = append(f.requests, access)

	if access != f.accepted {
		http.Error(writer, "the access token expired", http.StatusUnauthorized)
		return
	}

	if strings.HasSuffix(request.URL.Path, "/currently-playing") {
		writer.WriteHeader(http.StatusNoContent)
		return
	}

	if _, err := writer.Write([]byte(recently_played)); err != nil {
		panic(err)
	}
}

func (f *fake_spotify) client(t *testing.T) *spotify_client {
	assert(f != nil, "client received no fake")
	assert(t != nil, "client received no test")

	t.Helper()

	mux := http.NewServeMux()
	mux.HandleFunc("GET api.spotify.com/v1/me/player/", f.answer)
	mux.HandleFunc("POST accounts.spotify.com/api/token", f.grant)

	server := httptest.NewUnstartedServer(mux)
	server.Config.ConnState = f.count
	server.EnableHTTP2 = true
	server.StartTLS()
	t.Cleanup(server.Close)

	transport, ok := server.Client().Transport.(*http.Transport)
	assert(ok, "the test server has an unknown transport")

	transport.DialContext = address(server.Listener.Addr().String()).dial
	transport.TLSClientConfig.ServerName = "example.com"

	client := new_spotify_client(config{
		client_id:     "id",
		client_secret: "secret",
		refresh_token: "first",
	})

	client.client.Transport = transport

	return client
}

func (f *fake_spotify) count(_ net.Conn, state http.ConnState) {
	assert(f != nil, "count received no fake")
	assert(state <= http.StateClosed, "count received an unknown state")

	switch state {
	case http.StateNew:
		f.connections.Add(1)
	case http.StateClosed, http.StateHijacked:
		f.connections.Add(-1)
	default:
		return
	}
}

func (f *fake_spotify) grant(writer http.ResponseWriter, request *http.Request) {
	assert(f != nil, "grant received no fake")
	assert(writer != nil, "grant received no writer")
	assert(request != nil, "grant received no request")

	index := len(f.refreshes)
	f.refreshes = append(f.refreshes, request.FormValue("refresh_token"))

	if index >= len(f.grants) {
		http.Error(writer, "invalid_grant", http.StatusBadRequest)
		return
	}

	if err := json.NewEncoder(writer).Encode(f.grants[index]); err != nil {
		panic(err)
	}
}

func ask_track(client *spotify_client) *httptest.ResponseRecorder {
	assert(client != nil, "ask_track received no client")

	request := httptest.NewRequest(http.MethodGet, "/api/spotify/now-playing", nil)
	recorder := httptest.NewRecorder()
	client.handle_now_playing(recorder, request)

	return recorder
}

func Test_access_token_lasts_by_the_wall_clock(t *testing.T) {
	assert(t != nil, "Test_access_token_lasts_by_the_wall_clock received no test")

	fake := fake_spotify{grants: []token_response{{Access_token: "a", Expires_in: token_seconds}}}
	client := fake.client(t)

	if _, err := client.access_token(t.Context()); err != nil {
		t.Fatal(err)
	}

	expires := client.token.expires

	if strings.Contains(expires.String(), " m=") {
		t.Fatalf("the expiry %v depends on a clock that stops during a suspend", expires)
	}

	remaining := time.Until(expires)
	longest := token_seconds*time.Second - token_expiry_buffer

	if remaining > longest {
		t.Fatalf("the token lasts %v, want at most %v", remaining, longest)
	}

	if remaining < longest-time.Minute {
		t.Fatalf("the token lasts %v, want about %v", remaining, longest)
	}
}

func Test_image_fitting(t *testing.T) {
	assert(t != nil, "Test_image_fitting received no test")

	large := SpotifyImage{Height: 640, URL: "large", Width: 640}
	medium := SpotifyImage{Height: 300, URL: "medium", Width: 300}
	small := SpotifyImage{Height: 64, URL: "small", Width: 64}
	unsized := SpotifyImage{URL: "unsized"}

	cases := []struct {
		name   string
		images []SpotifyImage
		want   string
	}{
		{"no images", nil, ""},
		{"widest first", []SpotifyImage{large, medium, small}, "medium"},
		{"smallest first", []SpotifyImage{small, medium, large}, "medium"},
		{"only a small one", []SpotifyImage{small}, "small"},
		{"only a large one", []SpotifyImage{large}, "large"},
		{"no sizes", []SpotifyImage{unsized}, "unsized"},
	}

	for _, test := range cases {
		t.Run(test.name, func(t *testing.T) {
			track := SpotifyTrack{}
			track.Album.Images = test.images

			if got := image_fitting(&track); got != test.want {
				t.Fatalf("got %q, want %q", got, test.want)
			}
		})
	}
}

func Test_now_playing_closes_its_connections(t *testing.T) {
	assert(t != nil, "Test_now_playing_closes_its_connections received no test")

	fake := fake_spotify{
		accepted: "a",
		grants:   []token_response{{Access_token: "a", Expires_in: token_seconds}},
	}

	if answer := ask_track(fake.client(t)); answer.Code != http.StatusOK {
		t.Fatalf("status %d, body %q", answer.Code, answer.Body.String())
	}

	for range close_wait_max {
		if fake.connections.Load() == 0 {
			return
		}

		time.Sleep(10 * time.Millisecond)
	}

	t.Fatalf("%d connections stay open after the answer", fake.connections.Load())
}

func Test_now_playing_tokens(t *testing.T) {
	assert(t != nil, "Test_now_playing_tokens received no test")

	first := token_response{Access_token: "a", Expires_in: token_seconds}
	second := token_response{Access_token: "b", Expires_in: token_seconds}
	one := []token_response{first}
	two := []token_response{first, second}

	cases := []struct {
		name      string
		accepted  string
		grants    []token_response
		code      int
		refreshes int
		requests  []string
	}{
		{"valid", "a", one, http.StatusOK, 1, []string{"a", "a"}},
		{"expired early", "b", two, http.StatusOK, 2, []string{"a", "b", "a", "b"}},
		{"never accepted", "c", two, http.StatusBadGateway, 2, []string{"a", "b"}},
		{"not renewed", "b", one, http.StatusBadGateway, 2, []string{"a"}},
		{"refused", "a", nil, http.StatusInternalServerError, 1, nil},
	}

	for _, test := range cases {
		t.Run(test.name, func(t *testing.T) {
			fake := fake_spotify{accepted: test.accepted, grants: test.grants}
			answer := ask_track(fake.client(t))
			played := strings.Contains(answer.Body.String(), track_expected)

			if answer.Code != test.code {
				t.Fatalf("status %d, want %d", answer.Code, test.code)
			}

			if played != (test.code == http.StatusOK) {
				t.Fatalf("body %q", answer.Body.String())
			}

			if len(fake.refreshes) != test.refreshes {
				t.Fatalf("%d token requests, want %d", len(fake.refreshes), test.refreshes)
			}

			if !slices.Equal(fake.requests, test.requests) {
				t.Fatalf("tokens sent %q, want %q", fake.requests, test.requests)
			}
		})
	}
}

func Test_now_playing_with_a_replaced_refresh_token(t *testing.T) {
	assert(t != nil, "Test_now_playing_with_a_replaced_refresh_token received no test")

	fake := fake_spotify{accepted: "a", grants: []token_response{
		{Access_token: "a", Expires_in: token_seconds, Refresh_token: "second"},
		{Access_token: "a", Expires_in: token_seconds},
		{Access_token: "a", Expires_in: token_seconds},
	}}

	client := fake.client(t)

	for range fake.grants {
		if answer := ask_track(client); answer.Code != http.StatusOK {
			t.Fatalf("status %d, body %q", answer.Code, answer.Body.String())
		}

		client.invalidate_token("a")
	}

	if want := []string{"first", "second", "second"}; !slices.Equal(fake.refreshes, want) {
		t.Fatalf("refresh tokens sent %q, want %q", fake.refreshes, want)
	}
}
