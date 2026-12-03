// Shared popup menu used by rows in several pages
export const MENU_ICONS = {
    edit: 'M200-200h57l391-391-57-57-391 391v57Zm-80 80v-170l528-527q12-11 26.5-17t30.5-6q16 0 31 6t26 18l55 56q12 11 17.5 26t5.5 30q0 16-5.5 30.5T817-647L290-120H120Z',
    pause: 'M520-200v-560h240v560H520Zm-320 0v-560h240v560H200Z',
    play: 'M320-200v-560l440 280-440 280Z',
    copy: 'M360-240q-33 0-56.5-23.5T280-320v-480q0-33 23.5-56.5T360-880h360q33 0 56.5 23.5T800-800v480q0 33-23.5 56.5T720-240H360ZM200-80q-33 0-56.5-23.5T120-160v-560h80v560h440v80H200Z',
    timer: 'M360-840v-80h240v80H360Zm80 440h80v-240h-80v240Zm40 320q-74 0-139.500-28.500T226-186q-49-49-77.500-114.500T120-440q0-74 28.500-139.500T226-694q49-49 114.500-77.500T480-800q62 0 119 20t107 58l56-56 56 56-56 56q38 50 58 107t20 119q0 74-28.500 139.500T734-186q-49 49-114.500 77.500T480-80Z',
    info: 'M440-280h80v-240h-80v240Zm40-320q17 0 28.500-11.500T520-640q0-17-11.500-28.500T480-680q-17 0-28.500 11.500T440-640q0 17 11.500 28.500T480-600Zm0 520q-83 0-156-31.500T197-197q-54-54-85.500-127T80-480q0-83 31.500-156T197-763q54-54 127-85.500T480-880q83 0 156 31.500T763-763q54 54 85.500 127T880-480q0 83-31.500 156T763-197q-54 54-127 85.500T480-80Z',
    check: 'M382-240 154-468l57-57 171 171 367-367 57 57-424 424Z',
    delete: 'M277-112q-38 0-64-26.500T187-203v-515h-46v-91h213v-45h251v45h214v91h-46v515q0 38-26.500 64.500T683-112H277Zm78-168h86v-360h-86v360Zm163 0h86v-360h-86v360Z'
};

const MENU_CSS = `
#row-menu { position: fixed; z-index: 1000; min-width: 190px; background: var(--md-sys-color-surface-container-high); border-radius: 12px; padding: 6px 0; box-shadow: 0 4px 16px rgba(0,0,0,.25); }
#row-menu button { display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px 16px; border: none; background: transparent; color: var(--md-sys-color-on-surface); font-family: inherit; font-size: 0.95em; text-align: start; }
#row-menu button.danger { color: var(--md-sys-color-error); }
`;
function ensureMenuStyle() {
    if (document.getElementById('row-menu-style')) return;
    const st = document.createElement('style');
    st.id = 'row-menu-style';
    st.textContent = MENU_CSS;
    document.head.appendChild(st);
}

/**
 * Small popup menu anchored to a row button
 * @param {HTMLElement} anchor - Button that opened the menu
 * @param {{icon: string, label: string, danger?: boolean, run: Function}[]} items
 */
export function openRowMenu(anchor, items) {
    ensureMenuStyle();
    document.getElementById('row-menu')?.remove();
    const menu = document.createElement('div');
    menu.id = 'row-menu';
    items.forEach(({ icon, label, danger, run }) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = danger ? 'danger' : '';
        btn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" height="20px" viewBox="0 -960 960 960" width="20px" fill="currentColor"><path d="${MENU_ICONS[icon]}"/></svg><span></span>`;
        btn.querySelector('span').textContent = label;
        btn.onclick = () => { menu.remove(); run(); };
        menu.appendChild(btn);
    });
    document.body.appendChild(menu);
    const r = anchor.getBoundingClientRect();
    const mh = menu.offsetHeight, mw = menu.offsetWidth;
    const top = r.bottom + mh > window.innerHeight - 70 ? Math.max(8, r.top - mh) : r.bottom;
    menu.style.top = `${top}px`;
    menu.style.left = `${Math.max(8, Math.min(r.right - mw, window.innerWidth - mw - 8))}px`;
    const close = (e) => {
        if (menu.contains(e.target)) return;
        menu.remove();
        document.removeEventListener('click', close, true);
    };
    setTimeout(() => document.addEventListener('click', close, true), 0);
}
