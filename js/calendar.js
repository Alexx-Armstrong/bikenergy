(() => {
  'use strict';

  const { year, updated, events } = raceCalendar;
  const byId = id => document.getElementById(id);
  const pad = n => String(n).padStart(2, '0');
  const monthOf = date => Number(date.slice(5, 7));
  const dayOf = date => Number(date.slice(8));
  const monthKey = m => year + '-' + pad(m);
  const months = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
    'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
  const genitive = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const week = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
  const local = race => race.series === 'БРФВС';
  const dated = race => race.start.length === 10;
  const last = race => race.end || race.start;
  const ordered = [...events].sort((a, b) =>
    a.start.localeCompare(b.start) || Number(local(b)) - Number(local(a)));
  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  // Сравниваем календарные дни, не переводя дату старта в часовой пояс браузера.
  const clock = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow' });
  let today = clock.format(new Date());
  const past = race => last(race) < today.slice(0, last(race).length);
  const dayLabel = date => dayOf(date) + ' ' + genitive[monthOf(date) - 1];
  function range(race) {
    if (!dated(race)) return months[monthOf(race.start) - 1];
    if (!race.end) return dayLabel(race.start);
    if (monthOf(race.start) !== monthOf(race.end)) {
      return dayLabel(race.start) + ' – ' + dayLabel(race.end);
    }
    return dayOf(race.start) + '–' + dayLabel(race.end);
  }

  function tags(race) {
    const line = element('span', 'race-tags');
    if (race.team && !race.cancelled) line.append(element('span', 'team-tag', 'Стартует Bikenergy'));
    line.append(element('span', local(race) ? 'local-tag' : '', race.series));
    if (race.discipline !== race.title) line.append(element('span', '', race.discipline));
    return line;
  }

  function upcoming() {
    const cards = byId('next-races');
    const next = ordered.filter(r => dated(r) && !r.cancelled && r.start >= today).slice(0, 3);
    byId('upcoming').hidden = !next.length;
    cards.replaceChildren();
    for (const race of next) {
      const link = element('a', 'next-race');
      link.href = 'calendar.html#race-' + race.id;
      const date = element('span', 'next-date', range(race));
      date.append(element('span', '', ' ↗'));
      link.append(date, tags(race), element('strong', '', race.title), element('span', 'race-place', race.place));
      if (race.warning) link.append(element('span', 'race-warning', race.warning));
      cards.append(link);
    }
  }

  function onNewDay(update) {
    const refresh = () => {
      const now = clock.format(new Date());
      if (now !== today) {
        today = now;
        update();
      }
    };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pageshow', refresh);
    setInterval(refresh, 60000);
  }

  if (byId('next-races')) {
    upcoming();
    onNewDay(upcoming);
    return;
  }

  // RFC 5545. Дата окончания исключается, строки не длиннее 75 байт UTF-8.
  function saveRace(race) {
    const end = new Date(last(race) + 'T00:00:00Z');
    end.setUTCDate(end.getUTCDate() + 1);
    const escape = text => text.replace(/[\\,;]/g, '\\$&').replace(/\r?\n/g, '\\n');
    const compact = date => date.replace(/[-:]/g, '').split('.')[0];
    const url = 'https://bikenergy.ru/calendar.html#race-' + race.id;
    const details = [race.series, race.discipline, race.warning, race.description,
      ...(race.program || []).map(part => part.join(' · ')), race.links[0][1], url];
    const lines = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bikenergy//Races//RU',
      'BEGIN:VEVENT', 'UID:' + year + '-' + race.id + '@bikenergy.ru',
      'DTSTAMP:' + compact(new Date().toISOString()) + 'Z',
      'DTSTART;VALUE=DATE:' + compact(race.start),
      'DTEND;VALUE=DATE:' + compact(end.toISOString().slice(0, 10)),
      'SUMMARY:' + escape(race.title), 'LOCATION:' + escape(race.place),
      'DESCRIPTION:' + escape(details.filter(Boolean).join('\n')), 'URL:' + url,
      ...(race.warning ? ['STATUS:TENTATIVE'] : []),
      'END:VEVENT', 'END:VCALENDAR'
    ];
    const encoder = new TextEncoder();
    let output = '';
    for (const line of lines) {
      let width = 0;
      for (const char of line) {
        const bytes = encoder.encode(char).length;
        if (width + bytes > 75) {
          output += '\r\n ';
          width = 1;
        }
        output += char;
        width += bytes;
      }
      output += '\r\n';
    }
    const a = element('a');
    a.download = 'bikenergy-' + year + '-' + race.id + '.ics';
    a.href = URL.createObjectURL(new Blob([output], { type: 'text/calendar;charset=utf-8' }));
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  function raceCard(race) {
    const card = element('details', 'race-entry');
    card.id = 'race-' + race.id;
    const head = element('summary');
    const date = element('span', 'race-date');
    const start = race.start;
    if (!dated(race) || monthOf(start) !== monthOf(last(race))) {
      date.textContent = range(race);
      date.classList.add('date-long');
    } else {
      const days = dayOf(start) + (race.end ? '–' + dayOf(race.end) : '');
      const weekday = week[(new Date(start + 'T00:00:00Z').getUTCDay() + 6) % 7];
      const label = genitive[monthOf(start) - 1] + (race.end ? '' : ' · ' + weekday);
      date.append(element('strong', '', days), element('span', '', label));
    }
    const info = element('span', 'race-info');
    const place = element('span', 'race-place', race.place);
    const warning = race.cancelled ? 'Отменено' : past(race) ? 'В архиве' : race.warning;
    if (warning) place.append(element('span', 'race-warning', ' · ' + warning));
    info.append(tags(race), element('strong', '', race.title), place);
    head.append(date, info, element('span', 'race-chevron'));
    const body = element('div', 'race-body');
    if (race.description) body.append(element('p', '', race.description));
    for (const [name, format, ages] of race.program || []) {
      const block = element('div', 'race-program');
      block.append(element('strong', '', name), element('p', '', format[0].toUpperCase() + format.slice(1)),
        element('p', '', ages));
      body.append(block);
    }
    if (race.series === 'ФВСР') {
      body.append(element('p', 'race-hint', 'В плане ФВСР указан весь период соревнований. Дни заездов сверяйте с программой организатора.'));
    }
    if (local(race)) {
      body.append(element('p', 'race-hint', 'По календарю БРФВС на 2027 год. Дата и место могут меняться в зависимости от оперативной обстановки.'));
    }
    const sources = element('div', 'race-links');
    for (const [label, href] of race.links) {
      if (!href.startsWith('https://')) continue;
      const link = element('a', '', label + ' ↗');
      link.href = href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      sources.append(link);
    }
    body.append(sources);
    const actions = element('div', 'race-buttons');
    if (dated(race) && !past(race) && !race.cancelled) {
      const save = element('button', 'race-save', 'Добавить в календарь');
      save.type = 'button';
      save.addEventListener('click', () => saveRace(race));
      actions.append(save);
    }
    const permalink = element('a', '', 'Ссылка на гонку');
    permalink.href = '#' + card.id;
    actions.append(permalink);
    body.append(actions);
    card.append(head, body);
    return card;
  }

  const query = byId('race-query');
  const month = byId('race-month');
  const days = byId('race-days');
  const list = byId('race-list');
  const more = byId('race-more');
  const unknown = byId('race-unknown');
  const views = [...document.querySelectorAll('[data-view]')];
  const reset = byId('race-reset');
  const toggle = byId('filters-toggle');
  const filters = byId('race-filters');
  const region = byId('race-region');
  const series = byId('race-series');
  const level = byId('race-level');
  const discipline = byId('race-discipline');
  const scopes = [...document.querySelectorAll('[data-scope]')];
  const pageSize = 8;
  let scope = 'all';
  let period = '';
  let view = 'upcoming';
  let matches = [];
  let visible = 0;

  function options(control, values) {
    const sorted = [...new Set(values)].sort((a, b) => a.localeCompare(b, 'ru'));
    for (const text of sorted) control.add(new Option(text, text));
  }
  const regions = r => r.regions.length ? r.regions : ['Регион уточняется'];
  // Одна гонка может одновременно входить в серию организатора и в календарь агрегатора.
  const sources = r => {
    const values = [r.series];
    if (r.links.some(([, url]) => url.startsWith('https://fatracing.ru/events/'))) values.push('FATRACING');
    if (r.series.startsWith('ФВСР')) values.push('ФВСР');
    return values;
  };
  options(region, events.flatMap(regions));
  options(series, events.flatMap(sources));
  options(discipline, events.map(r => r.discipline));
  months.forEach((label, i) => month.add(new Option(label + ' ' + year, i + 1)));
  document.querySelector('[data-scope="team"]').hidden = !events.some(r => r.team && !r.cancelled);

  const normalize = text => text.toLowerCase().replace(/ё/g, 'е').replace(/[^а-яa-z0-9]+/g, ' ').trim();
  const searchText = new Map(events.map(r => {
    const text = normalize([r.title, r.series, r.place, ...r.regions, r.discipline, r.description,
      r.program?.flat().join(' '), ...r.links.map(link => link[0])].join(' '));
    const alias = /индивидуальная|разделк/.test(text) ? ' индивидуальная разделка itt' : '';
    return [r, text + alias];
  }));
  const groups = {
    all: () => true,
    bel: local,
    road: r => r.discipline === 'Шоссе',
    fed: r => r.series.startsWith('ФВСР'),
    team: r => r.team && !r.cancelled
  };
  function filtered() {
    const tokens = normalize(query.value).split(' ').filter(Boolean);
    return ordered.filter(r => (view === 'season' || past(r) === (view === 'archive')) && groups[scope](r) &&
      (!region.value || regions(r).includes(region.value)) &&
      (!series.value || sources(r).includes(series.value)) &&
      (!level.value || r.level === level.value || r.level === 'Смешанные') &&
      (!discipline.value || r.discipline === discipline.value) &&
      tokens.every(token => searchText.get(r).includes(token)));
  }

  // Для месяца учитываем и переходящие гонки. События без дня не занимают ячейки.
  function intersects(race, key) {
    if (!key) return true;
    if (key.length === 10 && !dated(race)) return false;
    return race.start.slice(0, key.length) <= key && last(race).slice(0, key.length) >= key;
  }
  function showMonth(rows) {
    const m = Number(month.value);
    const key = monthKey(m);
    byId('month-prev').disabled = m === 1;
    byId('month-next').disabled = m === 12;
    days.replaceChildren();
    for (const day of week) days.append(element('span', 'weekday', day));
    const offset = (new Date(year, m - 1, 1).getDay() + 6) % 7;
    for (let i = 0; i < offset; i++) days.append(element('span'));
    for (let d = 1; d <= new Date(year, m, 0).getDate(); d++) {
      const date = key + '-' + pad(d);
      const races = rows.filter(r => intersects(r, date));
      const button = element('button', '', d);
      button.type = 'button';
      button.disabled = !races.length;
      const bel = races.some(local);
      button.classList.toggle('local-day', bel);
      button.classList.toggle('start-day', races.some(r => r.start === date));
      button.setAttribute('aria-label', dayLabel(date) + (bel ? ', БРФВС' : '') + ', событий ' + races.length);
      button.setAttribute('aria-pressed', String(period === date));
      button.addEventListener('click', () => {
        period = period === date ? key : date;
        render();
        days.querySelectorAll('button')[d - 1].focus({ preventScroll: true });
      });
      days.append(button);
    }
  }

  function loadMore() {
    const batch = matches.slice(visible, visible + pageSize);
    list.append(...batch.map(raceCard));
    visible += batch.length;
    more.hidden = visible >= matches.length;
    more.textContent = 'Показать ещё · осталось ' + (matches.length - visible);
  }
  more.addEventListener('click', () => {
    const first = visible;
    loadMore();
    list.children[first]?.querySelector('summary').focus();
  });

  function render(follow = false) {
    const rows = filtered();
    if (follow) {
      period = '';
      const nearest = view === 'archive' ? rows.at(-1) : rows.find(dated) || rows[0];
      if (nearest) month.value = String(monthOf(nearest.start));
    }
    showMonth(rows);
    const selected = rows.filter(r => intersects(r, period));
    matches = selected.filter(dated);
    if (view === 'archive') matches.reverse();
    if (period) matches.sort((a, b) => Number(local(b)) - Number(local(a)));
    const pending = selected.filter(r => !dated(r));
    const titles = { upcoming: 'Предстоящие старты', season: 'Весь сезон', archive: 'Архив' };
    const title = period.length === 10 ? dayLabel(period) : period ? months[Number(month.value) - 1] : titles[view];
    byId('result-title').textContent = !matches.length && pending.length ?
      'Найдено · ' + pending.length : title + ' · ' + matches.length;
    byId('race-tools').classList.toggle('searching', !!query.value.trim());
    for (const b of views) b.setAttribute('aria-pressed', String(b.dataset.view === view));
    for (const b of scopes) b.setAttribute('aria-pressed', String(b.dataset.scope === scope));
    const active = [...filters.querySelectorAll('select')].filter(s => s.value).length;
    byId('filter-total').textContent = active ? ' (' + active + ')' : '';
    reset.disabled = !query.value && !active && !period && scope === 'all' && view === 'upcoming';
    visible = 0;
    list.replaceChildren();
    loadMore();
    unknown.hidden = !pending.length;
    unknown.querySelector('summary').textContent = 'Дата уточняется · ' + pending.length;
    byId('race-pending').replaceChildren(...pending.map(raceCard));
    unknown.open = !!pending.length && (!matches.length || !!query.value);
    if (!selected.length) {
      const message = view === 'archive' && !events.some(past) ? 'В архиве пока нет завершившихся соревнований.' :
        'По выбранным условиям стартов нет. Попробуйте другой месяц или измените фильтры.';
      list.append(element('p', 'race-empty', message));
    }
  }

  function clear() {
    scope = 'all';
    query.value = '';
    for (const select of filters.querySelectorAll('select')) select.value = '';
    view = events.every(past) ? 'archive' : 'upcoming';
    period = '';
  }
  reset.addEventListener('click', () => {
    clear();
    render(true);
    query.focus({ preventScroll: true });
  });
  for (const button of scopes) {
    button.addEventListener('click', () => {
      scope = button.dataset.scope;
      render(!period);
    });
  }
  toggle.addEventListener('click', () => {
    filters.hidden = !filters.hidden;
    toggle.setAttribute('aria-expanded', String(!filters.hidden));
  });
  filters.addEventListener('change', () => render(!period));
  query.addEventListener('input', () => render(true));
  function selectMonth(m) {
    month.value = String(m);
    period = monthKey(m);
    render();
  }
  month.addEventListener('change', () => selectMonth(Number(month.value)));
  byId('month-prev').addEventListener('click', () => selectMonth(Number(month.value) - 1));
  byId('month-next').addEventListener('click', () => selectMonth(Number(month.value) + 1));
  for (const button of views) {
    button.addEventListener('click', () => {
      view = button.dataset.view;
      render(true);
    });
  }

  function openLink() {
    const race = events.find(r => '#race-' + r.id === location.hash);
    if (!race) return;
    clear();
    view = past(race) ? 'archive' : 'upcoming';
    selectMonth(monthOf(race.start));
    if (dated(race)) {
      while (visible < matches.length && !byId('race-' + race.id)) loadMore();
    } else unknown.open = true;
    const card = byId('race-' + race.id);
    card.open = true;
    card.querySelector('summary').focus({ preventScroll: true });
    card.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  byId('race-updated').textContent = 'Обновлено ' + dayLabel(updated) + ' ' + updated.slice(0, 4) + '.';
  byId('race-tools').hidden = false;
  clear();
  render(true);
  openLink();
  window.addEventListener('hashchange', openLink);
  onNewDay(() => render(true));
})();
