/*
 * Sveltia CMS dociąga część plików z unpkg.com (adresy ma wpisane na stałe). Panel ma własną
 * kopię tych plików w vendor/, w tym samym układzie: moduły kieruje tam importmap w index.html,
 * a pliki pobierane przez fetch (tłumaczenia interfejsu) ten skrypt. Musi się wczytać przed
 * sveltia-cms.js. Opis: panel/README.md w repozytorium aplikacji.
 */
(function () {
  'use strict';

  const UNPKG = 'https://unpkg.com/';
  const own = new URL('vendor/', document.baseURI).href;
  const fetch = window.fetch.bind(window);

  window.fetch = (input, init) =>
    fetch(typeof input === 'string' && input.startsWith(UNPKG) ? own + input.slice(UNPKG.length) : input, init);
})();
