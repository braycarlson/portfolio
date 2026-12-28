import { render_sound } from './bank';
import { SOUNDS } from './catalog';

for (const sound of SOUNDS) {
    const samples = render_sound(sound);
    self.postMessage({ ...sound, samples }, { transfer: [samples.buffer] });
}

self.close();
