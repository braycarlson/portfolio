import { assert } from '@/utils/assert';
import type { Library } from '../engine/library';
import type { Scene } from '../engine/scene';

export async function load_scene(id: string, library: Library): Promise<Scene> {
    assert(id.length > 0, 'a scene has a name');
    assert(library !== null, 'a scene takes its props from the library');

    const scene = await load_safety(id, library)
        ?? await load_performance(id, library)
        ?? await load_experience(id, library);
    assert(scene !== null, `there is no scene called ${id}`);

    return scene;
}

async function load_experience(id: string, library: Library): Promise<Scene | null> {
    assert(id.length > 0, 'a scene has a name');
    assert(library !== null, 'a scene takes its props from the library');

    switch (id) {
        case 'biodigital-jazz': {
            const { BiodigitalJazz } = await import('./biodigital-jazz/scene');

            return BiodigitalJazz.load(library);
        }
        case 'nouns-and-verbs': {
            const { NounsAndVerbs } = await import('./nouns-and-verbs/scene');

            return NounsAndVerbs.load(library);
        }
        case 'opening': {
            const { Opening } = await import('./opening/scene');

            return Opening.load(library);
        }
        case 'simplicity-and-elegance': {
            const { SimplicityAndElegance } = await import('./simplicity-and-elegance/scene');

            return SimplicityAndElegance.load(library);
        }
        default:
            return null;
    }
}

async function load_performance(id: string, library: Library): Promise<Scene | null> {
    assert(id.length > 0, 'a scene has a name');
    assert(library !== null, 'a scene takes its props from the library');

    switch (id) {
        case 'control-plane': {
            const { ControlPlane } = await import('./control-plane/scene');

            return ControlPlane.load(library);
        }
        case 'make-the-roads-bigger': {
            const { MakeTheRoadsBigger } = await import('./make-the-roads-bigger/scene');

            return MakeTheRoadsBigger.load(library);
        }
        case 'primary-colors': {
            const { PrimaryColors } = await import('./primary-colors/scene');

            return PrimaryColors.load(library);
        }
        case 'zero-copy': {
            const { ZeroCopy } = await import('./zero-copy/scene');

            return ZeroCopy.load(library);
        }
        default:
            return null;
    }
}

async function load_safety(id: string, library: Library): Promise<Scene | null> {
    assert(id.length > 0, 'a scene has a name');
    assert(library !== null, 'a scene takes its props from the library');

    switch (id) {
        case 'assertions': {
            const { Assertions } = await import('./assertions/scene');

            return Assertions.load(library);
        }
        case 'dimensionality': {
            const { Dimensionality } = await import('./dimensionality/scene');

            return Dimensionality.load(library);
        }
        case 'explicit-limits': {
            const { ExplicitLimits } = await import('./explicit-limits/scene');

            return ExplicitLimits.load(library);
        }
        case 'logical-interfaces': {
            const { LogicalInterfaces } = await import('./logical-interfaces/scene');

            return LogicalInterfaces.load(library);
        }
        case 'power-of-ten': {
            const { PowerOfTen } = await import('./power-of-ten/scene');

            return PowerOfTen.load(library);
        }
        case 'static-memory-allocation': {
            const { StaticMemoryAllocation } = await import('./static-memory-allocation/scene');

            return StaticMemoryAllocation.load(library);
        }
        case 'zero-dependencies': {
            const { ZeroDependencies } = await import('./zero-dependencies/scene');

            return ZeroDependencies.load(library);
        }
        case 'zero-technical-debt': {
            const { ZeroTechnicalDebt } = await import('./zero-technical-debt/scene');

            return ZeroTechnicalDebt.load(library);
        }
        default:
            return null;
    }
}
