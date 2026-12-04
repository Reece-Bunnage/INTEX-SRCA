/*
 * Interactive impact map. Choosing a marker shows that project or business in
 * the panel beside the map; filters (on /impact) show projects or businesses.
 *
 * Without JavaScript, markers are links to the list on /impact, so this file
 * is an enhancement only.
 */

import { enhanceMap, rippleMarker } from './real-map.js';

const escapeText = (value) => document.createTextNode(String(value ?? ''));

function element(tag, className, children = []) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  children.forEach((child) => node.append(typeof child === 'string' ? escapeText(child) : child));
  return node;
}

/** Same markup as views/partials/place-card.ejs. */
function placeCard(place) {
  const kindLabel = place.kind === 'business' ? 'Business' : 'Project';

  const image = element('img', 'place-card__image');
  Object.assign(image, { src: place.image, alt: place.imageAlt, width: 640, height: 440 });

  const tag = element('span', `kind-tag kind-tag--${place.kind}`, [`${kindLabel} ${place.number}`]);
  const link = element('a', 'link-arrow', ['Learn more', element('span', 'visually-hidden', [` about ${place.name}`])]);
  link.href = place.link;

  const article = element('article', 'place-card', [
    image,
    element('div', 'place-card__body', [
      element('p', 'place-card__meta', [tag, ' ', element('span', '', [place.pillarTitle])]),
      element('h3', 'place-card__title', [place.name]),
      element('p', 'place-card__location', [place.location]),
      element('p', 'place-card__result', place.isDemo ? [`${place.result} `, element('span', 'demo-tag', ['Demo data'])] : [place.result]),
      element('p', 'place-card__summary', [place.summary]),
      link,
    ]),
  ]);
  article.dataset.kind = place.kind;
  return article;
}

document.querySelectorAll('[data-impact-map]').forEach((map) => {
  const dataNode = map.querySelector('[data-map-places]');
  const panel = map.querySelector('[data-map-panel]');
  const markers = [...map.querySelectorAll('.map-marker')];
  if (!dataNode || !panel || !markers.length) return;

  const places = new Map(JSON.parse(dataNode.textContent).map((place) => [place.slug, place]));
  const hint = panel.querySelector('[data-map-hint]');

  const select = (slug) => {
    const place = places.get(slug);
    if (!place) return;
    markers.forEach((marker) => {
      const active = marker.dataset.place === slug;
      marker.classList.toggle('is-active', active);
      if (active) {
        marker.setAttribute('aria-current', 'true');
        rippleMarker(marker);
      }
      else marker.removeAttribute('aria-current');
    });
    panel.querySelector('.place-card')?.remove();
    panel.append(placeCard(place));
    if (hint) hint.hidden = true;
    map.dispatchEvent(new CustomEvent('map-place-selected', { detail: { slug } }));
  };

  markers.forEach((marker) => {
    // Markers act as buttons that update the panel (announced via aria-live).
    marker.setAttribute('role', 'button');
    marker.addEventListener('click', (event) => {
      event.preventDefault();
      select(marker.dataset.place);
    });
    marker.addEventListener('keydown', (event) => {
      if (event.key === ' ') {
        event.preventDefault();
        select(marker.dataset.place);
      }
    });
  });

  // Filters: Everything / Projects / Businesses.
  const filters = map.querySelector('[data-map-filters]');
  if (filters) {
    filters.hidden = false;
    const buttons = [...filters.querySelectorAll('[data-filter]')];
    buttons.forEach((button) => {
      button.addEventListener('click', () => {
        const kind = button.dataset.filter;
        map.dispatchEvent(new CustomEvent('map-kind-selected', { detail: { kind } }));
        buttons.forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
        markers.forEach((marker) => {
          marker.hidden = kind !== 'all' && marker.dataset.kind !== kind;
        });
        const firstVisible = markers.find((marker) => !marker.hidden);
        const active = markers.find((marker) => marker.classList.contains('is-active'));
        if (firstVisible && (!active || active.hidden)) select(firstVisible.dataset.place);
      });
    });
  }

  enhanceMap(map, places, select);

  // Open the place named in the URL, e.g. /#place-water-access.
  const fromHash = window.location.hash.replace('#place-', '');
  if (places.has(fromHash)) select(fromHash);
});
