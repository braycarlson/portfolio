import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import HomePage from './pages/HomePage.vue';

function load_resume_page(): Promise<typeof import('./pages/ResumePage.vue')> {
    return import('./pages/ResumePage.vue');
}

const routes: readonly RouteRecordRaw[] = Object.freeze([
    { path: '/', name: 'home', component: HomePage },
    { path: '/resume', name: 'resume', component: load_resume_page },
]);

const router = createRouter({
    history: createWebHistory(),
    routes,
});

export default router;
