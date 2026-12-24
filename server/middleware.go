package main

import (
	"net/http"
	"strings"
)

func cors(origin string, next http.Handler) http.Handler {
	assert(origin == strings.TrimSpace(origin), "cors received an origin padded with spaces")
	assert(next != nil, "cors received no handler")

	return http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		if origin != "" {
			writer.Header().Set("Access-Control-Allow-Origin", origin)
		}

		writer.Header().Set("Access-Control-Allow-Methods", "GET, OPTIONS")
		writer.Header().Set("Access-Control-Allow-Headers", "Content-Type")

		if request.Method == http.MethodOptions {
			writer.WriteHeader(http.StatusNoContent)
			return
		}

		next.ServeHTTP(writer, request)
	})
}
