/*
 * Format plików treści aplikacji „Reszel i Okolice” dla panelu Sveltia CMS.
 *
 * Aplikacja trzyma teksty jako obiekty {"pl": "…", "de": "…", "en": "…"} w każdym polu
 * (schemat w docs/schema.md). Panel pokazuje języki obok siebie tylko wtedy, gdy wpis ma
 * postać {"pl": {…}, "de": {…}, "en": {…}} (struktura i18n „single_file”). Ten plik
 * zamienia jedną postać na drugą przy odczycie (fromFile) i z powrotem przy zapisie
 * (toFile), więc panel edytuje pliki assets/content/*.json wprost, bez zmiany schematu.
 *
 * Zasada: odczyt i zapis bez zmian w treści dają ten sam plik co do bajta.
 * Sprawdza to w CI test tool/panel_format_test.js. Kopia tego pliku działa na stronie
 * panelu (repozytorium reszel-panel), opis w panel/README.md.
 */
(function (root) {
  'use strict';

  const LOCALES = ['pl', 'de', 'en'];
  const DEFAULT_LOCALE = 'pl';
  const MEDIA_ROOT = '/assets/media/';
  // Pole pomocnicze: współrzędne wklejone z Map Google („54.0506, 21.1464”).
  const PASTE_FIELD = 'wspolrzedne';

  // Opis plików: kolejność kluczy jak w schemacie, pola tekstowe (TL), listy obiektów,
  // obiekty zagnieżdżone, pola zawsze obecne (z wartością domyślną), listy opcjonalne
  // (pustej nie ma w pliku) i ścieżki plików mediów.
  const TYPES = {
    places: {
      detect: (e) => 'category' in e && 'location' in e,
      order: ['id', 'category', 'name', 'summary', 'shortDesc', 'longDesc', 'visit', 'location',
        'yearFrom', 'yearTo', 'images', 'narrationIds', 'floorplanId', 'routeIds', 'sourceIds'],
      tl: ['name', 'summary', 'shortDesc', 'longDesc'],
      lists: { images: 'image' },
      objects: { visit: 'visit' },
      always: { yearFrom: null, yearTo: null, images: [], narrationIds: [], routeIds: [], sourceIds: [] },
      location: true,
    },
    // Blok „Zwiedzanie” w karcie obiektu (pole opcjonalne, od schematu 2).
    visit: {
      order: ['hours', 'tickets', 'accessibility', 'duration', 'note', 'address', 'phone', 'website',
        'checked'],
      tl: ['hours', 'tickets', 'accessibility', 'note'],
    },
    image: {
      // Pola opcjonalne: cutout, zabytek z tego zdjęcia wycięty z tła (od schematu 3),
      // i alt, opis zdjęcia dla niewidomych (od schematu 6).
      order: ['file', 'cutout', 'caption', 'alt', 'credit', 'license'],
      tl: ['caption', 'alt'],
      media: ['file', 'cutout'],
    },
    events: {
      detect: (e) => 'year' in e && 'placeId' in e,
      order: ['id', 'year', 'date', 'title', 'shortDesc', 'location', 'placeId'],
      tl: ['title', 'shortDesc'],
      location: true,
    },
    floorplans: {
      detect: (e) => 'levels' in e && 'points' in e,
      order: ['id', 'placeId', 'title', 'intro', 'sourceIds', 'levels', 'points'],
      tl: ['title', 'intro'],
      lists: { levels: 'level', points: 'point' },
    },
    level: { order: ['id', 'name', 'image'], tl: ['name'], media: ['image'] },
    point: {
      order: ['id', 'label', 'order', 'levelId', 'x', 'y', 'name', 'shortDesc', 'longDesc', 'images',
        'narrationId'],
      tl: ['name', 'shortDesc', 'longDesc'],
      lists: { images: 'image' },
      always: { images: [], narrationId: null },
    },
    routes: {
      detect: (e) => 'stops' in e && 'groups' in e,
      order: ['id', 'name', 'shortDesc', 'longDesc', 'geometry', 'sourceIds', 'groups', 'stops', 'quiz',
        'narrationIds'],
      tl: ['name', 'shortDesc', 'longDesc'],
      lists: { groups: 'group', stops: 'stop', quiz: 'question' },
      optional: ['quiz', 'narrationIds'],
    },
    group: { order: ['id', 'name'], tl: ['name'] },
    stop: { order: ['label', 'placeId', 'groupId'], always: { groupId: null } },
    // Pytanie quizu po spacerze (lista opcjonalna, od schematu 5).
    question: {
      order: ['placeId', 'question', 'answer', 'wrong1', 'wrong2', 'explanation'],
      tl: ['question', 'answer', 'wrong1', 'wrong2', 'explanation'],
    },
    society: {
      detect: (e) => 'achievements' in e,
      order: ['name', 'logo', 'intro', 'achievements', 'contact'],
      tl: ['name', 'intro', 'contact'],
      lists: { achievements: 'achievement' },
      media: ['logo'],
    },
    achievement: {
      // Pole opcjonalne: icon, rysunek przy osiągnięciu (od schematu 7).
      order: ['year', 'title', 'desc', 'icon', 'image'],
      tl: ['title', 'desc'],
      always: { year: null, image: null },
      media: ['image'],
    },
    sources: {
      detect: (e) => 'publisher' in e || 'author' in e,
      order: ['id', 'title', 'author', 'publisher', 'year', 'permission'],
      tl: ['permission'],
      always: { permission: null },
    },
    categories: {
      detect: (e) => 'icon' in e && 'color' in e,
      order: ['id', 'name', 'icon', 'color', 'order'],
      tl: ['name'],
    },
    // Ekran „Informacje praktyczne” (practical.json, od schematu 2).
    practical: {
      detect: (e) => 'sections' in e && 'checked' in e,
      order: ['checked', 'sections'],
      lists: { sections: 'section' },
    },
    section: {
      order: ['id', 'title', 'icon', 'text', 'points', 'routeId'],
      tl: ['title', 'text'],
      lists: { points: 'practicalPoint' },
    },
    practicalPoint: {
      order: ['id', 'name', 'location', 'note'],
      tl: ['name', 'note'],
      location: true,
    },
    // Ekran „Wypatrz w Reszlu” (details.json, od schematu 4): grupy szczegółów.
    details: {
      detect: (e) => 'details' in e,
      order: ['id', 'name', 'details'],
      tl: ['name'],
      lists: { details: 'detail' },
    },
    detail: {
      order: ['id', 'placeId', 'name', 'hint', 'desc', 'images'],
      tl: ['name', 'hint', 'desc'],
      lists: { images: 'image' },
      always: { images: [] },
    },
  };
  const ARRAY_TYPES = ['places', 'events', 'floorplans', 'routes', 'sources', 'categories',
    'details'];
  // Pliki z jednym obiektem zamiast listy wpisów.
  const OBJECT_TYPES = ['society', 'practical'];

  const has = (list, key) => Array.isArray(list) && list.includes(key);
  const isEmpty = (v) => v === undefined || v === null || v === '' ||
    (Array.isArray(v) && v.length === 0);
  const isTL = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) &&
    Object.keys(v).length > 0 && Object.keys(v).every((k) => LOCALES.includes(k));
  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

  const toPanelMedia = (v) => (typeof v === 'string' && v && !v.startsWith('/') ? MEDIA_ROOT + v : v);
  const fromPanelMedia = (v) => (typeof v === 'string' && v.startsWith(MEDIA_ROOT)
    ? v.slice(MEDIA_ROOT.length) : v);

  const toGeoJSON = (loc) => (loc && typeof loc.lat === 'number' && typeof loc.lon === 'number'
    ? JSON.stringify({ type: 'Point', coordinates: [loc.lon, loc.lat] }) : '');

  const fromGeoJSON = (v) => {
    if (v && typeof v === 'object' && typeof v.lat === 'number') return v;
    if (typeof v !== 'string' || !v) return undefined;
    try {
      const g = JSON.parse(v);
      if (g && g.type === 'Point' && Array.isArray(g.coordinates)) {
        return { lat: g.coordinates[1], lon: g.coordinates[0] };
      }
    } catch (e) {
      // nieczytelna wartość: zostawiamy pole puste, walidator to zgłosi
    }
    return undefined;
  };

  // Położenia obiektów z places.json: nowe wydarzenie bez własnej pinezki dostaje
  // położenie swojego obiektu (tak jest we wszystkich dotychczasowych wydarzeniach).
  const placeLocations = new Map();
  const rememberPlaces = (places) => {
    for (const p of places) {
      if (p && typeof p.id === 'string' && p.location && typeof p.location.lat === 'number') {
        placeLocations.set(p.id, { lat: p.location.lat, lon: p.location.lon });
      }
    }
  };
  const placeLocation = (id) => {
    const loc = typeof id === 'string' ? placeLocations.get(id) : undefined;
    return loc ? { lat: loc.lat, lon: loc.lon } : undefined;
  };

  const parsePasted = (v) => {
    if (typeof v !== 'string') return undefined;
    const m = v.match(/(-?\d{1,3}(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:[.,]\d+)?)/);
    if (!m) return undefined;
    const num = (s) => Number(s.replace(',', '.'));
    const lat = num(m[1]);
    const lon = num(m[2]);
    return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : undefined;
  };

  /* Plik aplikacji -> wpis panelu (jeden język). */
  function split(type, obj, locale, inList) {
    const desc = TYPES[type];
    const isDefault = locale === DEFAULT_LOCALE;
    const out = {};
    for (const [key, v] of Object.entries(obj)) {
      if (has(desc.tl, key)) {
        if (isTL(v) && typeof v[locale] === 'string') out[key] = v[locale];
      } else if (desc.lists && desc.lists[key]) {
        const itemType = desc.lists[key];
        if (Array.isArray(v) && (isDefault || TYPES[itemType].tl)) {
          out[key] = v.map((item) => split(itemType, item, locale, true));
        } else if (isDefault) {
          out[key] = v;
        }
      } else if (desc.objects && desc.objects[key]) {
        // Obiekt zagnieżdżony (np. visit): jak element listy, w każdym języku.
        if (isObject(v)) out[key] = split(desc.objects[key], v, locale, true);
        else if (isDefault) out[key] = v;
      } else if (key === 'location' && desc.location) {
        if (isDefault) out[key] = toGeoJSON(v);
      } else if (isDefault || inList) {
        out[key] = has(desc.media, key) ? toPanelMedia(v) : v;
      }
    }
    return out;
  }

  const makeTL = (key, versions, required) => {
    const tl = {};
    for (const locale of LOCALES) {
      const s = versions[locale] && versions[locale][key];
      if (typeof s === 'string' && s !== '') tl[locale] = s;
    }
    if (Object.keys(tl).length) return tl;
    return required ? {} : undefined;
  };

  /* Wpis panelu (wszystkie języki) -> obiekt w schemacie aplikacji. */
  function merge(type, versions) {
    const desc = TYPES[type];
    const pl = versions[DEFAULT_LOCALE] || {};
    const always = desc.always || {};
    const out = {};
    for (const key of desc.order) {
      let value;
      if (has(desc.tl, key)) {
        value = makeTL(key, versions, false);
      } else if (desc.lists && desc.lists[key]) {
        const itemType = desc.lists[key];
        const items = Array.isArray(pl[key]) ? pl[key] : [];
        value = items.map((item, i) => {
          const itemVersions = {};
          for (const locale of LOCALES) {
            const list = versions[locale] && versions[locale][key];
            itemVersions[locale] = locale === DEFAULT_LOCALE ? item : (Array.isArray(list) ? list[i] : undefined);
          }
          return merge(itemType, itemVersions);
        });
        if (!value.length && !(key in always) && !(key in pl)) value = undefined;
      } else if (desc.objects && desc.objects[key]) {
        // Pusty albo usunięty w panelu blok (null, same puste pola) nie trafia do pliku.
        if (isObject(pl[key])) {
          const objVersions = {};
          for (const locale of LOCALES) {
            const o = versions[locale] && versions[locale][key];
            objVersions[locale] = isObject(o) ? o : undefined;
          }
          value = merge(desc.objects[key], objVersions);
          if (!Object.keys(value).length) value = undefined;
        } else {
          value = pl[key];
        }
      } else if (key === 'location' && desc.location) {
        value = parsePasted(pl[PASTE_FIELD]) || fromGeoJSON(pl[key]) ||
          (type === 'events' ? placeLocation(pl.placeId) : undefined);
      } else {
        value = has(desc.media, key) ? fromPanelMedia(pl[key]) : pl[key];
      }
      if (isEmpty(value) && !(Array.isArray(value) && key in always)) {
        if (key in always) out[key] = always[key];
        else if (Array.isArray(value) && key in pl && !has(desc.optional, key)) out[key] = value;
        continue;
      }
      out[key] = value;
    }
    // Pola spoza opisu zostają bez zmian (np. dodane później do schematu).
    for (const [key, v] of Object.entries(pl)) {
      if (!desc.order.includes(key) && key !== PASTE_FIELD && v !== undefined) out[key] = v;
    }
    return out;
  }

  const detect = (entries) => {
    for (const name of ARRAY_TYPES) {
      if (entries.some((e) => e && typeof e === 'object' && TYPES[name].detect(e))) return name;
    }
    return undefined;
  };

  function fromFile(text) {
    const data = JSON.parse(text);
    if (Array.isArray(data)) {
      const type = detect(data);
      if (!type) return data;
      if (type === 'places') rememberPlaces(data);
      return data.map((e) => Object.fromEntries(LOCALES.map((l) => [l, split(type, e, l, false)])));
    }
    const type = isObject(data) ? OBJECT_TYPES.find((name) => TYPES[name].detect(data)) : undefined;
    if (type) return Object.fromEntries(LOCALES.map((l) => [l, split(type, data, l, false)]));
    return data;
  }

  function toFile(value) {
    let data = value;
    if (Array.isArray(value)) {
      const pls = value.map((e) => (e && typeof e === 'object' && e[DEFAULT_LOCALE]) || null);
      const type = pls.every((p) => p) ? detect(pls) : undefined;
      if (type) data = value.map((e) => merge(type, e));
      if (type === 'places') rememberPlaces(data);
    } else if (isObject(value) && isObject(value[DEFAULT_LOCALE])) {
      const type = OBJECT_TYPES.find((name) => TYPES[name].detect(value[DEFAULT_LOCALE]));
      if (type) data = merge(type, value);
    }
    return JSON.stringify(data, null, 2) + '\n';
  }

  const api = { fromFile, toFile };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root && root.CMS && typeof root.CMS.registerCustomFormat === 'function') {
    root.CMS.registerCustomFormat('json', 'json', api);
  }
  if (root) root.ReszelFormat = api;
})(typeof window !== 'undefined' ? window : null);
