import { isRef, onMounted, onUnmounted, readonly, ref, type Ref } from 'vue';
import { useEventListener, useMediaQuery } from '@vueuse/core';
import { assert } from '@/assert';
import ambient_fragment from '@/assets/shaders/ambient.frag.glsl?raw';
import ambient_vertex from '@/assets/shaders/ambient.vert.glsl?raw';

const CONTEXT_ATTRIBUTES: Readonly<WebGLContextAttributes> = Object.freeze({
    alpha: false,
    antialias: false,
    depth: false,
    'powerPreference': 'low-power',
    stencil: false,
});

const FRAME_INTERVAL_MS = 200;
const PIXEL_RATIO_MAX = 1;
const QUAD_VERTICES: readonly number[] = Object.freeze([-1, -1, 1, -1, -1, 1, 1, 1]);
const QUAD_VERTEX_COUNT = 4;

interface AmbientRenderer {
    context: WebGLRenderingContext;
    resolution_uniform: WebGLUniformLocation;
    time_uniform: WebGLUniformLocation;
}

interface FrameLoop {
    start: () => void;
    stop: () => void;
}

function compile_shader(
    context: WebGLRenderingContext,
    type: number,
    source: string,
): WebGLShader | null {
    assert(
        type === context.FRAGMENT_SHADER || type === context.VERTEX_SHADER,
        `compile_shader received an unknown shader type: ${type}`,
    );

    assert(source.length > 0, 'compile_shader received an empty source');

    const shader = context.createShader(type);
    if (!shader) return null;

    context.shaderSource(shader, source);
    context.compileShader(shader);

    return shader;
}

function create_loop(draw: (time: number) => void): FrameLoop {
    assert(typeof draw === 'function', 'create_loop requires a draw function');

    let animation_id = 0;
    let timer_id = 0;

    function render(time: number): void {
        assert(time >= 0, 'render received a negative time');

        draw(time);
        timer_id = window.setTimeout(start, FRAME_INTERVAL_MS);
    }

    function start(): void {
        animation_id = requestAnimationFrame(render);
    }

    function stop(): void {
        cancelAnimationFrame(animation_id);
        clearTimeout(timer_id);
    }

    return { start, stop };
}

function create_renderer(element: HTMLCanvasElement, is_still: boolean): AmbientRenderer | null {
    assert(element.isConnected, 'create_renderer requires a mounted canvas');
    assert(typeof is_still === 'boolean', 'create_renderer requires a boolean for is_still');

    const attributes = { ...CONTEXT_ATTRIBUTES, 'preserveDrawingBuffer': is_still };

    const context = element.getContext('webgl2', attributes) as WebGLRenderingContext
        || element.getContext('webgl', attributes) as WebGLRenderingContext;

    if (!context) return null;

    const program = context.createProgram();
    if (!program) return null;

    const vertex_shader = compile_shader(context, context.VERTEX_SHADER, ambient_vertex);
    const fragment_shader = compile_shader(context, context.FRAGMENT_SHADER, ambient_fragment);
    if (!vertex_shader) return null;
    if (!fragment_shader) return null;

    context.attachShader(program, vertex_shader);
    context.attachShader(program, fragment_shader);
    context.linkProgram(program);
    context.useProgram(program);

    const buffer = context.createBuffer();
    if (!buffer) return null;

    context.bindBuffer(context.ARRAY_BUFFER, buffer);
    context.bufferData(context.ARRAY_BUFFER, new Float32Array(QUAD_VERTICES), context.STATIC_DRAW);

    const position = context.getAttribLocation(program, 'a_pos');
    if (position < 0) return null;

    context.enableVertexAttribArray(position);
    context.vertexAttribPointer(position, 2, context.FLOAT, false, 0, 0);

    const resolution_uniform = context.getUniformLocation(program, 'u_res');
    const time_uniform = context.getUniformLocation(program, 'u_time');
    if (!resolution_uniform) return null;
    if (!time_uniform) return null;

    return { context, resolution_uniform, time_uniform };
}

function resize_canvas(renderer: AmbientRenderer, element: HTMLCanvasElement): void {
    assert(renderer.context.canvas === element, 'resize_canvas received another canvas');

    const { context, resolution_uniform } = renderer;
    const pixel_ratio = Math.min(window.devicePixelRatio || 1, PIXEL_RATIO_MAX);
    const width = Math.round(element.clientWidth * pixel_ratio);
    const height = Math.round(element.clientHeight * pixel_ratio);

    if (element.width !== width) element.width = width;
    if (element.height !== height) element.height = height;

    context.viewport(0, 0, width, height);
    context.uniform2f(resolution_uniform, width, height);
}

export function use_ambient_canvas(canvas: Ref<HTMLCanvasElement | null>): {
    drawn: Readonly<Ref<boolean>>;
} {
    assert(isRef(canvas), 'use_ambient_canvas requires a ref to a canvas');

    const drawn = ref(false);
    const loop = create_loop(draw);
    const reduced_motion = useMediaQuery('(prefers-reduced-motion: reduce)');

    let renderer: AmbientRenderer | null = null;

    function draw(time: number): void {
        assert(time >= 0, 'draw received a negative time');

        if (!renderer) return;

        const { context, time_uniform } = renderer;

        context.uniform1f(time_uniform, time);
        context.drawArrays(context.TRIANGLE_STRIP, 0, QUAD_VERTEX_COUNT);
    }

    function resize(): void {
        const element = canvas.value;
        if (!element) return;
        if (!renderer) return;

        resize_canvas(renderer, element);
        draw(reduced_motion.value ? 0 : performance.now());
    }

    function initialize(): void {
        const element = canvas.value;
        if (!element) return;

        renderer = create_renderer(element, reduced_motion.value);
        if (!renderer) return;

        resize();
        drawn.value = true;

        if (!reduced_motion.value) loop.start();
    }

    useEventListener('resize', resize);

    useEventListener(canvas, 'webglcontextlost', (event: Event) => {
        event.preventDefault();
        loop.stop();
        renderer = null;
    });

    useEventListener(canvas, 'webglcontextrestored', () => {
        initialize();
    });

    onMounted(() => {
        initialize();
    });

    onUnmounted(() => {
        loop.stop();
    });

    return { drawn: readonly(drawn) };
}
