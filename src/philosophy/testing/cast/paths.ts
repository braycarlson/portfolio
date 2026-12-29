import { assert } from '@/assert';
import { clamp, mix } from '@/philosophy/engine/easing';
import { create_random } from '@/philosophy/engine/random';
import { at, type Pair } from '@/philosophy/engine/vector';

const SMOOTHINGS = 3;

export interface Post {
    readonly deep: number;
    readonly place: Pair;
    readonly wide: number;
}

export interface Route {
    readonly deep: Pair;
    readonly points: number;
    readonly seed: number;
    readonly span: Pair;
}

export function create_route({ deep, points, seed, span }: Route, posts: readonly Post[]): Pair[] {
    assert(deep[0] < deep[1], 'the z range of the route is empty');
    assert(points > 2, 'the route has fewer than 3 points');
    assert(seed >= 0, 'the seed is negative');
    assert(span[0] < span[1], 'the x range of the route is empty');
    assert(posts.every(({ wide }) => wide > 0), 'the width of a post is not positive');

    const random = create_random(seed);

    let route = Array.from({ length: points }, (_, index): Pair => [
        mix(span[0], span[1], index / (points - 1)),
        mix(deep[0], deep[1], random()),
    ]);

    for (let round = 0; round < SMOOTHINGS; round += 1) {
        route = route.map((point, index): Pair => {
            const [before, after] = [route[index - 1] ?? point, route[index + 1] ?? point];

            return [point[0], (before[1] + point[1] * 2 + after[1]) / 4];
        });

        route = route.map((point) => go_round(point, posts));
    }

    return route;
}

export function cut_route(route: readonly Pair[], share: number): Pair[] {
    assert(route.length > 1, 'the route has fewer than 2 points');
    assert(share >= 0, 'the share of the route is negative');

    const far = clamp(share, 0, 1) * (route.length - 1);
    const whole = Math.floor(far);
    const shown = route.slice(0, whole + 1);

    if (whole < route.length - 1) shown.push(find_spot(route, share));

    return shown;
}

export function even_out(route: readonly Pair[], count: number): Pair[] {
    assert(route.length > 1, 'the route has fewer than 2 points');
    assert(count > 1, 'the number of points is less than 2');

    const passed = [0];

    for (const [index, [x, z]] of route.slice(1).entries()) {
        const before = at(route, index);
        passed.push(at(passed, index) + Math.hypot(x - before[0], z - before[1]));
    }

    const last = route.length - 1;

    return Array.from({ length: count }, (_, step): Pair => {
        const far = at(passed, last) * step / (count - 1);
        const found = passed.findIndex((length) => length >= far);
        const next = clamp(found < 0 ? last : found, 1, last);
        const [start, end] = [at(passed, next - 1), at(passed, next)];
        const [from, to] = [at(route, next - 1), at(route, next)];
        const share = end > start ? clamp((far - start) / (end - start), 0, 1) : 0;

        return [mix(from[0], to[0], share), mix(from[1], to[1], share)];
    });
}

export function find_spot(route: readonly Pair[], share: number): Pair {
    assert(route.length > 1, 'the route has fewer than 2 points');
    assert(Number.isFinite(share), 'the share of the route is not finite');

    const far = clamp(share, 0, 1) * (route.length - 1);
    const whole = Math.min(Math.floor(far), route.length - 2);
    const [from, to] = [at(route, whole), at(route, whole + 1)];

    return [mix(from[0], to[0], far - whole), mix(from[1], to[1], far - whole)];
}

export function go_round(point: Pair, posts: readonly Post[]): Pair {
    assert(point.every(Number.isFinite), 'a coordinate of the point is not finite');
    assert(posts.every(({ deep }) => deep > 0), 'the depth of a post is not positive');

    return posts.reduce((spot, post) => push_out(spot, post), point);
}

export function measure(route: readonly Pair[]): number {
    assert(route.length > 1, 'the route has fewer than 2 points');
    assert(route.every((point) => point.every(Number.isFinite)), 'a route point is not finite');

    return route.slice(1).reduce((sum, [x, z], index) => {
        const before = at(route, index);

        return sum + Math.hypot(x - before[0], z - before[1]);
    }, 0);
}

function push_out(point: Pair, { deep, place, wide }: Post): Pair {
    assert(point.every(Number.isFinite), 'a coordinate of the point is not finite');
    assert(place.every(Number.isFinite), 'the position of the post is not finite');
    assert(Math.min(deep, wide) > 0, 'the size of the post is not positive');

    const [x, z] = [(point[0] - place[0]) / wide, (point[1] - place[1]) / deep];

    if (Math.hypot(x, z) >= 1) return point;

    const side = z >= 0 ? 1 : -1;

    return [point[0], place[1] + side * deep * Math.sqrt(1 - x * x)];
}
