// katex-render.js — рендер всех формул на странице из data-tex атрибутов
import katex from 'katex';

export function renderAllFormulas() {
  document.querySelectorAll('.katex-formula[data-tex]').forEach((el) => {
    const tex = el.getAttribute('data-tex');
    const display = el.hasAttribute('data-display');
    try {
      katex.render(tex, el, { displayMode: display, throwOnError: false, strict: false });
    } catch (e) {
      el.textContent = tex; // запасной вариант: исходный TeX
    }
  });
}
