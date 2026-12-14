/* Komponen bersama: dock, drawer mobile, dan tema. */
$(function () {
  const root = document.documentElement;
  const page = $('body').data('page');
  const menu = [
    ['index', 'Dashboard', 'layout-dashboard'],
    ['products', 'Products', 'package'],
    ['sales', 'Sales', 'shopping-cart'],
    ['transactions', 'Transactions', 'receipt'],
    ['reports', 'Reports', 'bar-chart-3'],
    ['settings', 'Settings', 'settings']
  ];
  const icon = name => `<i data-lucide="${name}" aria-hidden="true"></i>`;
  const links = menu.map(([id, label, ic]) =>
    `<a href="${id}.html" data-label="${label}" aria-label="${label}" ${id === page ? 'class="active" aria-current="page"' : ''}>${icon(ic)}<span>${label}</span></a>`
  ).join('');

  const quick = menu.slice(0, 4).map(([id, label, ic]) =>
    `<a href="${id}.html" ${id === page ? 'class="active" aria-current="page"' : ''}>${icon(ic)}<span>${label}</span></a>`).join('');
  $('main').wrap('<div class="sheet"></div>');
  $('body').prepend(`
    <nav class="dock" aria-label="Menu utama">
      <div class="brand"></div>
      ${links}
      <hr>
      <button class="dock-toggle" type="button"></button>
    </nav>
    <nav class="bar" aria-label="Menu cepat">${quick}<button class="bar-toggle" type="button"></button></nav>`);
  $('.dock a, .dock hr, .dock button').each((i, el) => el.style.setProperty('--i', i));

  // Sidebar mengikuti Informasi toko: logo jika ada, jika tidak nama toko.
  function renderBrand() {
    const { storeName, logo } = Store.get('settings', {}) || {};
    const name = storeName || 'TECHSTOCK';
    const hasLogo = /^data:image\/png;base64,/.test(logo || '');
    const content = hasLogo ? $('<img>', { src: logo, alt: name }) : [$(icon('cpu')), $('<span>').text(name)];
    $('.brand').toggleClass('has-logo', hasLogo).attr('title', name).empty().append(content);
    lucide.createIcons();
  }
  $(document).on('settings:change', renderBrand);
  renderBrand();

  function renderTheme() {
    $('[data-set-theme]').each(function () {
      $(this).attr('aria-pressed', $(this).data('set-theme') === root.dataset.theme);
    });
    lucide.createIcons();
  }
  function setTheme(theme) {
    root.dataset.theme = theme;
    Store.set('theme', theme);
    renderTheme();
  }
  /* Push back: halaman mundur dan memperlihatkan menu di belakangnya. */
  const sheet = $('.sheet')[0], main = $('main')[0], body = $('body');
  let scroll = 0, timer;
  const isOpen = () => body.hasClass('open');

  function renderToggle(open) {
    const label = open ? 'Tutup menu' : 'Buka menu';
    $('.dock-toggle').html(`${icon(open ? 'x' : 'menu')}<span>Tutup</span>`).attr({ 'aria-label': label, 'aria-expanded': open, 'data-label': 'Menu' });
    $('.bar-toggle').html(`${icon(open ? 'x' : 'menu')}<span>${open ? 'Tutup' : 'Menu'}</span>`).attr({ 'aria-label': label, 'aria-expanded': open });
    lucide.createIcons();
  }
  function push(open) {
    if (open === isOpen()) return;
    clearTimeout(timer);
    if (open) {
      if (!body.hasClass('pushed')) scroll = window.scrollY;
      body.addClass('pushed');
      sheet.scrollTop = scroll; // posisi gulir halaman dipertahankan di dalam kartu
      sheet.offsetWidth; // paksa reflow agar transisi berjalan
      body.addClass('open');
    } else {
      body.removeClass('open');
      timer = setTimeout(() => { body.removeClass('pushed'); window.scrollTo(0, scroll); }, 450);
    }
    main.inert = open;
    renderToggle(open);
  }

  $('[data-set-theme]').on('click', function () { setTheme($(this).data('set-theme')); });
  $('.dock-toggle, .bar-toggle').on('click', () => push(!isOpen()));
  $(sheet).on('click', () => { if (isOpen()) push(false); });
  $(document).on('keydown', e => { if (e.key === 'Escape') push(false); });
  window.matchMedia('(max-width: 767px)').addEventListener('change', () => push(false));
  $(window).on('pageshow', e => { if (e.originalEvent.persisted) push(false); });
  // Sinkronkan antar tab.
  $(window).on('storage', () => {
    renderBrand();
    root.dataset.theme = Store.get('theme', root.dataset.theme);
    renderTheme();
  });

  renderToggle(false);
  renderTheme();
});
