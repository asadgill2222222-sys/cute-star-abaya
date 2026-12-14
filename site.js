'use strict';

const mast = document.querySelector('header');
const cover = document.querySelector('.hero');
const chat = document.querySelector('a.float');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const broad = matchMedia('(min-width: 768px)');

function locateCover(entries) {
  const below = entries.at(-1).boundingClientRect.bottom <= 0;
  mast.classList.toggle('past-hero', below);
  if (chat) chat.hidden = chat.inert = !below;
}
function chooseDescription() {
  const frame = cover.querySelector('picture');
  const wide = frame?.querySelector('source');
  if (wide) frame.querySelector('img').alt = broad.matches ? wide.dataset.wideAlt : frame.dataset.alt;
}
chooseDescription();
broad.addEventListener('change',chooseDescription);
const coverObserver = new IntersectionObserver(locateCover,{threshold:[0,.001]});
coverObserver.observe(cover);
window.addEventListener('pageshow', event => {
  if (event.persisted) {
    coverObserver.unobserve(cover);
    coverObserver.observe(cover);
  }
});

function makeDialog(id, reset) {
  const pane = document.getElementById(id);
  let trigger;
  pane.querySelector('button').addEventListener('click', () => pane.close());
  pane.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const items = [...pane.querySelectorAll('button:enabled,a[href]')].filter(el => el.offsetWidth);
    const atStart = event.shiftKey && document.activeElement === items[0];
    const atEnd = !event.shiftKey && document.activeElement === items.at(-1);
    if (atStart || atEnd) {
      event.preventDefault();
      items[atStart ? items.length-1 : 0].focus();
    }
  });
  pane.addEventListener('click',event => {
    if (event.target !== pane) return;
    const {left,right,top,bottom} = pane.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) pane.close();
  });
  pane.addEventListener('close', () => {
    reset?.();
    trigger.setAttribute('aria-expanded','false');
    trigger.focus({preventScroll:true});
  });
  return button => {
    trigger = button;
    button.setAttribute('aria-expanded','true');
    pane.showModal();
    pane.scrollTop = 0;
    pane.querySelector('button').focus({preventScroll:true});
  };
}
const dropMenu = makeDialog('menu');
document.querySelector('.toggle').addEventListener('click', event => dropMenu(event.currentTarget));

// Keep the lists readable if scripting is unavailable. Paging is an enhancement to touch scrolling.
for (const strip of document.querySelectorAll('.reel,.rail')) {
  const group = strip.closest('section').querySelector('.paging');
  const [prev,next] = group.querySelectorAll('button');
  function limits() {
    const max = strip.scrollWidth - strip.clientWidth;
    const left = strip.scrollLeft;
    group.hidden = max < 2 || broad.matches;
    prev.disabled = left < 2;
    next.disabled = left >= max-2;
  }
  function advance(direction) {
    const width = strip.children[1].offsetLeft-strip.children[0].offsetLeft;
    const to = direction+Math.round(strip.scrollLeft/width);
    strip.scrollTo({left:width*to,behavior:still.matches?'instant':'smooth'});
  }
  prev.addEventListener('click',()=>advance(-1));
  next.addEventListener('click',()=>advance(1));
  strip.addEventListener('scroll',limits,{passive:true});
  strip.addEventListener('keydown',event=>{
    if (['ArrowLeft','ArrowRight'].includes(event.key)) {
      event.preventDefault();
      advance(event.key==='ArrowRight'?1:-1);
    }
  });
  new ResizeObserver(limits).observe(strip);
  broad.addEventListener('change',limits);
}

const choices = document.querySelector('.choices');
if (choices) {
  const buttons = Array.from(choices.children);
  function showTip(index,focus) {
    buttons.forEach((item,i)=>{
      const active = i===index;
      item.tabIndex = active?0:-1;
      item.setAttribute('aria-selected',String(active));
      document.getElementById(item.getAttribute('aria-controls')).hidden = !active;
    });
    if (focus) buttons[index].focus({preventScroll:true});
  }
  buttons.forEach((button,i)=>{
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    panel.setAttribute('role','tabpanel');
    panel.setAttribute('aria-labelledby',button.id);
    panel.tabIndex = 0;
    button.setAttribute('role','tab');
    button.addEventListener('click',()=>showTip(i,false));
    button.addEventListener('keydown',event=>{
      const size = buttons.length;
      const key = {Home:0,End:size-1,ArrowLeft:(i+size-1)%size,ArrowRight:(i+1)%size}[event.key];
      if (key===undefined) return;
      event.preventDefault();
      showTip(key,true);
    });
  });
  choices.setAttribute('role','tablist');
  choices.setAttribute('aria-label','Fitting notes');
  showTip(0,false);
  choices.hidden = false;
}

// Each print stays in the document exactly once. Preserve its space and return it on close.
const album = document.getElementById('album');
if (album) {
  const enlarge = [...document.querySelectorAll('.zoom')];
  const view = album.querySelector('.view');
  const notes = album.querySelector('[aria-live]');
  let selected, measure;
  function replacePrint() {
    if (!view.firstElementChild) return;
    const frame = view.firstElementChild;
    frame.querySelector('img').sizes = measure;
    enlarge[selected].before(frame);
  }
  const enter = makeDialog('album',replacePrint);
  function turn(index) {
    replacePrint();
    selected = (index+enlarge.length)%enlarge.length;
    const figure = enlarge[selected].closest('figure');
    const print = figure.querySelector('picture');
    const image = print.querySelector('img');
    measure = image.sizes;
    image.sizes = 'min(100vw, 760px)';
    view.append(print);
    notes.textContent = figure.querySelector('figcaption').textContent;
  }
  enlarge.forEach((button,i)=>{
    button.hidden = false;
    button.addEventListener('click',()=>{turn(i);enter(button);});
  });
  const [back,forward] = album.querySelectorAll('.album-nav button');
  back.addEventListener('click',()=>turn(selected-1));
  forward.addEventListener('click',()=>turn(selected+1));
  album.addEventListener('keydown',event=>{
    if (event.key==='ArrowRight') turn(selected+1);
    if (event.key==='ArrowLeft') turn(selected-1);
  });
  let start;
  view.addEventListener('touchstart', e=>{start=e.touches[0].clientX;},{passive:true});
  view.addEventListener('touchend', e=>{
    const diff=start-e.changedTouches[0].clientX;
    if (Math.abs(diff)>54) turn(selected+Math.sign(diff));
  });
}
