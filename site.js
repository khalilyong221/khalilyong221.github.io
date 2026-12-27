'use strict';

// Direct local previews have no web server to resolve a directory's index page.
if (location.protocol === 'file:') {
  for (const link of document.querySelectorAll('a[href]')) {
    if (link.protocol === 'file:' && link.pathname.endsWith('/') && !link.getAttribute('href').startsWith('/')) {
      link.pathname += 'index.html';
    }
  }
}

// Never advance the hero on a timer. Reading, focus and reduced motion stay in the visitor's control.
const hero = document.querySelector('.hero');
if (hero) {
  const slides = [...hero.querySelectorAll('.slide')];
  const controls = hero.querySelector('.controls');
  const counter = controls.querySelector('[data-current]');
  let active = 0;
  function move(delta) {
    active = (active + delta + slides.length) % slides.length;
    slides.forEach((slide, index) => {
      const current = index === active;
      slide.classList.toggle('current', current);
      slide.inert = !current;
      slide.setAttribute('aria-hidden', String(!current));
    });
    counter.textContent = String(active + 1).padStart(2, '0');
  }
  controls.querySelector('[data-prev]').addEventListener('click', () => move(-1));
  controls.querySelector('[data-next]').addEventListener('click', () => move(1));
  controls.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') move(-1);
    if (event.key === 'ArrowRight') move(1);
  });
  controls.hidden = false;
  swipe(hero, move);
}

function swipe(element, step) {
  let start;
  element.addEventListener('touchstart', event => {
    start = event.touches.length === 1 ? event.touches[0] : null;
  }, {passive:true});
  element.addEventListener('touchend', event => {
    if (!start || event.touches.length) return;
    const end = event.changedTouches[0];
    const x = end.clientX - start.clientX;
    const y = end.clientY - start.clientY;
    start = null;
    if (Math.abs(x) > 55 && Math.abs(x) > Math.abs(y) * 1.6) step(x < 0 ? 1 : -1);
  }, {passive:true});
}

// Without JS each figure is visible with a direct link to the original screenshot.
const gallery = document.querySelector('.gallery');
if (gallery) {
  const frames = [...gallery.querySelectorAll('.frame')];
  const buttons = [...gallery.querySelectorAll('[data-show]')];
  const modal = document.querySelector('dialog');
  const viewer = modal.querySelector('.zoom-content');
  const caption = modal.querySelector('.zoom-tools span');
  let active = 0;
  function select(index) {
    active = (index + frames.length) % frames.length;
    frames.forEach((frame, i) => {
      frame.hidden = active !== i;
      buttons[i].setAttribute('aria-pressed', String(i === active));
    });
    if (modal.open) {
      const image = frames[active].querySelector('img').cloneNode();
      image.loading = 'eager';
      viewer.classList.remove('full');
      viewer.replaceChildren(image);
      viewer.scrollTo(0, 0);
      caption.textContent = (active+1) + ' / ' + frames.length + '　' + buttons[active].textContent;
    }
  }
  buttons.forEach((button, i) => button.addEventListener('click', () => select(i)));
  gallery.querySelector('.rail').hidden = false;
  // Direct links from the home page open the matching view.
  function followScreen() {
    const i = frames.findIndex(frame => '#' + frame.id === location.hash);
    if (i < 0) return;
    select(i);
    gallery.scrollIntoView({behavior:'instant'});
  }
  select(0);
  followScreen();
  window.addEventListener('hashchange', followScreen);
  // Browsers skip hashchange when the same deep link is used again.
  document.querySelectorAll('a[href^="#"]').forEach(link => {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      if (link.hash !== location.hash || !frames.some(frame => '#' + frame.id === link.hash)) return;
      event.preventDefault();
      followScreen();
    });
  });
  if (modal.showModal) {
    frames.forEach((frame, i) => {
      frame.querySelector('a').addEventListener('click', e => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        modal.showModal();
        select(i);
      });
    });
    viewer.addEventListener('click', () => viewer.classList.toggle('full'));
    modal.querySelectorAll('[data-step]').forEach(button => {
      button.addEventListener('click', () => select(active + Number(button.dataset.step)));
    });
    modal.addEventListener('keydown', e => {
      if (viewer.classList.contains('full')) return;
      if (e.key === 'ArrowLeft') select(active - 1);
      if (e.key === 'ArrowRight') select(active + 1);
    });
    modal.addEventListener('close', () => frames[active].querySelector('a').focus({preventScroll:true}));
    swipe(viewer, step => {
      if (!viewer.classList.contains('full')) select(active + step);
    });
  }
}

