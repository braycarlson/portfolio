import { afterEach, describe, expect, test, vi } from 'bun:test';
import { assert } from '@/assert';
import { close_browser } from '@/composables/__tests__/browser';
import { Gpu, type Program } from '../gpu';
import { create_random } from '../random';

const DONE = 1;
const FLOAT = 0x1406;
const FLOAT_VEC4 = 0x8b52;
const FRAMEBUFFER = 0x8d40;
const INT = 0x1404;
const RENDERER = 0x1f01;
const SAMPLER = 0x8b5e;
const TURNS_MOST = 5000;

const UNIFORMS = Object.freeze([
    { name: 'u_balls[0]', type: FLOAT_VEC4 },
    { name: 'u_light', type: SAMPLER },
    { name: 'u_time', type: FLOAT },
    { name: 'u_total', type: INT },
] as const);

interface FakePlace {
    readonly name: string;
    readonly program: FakeProgram;
}

class FakeProgram {
    public readonly held = new Map<string, readonly number[]>();
    public sent = 0;

    public hold(name: string, value: ArrayLike<number> | number): void {
        assert(name.length > 0, 'a uniform has a name');
        assert(value !== undefined, 'nothing is sent');

        this.held.set(name, typeof value === 'number' ? [value] : Array.from(value));
        this.sent += 1;
    }
}

class FakeChip {
    public asked = 0;
    public bound: object | null = null;
    public readonly buffers = new Set<object>();
    public is_lost = false;
    public readonly marks = new Set<object>();
    public program: FakeProgram | null = null;
    public renderer = 'a chip that draws nothing';
    public readonly textures = new Set<object>();

    private readonly turns: number;

    constructor(turns: number) {
        assert(turns >= 0, 'a chip is not done before it begins');

        this.turns = turns;
    }

    public bind(kind: number, buffer: object | null): void {
        assert(kind === FRAMEBUFFER, 'a target is drawn into and read at once');
        assert(buffer === null || this.buffers.has(buffer), 'nobody made this target');

        this.bound = buffer;
    }

    public create(things: Set<object>): object {
        assert(things.size < TURNS_MOST, 'nobody deletes anything');

        const thing = {};
        things.add(thing);

        return thing;
    }

    public drop(things: Set<object>, thing: object): void {
        assert(things.size > 0, 'there is nothing to delete');
        assert(things.has(thing), 'nothing is deleted twice');

        things.delete(thing);
    }

    public read_mark(mark: object): number {
        assert(this.marks.has(mark), 'nobody left this mark');

        this.asked += 1;

        return this.asked > this.turns ? DONE : 0;
    }

    public read_name(what: number): string {
        assert(what === RENDERER, 'nobody needs this number');
        assert(this.renderer.length > 0, 'the chip has a name');

        return this.renderer;
    }

    public send({ name, program }: FakePlace, value: ArrayLike<number> | number): void {
        assert(name.length > 0, 'a uniform has a name');
        assert(program === this.program, 'another program is in use');
        assert(value !== null, 'nothing is sent');

        program.hold(name, value);
    }

    public tell_lost(): boolean {
        return this.is_lost;
    }

    public use(program: FakeProgram): void {
        assert(program instanceof FakeProgram, 'nobody made this program');
        assert(this.marks.size < TURNS_MOST, 'nobody deletes anything');

        this.program = program;
    }
}

function build(gpu: Gpu): { held: FakeProgram; program: Program } {
    assert(gpu.busy, 'the chip tells when a program is linked');

    const program = gpu.finish(gpu.link({ fragment: '#version', vertex: '#version' }));
    const held = program.handle as unknown as FakeProgram;
    assert(held.sent === 0, 'a program begins without values');

    return { held, program };
}

function create_program(): FakeProgram {
    return new FakeProgram();
}

function find_place(program: FakeProgram, name: string): FakePlace {
    assert(program instanceof FakeProgram, 'nobody made this program');
    assert(name.length > 0, 'a uniform has a name');

    return { name: name.replace('[0]', ''), program };
}

function ignore(): void {
    return undefined;
}

function open(turns: number): { chip: FakeChip; gpu: Gpu } {
    assert(turns >= 0, 'a chip is not done before it begins');

    const chip = new FakeChip(turns);
    const { buffers, marks, textures } = chip;

    const calls = {
        'FLOAT': FLOAT,
        'FLOAT_VEC4': FLOAT_VEC4,
        'FRAMEBUFFER': FRAMEBUFFER,
        'INT': INT,
        'RENDERER': RENDERER,
        'SIGNALED': DONE,
        'bindFramebuffer': chip.bind.bind(chip),
        'createFramebuffer': chip.create.bind(chip, buffers),
        'createProgram': create_program,
        'createTexture': chip.create.bind(chip, textures),
        'deleteFramebuffer': chip.drop.bind(chip, buffers),
        'deleteSync': chip.drop.bind(chip, marks),
        'deleteTexture': chip.drop.bind(chip, textures),
        'fenceSync': chip.create.bind(chip, marks),
        'getActiveUniform': read_uniform,
        'getExtension': read_nothing,
        'getParameter': chip.read_name.bind(chip),
        'getProgramParameter': read_total,
        'getSyncParameter': chip.read_mark.bind(chip),
        'getUniformLocation': find_place,
        'isContextLost': chip.tell_lost.bind(chip),
        'isProgram': is_program,
        'uniform1fv': chip.send.bind(chip),
        'uniform1i': chip.send.bind(chip),
        'uniform4fv': chip.send.bind(chip),
        'useProgram': chip.use.bind(chip),
    };

    const gl = new Proxy(calls, { get: read_call });

    return { chip, gpu: new Gpu(gl as unknown as WebGL2RenderingContext) };
}

