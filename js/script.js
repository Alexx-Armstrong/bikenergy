(() => {
  'use strict';

  const find = (selector, root = document) => root.querySelector(selector);
  const all = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const home = find('#home');
  const calendar = find('#calendar');
  const nav = find('#navigation');
  const menu = find('#menu');

  // Ссылки вида index.html#belokon, которыми делились до версии 2.0.
  // Переход разрешён только на страницы, уже указанные в составе команды.
  function openLegacyProfile() {
    const slug = location.hash.slice(1);
    const card = all('a.member[data-athlete]').find(link => link.dataset.athlete === slug);
    if (!card) return false;
    location.replace(card.href);
    return true;
  }

  if (home) {
    if (openLegacyProfile()) return;
    window.addEventListener('hashchange', openLegacyProfile);
  }

  function toggleMenu(open) {
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
    nav.classList.toggle('open', open);
  }

  const links = all('a', nav);
  menu.addEventListener('click', event => {
    const open = !nav.classList.contains('open');
    toggleMenu(open);
    if (open) {
      nav.scrollTop = 0;
      if (event.detail === 0) links[0].focus({ preventScroll: true });
    }
  });
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) toggleMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav.classList.contains('open')) {
      toggleMenu(false);
      menu.focus({ preventScroll: true });
    }
  });
  find('#head').addEventListener('focusout', event => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) toggleMenu(false);
  });

  const calendarLink = links.find(link => link.getAttribute('href') === 'calendar.html');
  const sections = links.map(link => link === calendarLink ? find('#upcoming') : document.getElementById(link.hash.slice(1)));
  const rosterLink = links.find(link => link.hash === '#roster');
  const contactsLink = links.find(link => link.hash === '#contacts');
  let activeLink;

  function markActive() {
    let current = calendar ? calendarLink : rosterLink;
    if (home) {
      current = links[0];
      sections.forEach((section, index) => {
        if (section && !section.hidden && section.getBoundingClientRect().top <= innerHeight * 0.35) current = links[index];
      });
    }
    if (scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 4) current = contactsLink;
    if (current === activeLink) return;
    for (const link of links) {
      if (link === current) link.setAttribute('aria-current', calendar && link === calendarLink ? 'page' : 'location');
      else link.removeAttribute('aria-current');
    }
    activeLink = current;
  }

  window.addEventListener('scroll', markActive, { passive: true });
  window.addEventListener('resize', () => {
    toggleMenu(false);
    markActive();
  });
  window.addEventListener('pageshow', markActive);
  markActive();

  // Стрелки, клавиатура и горизонтальное перелистывание на сенсорных экранах.
  function controls(root, step) {
    find('.back', root).addEventListener('click', () => step(-1));
    find('.forward', root).addEventListener('click', () => step(1));
    root.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        step(event.key === 'ArrowLeft' ? -1 : 1);
      }
    });

    let start;
    root.addEventListener('touchstart', event => {
      start = event.touches.length === 1 ? event.touches[0] : null;
    }, { passive: true });
    root.addEventListener('touchend', event => {
      if (!start) return;
      const dx = event.changedTouches[0].clientX - start.clientX;
      const dy = event.changedTouches[0].clientY - start.clientY;
      start = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.7) step(dx < 0 ? 1 : -1);
    }, { passive: true });
  }

  if (home) {
    const scenes = all('.scene', home);
    const tabs = all('.tabs button', home);
    let scene = 0;

    function switchScene(n) {
      scene = (n + scenes.length) % scenes.length;
      scenes.forEach((image, index) => {
        image.classList.toggle('current', index === scene);
        image.setAttribute('aria-hidden', String(index !== scene));
        tabs[index].setAttribute('aria-pressed', String(index === scene));
      });
      find('#scene-live').textContent = scenes[scene].alt;
    }

    tabs.forEach((tab, index) => tab.addEventListener('click', () => switchScene(index)));
    controls(home, step => switchScene(scene + step));
  }

  // Просмотр фотографий. У каждой галереи свой порядок и свой счётчик.
  const viewer = find('#viewer');
  if (!viewer) return;
  const photo = find('#photo');
  const caption = find('#caption');
  const origin = find('#origin');
  const icon = find('#enlarge-icon').content;
  let current = 0;
  let opener;
  let shots = [];

  function show(n) {
    current = (n + shots.length) % shots.length;
    const shot = shots[current];
    const image = find('img', shot);
    photo.classList.toggle('story-frame', shot.classList.contains('story'));
    photo.alt = image.alt;
    photo.src = image.src;
    find('#counter').textContent = (current + 1) + ' / ' + shots.length;
    caption.textContent = shot.dataset.label;
    const bio = find('.member-bio', shot);
    if (bio) {
      const description = document.createElement('span');
      description.className = 'member-bio';
      description.textContent = bio.textContent;
      caption.append(description);
    }

    origin.hidden = !shot.dataset.source;
    if (shot.dataset.source) {
      origin.href = 'https://t.me/velotapochkin31/' + shot.dataset.source + '?single';
    } else {
      origin.removeAttribute('href');
    }
  }

  function bindPhoto(trigger, group, index) {
    trigger.append(icon.cloneNode(true));
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.addEventListener('click', () => {
      opener = trigger;
      shots = group;
      show(index);
      viewer.showModal();
    });
  }

  function bindAlbum(group) {
    group.forEach((shot, index) => bindPhoto(shot, group, index));
  }

  if (home) {
    const gallery = all('.grid .shot');
    bindAlbum(gallery);
    bindAlbum(all('button.member'));
    const teamPhoto = find('.team-shot');
    const teamIndex = gallery.indexOf(find('.grid .indoors'));
    if (teamIndex >= 0) bindPhoto(teamPhoto, gallery, teamIndex);
    else bindPhoto(teamPhoto, [teamPhoto], 0);
  } else {
    bindAlbum(all('.ab-grid .shot'));
  }

  controls(viewer, step => show(current + step));
  find('.close', viewer).addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', event => {
    if (event.target.matches('.stage, .viewer-layout')) viewer.close();
  });
  viewer.addEventListener('close', () => {
    opener?.focus({ preventScroll: true });
    photo.removeAttribute('src');
  });
})();