const menu = document.querySelector('.menu-toggle');
if (menu) {
  const mast = menu.closest('header');
  const small = matchMedia('(max-width:760px)');
  const links = [...mast.querySelectorAll('nav a[href^="#"]')];
  const sections = links.map(link => document.querySelector(link.hash));
  function updateNav() {
    mast.classList.toggle('pinned', window.scrollY > 15);
    if (!links.length) return;
    const marker = mast.offsetHeight + 36;
    const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
    let current = sections.length - 1;
    while (!atEnd && current >= 0 && sections[current].getBoundingClientRect().top > marker) current--;
    // The last sections can share a viewport. Keep a clicked destination highlighted.
    if (atEnd) {
      const target = links.findIndex(link => link.hash === location.hash);
      if (target >= 0 && sections[target].getBoundingClientRect().top >= mast.offsetHeight - 1) current = target;
    }
    links.forEach((link, i) => {
      if (link.hasAttribute('aria-current') === (i === current)) return;
      if (i === current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  updateNav();
  window.addEventListener('scroll', updateNav, {passive:true});
  window.addEventListener('resize', updateNav);
  window.addEventListener('hashchange', updateNav);
  const closeMenu = () => menu.setAttribute('aria-expanded', 'false');
  menu.hidden = false;
  menu.addEventListener('click', () => {
    menu.setAttribute('aria-expanded', String(menu.getAttribute('aria-expanded') !== 'true'));
  });
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) closeMenu();
  });
  mast.addEventListener('focusout', event => {
    if (event.relatedTarget && !mast.contains(event.relatedTarget)) closeMenu();
  });
  mast.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
      closeMenu();
      menu.focus();
    }
  });
  small.addEventListener('change', closeMenu);
}

// Leave all content readable until its corresponding controls are ready.
document.querySelectorAll('[data-switch]').forEach(section => {
  const group = section.querySelector('.choices');
  const buttons = [...group.querySelectorAll('button')];
  function choose(selected) {
    for (const button of buttons) {
      const panel = document.getElementById(button.getAttribute('aria-controls'));
      button.setAttribute('aria-pressed', String(button === selected));
      panel.hidden = button !== selected;
    }
  }
  buttons.forEach(button => button.addEventListener('click', () => choose(button)));
  group.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    const delta = event.key === 'ArrowRight' ? 1 : -1;
    const next = buttons[(buttons.indexOf(event.target) + delta + buttons.length) % buttons.length];
    next.focus();
    choose(next);
  });
  choose(buttons[0]);
  group.hidden = false;
});

// Each sample has a single source of truth in the HTML, including its CSV rows.
const sheet = document.querySelector('.sample-sheet');
if (sheet && sheet.showModal) {
  const download = sheet.querySelector('[download]');
  const body = sheet.querySelector('.sheet-body');
  document.querySelectorAll('[data-sample]').forEach(button => {
    const record = button.parentElement.querySelector('.record');
    button.addEventListener('click', () => {
      const sample = record.cloneNode(true);
      sample.hidden = false;
      sample.querySelector('h4').id = 'sample-title';
      body.replaceChildren(sample);
      const rows = [...sample.querySelectorAll('tr')].map(row =>
        [...row.cells].map(cell => '"' + cell.textContent.replaceAll('"', '""') + '"').join(',')
      );
      const csv = new Blob(['\uFEFF', rows.join('\r\n')], {type:'text/csv;charset=utf-8'});
      download.href = URL.createObjectURL(csv);
      download.download = 'P01-' + button.dataset.sample + '-示例.csv';
      sheet.showModal();
    });
    record.hidden = true;
    button.hidden = false;
  });
  sheet.addEventListener('close', () => {
    URL.revokeObjectURL(download.href);
    download.removeAttribute('href');
    body.replaceChildren();
  });
  sheet.addEventListener('click', event => {
    if (event.target !== sheet) return;
    const rect = sheet.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) sheet.close();
  });
}
