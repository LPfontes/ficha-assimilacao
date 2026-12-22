import { worldState, saveRegiao, deleteRegiao, createNewRegiao } from "./world-state.js";
import { hideAllScreens, goToLanding, esc, setupImageUpload } from "./screen-utils.js";
import { renderHeader, renderProfileCard, renderRefPanelMulti } from "./screen-components.js";
import { openSelectReferencesModal } from "./modals.js";

const TAMANHO_OPTS   = ["Quarteirão","Largo","Bairro","Cidade Pequena","Zona Urbana","Cidade Média","Cidade Grande"];
const PERIGO_OPTS    = ["Seguro","Baixo","Moderado","Alto","Severo","Extremo","Mortal"];
const HABITACAO_OPTS = ["Inabitada","Esvaziada","Isolada","Esparsa","Dispersa","Concentrada","Inchada"];
const RECURSOS_OPTS  = ["Sem abundância","1 recurso farto","2 recursos fartos","3 recursos fartos","4 recursos fartos","5 recursos fartos","6 recursos fartos"];
const CONTAM_OPTS    = ["Inexistente","Introdutória","Disseminada","Propagada","Epidêmica","Pandêmica","Endêmica"];
const DESLOC_OPTS    = ["Labiríntico ( SUCESSOS)","Traiçoeiro ( SUCESSOS)","Complexo ( SUCESSO)","Moderado","Descomplicado ( SUCESSO)","Acessível ( SUCESSOS)","Facilitado ( SUCESSOS)"];
const TIPOS_RECURSOS = ["Água","Plantas","Animais","Madeira","Minerais","Biomassa"];
const ABUNDANCIA_OPTS = ["Inexistente", "Escasso", "Médio", "Abundante"];

const REGIAO_SHEET_CONFIG = {
  imageKey: 'imagem',
  sideFields: [
    { id: 'regiao-tamanho', label: 'Tamanho', type: 'select', options: TAMANHO_OPTS.map((o,i) => ({ value: i, label: `${i} – ${o}` })), valueKey: 'tamanho' },
    { id: 'regiao-perigo', label: 'Perigo', type: 'select', options: PERIGO_OPTS.map((o,i) => ({ value: i, label: `${i} – ${o}` })), valueKey: 'perigo' },
    { id: 'regiao-habitacao', label: 'Habitação', type: 'select', options: HABITACAO_OPTS.map((o,i) => ({ value: i, label: `${i} – ${o}` })), valueKey: 'habitacao' },
    { id: 'regiao-recursos', label: 'Recursos Naturais', type: 'select', options: RECURSOS_OPTS.map((o,i) => ({ value: i, label: `${i} – ${o}` })), valueKey: 'recursosNaturais' },
    { id: 'regiao-contaminacao', label: 'Contaminação', type: 'select', options: CONTAM_OPTS.map((o,i) => ({ value: i, label: `${i} – ${o}` })), valueKey: 'contaminacao' },
    { id: 'regiao-deslocamento', label: 'Deslocamento', type: 'select', options: DESLOC_OPTS.map((o,i) => ({ value: i, label: `${i} – ${o}` })), valueKey: 'deslocamento' },
    ...TIPOS_RECURSOS.map((t, i) => ({
      id: `regiao-recurso-${t.toLowerCase()}`,
      label: t,
      type: 'select',
      options: ABUNDANCIA_OPTS.map(o => ({ value: o.toLowerCase(), label: o })),
      valueKey: `tiposRecursos.${t}`,
      dataset: { recurso: t },
      group: 'recursos',
      ...(i === 0 ? { groupLabel: 'Tipos de Recursos' } : {})
    }))
  ],
  gridFields: [
    {
      id: 'regiao-descricao',
      label: 'Descrição',
      type: 'textarea',
      valueKey: 'descricao',
      attrs: { placeholder: 'Descreva a Região...', style: 'min-height:90px;' }
    },
    {
      id: 'regiao-notas',
      label: 'Anotações',
      type: 'textarea',
      valueKey: 'notas',
      attrs: { placeholder: 'Notas da sessão...', style: 'min-height:60px;' }
    }
  ]
};

