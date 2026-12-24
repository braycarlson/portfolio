import { createApp } from 'vue';
import '@/explainers/styles/base.css';
import App from './App.vue';

createApp(App).mount('#app');
void Promise.allSettled([document.fonts.load('italic 1em Newsreader')]);
