import { assert } from '@/assert';

const CHIPS_MOBILE = Object.freeze(['adreno', 'maleoon', 'mali', 'powervr', 'xclipse']);
const CHIPS_SOFTWARE = Object.freeze(['basic render', 'llvmpipe', 'swiftshader']);
const NAME_HIDDEN = 'webkit webgl';

export const QUERY_HANDHELD = '(pointer: coarse), (hover: none) and (pointer: fine)';

export interface Renderer {
    readonly mobile: boolean;
    readonly software: boolean;
}

export function is_handheld(): boolean {
    const { matches } = matchMedia(QUERY_HANDHELD);
    assert(typeof matches === 'boolean', 'the media query result is not a boolean');

    return matches;
}

export function read_renderer(gl: WebGL2RenderingContext): Renderer {
    assert(gl.RENDERER > 0, 'the WebGL constant RENDERER is not positive');

    const name = read_name(gl);
    assert(name.length > 0, 'the renderer name is empty');

    return {
        mobile: CHIPS_MOBILE.some((chip) => name.includes(chip)),
        software: CHIPS_SOFTWARE.some((chip) => name.includes(chip)),
    };
}

function read_name(gl: WebGL2RenderingContext): string {
    assert(gl.RENDERER > 0, 'the WebGL constant RENDERER is not positive');

    const shown = String(gl.getParameter(gl.RENDERER)).toLowerCase();

    if (shown !== NAME_HIDDEN) return shown;

    const names = gl.getExtension('WEBGL_debug_renderer_info');

    return names ? String(gl.getParameter(names.UNMASKED_RENDERER_WEBGL)).toLowerCase() : shown;
}
