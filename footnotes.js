for (const reference of document.querySelectorAll('.footnote')) {
  const button = reference.querySelector('button');
  const note = reference.querySelector('[popover]');
  let closeTimer;
  let openedByHover = false;

  function position() {
    if (!note.matches(':popover-open')) return;
    const anchor = button.getBoundingClientRect();
    const margin = 12;
    const left = Math.min(anchor.left, document.documentElement.clientWidth - note.offsetWidth - margin);
    note.style.left = Math.max(margin, left) + 'px';
    const below = anchor.bottom + 4;
    note.style.top = (below + note.offsetHeight + margin <= window.innerHeight
      ? below : Math.max(margin, anchor.top - note.offsetHeight - 4)) + 'px';
  }

  reference.addEventListener('pointerenter', event => {
    clearTimeout(closeTimer);
    if (event.pointerType !== 'mouse' || note.matches(':popover-open')) return;
    note.showPopover();
    openedByHover = true;
    position();
  });
  reference.addEventListener('pointerleave', () => {
    if (openedByHover) closeTimer = setTimeout(() => note.hidePopover(), 180);
  });
  button.addEventListener('click', event => {
    if (openedByHover && note.matches(':popover-open')) {
      event.preventDefault();
      openedByHover = false;
    }
  });
  note.addEventListener('beforetoggle', event => {
    if (event.newState === 'closed') {
      openedByHover = false;
      clearTimeout(closeTimer);
    }
  });
  note.addEventListener('toggle', position);
  window.addEventListener('resize', position);
  window.addEventListener('scroll', position, { passive: true });
}
