import type { ObjectDirective } from 'vue'

// Animate an updated region without replacing its DOM, form values or focus.
export const vMotion: ObjectDirective<HTMLElement, unknown> = {
  mounted(element) {
    element.addEventListener('animationend', clearMotion)
    element.addEventListener('animationcancel', clearMotion)
  },
  updated(element, { value, oldValue }) {
    if (Object.is(value, oldValue) || value === undefined || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (element.parentElement?.closest('.motion-page-enter-active, .motion-update')) return
    element.dataset.motionUpdated = ''
    element.classList.add('motion-update')
    const current = element.getAnimations?.().find(animation =>
      'animationName' in animation && animation.animationName === 'motion-reveal',
    )
    if (current) current.currentTime = 0
    else element.classList.remove('motion-update')
  },
  beforeUnmount(element) {
    element.removeEventListener('animationend', clearMotion)
    element.removeEventListener('animationcancel', clearMotion)
  },
}

// Keep the scrollable region steady until the latest response replaces it.
export const vStableLoading: ObjectDirective<HTMLElement, boolean> = {
  beforeUpdate(element, { value, oldValue }) {
    if (value && !oldValue) element.style.minBlockSize = `${element.offsetHeight}px`
  },
  updated(element, { value, oldValue }) {
    if (!value && oldValue) element.style.removeProperty('min-block-size')
  },
}

function clearMotion(event: AnimationEvent) {
  if (event.target === event.currentTarget && event.animationName === 'motion-reveal') {
    (event.currentTarget as HTMLElement).classList.remove('motion-update')
  }
}
