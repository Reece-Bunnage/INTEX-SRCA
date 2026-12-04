/* Free, keyless OpenStreetMap tiles with a locally served Leaflet library.
 * Tile availability is best-effort. Keep the illustrated map usable until
 * all visible tiles load, and restore it on errors, timeouts or lost internet.
 * No prefetching, offline tile downloads, geolocation or backend services.
 */
let leafletLoading;
const markerRipples = new WeakMap();

// Animate shadows rather than transforms: Leaflet uses transforms to position
// markers. Repeated selections restart the ripple instead of stacking effects.
export function rippleMarker(marker) {
  if (!marker?.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  markerRipples.get(marker)?.cancel();
  markerRipples.set(marker, marker.animate([
    { boxShadow: '0 0 0 0 rgba(162, 71, 48, .4), 0 0 0 0 rgba(162, 71, 48, .25)' },
    { boxShadow: '0 0 0 10px rgba(162, 71, 48, .2), 0 0 0 4px rgba(162, 71, 48, .2)', offset: 0.45 },
    { boxShadow: '0 0 0 24px rgba(162, 71, 48, 0), 0 0 0 15px rgba(162, 71, 48, 0)' },
  ], { duration: 950, easing: 'ease-out' }));
}

function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (!leafletLoading) leafletLoading = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/vendor/leaflet/leaflet.js';
    const timer = setTimeout(() => fail(), 12000);
    const fail = () => {
      clearTimeout(timer);
      script.remove();
      leafletLoading = null;
      reject(new Error('Map library unavailable'));
    };
    script.onerror = fail;
    script.onload = () => {
      clearTimeout(timer);
      if (window.L) resolve(window.L);
      else fail();
    };
    document.head.append(script);
  });
  return leafletLoading;
}