function is_program(program: unknown): boolean {
    assert(program !== undefined, 'there is no program to ask about');

    return program instanceof FakeProgram;
}

function read_call(calls: object, name: string | symbol): unknown {
    assert(Object.keys(calls).length > 0, 'the chip can do nothing');
    assert(typeof name === 'string', 'WebGL is asked by name');

    return name in calls ? Reflect.get(calls, name) : ignore;
}

function read_nothing(): null {
    return null;
}

function read_total(): number {
    return UNIFORMS.length;
}

function read_uniform(program: FakeProgram, index: number): object | null {
    assert(index >= 0, 'the uniforms are counted from zero');
    assert(program instanceof FakeProgram, 'nobody made this program');

    return UNIFORMS[index] ?? null;
}

describe('the kind of a graphics chip', () => {
    test.each([
        ['Adreno (TM) 619', true, false],
        ['llvmpipe (LLVM 21.1.8, 256 bits)', false, true],
        ['NVIDIA GeForce GTX 980, or similar', false, false],
    ])('is known for %s', (name, mobile, software) => {
        const { chip, gpu } = open(0);
        chip.renderer = name;

        expect([gpu.mobile, gpu.software]).toEqual([mobile, software]);
    });
});

describe('the values of a program', () => {
    const random = create_random(7);

    function pick(): number {
        const value = Math.floor(3 * random()) / 10;
        assert(value < 1, 'the values repeat too seldom');

        return value;
    }

    test('reach the chip when they changed, and only then', () => {
        const { gpu } = open(0);
        const programs = [build(gpu), build(gpu)];
        const balls = new Float32Array(8);
        const light = {};

        for (let turn = 0; turn < 400; turn += 1) {
            for (const { held, program } of programs) {
                const total = Math.round(10 * pick());
                const values = { u_balls: balls, u_light: light, u_time: pick(), u_total: total };
                balls[turn % balls.length] = pick();

                const wanted = new Map<string, readonly number[]>([
                    ['u_balls', Array.from(balls)],
                    ['u_light', [0]],
                    ['u_time', [Math.fround(values.u_time)]],
                    ['u_total', [total]],
                ]);

                const changed = [...wanted].filter(([name, value]) => (
                    !Bun.deepEquals(held.held.get(name), value)
                ));

                const { sent } = held;
                gpu.use(program, values);

                expect(held.held).toEqual(wanted);
                expect(held.sent - sent).toBe(changed.length);
            }
        }
    });
});

describe('a page that waits for the graphics chip', () => {
    afterEach(close_browser);

    test('goes on when everything is drawn', async () => {
        const { chip, gpu } = open(5);
        await gpu.settle();

        expect(chip.asked).toBe(6);
        expect(chip.marks.size).toBe(0);
    });

    test('does not wait for a chip that is gone', async () => {
        const { chip, gpu } = open(Infinity);
        const waiting = gpu.settle();
        chip.is_lost = true;
        await waiting;
        await gpu.settle();

        expect(chip.asked).toBe(0);
    });

    test('does not wait forever', async () => {
        const { chip, gpu } = open(Infinity);
        vi.stubGlobal('setTimeout', queueMicrotask);
        await gpu.settle();

        expect(chip.asked).toBeWithin(1, TURNS_MOST);
        expect(chip.marks.size).toBe(0);
    });
});

describe('a new target', () => {
    test('waits until somebody draws into it', () => {
        const { chip, gpu } = open(0);
        const target = gpu.create_target(4, 3, [{ format: 1, smooth: false }]);

        expect(chip.bound).toBeNull();

        gpu.draw_into(target);

        expect(chip.bound).toBe(target.buffer);

        gpu.create_view(target, 0);

        expect(chip.bound).toBeNull();
    });
});

describe('a view of one texture', () => {
    test('comes and goes without the texture', () => {
        const { chip, gpu } = open(0);
        const layer = { format: 1, smooth: false };
        const target = gpu.create_target(4, 3, [layer, layer]);
        const view = gpu.create_view(target, 1);

        expect(view.textures).toEqual([target.textures[1]]);
        expect(view.buffer).not.toBe(target.buffer);
        expect(chip.buffers.size).toBe(2);

        gpu.drop_view(view);

        expect(chip.buffers.size).toBe(1);
        expect(chip.textures.size).toBe(2);

        gpu.drop_target(target);

        expect(chip.buffers.size + chip.textures.size).toBe(0);
    });
});
