'use strict';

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
  select(0);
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
