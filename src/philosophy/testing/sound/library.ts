import type { ClipSource } from './clips';
import camp from './camp.json';
import camp_address from './camp.webm?url';
import caves from './caves.json';
import caves_address from './caves.webm?url';
import effects from './effects.json';
import effects_address from './effects.webm?url';
import forest from './forest.json';
import forest_address from './forest.webm?url';
import mountains from './mountains.json';
import mountains_address from './mountains.webm?url';
import type { PlaceName } from './score';
import town from './town.json';
import town_address from './town.webm?url';

export interface Library {
    readonly effects: ClipSource;
    readonly places: Readonly<Record<PlaceName, ClipSource>>;
}

export const LIBRARY: Library = Object.freeze({
    effects: { address: effects_address, ...effects },
    places: Object.freeze({
        camp: { address: camp_address, ...camp },
        caves: { address: caves_address, ...caves },
        forest: { address: forest_address, ...forest },
        mountains: { address: mountains_address, ...mountains },
        town: { address: town_address, ...town },
    }),
});
