(() => {
  const STORAGE_KEY = "phasmo_journal_ghosts_v1";
  const API_BASE = "/api/ghosts";

  const EVIDENCES = [
    { id: "emf5", label: "EMF Nivel 5" },
    { id: "ultraviolet", label: "Ultravioleta" },
    { id: "writing", label: "Escritura fantasma" },
    { id: "freezing", label: "Temp. heladas" },
    { id: "dots", label: "Proyector D.O.T.S." },
    { id: "orbs", label: "Orbes espectrales" },
    { id: "spiritbox", label: "Spirit Box" }
  ];

  const BASE_GHOST_NAMES = [
    "Banshee",
    "Demon",
    "Deogen",
    "Goryo",
    "Hantu",
    "Jinn",
    "Mare",
    "Moroi",
    "Myling",
    "Obake",
    "Oni",
    "Onryo",
    "Phantom",
    "Poltergeist",
    "Raiju",
    "Revenant",
    "Shade",
    "Spirit",
    "Thaye",
    "The Mimic",
    "The Twins",
    "Wraith",
    "Yokai",
    "Yurei"
  ];

  function createEmptyGhost(name, idPrefix = "base") {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    return {
      id: `${idPrefix}-${slug}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      evidences: [],
      sanity: "",
      speed: "",
      notes: "",
      tags: [],
      updatedAt: null
    };
  }

  function normalizeGhost(raw) {
    const primary = typeof raw.notes === "string" ? raw.notes.trim() : "";
    const legacyHunt = typeof raw.huntNotes === "string" ? raw.huntNotes.trim() : "";
    const mergedNotes = [primary, legacyHunt].filter(Boolean).join("\n\n");

    return {
      id: raw.id || createEmptyGhost(raw.name || "Fantasma").id,
      name: String(raw.name || "").trim(),
      evidences: Array.isArray(raw.evidences) ? raw.evidences : [],
      sanity: typeof raw.sanity === "string" ? raw.sanity : "",
      speed: typeof raw.speed === "string" ? raw.speed : "",
      notes: mergedNotes,
      tags: Array.isArray(raw.tags) ? raw.tags : [],
      updatedAt: raw.updatedAt || null
    };
  }

  function buildInitialGhosts() {
    return BASE_GHOST_NAMES.map((name) => ({
      id: `ghost-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      name,
      evidences: [],
      sanity: "",
      speed: "",
      notes: "",
      tags: [],
      updatedAt: null
    }));
  }

  function loadLocalGhosts() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const initial = buildInitialGhosts();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
        return initial;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return buildInitialGhosts();
      }
      return parsed
        .filter((g) => g && typeof g.name === "string" && g.name.trim())
        .map(normalizeGhost);
    } catch {
      return buildInitialGhosts();
    }
  }

  function saveLocalGhosts() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.ghosts));
  }

  function hasAnyNotes(ghost) {
    return Boolean(
      (ghost.notes && ghost.notes.trim()) ||
        (ghost.sanity && ghost.sanity.trim()) ||
        (ghost.speed && ghost.speed.trim()) ||
        (ghost.evidences && ghost.evidences.length > 0) ||
        (ghost.tags && ghost.tags.length > 0)
    );
  }

  // Application State
  const state = {
    ghosts: loadLocalGhosts(),
    selectedId: null,
    mode: "view", // "view" | "edit" | "create"
    syncMode: "syncing", // "syncing" | "cloud" | "local"
    isBusy: false,
    searchQuery: "",
    listFilter: "all", // "all" | "with-notes" | "empty"
    matchEvidences: {} // { [evidenceId]: "found" | "excluded" }
  };

  if (state.ghosts.length > 0) {
    state.selectedId = state.ghosts[0].id;
  }

  // DOM Elements
  const el = {
    syncPill: document.getElementById("sync-pill"),
    syncLabel: document.getElementById("sync-label"),
    notesCount: document.getElementById("notes-count"),
    btnRefresh: document.getElementById("btn-refresh"),
    btnExport: document.getElementById("btn-export"),
    inputImport: document.getElementById("input-import"),
    btnNewGhost: document.getElementById("btn-new-ghost"),
    btnClearMatch: document.getElementById("btn-clear-match"),
    evidenceFilterRow: document.getElementById("evidence-filter-row"),
    searchInput: document.getElementById("search-input"),
    filterTabs: document.querySelectorAll(".tab-btn"),
    ghostList: document.getElementById("ghost-list"),
    emptyState: document.getElementById("empty-state"),
    emptyStateMsg: document.getElementById("empty-state-msg"),
    btnResetFilters: document.getElementById("btn-reset-filters"),

    ghostView: document.getElementById("ghost-view"),
    viewStatusBadge: document.getElementById("view-status-badge"),
    viewUpdatedAt: document.getElementById("view-updated-at"),
    viewName: document.getElementById("view-name"),
    btnViewDeleteGhost: document.getElementById("btn-view-delete-ghost"),
    btnEditGhost: document.getElementById("btn-edit-ghost"),
    viewEvidences: document.getElementById("view-evidences"),
    viewSanity: document.getElementById("view-sanity"),
    viewSpeed: document.getElementById("view-speed"),
    viewNotes: document.getElementById("view-notes"),
    viewTagsRow: document.getElementById("view-tags-row"),

    ghostEditor: document.getElementById("ghost-editor"),
    editorEyebrow: document.getElementById("editor-eyebrow"),
    editorTitle: document.getElementById("editor-title"),
    btnDeleteGhost: document.getElementById("btn-delete-ghost"),
    btnCancelEdit: document.getElementById("btn-cancel-edit"),
    btnSaveGhost: document.getElementById("btn-save-ghost"),
    editName: document.getElementById("edit-name"),
    editSanity: document.getElementById("edit-sanity"),
    editSpeed: document.getElementById("edit-speed"),
    editTags: document.getElementById("edit-tags"),
    editEvidences: document.getElementById("edit-evidences"),
    editNotes: document.getElementById("edit-notes"),

    toast: document.getElementById("toast")
  };

  let toastTimer = null;
  function showToast(message) {
    el.toast.textContent = message;
    el.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.remove("show");
    }, 2600);
  }

  function formatDate(isoString) {
    if (!isoString) return "";
    try {
      const date = new Date(isoString);
      return `Actualizado: ${date.toLocaleDateString("es-ES", {
        day: "2-digit",
        month: "short"
      })} ${date.toLocaleTimeString("es-ES", {
        hour: "2-digit",
        minute: "2-digit"
      })}`;
    } catch {
      return "";
    }
  }

  function setBusy(busy) {
    state.isBusy = busy;
    el.btnSaveGhost.disabled = busy;
    el.btnDeleteGhost.disabled = busy;
    el.btnViewDeleteGhost.disabled = busy;
    el.btnRefresh.disabled = busy;
  }

  function renderSyncStatus() {
    el.syncPill.dataset.mode = state.syncMode;
    if (state.syncMode === "cloud") {
      el.syncLabel.textContent = "En la nube";
      el.syncPill.title = "Sincronizado en la base de datos compartida";
      el.btnRefresh.classList.remove("hidden");
    } else if (state.syncMode === "syncing") {
      el.syncLabel.textContent = "Conectando...";
      el.syncPill.title = "Conectando con la nube";
      el.btnRefresh.classList.remove("hidden");
    } else {
      el.syncLabel.textContent = "Solo local";
      el.syncPill.title = "Guardado en este navegador (sin conexión a la API)";
      el.btnRefresh.classList.add("hidden");
    }
  }

  function getFilteredGhosts() {
    const q = state.searchQuery.trim().toLowerCase();
    const foundEvs = Object.entries(state.matchEvidences)
      .filter(([, v]) => v === "found")
      .map(([k]) => k);
    const excludedEvs = Object.entries(state.matchEvidences)
      .filter(([, v]) => v === "excluded")
      .map(([k]) => k);

    return state.ghosts
      .filter((ghost) => {
        const filled = hasAnyNotes(ghost);
        if (state.listFilter === "with-notes" && !filled) return false;
        if (state.listFilter === "empty" && filled) return false;

        if (foundEvs.length > 0) {
          const evSet = new Set(ghost.evidences || []);
          const matchesAllFound = foundEvs.every((ev) => evSet.has(ev));
          if (!matchesAllFound) return false;
        }

        if (excludedEvs.length > 0) {
          const evSet = new Set(ghost.evidences || []);
          const hasExcluded = excludedEvs.some((ev) => evSet.has(ev));
          if (hasExcluded) return false;
        }

        if (q) {
          const haystack = [
            ghost.name,
            ghost.notes,
            ghost.sanity,
            ghost.speed,
            ...(ghost.tags || [])
          ]
            .join(" ")
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }

        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name, "es"));
  }

  function renderEvidenceFilterBar() {
    el.evidenceFilterRow.innerHTML = "";
    EVIDENCES.forEach((ev) => {
      const current = state.matchEvidences[ev.id] || "neutral";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "evidence-pill";
      btn.dataset.state = current;

      let prefix = "○";
      if (current === "found") prefix = "✓";
      if (current === "excluded") prefix = "✕";

      btn.textContent = `${prefix} ${ev.label}`;
      btn.addEventListener("click", () => {
        if (current === "neutral") state.matchEvidences[ev.id] = "found";
        else if (current === "found") state.matchEvidences[ev.id] = "excluded";
        else delete state.matchEvidences[ev.id];

        renderAll();
      });

      el.evidenceFilterRow.appendChild(btn);
    });
  }

  function renderStats() {
    const withNotes = state.ghosts.filter(hasAnyNotes).length;
    el.notesCount.textContent = `${withNotes} / ${state.ghosts.length} con apuntes`;
  }

  function renderGhostList(filtered) {
    el.ghostList.innerHTML = "";

    filtered.forEach((ghost) => {
      const li = document.createElement("li");
      li.className = "ghost-row";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ghost-item";
      if (ghost.id === state.selectedId && state.mode !== "create") {
        btn.classList.add("active");
      }

      const main = document.createElement("div");
      main.className = "ghost-item-main";

      const nameSpan = document.createElement("span");
      nameSpan.className = "ghost-item-name";
      nameSpan.textContent = ghost.name;

      const metaSpan = document.createElement("span");
      metaSpan.className = "ghost-item-meta";
      if (ghost.evidences && ghost.evidences.length > 0) {
        metaSpan.textContent = ghost.evidences
          .map((id) => EVIDENCES.find((e) => e.id === id)?.label || id)
          .join(" · ");
      } else if (ghost.notes && ghost.notes.trim()) {
        metaSpan.textContent = ghost.notes.trim().slice(0, 42);
      } else {
        metaSpan.textContent = "Sin apuntes aún";
      }

      main.appendChild(nameSpan);
      main.appendChild(metaSpan);

      const indicator = document.createElement("span");
      indicator.className = `note-indicator ${hasAnyNotes(ghost) ? "filled" : ""}`;
      indicator.title = hasAnyNotes(ghost) ? "Tiene apuntes" : "Sin apuntes";

      btn.appendChild(main);
      btn.appendChild(indicator);

      btn.addEventListener("click", () => {
        state.selectedId = ghost.id;
        state.mode = "view";
        renderAll();
      });

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "ghost-delete-btn";
      deleteBtn.title = `Eliminar ${ghost.name}`;
      deleteBtn.setAttribute("aria-label", `Eliminar ${ghost.name}`);
      deleteBtn.textContent = "✕";
      deleteBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        deleteGhostById(ghost.id);
      });

      li.appendChild(btn);
      li.appendChild(deleteBtn);
      el.ghostList.appendChild(li);

      if (btn.classList.contains("active")) {
        btn.scrollIntoView({ block: "nearest" });
      }
    });
  }

  function renderDetailPanel(filtered) {
    if (state.mode === "create" || state.mode === "edit") {
      el.emptyState.classList.add("hidden");
      el.ghostView.classList.add("hidden");
      el.ghostEditor.classList.remove("hidden");
      renderEditor();
      return;
    }

    const selected =
      filtered.find((g) => g.id === state.selectedId) || filtered[0] || null;

    if (!selected) {
      el.emptyState.classList.remove("hidden");
      el.emptyStateMsg.textContent =
        state.ghosts.length === 0
          ? "No quedan fantasmas en la lista. Agrega uno nuevo con el botón + Nuevo fantasma."
          : "Prueba limpiar los filtros de evidencias o el buscador.";
      el.btnResetFilters.classList.toggle("hidden", state.ghosts.length === 0);
      el.ghostView.classList.add("hidden");
      el.ghostEditor.classList.add("hidden");
      return;
    }

    state.selectedId = selected.id;
    el.emptyState.classList.add("hidden");
    el.ghostEditor.classList.add("hidden");
    el.ghostView.classList.remove("hidden");

    const filled = hasAnyNotes(selected);
    el.viewStatusBadge.textContent = filled ? "Apuntes guardados" : "Sin apuntes aún";
    el.viewStatusBadge.classList.toggle("has-notes", filled);
    el.viewUpdatedAt.textContent = formatDate(selected.updatedAt);
    el.viewName.textContent = selected.name;

    // Evidences
    el.viewEvidences.innerHTML = "";
    if (selected.evidences && selected.evidences.length > 0) {
      selected.evidences.forEach((evId) => {
        const chip = document.createElement("span");
        chip.className = "evidence-chip";
        chip.textContent = EVIDENCES.find((e) => e.id === evId)?.label || evId;
        el.viewEvidences.appendChild(chip);
      });
    } else {
      const span = document.createElement("span");
      span.className = "muted-text";
      span.textContent = "No especificadas";
      el.viewEvidences.appendChild(span);
    }

    el.viewSanity.textContent =
      selected.sanity && selected.sanity.trim() ? selected.sanity : "—";
    el.viewSpeed.textContent =
      selected.speed && selected.speed.trim() ? selected.speed : "—";

    // Behavior notes
    el.viewNotes.innerHTML = "";
    if (selected.notes && selected.notes.trim()) {
      el.viewNotes.textContent = selected.notes;
    } else {
      const callout = document.createElement("div");
      callout.className = "notes-empty-callout";
      const msg = document.createElement("span");
      msg.textContent =
        "Todavía no has ingresado el comportamiento de este fantasma.";
      const quickBtn = document.createElement("button");
      quickBtn.type = "button";
      quickBtn.className = "btn btn-secondary";
      quickBtn.textContent = "Agregar comportamiento ahora";
      quickBtn.addEventListener("click", () => openEditMode());
      callout.appendChild(msg);
      callout.appendChild(quickBtn);
      el.viewNotes.appendChild(callout);
    }

    // Tags
    el.viewTagsRow.innerHTML = "";
    if (selected.tags && selected.tags.length > 0) {
      el.viewTagsRow.classList.remove("hidden");
      selected.tags.forEach((tag) => {
        const chip = document.createElement("span");
        chip.className = "tag-chip";
        chip.textContent = `#${tag}`;
        el.viewTagsRow.appendChild(chip);
      });
    } else {
      el.viewTagsRow.classList.add("hidden");
    }
  }

  let editorEvidenceSet = new Set();

  function renderEditorEvidencePicker() {
    el.editEvidences.innerHTML = "";
    EVIDENCES.forEach((ev) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `evidence-toggle ${editorEvidenceSet.has(ev.id) ? "selected" : ""}`;
      btn.textContent = ev.label;
      btn.addEventListener("click", () => {
        if (editorEvidenceSet.has(ev.id)) editorEvidenceSet.delete(ev.id);
        else editorEvidenceSet.add(ev.id);
        renderEditorEvidencePicker();
      });
      el.editEvidences.appendChild(btn);
    });
  }

  function renderEditor() {
    const isCreate = state.mode === "create";
    const ghost = isCreate
      ? createEmptyGhost("", "custom")
      : state.ghosts.find((g) => g.id === state.selectedId);

    if (!ghost) {
      state.mode = "view";
      renderAll();
      return;
    }

    el.editorEyebrow.textContent = isCreate ? "Nuevo registro" : "Editando ficha";
    el.editorTitle.textContent = isCreate
      ? "Agregar fantasma"
      : `Editar: ${ghost.name}`;
    el.btnDeleteGhost.classList.toggle("hidden", isCreate);

    el.editName.value = ghost.name || "";
    el.editSanity.value = ghost.sanity || "";
    el.editSpeed.value = ghost.speed || "";
    el.editTags.value = (ghost.tags || []).join(", ");
    el.editNotes.value = ghost.notes || "";

    editorEvidenceSet = new Set(ghost.evidences || []);
    renderEditorEvidencePicker();
  }

  function openEditMode() {
    if (!state.selectedId) return;
    state.mode = "edit";
    renderAll();
    el.editNotes.focus();
  }

  function openCreateMode() {
    state.mode = "create";
    renderAll();
    el.editName.focus();
  }

  async function saveEditorForm() {
    if (state.isBusy) return;
    const name = el.editName.value.trim();
    if (!name) {
      el.editName.focus();
      return;
    }

    const tags = el.editTags.value
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const payload = {
      name,
      sanity: el.editSanity.value.trim(),
      speed: el.editSpeed.value.trim(),
      tags,
      evidences: Array.from(editorEvidenceSet),
      notes: el.editNotes.value.trim()
    };

    if (state.syncMode === "cloud") {
      setBusy(true);
      try {
        const isCreate = state.mode === "create";
        const url = isCreate
          ? API_BASE
          : `${API_BASE}/${encodeURIComponent(state.selectedId)}`;
        const method = isCreate ? "POST" : "PUT";

        const res = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.error || `Error ${res.status}`);
        }
        const saved = normalizeGhost(await res.json());
        if (isCreate) {
          state.ghosts.push(saved);
          state.selectedId = saved.id;
          showToast(`"${name}" guardado en la nube`);
        } else {
          const idx = state.ghosts.findIndex((g) => g.id === state.selectedId);
          if (idx !== -1) state.ghosts[idx] = saved;
          else state.ghosts.push(saved);
          showToast(`Apuntes de ${name} guardados en la nube`);
        }
        saveLocalGhosts();
        state.mode = "view";
        renderAll();
      } catch (err) {
        alert(`No se pudo guardar en la nube: ${err.message}`);
      } finally {
        setBusy(false);
      }
      return;
    }

    // Local fallback
    const localPayload = {
      ...payload,
      updatedAt: new Date().toISOString()
    };

    if (state.mode === "create") {
      const created = {
        ...createEmptyGhost(name, "custom"),
        ...localPayload
      };
      state.ghosts.push(created);
      state.selectedId = created.id;
      showToast(`Fantasma "${name}" agregado (local)`);
    } else {
      const idx = state.ghosts.findIndex((g) => g.id === state.selectedId);
      if (idx !== -1) {
        state.ghosts[idx] = { ...state.ghosts[idx], ...localPayload };
        showToast(`Apuntes de ${name} guardados (local)`);
      }
    }

    saveLocalGhosts();
    state.mode = "view";
    renderAll();
  }

  async function deleteGhostById(ghostId) {
    if (state.isBusy) return;
    const target = state.ghosts.find((g) => g.id === ghostId);
    if (!target) return;
    if (!confirm(`¿Eliminar "${target.name}" y sus apuntes?`)) return;

    if (state.syncMode === "cloud") {
      setBusy(true);
      try {
        const res = await fetch(`${API_BASE}/${encodeURIComponent(target.id)}`, {
          method: "DELETE"
        });
        if (!res.ok && res.status !== 404) {
          throw new Error(`Error ${res.status}`);
        }
        state.ghosts = state.ghosts.filter((g) => g.id !== target.id);
        saveLocalGhosts();
        if (state.selectedId === target.id) {
          state.selectedId = state.ghosts[0]?.id || null;
          state.mode = "view";
        }
        showToast(`"${target.name}" eliminado de la nube`);
        renderAll();
      } catch (err) {
        alert(`No se pudo eliminar de la nube: ${err.message}`);
      } finally {
        setBusy(false);
      }
      return;
    }

    state.ghosts = state.ghosts.filter((g) => g.id !== target.id);
    saveLocalGhosts();
    if (state.selectedId === target.id) {
      state.selectedId = state.ghosts[0]?.id || null;
      state.mode = "view";
    }
    showToast(`"${target.name}" eliminado (local)`);
    renderAll();
  }

  async function refreshFromCloud({ silent = false } = {}) {
    if (!window.location.protocol.startsWith("http")) {
      state.syncMode = "local";
      renderSyncStatus();
      return;
    }

    try {
      const res = await fetch(API_BASE, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error("Respuesta inválida");

      state.ghosts = data
        .filter((g) => g && typeof g.name === "string" && g.name.trim())
        .map(normalizeGhost);
      state.syncMode = "cloud";

      if (
        state.selectedId &&
        !state.ghosts.some((g) => g.id === state.selectedId)
      ) {
        state.selectedId = state.ghosts[0]?.id || null;
      } else if (!state.selectedId && state.ghosts.length > 0) {
        state.selectedId = state.ghosts[0].id;
      }

      saveLocalGhosts();
      renderAll();
      if (!silent) {
        showToast("Lista actualizada desde la nube");
      }
    } catch {
      state.syncMode = "local";
      renderSyncStatus();
      if (!silent) {
        showToast("No se pudo conectar con la nube; usando datos locales");
      }
    }
  }

  function renderAll() {
    const filtered = getFilteredGhosts();
    renderSyncStatus();
    renderStats();
    renderEvidenceFilterBar();
    renderGhostList(filtered);
    renderDetailPanel(filtered);
  }

  // Event Listeners
  el.searchInput.addEventListener("input", (e) => {
    state.searchQuery = e.target.value;
    renderAll();
  });

  el.filterTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      el.filterTabs.forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      state.listFilter = tab.dataset.filter;
      renderAll();
    });
  });

  el.btnClearMatch.addEventListener("click", () => {
    state.matchEvidences = {};
    renderAll();
  });

  el.btnResetFilters.addEventListener("click", () => {
    state.searchQuery = "";
    el.searchInput.value = "";
    state.matchEvidences = {};
    state.listFilter = "all";
    el.filterTabs.forEach((t) =>
      t.classList.toggle("active", t.dataset.filter === "all")
    );
    renderAll();
  });

  el.btnRefresh.addEventListener("click", () => refreshFromCloud({ silent: false }));
  el.btnEditGhost.addEventListener("click", openEditMode);
  el.btnViewDeleteGhost.addEventListener("click", () => {
    if (state.selectedId) deleteGhostById(state.selectedId);
  });
  el.btnNewGhost.addEventListener("click", openCreateMode);

  el.btnCancelEdit.addEventListener("click", () => {
    state.mode = "view";
    renderAll();
  });

  el.btnDeleteGhost.addEventListener("click", () => {
    if (state.selectedId) deleteGhostById(state.selectedId);
  });

  el.ghostEditor.addEventListener("submit", (e) => {
    e.preventDefault();
    saveEditorForm();
  });

  // Export JSON
  el.btnExport.addEventListener("click", () => {
    const dataStr = JSON.stringify(state.ghosts, null, 2);
    const blob = new Blob([dataStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `phasmophobia-apuntes-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Copia de seguridad exportada");
  });

  // Import JSON
  el.inputImport.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) {
        throw new Error("Formato inválido");
      }
      const sanitized = parsed
        .filter((g) => g && typeof g.name === "string" && g.name.trim())
        .map(normalizeGhost);

      if (sanitized.length === 0) {
        throw new Error("No se encontraron fantasmas válidos");
      }

      if (state.syncMode === "cloud") {
        if (
          !confirm(
            `¿Reemplazar los apuntes compartidos en la nube con los ${sanitized.length} fantasmas del archivo?`
          )
        ) {
          return;
        }
        setBusy(true);
        const res = await fetch(API_BASE, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "import", ghosts: sanitized })
        });
        if (!res.ok) throw new Error(`Error ${res.status}`);
        const cloudData = await res.json();
        state.ghosts = cloudData.map(normalizeGhost);
      } else {
        state.ghosts = sanitized;
      }

      state.selectedId = state.ghosts[0]?.id || null;
      state.mode = "view";
      saveLocalGhosts();
      renderAll();
      showToast(`Importados ${state.ghosts.length} fantasmas`);
    } catch {
      alert("No se pudo importar el archivo JSON. Verifica que sea válido.");
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  });

  // Auto-refresh when returning to the browser tab while in view mode
  document.addEventListener("visibilitychange", () => {
    if (
      document.visibilityState === "visible" &&
      state.syncMode === "cloud" &&
      state.mode === "view" &&
      !state.isBusy
    ) {
      refreshFromCloud({ silent: true });
    }
  });

  // Keyboard shortcuts for fast in-game lookup
  document.addEventListener("keydown", (e) => {
    const activeTag = document.activeElement?.tagName;
    const isTyping = activeTag === "INPUT" || activeTag === "TEXTAREA";

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      if (state.mode === "edit" || state.mode === "create") {
        e.preventDefault();
        saveEditorForm();
      }
      return;
    }

    if (e.key === "Escape") {
      if (state.mode === "edit" || state.mode === "create") {
        state.mode = "view";
        renderAll();
      } else if (document.activeElement === el.searchInput && el.searchInput.value) {
        state.searchQuery = "";
        el.searchInput.value = "";
        renderAll();
      }
      return;
    }

    if (!isTyping && e.key === "/") {
      e.preventDefault();
      el.searchInput.focus();
      el.searchInput.select();
      return;
    }

    if (!isTyping && e.key.toLowerCase() === "e" && state.mode === "view" && state.selectedId) {
      e.preventDefault();
      openEditMode();
      return;
    }

    if (
      (e.key === "ArrowDown" || e.key === "ArrowUp") &&
      activeTag !== "TEXTAREA" &&
      document.activeElement?.id !== "edit-name"
    ) {
      if (state.mode !== "view") return;
      const filtered = getFilteredGhosts();
      if (filtered.length === 0) return;
      e.preventDefault();
      const idx = filtered.findIndex((g) => g.id === state.selectedId);
      const nextIdx =
        e.key === "ArrowDown"
          ? (idx + 1) % filtered.length
          : (idx - 1 + filtered.length) % filtered.length;
      state.selectedId = filtered[nextIdx].id;
      renderAll();
    }
  });

  renderAll();
  refreshFromCloud({ silent: true });
})();
