// Bikenergy 2.3 • Один счётчик для главной и всех страниц команды.
(() => {
  'use strict';

  const counterId = 115966038; // Номер счётчика Яндекс Метрики. 0 отключает аналитику.
  if (!Number.isSafeInteger(counterId) || counterId <= 0) return;
  if (location.protocol !== 'https:' || !['bikenergy.ru', 'www.bikenergy.ru'].includes(location.hostname)) return;

  const footer = document.querySelector('footer .end');
  const canonical = document.querySelector('link[rel="canonical"]')?.href;
  if (!footer || !canonical || document.getElementById('stats-choice')) return;
  // Старые адреса с #имя немедленно перенаправляются на страницу гонщика.
  const profiles = [...document.querySelectorAll('a.member[data-athlete]')];
  if (profiles.some(a => '#' + a.dataset.athlete === location.hash)) return;

  const key = 'bikenergy.stats.v1.' + counterId;
  const lifetime = 180 * 86400000;
  const optOut = 'disableYaCounter' + counterId;
  const trackingOff = () => window[optOut] === true || navigator.globalPrivacyControl === true;
  const storage = {
    get() {
      try {
        const item = JSON.parse(localStorage.getItem(key));
        if (item && ['yes', 'no'].includes(item.choice) && item.until > Date.now()) return item.choice;
      } catch {} // Ограничения хранилища не мешают просмотру сайта.
      return null;
    },
    set(choice) {
      try {
        localStorage.setItem(key, JSON.stringify({ choice, until: Date.now() + lifetime }));
      } catch {
        try { localStorage.removeItem(key); } catch {}
      }
    }
  };

  const settings = document.createElement('button');
  settings.type = 'button';
  settings.className = 'stats-settings';
  settings.textContent = 'Настройки аналитики';
  settings.setAttribute('aria-controls', 'stats-choice');
  footer.insertBefore(settings, footer.querySelector('a'));

  const panel = document.createElement('aside');
  panel.id = 'stats-choice';
  panel.setAttribute('aria-labelledby', 'stats-heading');
  panel.hidden = true;
  panel.innerHTML = `
    <div class="stats-line">
      <strong id="stats-heading" tabindex="-1"><span class="stripes" aria-hidden="true"></span>Статистика сайта</strong>
      <button type="button" class="stats-dismiss" aria-label="Закрыть настройки аналитики">
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5 15 15M5 15 15 5" stroke="currentColor" stroke-width="1.8"/></svg>
      </button>
    </div>
    <p>Можно использовать Яндекс Метрику и cookie? Так мы узнаем, какие карточки команды чаще открывают и по каким ссылкам переходят.</p>
    <p class="stats-state" hidden></p>
    <details>
      <summary>Какие данные передаются</summary>
      <p>После вашего согласия счётчик передаёт Яндексу адрес и заголовок страницы, источник перехода, сведения о браузере и устройстве, IP-адрес и идентификаторы cookie. Для статистики мы передаём код открытой карточки. Метрика учитывает клики и переходы по внешним ссылкам. Запись сеансов через Вебвизор выключена.</p>
      <p>Сайт работает при любом выборе. Мы запоминаем решение в этом браузере на 180 дней. Изменить его можно в разделе «Настройки аналитики» внизу страницы. После отключения счётчика страница перезагрузится.</p>
      <p><a href="https://yandex.ru/legal/confidential/ru/" target="_blank" rel="noopener noreferrer">Политика Яндекса</a> · <a href="https://vk.ru/bikenergy" target="_blank" rel="noopener noreferrer">Связаться с Bikenergy</a></p>
    </details>
    <div class="stats-choices">
      <button type="button" data-stats="no">Отказаться</button>
      <button type="button" data-stats="yes">Разрешить</button>
    </div>`;
  document.body.append(panel);
  const status = panel.querySelector('.stats-state');
  const allow = panel.querySelector('[data-stats="yes"]');
  const deny = panel.querySelector('[data-stats="no"]');
  let choice = storage.get();
  let started = false;
  let fromFooter = false;

  function show(fromSettings) {
    fromFooter = fromSettings;
    status.hidden = !choice && !trackingOff();
    status.textContent = trackingOff() ? 'Браузер блокирует аналитику.' :
      choice === 'yes' ? 'Сейчас аналитика разрешена.' : 'Сейчас аналитика отключена.';
    allow.disabled = trackingOff();
    deny.textContent = choice === 'yes' ? 'Отключить' : 'Отказаться';
    panel.hidden = false;
    settings.setAttribute('aria-expanded', 'true');
    if (fromFooter) panel.querySelector('strong').focus({ preventScroll: true });
  }
  function hide() {
    panel.hidden = true;
    panel.querySelector('details').open = false;
    settings.setAttribute('aria-expanded', 'false');
    if (fromFooter) settings.focus({ preventScroll: true });
    fromFooter = false;
  }
  function reportCard(slug) {
    if (!started || choice !== 'yes' || trackingOff() || !/^[a-z0-9_-]+$/.test(slug)) return;
    window.ym(counterId, 'params', { 'Карточки команды': slug });
  }
  function start() {
    if (started || choice !== 'yes' || trackingOff()) return;
    started = true;
    // Штатная очередь Метрики работает и на медленном соединении.
    window.ym = window.ym || function () {
      (window.ym.a = window.ym.a || []).push(arguments);
    };
    window.ym.l = window.ym.l || Date.now();
    const src = 'https://mc.yandex.ru/metrika/tag.js?id=' + counterId;
    if (![...document.scripts].some(el => el.src === src)) {
      const tag = document.createElement('script');
      tag.async = true;
      tag.referrerPolicy = 'strict-origin';
      tag.src = src;
      document.head.append(tag);
    }

    // Один просмотр при init. Для отчётов сохраняем рекламные метки, но не якоря и произвольные параметры.
    const page = new URL(canonical);
    const current = new URL(location.href);
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'yclid']) {
      const value = current.searchParams.get(key);
      if (value) page.searchParams.set(key, value);
    }
    let referrer = '';
    try {
      const source = new URL(document.referrer);
      if (['http:', 'https:'].includes(source.protocol)) {
        referrer = source.origin + (source.origin === location.origin ? source.pathname : '/');
      }
    } catch {}
    window.ym(counterId, 'init', {
      ssr: true, clickmap: true, ecommerce: 'dataLayer', referrer, url: page.href,
      accurateTrackBounce: true, trackLinks: true, webvisor: false, trackHash: false
    });
    const profile = new URL(canonical).pathname.match(/^\/athletes\/([a-z0-9_-]+)\.html$/);
    if (profile) reportCard(profile[1]);
  }

  function apply(next) {
    choice = next;
    hide();
    if (choice === 'yes') start();
    else if (started) {
      // Убираем уже загруженную библиотеку и её обработчики вместе с документом.
      window[optOut] = true;
      window.location.reload();
    }
  }
  function sync() {
    const updated = storage.get();
    if (choice !== updated) {
      apply(updated);
      if (!choice && !trackingOff()) show(false);
    }
  }
  settings.addEventListener('click', () => panel.hidden ? show(true) : hide());
  panel.querySelector('.stats-dismiss').addEventListener('click', hide);
  document.addEventListener('keydown', event => {
    if (!panel.hidden && event.key === 'Escape' && !document.querySelector('dialog[open]')) hide();
  });
  panel.querySelectorAll('[data-stats]').forEach(button => {
    button.addEventListener('click', () => {
      const next = button.dataset.stats;
      storage.set(next);
      apply(next);
    });
  });
  // Кнопки состава открывают фото без перехода. Для них не создаём второй просмотр страницы.
  document.querySelectorAll('button.member[data-athlete]').forEach(button => {
    button.addEventListener('click', () => {
      if (document.querySelector('#viewer[open]')) reportCard(button.dataset.athlete);
    });
  });
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) sync();
  });
  window.addEventListener('pageshow', event => { if (event.persisted) sync(); });
  settings.setAttribute('aria-expanded', 'false');
  if (!choice && !trackingOff()) show(false);
  else start();
})();
