import path from "node:path";

import tailwindcss from "@tailwindcss/postcss";
import vue from "@vitejs/plugin-vue";
import autoprefixer from "autoprefixer";
import { defineConfig } from "vite";

import { static_site } from "./static_site";

export default defineConfig({
    plugins: [vue({ features: { "optionsAPI": false } }), static_site()],
    css: {
        postcss: {
            plugins: [tailwindcss(), autoprefixer()],
        },
    },
    resolve: {
        alias: {
            "@": path.resolve(__dirname, "./src"),
        },
    },
    build: {
        "modulePreload": { polyfill: false },
        "rolldownOptions": {
            input: {
                portfolio: path.resolve(__dirname, "./index.html"),
                power_of_ten: path.resolve(__dirname, "./power-of-ten/index.html"),
                testing: path.resolve(__dirname, "./testing/index.html"),
                tigerstyle: path.resolve(__dirname, "./tigerstyle/index.html"),
            },
        },
    },
    server: {
        host: '0.0.0.0',
        port: 5173,
        proxy: {
            '/api': {
                target: process.env.API_URL || 'http://localhost:8080',
                "changeOrigin": true,
            },
        },
        watch: {
            "usePolling": true,
        },
    },
});
