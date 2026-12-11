// Tema claro u oscuro de la oficina. Cambia solo a las 7:00 y a las 19:00, como el mapa;
// el botón de sol y luna lo cambia antes y la elección dura hasta el siguiente cambio de turno.
(() => {
  "use strict";

  const dayStartHour = 7;
  const nightStartHour = 19;
  const storageKey = "office-tema";
  const themeColors = {
    nancy: { claro: "#EAE0CE", oscuro: "#1A1411" },
    lafra: { claro: "#DCE2EA", oscuro: "#08111F" }
  };
  const root = document.documentElement;

  function clockTheme(now) {
    const hour = now.getHours();
    return hour >= dayStartHour && hour < nightStartHour ? "claro" : "oscuro";
  }

  function nextChange(now) {
    const next = new Date(now);
    next.setMinutes(0, 0, 0);
    const hour = now.getHours();
    if (hour < dayStartHour) {
      next.setHours(dayStartHour);
    } else if (hour < nightStartHour) {
      next.setHours(nightStartHour);
    } else {
      next.setDate(next.getDate() + 1);
      next.setHours(dayStartHour);
    }
    return next.getTime();
  }

  let pageChoice = null;

  function validChoice(choice, now) {
    return (choice?.tema === "claro" || choice?.tema === "oscuro") && Number.isFinite(choice.hasta) && now.getTime() < choice.hasta;
  }

  function savedChoice(now) {
    if (validChoice(pageChoice, now)) return pageChoice.tema;
    try {
      const stored = JSON.parse(window.localStorage.getItem(storageKey));
      if (validChoice(stored, now)) return stored.tema;
    } catch {
      // Sin almacenamiento local: vale la elección de esta página o el reloj.
    }
    return null;
  }

  function apply() {
    const now = new Date();
    const theme = savedChoice(now) ?? clockTheme(now);
    if (root.dataset.tema !== theme) root.dataset.tema = theme;
    const business = themeColors[root.dataset.negocio] ? root.dataset.negocio : "nancy";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", themeColors[business][theme]);
    for (const button of document.querySelectorAll("[data-tema-boton]")) {
      button.setAttribute("aria-pressed", String(button.dataset.temaBoton === theme));
    }
  }

  function choose(theme) {
    pageChoice = { tema: theme, hasta: nextChange(new Date()) };
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(pageChoice));
    } catch {
      // Sin almacenamiento local, la elección dura mientras la página siga abierta.
    }
    apply();
  }

  apply();
  window.setInterval(apply, 30_000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) apply();
  });
  new MutationObserver(apply).observe(root, { attributes: true, attributeFilter: ["data-negocio"] });
  document.addEventListener("DOMContentLoaded", () => {
    for (const button of document.querySelectorAll("[data-tema-boton]")) {
      button.addEventListener("click", () => choose(button.dataset.temaBoton));
    }
    apply();
  });
})();
