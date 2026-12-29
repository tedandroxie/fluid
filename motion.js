// Settings shared by every animation between pages.
(() => {
  const SPEED = 1; // 0.5 is half speed

  // Animations play for everyone. Set this to true to give visitors who have
  // reduced motion turned on gentle fades instead.
  const RESPECT_REDUCED_MOTION = false;

  window.FluidMotion = {
    SPEED,
    gentle: RESPECT_REDUCED_MOTION && matchMedia("(prefers-reduced-motion: reduce)").matches,
  };
})();