function getScreen() { return document.getElementById("regiao-screen"); }

export function loadRegiaoSheet(regiao) {
  worldState.currentRegiao = regiao;
  worldState.sheetMode = "regiao";
  hideAllScreens();
  getScreen().classList.remove("hidden");
  renderRegiaoSheet();
}

export function renderRegiaoSheet() {
  const r = worldState.currentRegiao;
  if (!r) return;
  const screen = getScreen();

  screen.innerHTML = `
    <div class="world-sheet-screen">
      ${renderHeader("btn-regiao-back", "regiao-nome", r.nome, "Nome da Região", "btn-regiao-delete")}
      <div class="world-sheet-body">
        ${renderProfileCard(r, "regiao", REGIAO_SHEET_CONFIG)}
        <div class="card-glass regiao-marcos-card" style="padding:16px;">
          <div class="world-list-section">
            <div class="world-list-header">
              <h4>Marcos Geográficos</h4>
              <button class="btn btn-sm" id="btn-add-marco">+ Marco</button>
            </div>
            <div class="world-list-items" id="regiao-marcos-list">
              ${_renderMarcos(r.marcosGeograficos)}
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  const portraitWrapper = screen.querySelector('.portrait-centered-wrapper');
  if (portraitWrapper) {
    portraitWrapper.insertAdjacentHTML('beforeend', `
      <div class="regiao-refs-box">
        <h3 class="ws-section-title">Referências</h3>
        <div class="ref-panel">
          ${renderRefPanelMulti("Refúgios", "regiao-ref-refugios",  r.refugiosAssociados, "refugios")}
          ${renderRefPanelMulti("Conflitos","regiao-ref-conflitos", r.conflitosAssociados,"conflitos")}
          ${renderRefPanelMulti("Locais",   "regiao-ref-locais",    r.locaisAssociados,   "locais")}
        </div>
      </div>
    `);
  }

  const profileFieldsGrid = screen.querySelector('.profile-fields-grid');
  const worldSheetBody = screen.querySelector('.world-sheet-body');
  if (profileFieldsGrid && worldSheetBody) {
    profileFieldsGrid.classList.add('card-glass', 'regiao-notas-card');
    worldSheetBody.appendChild(profileFieldsGrid);
  }

  const topRow = screen.querySelector('.profile-card-top-row');
  const sideFieldsEl = topRow?.querySelector('.portrait-side-fields');
  const groupFieldsEl = topRow?.querySelector('.portrait-group-fields');
  if (topRow && sideFieldsEl && groupFieldsEl) {
    const stack = document.createElement('div');
    stack.className = 'regiao-fields-stack';
    stack.appendChild(sideFieldsEl);
    stack.appendChild(groupFieldsEl);
    topRow.appendChild(stack);
  }

  _attachListeners(r);
}

function _renderMarcos(marcos) {
  if (!marcos || marcos.length === 0) return `<div class="world-list-empty">Nenhum marco cadastrado.</div>`;
  return marcos.map((m, i) => `
    <div class="world-list-item marco-card-compact" data-marco-idx="${i}" title="Clique para abrir/editar o marco">
      <div class="marco-card-thumb">
        ${m.imagem
          ? `<img src="${m.imagem}" alt="${esc(m.nome || 'Marco')}">`
          : `<span class="marco-card-thumb-empty">📍</span>`
        }
      </div>
      <div class="marco-card-info">
        <strong class="marco-card-title">${esc(m.nome || "Marco sem nome")}</strong>
        ${m.descricao ? `<span class="marco-card-desc-preview">${esc(m.descricao)}</span>` : `<span class="marco-card-desc-preview muted">Sem descrição...</span>`}
      </div>
      <button type="button" class="btn-remove-world-item" data-marco-idx="${i}" title="Remover marco">&times;</button>
    </div>
  `).join("");
}

function _openMarcoModal(r, idx) {
  const m = r.marcosGeograficos?.[idx];
  if (!m) return;

  let modal = document.getElementById("regiao-marco-modal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "regiao-marco-modal";
    modal.className = "conflito-modal hidden";
    modal.style.zIndex = "1250";
    document.body.appendChild(modal);
  }

  const refreshList = () => {
    const list = getScreen()?.querySelector("#regiao-marcos-list");
    if (list) {
      list.innerHTML = _renderMarcos(r.marcosGeograficos);
      _attachMarcosListeners(r);
    }
  };

  const renderModal = () => {
    modal.innerHTML = `
      <div class="conflito-modal-content card-glass marco-modal-content">
        <div class="conflito-modal-header">
          <h4 class="conflito-modal-title">${esc(m.nome || "Marco Geográfico")}</h4>
          <button type="button" class="btn-close-modal" id="btn-close-marco-modal">&times;</button>
        </div>
        <div class="conflito-modal-body marco-modal-body">
          <div class="marco-modal-img-wrapper">
            <div class="marco-modal-img-frame" id="marco-modal-image-frame" title="Clique para selecionar uma imagem">
              ${m.imagem
                ? `<img src="${m.imagem}" alt="${esc(m.nome || 'Marco')}">`
                : `<div class="marco-modal-img-placeholder"><span>Clique para adicionar imagem</span></div>`
              }
              <div class="portrait-overlay"><span>Alterar Foto</span></div>
            </div>
            <input type="file" id="marco-modal-image-input" accept="image/*" style="display:none;">
            ${m.imagem ? `<button type="button" class="btn btn-sm btn-danger marco-modal-remove-img-btn" id="btn-remove-marco-img">Remover Imagem</button>` : ""}
          </div>
          <div class="conflito-form-group">
            <label class="ws-label" for="marco-modal-nome">Nome do Marco</label>
            <input type="text" id="marco-modal-nome" class="marco-nome marco-modal-input" value="${esc(m.nome || "")}" placeholder="Nome do Marco">
          </div>
          <div class="conflito-form-group">
            <label class="ws-label" for="marco-modal-desc">Descrição</label>
            <textarea id="marco-modal-desc" class="marco-desc ws-textarea marco-modal-textarea" placeholder="Descrição do marco...">${esc(m.descricao || "")}</textarea>
          </div>
        </div>
        <div class="conflito-modal-footer">
          <button type="button" class="btn btn-sm btn-blue" id="btn-done-marco-modal">Concluir</button>
        </div>
      </div>
    `;

    const closeModal = () => {
      modal.classList.add("hidden");
      refreshList();
    };

    modal.querySelector("#btn-close-marco-modal")?.addEventListener("click", closeModal);
    modal.querySelector("#btn-done-marco-modal")?.addEventListener("click", closeModal);
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };

    modal.querySelector("#marco-modal-nome")?.addEventListener("input", e => {
      m.nome = e.target.value;
      const titleEl = modal.querySelector(".conflito-modal-title");
      if (titleEl) titleEl.textContent = m.nome || "Marco Geográfico";
      saveRegiao(r);
      refreshList();
    });

    modal.querySelector("#marco-modal-desc")?.addEventListener("input", e => {
      m.descricao = e.target.value;
      saveRegiao(r);
      refreshList();
    });

    modal.querySelector("#btn-remove-marco-img")?.addEventListener("click", () => {
      m.imagem = "";
      saveRegiao(r);
      refreshList();
      renderModal();
    });

    setupImageUpload("marco-modal-image-frame", "marco-modal-image-input", m, () => {
      saveRegiao(r);
      refreshList();
      renderModal();
    }, "portrait-overlay");
  };

  renderModal();
  modal.classList.remove("hidden");
  modal.querySelector("#marco-modal-nome")?.focus();
}

function _attachListeners(r) {
  const screen = getScreen();

  screen.querySelector("#btn-regiao-back")?.addEventListener("click", goToLanding);
  screen.querySelector("#btn-regiao-delete")?.addEventListener("click", () => {
    if (confirm(`Excluir a Região "${r.nome}"?`)) { deleteRegiao(r.id); goToLanding(); }
  });

  screen.querySelector("#regiao-nome")?.addEventListener("input", e => { r.nome = e.target.value; saveRegiao(r); });
  [...REGIAO_SHEET_CONFIG.sideFields, ...REGIAO_SHEET_CONFIG.gridFields].forEach(f => {
    const el = screen.querySelector(`#${f.id}`);
    if (!el) return;
    if (f.dataset?.recurso) {
      el.addEventListener("change", e => {
        if (!r.tiposRecursos) r.tiposRecursos = {};
        r.tiposRecursos[f.dataset.recurso] = e.target.value;
        saveRegiao(r);
      });
    } else if (f.type === 'textarea') {
      el.addEventListener("input", e => {
        r[f.valueKey] = e.target.value;
        saveRegiao(r);
      });
    } else {
      el.addEventListener("change", e => {
        r[f.valueKey] = parseInt(e.target.value);
        saveRegiao(r);
      });
    }
  });

  screen.querySelector("#btn-add-marco")?.addEventListener("click", () => {
    if (!r.marcosGeograficos) r.marcosGeograficos = [];
    r.marcosGeograficos.push({ nome: "", descricao: "", imagem: "" });
    const newIdx = r.marcosGeograficos.length - 1;
    saveRegiao(r);
    screen.querySelector("#regiao-marcos-list").innerHTML = _renderMarcos(r.marcosGeograficos);
    _attachMarcosListeners(r);
    _openMarcoModal(r, newIdx);
  });
  _attachMarcosListeners(r);

  _attachRefListeners(r, "regiao-ref-refugios",  "refugiosAssociados",  "refugios");
  _attachRefListeners(r, "regiao-ref-conflitos", "conflitosAssociados", "conflitos");
  _attachRefListeners(r, "regiao-ref-locais",    "locaisAssociados",    "locais");

  setupImageUpload("regiao-image-frame", "regiao-image-input", r, saveRegiao, "portrait-overlay");
}