export function enhanceMap(root, places, onSelect) {
  const stage = root.querySelector('.map-stage');
  const fallback = root.querySelector('[data-map-fallback]');
  const canvas = root.querySelector('[data-real-map]');
  const tools = root.querySelector('[data-map-tools]');
  const status = root.querySelector('[data-map-load-status]');
  const retry = root.querySelector('[data-map-retry]');
  const toggle = root.querySelector('[data-map-toggle]');
  const overview = root.querySelector('[data-map-overview]');
  const note = root.querySelector('[data-map-note]');
  const illustratedNote = note.textContent;
  let map = null, layer = null, group = null, timer, starting = false, generation = 0;
  let activeSlug = places.keys().next().value, currentKind = 'all';
  let rendered = [];
  const visible = () => [...places.values()].filter((place) => currentKind === 'all' || place.kind === currentKind);
  const say = (message) => { status.textContent = message; status.hidden = false; };

  function restore(message, voluntary = false) {
    generation += 1;
    starting = false;
    clearTimeout(timer);
    const hadFocus = canvas.contains(document.activeElement);
    if (map) { map.off(); layer?.off(); map.remove(); }
    map = layer = group = null;
    canvas.hidden = true;
    canvas.classList.remove('is-loading');
    stage.classList.remove('is-live');
    fallback.inert = false;
    fallback.removeAttribute('aria-hidden');
    tools.hidden = false;
    toggle.hidden = overview.hidden = true;
    retry.hidden = false;
    retry.disabled = false;
    retry.textContent = voluntary ? 'Load interactive map' : 'Retry interactive map';
    note.textContent = illustratedNote;
    say(message);
    if (hadFocus) retry.focus();
  }

  function renderMarkers(L) {
    if (!map || !group) return;
    group.clearLayers();
    rendered = [];
    // Group nearby markers instead of moving their geographic coordinates.
    const clusters = [];
    for (const place of visible()) {
      const point = map.latLngToLayerPoint([place.coords.lat, place.coords.lon]);
      const cluster = clusters.find((item) => item.point.distanceTo(point) < 48);
      if (cluster) cluster.places.push(place);
      else clusters.push({ point, places: [place] });
    }
    for (const cluster of clusters) {
      const first = cluster.places[0];
      const multiple = cluster.places.length > 1;
      const iconContent = document.createElement('span');
      iconContent.className = 'real-map-marker__face';
      iconContent.textContent = multiple ? `${cluster.places.length} places` : String(first.number);
      const isActive = cluster.places.some((place) => place.slug === activeSlug);
      const marker = L.marker([first.coords.lat, first.coords.lon], {
        icon: L.divIcon({
          className: `real-map-marker${multiple ? ' real-map-marker--group' : ` real-map-marker--${first.kind}`}${isActive ? ' is-active' : ''}`,
          html: iconContent, iconSize: [44, 44], iconAnchor: [22, 22],
        }),
        title: multiple ? `${cluster.places.length} nearby locations. Choose a project or business.` : first.name,
        // The accessible name includes the visible text ("4 places"), so
        // voice-control users can say what they see (WCAG 2.5.3).
        alt: multiple ? `${cluster.places.length} places nearby` : `${first.kind === 'business' ? 'Business' : 'Project'} ${first.number}: ${first.name}. Approximate area.`,
        keyboard: true, riseOnHover: true,
      }).addTo(group);
      const markerElement = marker.getElement();
      markerElement?.setAttribute('aria-label', marker.options.alt);
      rendered.push({ element: markerElement, places: cluster.places });
      const choose = () => {
        if (!multiple) { onSelect(first.slug); return; }
        const choices = document.createElement('div');
        choices.className = 'real-map-choices';
        const heading = document.createElement('strong');
        heading.textContent = 'Choose a project or business';
        choices.append(heading);
        for (const place of cluster.places) {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = `${place.number}. ${place.name}`;
          button.addEventListener('click', () => { map?.closePopup(); onSelect(place.slug); canvas.focus(); });
          choices.append(button);
        }
        // Escape closes the list and returns focus to the marker that opened it.
        choices.addEventListener('keydown', (event) => {
          if (event.key !== 'Escape') return;
          event.stopPropagation();
          map?.closePopup();
          markerElement?.focus();
        });
        L.popup().setLatLng(marker.getLatLng()).setContent(choices).openOn(map);
        choices.querySelector('button')?.focus();
      };
      marker.on('click', choose);
      // Markers are buttons, so Enter and Space work as a click does.
      // (Handled here: Leaflet's own Enter handling didn't open the list.)
      markerElement?.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        event.stopPropagation();
        choose();
      });
    }
  }

  async function start() {
    if (starting || map) return;
    if (!navigator.onLine) { restore('No internet. The illustrated map and project details are still available.'); return; }
    starting = true;
    const attempt = ++generation;
    tools.hidden = false;
    retry.hidden = false;
    retry.disabled = true;
    say('Loading interactive map. You can use the illustrated map while it loads.');
    try {
      const L = await loadLeaflet();
      if (generation !== attempt) return;
      // A positioned loading layer has real dimensions, without obscuring the
      // working illustration or taking keyboard focus until it is ready.
      canvas.hidden = false;
      canvas.classList.add('is-loading');
      canvas.inert = true;
      if (!canvas.clientWidth || !canvas.clientHeight) throw new Error('Map layout unavailable');
      // Opens on the Solomon Islands; zooming out shows the region around them
      // (Papua New Guinea, Australia, New Zealand), so visitors can place them.
      map = L.map(canvas, { scrollWheelZoom: false, minZoom: 3, maxZoom: 13, maxBounds: [[-50, 105], [10, 185]], maxBoundsViscosity: 0.8 });
      group = L.layerGroup().addTo(map);
      const resetView = () => map?.fitBounds([[-11.8, 155.4], [-6.2, 163]], { padding: [16, 16], animate: false });
      overview.onclick = resetView;
      layer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
        maxZoom: 19, keepBuffer: 1, updateWhenIdle: true,
      });
      let loadedTiles = 0;
      const failed = () => {
        if (generation === attempt) restore('The interactive map could not load. Use the illustrated map, or try again.');
      };
      layer.on('loading', () => { clearTimeout(timer); timer = setTimeout(failed, 12000); });
      layer.on('tileload', () => { loadedTiles += 1; });
      layer.on('tileerror', failed);
      layer.on('load', () => {
        if (generation !== attempt || !loadedTiles) return;
        clearTimeout(timer);
        starting = false;
        canvas.classList.remove('is-loading');
        canvas.inert = false;
        stage.classList.add('is-live');
        fallback.inert = true;
        fallback.setAttribute('aria-hidden', 'true');
        retry.hidden = true;
        retry.disabled = false;
        toggle.hidden = overview.hidden = false;
        note.textContent = 'Markers show approximate areas, never exact sites. Unconfirmed sites are represented near Honiara. Nearby locations are grouped together.';
        say('Interactive map ready. Zoom or drag to explore; choose a marker for details.');
      });
      map.on('zoomend', () => renderMarkers(L));
      resetView();
      renderMarkers(L);
      timer = setTimeout(failed, 12000);
      layer.addTo(map);
    } catch {
      if (generation === attempt) restore('The interactive map is unavailable. The illustrated map and project details are still available.');
    }
  }

  root.addEventListener('map-place-selected', (event) => {
    activeSlug = event.detail.slug;
    rendered.forEach((item) => {
      const active = item.places.some((place) => place.slug === activeSlug);
      item.element?.classList.toggle('is-active', active);
      if (active) rippleMarker(item.element?.querySelector('.real-map-marker__face'));
    });
  });
  root.addEventListener('map-kind-selected', (event) => {
    currentKind = event.detail.kind;
    if (map && window.L) renderMarkers(window.L);
  });
  window.addEventListener('offline', () => restore('No internet. The illustrated map and project details are still available.'));
  toggle.addEventListener('click', () => restore('Illustrated map selected. Project details are still available.', true));
  retry.addEventListener('click', start);
  // Respect reduced-data connections: make map imagery opt-in in that case.
  if (navigator.connection?.saveData) {
    restore('Data saving is on. Use the illustrated map, or load the interactive map.', true);
  } else if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) { observer.disconnect(); start(); }
    }, { rootMargin: '100px' });
    observer.observe(stage);
  } else start();
}
