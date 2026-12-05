(() => {
  const byId = (id) => document.getElementById(id);
  const business = "nancy";
  const views = byId("marketing-views");
  const dashboard = byId("marketing-dashboard");
  const stationWork = byId("station-work");
  const refreshButton = byId("marketing-refresh");
  const syncStatus = byId("marketing-sync");
  const recordDialog = byId("marketing-record-dialog");
  const recordForm = byId("marketing-record-form");
  const recordProvider = byId("marketing-record-provider");
  const recordDate = byId("marketing-record-date");
  const recordFields = byId("marketing-record-fields");
  const recordStatus = byId("marketing-record-status");
  const recordSave = byId("marketing-record-save");
  const recordCancel = byId("marketing-record-cancel");
  const numbers = new Intl.NumberFormat("es-MX");
  const dates = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeZone: "UTC" });
  const regions = new Intl.DisplayNames(["es-MX"], { type: "region" });

  const facebookKpis = [
    ["views", "Visualizaciones"],
    ["reach", "Alcance"],
    ["followers", "Seguidores actuales"]
  ];
  const audienceMetrics = [
    ["followerViews", "Vistas de seguidores"],
    ["nonFollowerViews", "Vistas de no seguidores"]
  ];
  const facebookActivity = [
    ["unread_messages", "Mensajes sin leer"],
    ["comments", "Comentarios"],
    ["reactions", "Reacciones"],
    ["likes", "Me gusta"]
  ];
  const googleDiscovery = [
    ["searchImpressions", "Impresiones en Búsqueda"],
    ["mapsImpressions", "Impresiones en Maps"]
  ];
  const googleActions = [
    ["websiteClicks", "Clics al sitio"],
    ["callClicks", "Clics para llamar"],
    ["directionRequests", "Solicitudes de indicaciones"]
  ];
  const captureFields = {
    facebook: [...facebookKpis, ...audienceMetrics],
    google: [...googleDiscovery, ...googleActions]
  };
  const pendingLanes = new Set(["Proyectos Pendientes", "Cosas por Modificar"]);
  const workLabels = ["En uso", "Pendientes", "Por modificar", "Por añadir"];

  let active = false;
  let mode = "work";
  let updating = false;
  let saving = false;
  let reports = null;
  let reportRequest = null;

  window.marketing = {
    select(enabled, state) {
      active = enabled;
      setView(active ? "results" : "work");
      if (!active) return;
      renderWork(state);
      renderResults();
      loadReports().catch(() => {
        syncStatus.textContent = "No se pudieron leer los registros manuales.";
      });
    },
    updateWork(state) {
      if (active) renderWork(state);
    }
  };

  function setView(next) {
    mode = next;
    views.hidden = !active;
    dashboard.hidden = !active || mode !== "results";
    stationWork.hidden = active && mode === "results";
    for (const button of views.querySelectorAll("[data-marketing-view]")) {
      button.setAttribute("aria-pressed", String(button.dataset.marketingView === mode));
    }
  }

  function makeElement(tag, text, className) {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function count(value) {
    return Number.isFinite(value) ? numbers.format(value) : "—";
  }

  function metric(container, entries) {
    container.replaceChildren(...entries.map(([label, value]) => {
      const item = makeElement("div", "", "marketing-metric");
      const term = makeElement("dt", label);
      const amount = makeElement("dd", count(value));
      if (!Number.isFinite(value)) {
        item.dataset.state = "missing";
        amount.setAttribute("aria-label", "Sin datos");
      }
      item.append(term, amount);
      return item;
    }));
  }

  function values(fields, source) {
    return fields.map(([key, label]) => [label, source?.[key]]);
  }

  function comparisons(container, entries) {
    const maximum = Math.max(1, ...entries.map(([, value]) => Number.isFinite(value) ? value : 0));
    container.replaceChildren();
    for (const [label, value] of entries) {
      const line = makeElement("div", "", "marketing-comparison");
      const name = makeElement("span", label);
      const amount = makeElement("strong", count(value));
      line.append(name, amount);
      if (Number.isFinite(value)) {
        const bar = document.createElement("meter");
        bar.max = maximum;
        bar.value = value;
        bar.setAttribute("aria-hidden", "true");
        line.append(bar);
      } else {
        line.dataset.state = "missing";
        amount.setAttribute("aria-label", "Sin datos");
      }
      container.append(line);
    }
  }

  function hasNumbers(fields, data) {
    return fields.some(([key]) => Number.isFinite(data?.[key]));
  }

  function latestManual(provider) {
    return reports?.reports.find((report) => report.provider === provider);
  }

  function displayDate(input) {
    if (!input) return "";
    const parsed = new Date(input);
    return Number.isFinite(parsed.valueOf()) ? dates.format(parsed) : "";
  }

  function setProviderStatus(id, source, numbersPresent, manual) {
    const badge = byId(id);
    const report = source?.report;
    let label = "Por configurar";
    let state = "idle";
    if (source?.pending) {
      label = "Consultando…";
      state = "loading";
    } else if (report?.error || report?.status === "unavailable") {
      label = "Consulta fallida";
      state = "error";
    } else if (report?.status === "unconfigured") {
      label = "Acceso pendiente";
    } else if (report?.status === "connected") {
      label = numbersPresent ? "Conectado" : "Sin cifras";
      state = numbersPresent ? "connected" : "idle";
    } else if (source?.configured) {
      label = "Listo para consultar";
    }
    if (manual && !numbersPresent && !source?.pending) {
      label += " · registro manual";
      if (state !== "error") state = "manual";
    }
    badge.textContent = label;
    badge.dataset.state = state;
  }

  function periodLabel(period, date, manual) {
    const end = displayDate(date);
    if (manual) return "Registro manual · 28 días" + (end ? " hasta el " + end : "");
    return "Últimos " + (period ?? 28) + " días" + (end ? " · hasta el " + end : "");
  }

  function renderFacebook(source) {
    const report = source?.report?.status === "connected" ? source.report : null;
    const live = {
      views: report?.metrics?.views,
      reach: report?.metrics?.reach,
      followers: report?.followers,
      followerViews: report?.audience?.follower_views,
      nonFollowerViews: report?.audience?.non_follower_views
    };
    // Seguidores es un total actual. Por sí solo no sustituye un reporte de alcance.
    const hasLive = hasNumbers([...facebookKpis.slice(0, 2), ...audienceMetrics], live);
    const manual = hasLive ? null : latestManual("facebook");
    const displayed = manual ? manual.metrics : live;
    setProviderStatus("marketing-facebook-status", source, hasLive || (!manual && Number.isFinite(live.followers)), manual);

    byId("marketing-facebook-period").textContent = periodLabel(
      report?.metrics?.period_days, manual?.endDate || report?.metrics?.measured_at, !!manual
    );
    metric(byId("marketing-facebook-metrics"), values(facebookKpis, displayed));

    const audience = byId("marketing-audience");
    comparisons(audience, values(audienceMetrics, displayed));
    const countries = !manual && report?.audience?.countries;
    if (Array.isArray(countries) && countries.length) {
      const group = makeElement("ul", "", "marketing-country-list");
      group.setAttribute("aria-label", "Países con más seguidores");
      for (const { label, count: amount } of countries) {
        const item = makeElement("li", "");
        item.append(makeElement("span", regions.of(label) || label), makeElement("strong", count(amount)));
        group.append(item);
      }
      audience.append(makeElement("p", "Países con más seguidores", "marketing-chart-caption"), group);
    }

    metric(byId("marketing-activity"), values(facebookActivity, report?.activity));
    const posts = report?.activity?.recent_post_count;
    const scope = byId("marketing-activity-scope");
    scope.textContent = Number.isFinite(posts)
      ? count(posts) + " publicaciones recientes · hasta " + count(report.activity.conversation_limit ?? 25) + " conversaciones"
      : "Los avisos y conteos de actividad requieren acceso a Meta.";
  }

  function renderGoogle(source) {
    const report = source?.report?.status === "connected" ? source.report : null;
    const hasLive = hasNumbers(captureFields.google, report?.metrics);
    const manual = hasLive ? null : latestManual("google");
    const displayed = manual ? manual.metrics : report?.metrics;
    setProviderStatus("marketing-google-status", source, hasLive, manual);
    byId("marketing-google-period").textContent = periodLabel(
      report?.periodDays, manual?.endDate || report?.endDate, !!manual
    );
    comparisons(byId("marketing-google-discovery"), values(googleDiscovery, displayed));
    metric(byId("marketing-google-actions"), values(googleActions, displayed));
  }

  function renderResults() {
    if (!active) return;
    byId("marketing-business-name").textContent = window.office?.nameOf(business) || "Nancy Couture";
    const snapshot = window.office?.marketingSnapshot(business);
    refreshButton.disabled = updating || !!snapshot?.facebook.pending || !!snapshot?.google.pending;
    renderFacebook(snapshot?.facebook);
    renderGoogle(snapshot?.google);
  }

  function renderWork(state) {
    const cards = state?.departments.Marketing.cards;
    metric(byId("marketing-work-summary"), workLabels.map((label, index) => [
      label, cards?.filter((card) => card.swimlane === state.swimlanes[index]).length
    ]));
    const pending = cards?.filter((card) => pendingLanes.has(card.swimlane)) || [];
    const list = byId("marketing-next-actions");
    list.replaceChildren();
    for (const card of pending.slice(0, 5)) {
      const item = makeElement("li", "");
      item.append(makeElement("span", card.title), makeElement("span", card.swimlane, "marketing-task-lane"));
      list.append(item);
    }
    const empty = byId("marketing-work-empty");
    empty.hidden = pending.length > 0 && pending.length <= 5;
    empty.textContent = !cards ? "Consultando las tarjetas…" : pending.length > 5
      ? "Consulta el plan de trabajo para ver todos los pendientes."
      : "Sin tarjetas pendientes en Marketing.";
  }

  async function loadReports() {
    if (!reportRequest) {
      reportRequest = fetch("/api/marketing", { cache: "no-store" })
        .then(readResponse).then((data) => {
          reports = data;
          renderResults();
          return data;
        }).finally(() => { reportRequest = null; });
    }
    return reportRequest;
  }

  views.addEventListener("click", (event) => {
    const button = event.target.closest("[data-marketing-view]");
    if (button) setView(button.dataset.marketingView);
  });
  byId("marketing-go-work").addEventListener("click", () => {
    setView("work");
    views.querySelector("[data-marketing-view='work']").focus();
  });
  byId("marketing-account-settings").addEventListener("click", () => window.office?.openBusiness(business));

  refreshButton.addEventListener("click", async () => {
    if (updating) return;
    updating = true;
    syncStatus.textContent = "Consultando Meta y Google…";
    renderResults();
    try {
      await window.office.refreshMarketing(business);
      const snapshot = window.office.marketingSnapshot(business);
      const sources = [snapshot.facebook.report, snapshot.google.report];
      const connected = sources.filter((source) => source?.status === "connected").length;
      syncStatus.textContent = connected
        ? (connected === 2 ? "Se consultaron ambas fuentes." : "Se consultó una fuente. Revisa el estado de la otra.")
        : "Sin cifras conectadas. Puedes registrar un reporte manual.";
    } catch (error) {
      syncStatus.textContent = error.message;
    } finally {
      updating = false;
      renderResults();
    }
  });
  document.addEventListener("officechange", renderResults);
  document.addEventListener("officereportchange", renderResults);

  function localDate(daysAgo) {
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 10);
  }

  function renderRecordFields() {
    const existing = reports?.reports.find((entry) =>
      entry.provider === recordProvider.value && entry.endDate === recordDate.value
    );
    recordFields.replaceChildren();
    for (const [key, label] of captureFields[recordProvider.value]) {
      const row = makeElement("div", "", "form-group");
      const name = makeElement("label", label);
      const input = document.createElement("input");
      input.id = "marketing-record-" + key;
      input.name = key;
      input.type = "number";
      input.inputMode = "numeric";
      input.min = "0";
      input.max = String(Number.MAX_SAFE_INTEGER);
      input.step = "1";
      input.value = existing?.metrics[key] ?? "";
      name.htmlFor = input.id;
      row.append(name, input);
      recordFields.append(row);
    }
    recordStatus.textContent = existing ? "Puedes corregir las cifras ya guardadas para esta fecha." : "";
  }

  function setRecordBusy(value) {
    for (const control of recordForm.elements) control.disabled = value;
    recordCancel.disabled = false;
    recordSave.disabled = value || !reports;
  }

  byId("marketing-record").addEventListener("click", async () => {
    recordDate.max = localDate(0);
    recordStatus.textContent = "Cargando los reportes…";
    recordDialog.showModal();
    setRecordBusy(true);
    try {
      await loadReports();
      if (!recordDialog.open) return;
      recordDate.value = recordDate.value || latestManual(recordProvider.value)?.endDate || localDate(1);
      renderRecordFields();
      setRecordBusy(false);
      recordProvider.focus();
    } catch (error) {
      recordStatus.textContent = error.message;
    }
  });

  recordProvider.addEventListener("change", renderRecordFields);
  recordDate.addEventListener("change", renderRecordFields);
  recordCancel.addEventListener("click", () => { if (!saving) recordDialog.close(); });
  recordDialog.addEventListener("cancel", (event) => { if (saving) event.preventDefault(); });

  recordForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!reports || saving) return;
    const metrics = {};
    for (const [key, value] of new FormData(recordForm)) {
      if (captureFields[recordProvider.value].some(([metric]) => metric === key) && value !== "") {
        metrics[key] = Number(value);
      }
    }
    if (!Object.keys(metrics).length) {
      recordStatus.textContent = "Introduce al menos una cifra del reporte.";
      return;
    }
    saving = true;
    setRecordBusy(true);
    recordCancel.disabled = true;
    recordStatus.textContent = "Guardando el reporte…";
    try {
      const response = await fetch("/api/marketing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          revision: reports.revision,
          provider: recordProvider.value,
          endDate: recordDate.value,
          metrics
        })
      });
      if (response.status === 409) {
        recordStatus.textContent = "Otra ventana guardó un reporte. Cierra y vuelve a abrir para cargar esa versión.";
        return;
      }
      reports = await readResponse(response);
      recordDialog.close();
      syncStatus.textContent = "Reporte manual guardado.";
      renderResults();
    } catch (error) {
      recordStatus.textContent = error.message;
    } finally {
      saving = false;
      setRecordBusy(false);
    }
  });
})();
