import { createSSRApp } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { renderToString } from 'vue/server-renderer';
import { assert } from '@/assert';
import App from './App.vue';
import { routes } from './routes';

export async function render(path: string): Promise<string> {
    assert(path.startsWith('/'), `render requires an absolute path, received: ${path}`);

    const router = createRouter({ history: createMemoryHistory(), routes });
    const app = createSSRApp(App).use(router);

    await router.push(path);
    await router.isReady();

    const html = await renderToString(app);
    assert(html.length > 0, `render produced no markup for ${path}`);

    return html;
}
