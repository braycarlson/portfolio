import { createApp, createSSRApp } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';
import { assert } from '@/assert';
import App from './App.vue';
import { routes } from './routes';
import './assets/styles/main.css';

const root = document.getElementById('app');
assert(root !== null, 'main requires the #app element');

const prerendered = root.dataset.path === window.location.pathname;
const router = createRouter({ history: createWebHistory(), routes });
const app = prerendered ? createSSRApp(App) : createApp(App);

app.use(router);

void router.isReady().finally(() => app.mount(root));