function _attachMarcosListeners(r) {
  const list = getScreen().querySelector("#regiao-marcos-list");
  if (!list) return;
  list.querySelectorAll(".world-list-item").forEach((item, i) => {
    item.addEventListener("click", (e) => {
      if (e.target.closest(".btn-remove-world-item")) return;
      _openMarcoModal(r, i);
    });
    item.querySelector(".btn-remove-world-item")?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (confirm("Remover este marco geográfico?")) {
        r.marcosGeograficos.splice(i, 1);
        saveRegiao(r);
        list.innerHTML = _renderMarcos(r.marcosGeograficos);
        _attachMarcosListeners(r);
      }
    });
  });
}

function _attachRefListeners(r, containerId, fieldKey, stateKey) {
  const screen = getScreen();
  const openBtn = screen.querySelector(`#${containerId}-chips`).parentNode.querySelector(".btn-open-ref-modal");
  if (openBtn) {
    openBtn.addEventListener("click", e => {
      const label = e.target.dataset.reflabel;
      const currentIds = r[fieldKey] || [];
      openSelectReferencesModal("Vincular " + label, stateKey, currentIds, (selectedIds) => {
        r[fieldKey] = selectedIds;
        saveRegiao(r);
        renderRegiaoSheet();
      });
    });
  }
  screen.querySelectorAll(`#${containerId}-chips .btn-remove-ref`).forEach(btn => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.refid;
      r[fieldKey] = (r[fieldKey] || []).filter(i => i !== id);
      saveRegiao(r);
      renderRegiaoSheet();
    });
  });
}

export function startNewRegiao() {
  const r = createNewRegiao();
  saveRegiao(r);
  loadRegiaoSheet(r);
}
