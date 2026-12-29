import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { brotliCompress, constants } from "node:zlib";

import { build, type Plugin, type ResolvedConfig } from "vite";

import { assert } from "./src/assert";

interface Renderer {
    render: (path: string) => Promise<string>;
}

const BROTLI_OPTIONS = Object.freeze({
    params: { [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY },
});

const COMPRESSED_EXTENSIONS: readonly string[] = Object.freeze([
    ".css",
    ".html",
    ".js",
    ".json",
    ".pdf",
    ".svg",
]);

const HOME_PATH = "/";
const IMAGE_INLINE_BYTES_MAX = 8192;
const ROOT_EMPTY = '<div id="app"></div>';
const STYLESHEET_START = '<link rel="stylesheet" crossorigin href="';
const TAG_END = '">';

const brotli_compress = promisify(brotliCompress);

async function compress(directory: string): Promise<void> {
    assert(path.isAbsolute(directory), `compress requires an absolute path: ${directory}`);

    const names = await readdir(directory, { recursive: true });
    const targets = names.filter((name) => COMPRESSED_EXTENSIONS.includes(path.extname(name)));
    assert(targets.length > 0, `compress found nothing to compress in ${directory}`);

    await Promise.all(targets.map(async (name) => {
        const file = path.join(directory, name);
        const compressed = await brotli_compress(await readFile(file), BROTLI_OPTIONS);

        await writeFile(`${file}.br`, compressed);
    }));
}

async function inline_styles(page: string, directory: string): Promise<void> {
    assert(path.isAbsolute(page), `inline_styles requires an absolute path: ${page}`);
    assert(path.isAbsolute(directory), `inline_styles requires an absolute path: ${directory}`);

    const html = await readFile(page, "utf8");
    const [before, ...links] = html.split(STYLESHEET_START);
    assert(links.length > 0, `inline_styles found no stylesheet in ${page}`);

    const styled = await Promise.all(links.map(async (link) => {
        const end = link.indexOf(TAG_END);
        assert(end > 0, `inline_styles found an unfinished stylesheet tag in ${page}`);

        const styles = await readFile(path.join(directory, link.slice(0, end)), "utf8");

        return `<style>${styles.trim()}</style>${link.slice(end + TAG_END.length)}`;
    }));

    await writeFile(page, [before, ...styled].join(""));
}

async function load_renderer(config: ResolvedConfig): Promise<Renderer> {
    assert(config.command === "build", "load_renderer only runs in a build");

    const directory = path.join(config.cacheDir, "render");

    await build({
        build: {
            "assetsInlineLimit": IMAGE_INLINE_BYTES_MAX,
            "copyPublicDir": false,
            "emptyOutDir": true,
            "outDir": directory,
            ssr: "src/render.ts",
        },
        "configFile": config.configFile,
        "logLevel": "warn",
        mode: config.mode,
        root: config.root,
        ssr: { "noExternal": true },
    });

    return import(pathToFileURL(path.join(directory, "render.js")).href) as Promise<Renderer>;
}

export function static_site(): Plugin {
    let config: ResolvedConfig;

    function keep_config(resolved: ResolvedConfig): void {
        assert(resolved.command === "build", "static_site only runs in a build");

        config = resolved;
    }

    return {
        name: "static-site",
        apply: "build",
        "configResolved": keep_config,

        "writeBundle": {
            order: "post",

            async handler({ dir: directory }, bundle) {
                assert(directory !== undefined, "static_site has no directory to write to");
                assert(Object.keys(bundle).length > 0, "static_site received an empty build");

                if (config.build.ssr) return;

                const names = Object.keys(bundle).filter((name) => name.endsWith(".html"));
                const page = path.join(directory, "index.html");
                const shell = await readFile(page, "utf8");
                assert(shell.includes(ROOT_EMPTY), "static_site found no empty #app element");

                const { render } = await load_renderer(config);
                const markup = await render(HOME_PATH);
                const root = `<div id="app" data-path="${HOME_PATH}">${markup}</div>`;

                await writeFile(path.join(directory, "shell.html"), shell);

                await Promise.all(names.map(async (name) => {
                    await inline_styles(path.join(directory, name), directory);
                }));

                const styled = await readFile(page, "utf8");

                await writeFile(page, styled.replace(ROOT_EMPTY, () => root));
                await compress(directory);
            },
        },
    };
}
