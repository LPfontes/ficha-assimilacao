import { worldState, saveLocal, deleteLocal, createNewLocal, saveItemToDb } from "./world-state.js";
import { hideAllScreens, goToLanding, esc, setupImageUpload } from "./screen-utils.js";
import { renderHeader, renderProfileCard, renderRefPanelSingle, renderRefPanelMulti, renderCrudListEmpty } from "./screen-components.js";
import { openSelectReferencesModal } from "./modals.js";

const TIPO_LOCAL = ["Cidade","Floresta","Ponte","Ruína","Edifício","Estrada","Caverna","Acampamento","Costa","Outro"];
const ESCASSEZ_OPTS = ["E0: Abundante","E1: Corriqueiro","E2: Comum","E3: Incomum","E4: Atípico","E5: Raro","E6: Quase Extinto"];
const PERIGO_OPTS = ["Seguro","Baixo","Moderado","Alto","Severo","Extremo","Mortal"];

const LOCAL_SHEET_CONFIG = {
  imageKey: 'imagem',
  sideFields: [
    {
      id: 'local-tipo',
      label: 'Tipo',
      type: 'select',
      options: TIPO_LOCAL.map(t => ({ value: t, label: t })),
      valueKey: 'tipoLocal'
    },
    {
      id: 'local-perigo',
      label: 'Perigo',
      type: 'select',
      options: PERIGO_OPTS.map((o, i) => ({ value: i, label: `${i} – ${o}` })),
      valueKey: 'perigo'
    }
  ],
  gridFields: []
};

function getScreen() { return document.getElementById("local-screen"); }

export function loadLocalSheet(local) {
  worldState.currentLocal = local;
  worldState.sheetMode = "local";
  hideAllScreens();
  getScreen().classList.remove("hidden");
  renderLocalSheet();
}

export function renderLocalSheet() {
  const l = worldState.currentLocal;
  if (!l) return;
  const screen = getScreen();

  // Create or update shared items datalist
  let datalist = document.getElementById("itens-db-list");
  if (!datalist) {
    datalist = document.createElement("datalist");
    datalist.id = "itens-db-list";
    document.body.appendChild(datalist);
  }
  datalist.innerHTML = (worldState.itensDb || []).map(it => `<option value="${esc(it.name)}">`).join("");

  if (!l.pontosInteresse) {
    l.pontosInteresse = [];
  }

  screen.innerHTML = `
    <div class="world-sheet-screen">
      ${renderHeader("btn-local-back", "local-nome", l.nome, "Nome do Local", "btn-local-delete")}
      <div class="world-sheet-body local-sheet-body">
        <div class="local-col-left">
          ${renderProfileCard(l, "local", LOCAL_SHEET_CONFIG)}
          <div class="card-glass" style="padding:16px;">
            <h3 class="ws-section-title">Referências</h3>
            <div class="ref-panel">
              ${renderRefPanelSingle("Região",    "local-ref-regiao",   l.regiaoId, "regioes")}
              ${renderRefPanelMulti("Infectados Presentes", "local-ref-infectados", l.infectadosAssociados, "characters")}
              ${renderRefPanelMulti("Conflitos Relacionados","local-ref-conflitos",  l.conflitosAssociados,  "conflitos")}
            </div>
          </div>
        </div>
        <div class="local-col-itens">
          <div class="card-glass" style="padding:16px;">
            <div class="world-list-section">
              <div class="world-list-header">
                <h4>Itens Encontráveis</h4>
                <button class="btn btn-sm" id="btn-add-item-local">+ Item</button>
              </div>
              <div class="world-list-items" id="local-itens-list">
                ${_renderItens(l.itens)}
              </div>
            </div>
          </div>
        </div>
        <div class="local-col-pois">
          <div class="card-glass" style="padding:16px;">
            <div class="world-list-section">
              <div class="world-list-header">
                <h4>Pontos de Interesse</h4>
                <button class="btn btn-sm" id="btn-add-poi-local">+ Ponto</button>
              </div>
              <div class="world-list-items" id="local-poi-list">
                ${_renderPOIs(l.pontosInteresse)}
              </div>
            </div>
          </div>
        </div>
        <div class="card-glass local-narrativa-card" style="padding:16px;">
          <div class="profile-fields-grid" style="width: 100%; display: flex; flex-direction: column; gap: 10px;">
             <div class="profile-attr-row" style="align-items: flex-start; gap: 8px;">
               <label for="local-descricao" style="margin-top: 4px;">Descrição Narrativa</label>
               <textarea id="local-descricao" class="ws-textarea" placeholder="Descreva o local..." style="min-height:100px;">${esc(l.descricao || '')}</textarea>
             </div>
             <div class="profile-attr-row" style="align-items: flex-start; gap: 8px;">
               <label for="local-notas" style="margin-top: 4px;">Anotações</label>
               <textarea id="local-notas" class="ws-textarea" placeholder="Notas da sessão..." style="min-height:60px;">${esc(l.notas || '')}</textarea>
             </div>
          </div>
        </div>
      </div>
    </div>
  `;

  _attachListeners(l);
}

function _renderItens(itens) {
  if (!itens || itens.length === 0) return renderCrudListEmpty("Nenhum item cadastrado.");
  return itens.map((it, i) => {
    const escLabel = ESCASSEZ_OPTS[it.escassez] || ESCASSEZ_OPTS[2];
    return `
    <div class="world-list-item marco-card-compact" data-item-idx="${i}" title="Clique para editar este item">
      <div class="marco-card-info">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
          <strong class="marco-card-title">${esc(it.nome || "Item sem nome")}</strong>
          <span class="attr-value-badge" style="font-size:10px; padding:1px 6px; white-space:nowrap;">${esc(escLabel)}</span>
        </div>
        ${it.descricao ? `<span class="marco-card-desc-preview">${esc(it.descricao)}</span>` : `<span class="marco-card-desc-preview muted">Sem descrição...</span>`}
      </div>
      <button type="button" class="btn-remove-world-item" data-item-idx="${i}" title="Remover item">&times;</button>
    </div>
  `;
  }).join("");
}

function _openLocalItemModal(l, idx) {
  const it = l.itens?.[idx];
  if (!it) return;

  let modal = document.getElementById("local-item-modal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "local-item-modal";
    modal.className = "conflito-modal hidden";
    modal.style.zIndex = "1250";
    document.body.appendChild(modal);
  }

  const refreshList = () => {
    const list = getScreen()?.querySelector("#local-itens-list");
    if (list) {
      list.innerHTML = _renderItens(l.itens);
      _attachItensListeners(l);
    }
  };

  modal.innerHTML = `
    <div class="conflito-modal-content card-glass marco-modal-content">
      <div class="conflito-modal-header">
        <h4 class="conflito-modal-title">${esc(it.nome || "Item Encontrável")}</h4>
        <button type="button" class="btn-close-modal" id="btn-close-local-item-modal">&times;</button>
      </div>
      <div class="conflito-modal-body marco-modal-body">
        <div class="conflito-form-group">
          <label class="ws-label" for="local-item-modal-nome">Nome do Item</label>
          <input type="text" id="local-item-modal-nome" class="item-nome marco-modal-input" value="${esc(it.nome || "")}" placeholder="Nome do Item" list="itens-db-list">
        </div>
        <div class="conflito-form-group">
          <label class="ws-label" for="local-item-modal-escassez">Escassez</label>
          <select id="local-item-modal-escassez" class="item-escassez marco-modal-input">
            ${ESCASSEZ_OPTS.map((e, ei) => `<option value="${ei}" ${ei === (it.escassez ?? 2) ? "selected" : ""}>${e}</option>`).join("")}
          </select>
        </div>
        <div class="conflito-form-group">
          <label class="ws-label" for="local-item-modal-desc">Descrição / Efeito</label>
          <textarea id="local-item-modal-desc" class="item-desc ws-textarea marco-modal-textarea" placeholder="Descrição / Efeito">${esc(it.descricao || "")}</textarea>
        </div>
      </div>
      <div class="conflito-modal-footer">
        <button type="button" class="btn btn-sm btn-blue" id="btn-done-local-item-modal">Concluir</button>
      </div>
    </div>
  `;

  const nameInput = modal.querySelector("#local-item-modal-nome");
  const escSelect = modal.querySelector("#local-item-modal-escassez");
  const descInput = modal.querySelector("#local-item-modal-desc");

  const saveLocalItem = () => {
    it.nome = nameInput.value;
    it.escassez = parseInt(escSelect.value, 10);
    it.descricao = descInput.value;
    const titleEl = modal.querySelector(".conflito-modal-title");
    if (titleEl) titleEl.textContent = it.nome || "Item Encontrável";
    saveLocal(l);
    if (it.nome.trim() !== "") {
      saveItemToDb({
        name: it.nome,
        escassez: it.escassez,
        efeito: it.descricao
      });
    }
    refreshList();
  };

  const closeModal = () => {
    modal.classList.add("hidden");
    refreshList();
  };

  nameInput?.addEventListener("input", saveLocalItem);
  nameInput?.addEventListener("change", () => {
    const typed = nameInput.value.trim().toLowerCase();
    const dbItem = (worldState.itensDb || []).find(db => db.name.toLowerCase() === typed);
    if (dbItem) {
      escSelect.value = dbItem.escassez;
      descInput.value = dbItem.efeito;
    }
    saveLocalItem();
  });
  escSelect?.addEventListener("change", saveLocalItem);
  descInput?.addEventListener("input", saveLocalItem);

  modal.querySelector("#btn-close-local-item-modal")?.addEventListener("click", closeModal);
  modal.querySelector("#btn-done-local-item-modal")?.addEventListener("click", closeModal);
  modal.onclick = (e) => { if (e.target === modal) closeModal(); };

  modal.classList.remove("hidden");
  nameInput?.focus();
}

function _renderPOIs(pois) {
  if (!pois || pois.length === 0) return renderCrudListEmpty("Nenhum ponto de interesse cadastrado.");
  return pois.map((poi, i) => `
    <div class="world-list-item marco-card-compact" data-poi-idx="${i}" title="Clique para abrir/editar o ponto de interesse">
      <div class="marco-card-thumb">
        ${poi.imagem
          ? `<img src="${poi.imagem}" alt="${esc(poi.nome || 'Ponto de Interesse')}">`
          : `<span class="marco-card-thumb-empty">📍</span>`
        }
      </div>
      <div class="marco-card-info">
        <strong class="marco-card-title">${esc(poi.nome || "Ponto de Interesse sem nome")}</strong>
        ${poi.descricao ? `<span class="marco-card-desc-preview">${esc(poi.descricao)}</span>` : `<span class="marco-card-desc-preview muted">Sem descrição...</span>`}
      </div>
      <button type="button" class="btn-remove-world-item" data-poi-idx="${i}" title="Remover ponto de interesse">&times;</button>
    </div>
  `).join("");
}

function _openPoiModal(l, idx) {
  const poi = l.pontosInteresse?.[idx];
  if (!poi) return;

  let modal = document.getElementById("local-poi-modal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "local-poi-modal";
    modal.className = "conflito-modal hidden";
    modal.style.zIndex = "1250";
    document.body.appendChild(modal);
  }

  const refreshList = () => {
    const list = getScreen()?.querySelector("#local-poi-list");
    if (list) {
      list.innerHTML = _renderPOIs(l.pontosInteresse);
      _attachPoiListeners(l);
    }
  };

  const renderModal = () => {
    modal.innerHTML = `
      <div class="conflito-modal-content card-glass marco-modal-content">
        <div class="conflito-modal-header">
          <h4 class="conflito-modal-title">${esc(poi.nome || "Ponto de Interesse")}</h4>
          <button type="button" class="btn-close-modal" id="btn-close-poi-modal">&times;</button>
        </div>
        <div class="conflito-modal-body marco-modal-body">
          <div class="marco-modal-img-wrapper">
            <div class="marco-modal-img-frame" id="poi-modal-image-frame" title="Clique para selecionar uma imagem">
              ${poi.imagem
                ? `<img src="${poi.imagem}" alt="${esc(poi.nome || 'Ponto de Interesse')}">`
                : `<div class="marco-modal-img-placeholder"><span>Clique para adicionar imagem</span></div>`
              }
              <div class="portrait-overlay"><span>Alterar Foto</span></div>
            </div>
            <input type="file" id="poi-modal-image-input" accept="image/*" style="display:none;">
            ${poi.imagem ? `<button type="button" class="btn btn-sm btn-danger marco-modal-remove-img-btn" id="btn-remove-poi-img">Remover Imagem</button>` : ""}
          </div>
          <div class="conflito-form-group">
            <label class="ws-label" for="poi-modal-nome">Nome do Ponto de Interesse</label>
            <input type="text" id="poi-modal-nome" class="poi-nome marco-modal-input" value="${esc(poi.nome || "")}" placeholder="Nome do Ponto de Interesse">
          </div>
          <div class="conflito-form-group">
            <label class="ws-label" for="poi-modal-desc">Descrição / Notas</label>
            <textarea id="poi-modal-desc" class="poi-desc ws-textarea marco-modal-textarea" placeholder="Descrição / Notas sobre este ponto...">${esc(poi.descricao || "")}</textarea>
          </div>
        </div>
        <div class="conflito-modal-footer">
          <button type="button" class="btn btn-sm btn-blue" id="btn-done-poi-modal">Concluir</button>
        </div>
      </div>
    `;

    const closeModal = () => {
      modal.classList.add("hidden");
      refreshList();
    };

    modal.querySelector("#btn-close-poi-modal")?.addEventListener("click", closeModal);
    modal.querySelector("#btn-done-poi-modal")?.addEventListener("click", closeModal);
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };

    modal.querySelector("#poi-modal-nome")?.addEventListener("input", e => {
      poi.nome = e.target.value;
      const titleEl = modal.querySelector(".conflito-modal-title");
      if (titleEl) titleEl.textContent = poi.nome || "Ponto de Interesse";
      saveLocal(l);
      refreshList();
    });

    modal.querySelector("#poi-modal-desc")?.addEventListener("input", e => {
      poi.descricao = e.target.value;
      saveLocal(l);
      refreshList();
    });

    modal.querySelector("#btn-remove-poi-img")?.addEventListener("click", () => {
      poi.imagem = "";
      saveLocal(l);
      refreshList();
      renderModal();
    });

    setupImageUpload("poi-modal-image-frame", "poi-modal-image-input", poi, () => {
      saveLocal(l);
      refreshList();
      renderModal();
    }, "portrait-overlay");
  };

  renderModal();
  modal.classList.remove("hidden");
  modal.querySelector("#poi-modal-nome")?.focus();
}

function _attachListeners(l) {
  const screen = getScreen();

  screen.querySelector("#btn-local-back")?.addEventListener("click", goToLanding);
  screen.querySelector("#btn-local-delete")?.addEventListener("click", () => {
    if (confirm(`Excluir o Local "${l.nome}"?`)) { deleteLocal(l.id); goToLanding(); }
  });

  screen.querySelector("#local-nome")?.addEventListener("input", e => { l.nome = e.target.value; saveLocal(l); });
  screen.querySelector("#local-tipo")?.addEventListener("change", e => { l.tipoLocal = e.target.value; saveLocal(l); });
  screen.querySelector("#local-perigo")?.addEventListener("change", e => { l.perigo = parseInt(e.target.value); saveLocal(l); });
  screen.querySelector("#local-descricao")?.addEventListener("input", e => { l.descricao = e.target.value; saveLocal(l); });
  screen.querySelector("#local-notas")?.addEventListener("input", e => { l.notas = e.target.value; saveLocal(l); });

  setupImageUpload("local-image-frame", "local-image-input", l, saveLocal, "portrait-overlay");

  screen.querySelector("#btn-add-item-local")?.addEventListener("click", () => {
    if (!l.itens) l.itens = [];
    l.itens.push({ nome: "", escassez: 2, descricao: "" });
    const newIdx = l.itens.length - 1;
    saveLocal(l);
    screen.querySelector("#local-itens-list").innerHTML = _renderItens(l.itens);
    _attachItensListeners(l);
    _openLocalItemModal(l, newIdx);
  });
  _attachItensListeners(l);

  screen.querySelector("#btn-add-poi-local")?.addEventListener("click", () => {
    if (!l.pontosInteresse) l.pontosInteresse = [];
    l.pontosInteresse.push({ nome: "", descricao: "", imagem: "" });
    const newIdx = l.pontosInteresse.length - 1;
    saveLocal(l);
    screen.querySelector("#local-poi-list").innerHTML = _renderPOIs(l.pontosInteresse);
    _attachPoiListeners(l);
    _openPoiModal(l, newIdx);
  });
  _attachPoiListeners(l);

  const _attachSingleRefListener = (containerId, fieldKey, stateKey) => {
    const openBtn = screen.querySelector(`#${containerId}-chips`)?.parentNode.querySelector(".btn-open-ref-modal-single");
    if (openBtn) {
      openBtn.addEventListener("click", e => {
        const label = e.target.dataset.reflabel;
        const currentIds = l[fieldKey] ? [l[fieldKey]] : [];
        openSelectReferencesModal("Vincular " + label, stateKey, currentIds, (selectedIds) => {
          l[fieldKey] = selectedIds.length > 0 ? selectedIds[0] : null;
          saveLocal(l);
          renderLocalSheet();
        }, true);
      });
    }
    screen.querySelectorAll(`#${containerId}-chips .btn-remove-ref`).forEach(btn => {
      btn.addEventListener("click", () => {
        l[fieldKey] = null;
        saveLocal(l); renderLocalSheet();
      });
    });
  };

  _attachSingleRefListener("local-ref-regiao", "regiaoId", "regioes");

  _attachMultiRefListeners(l, "local-ref-infectados", "infectadosAssociados", "characters");
  _attachMultiRefListeners(l, "local-ref-conflitos",  "conflitosAssociados",  "conflitos");
}

function _attachItensListeners(l) {
  const list = getScreen().querySelector("#local-itens-list");
  if (!list) return;
  list.querySelectorAll(".world-list-item").forEach((item, i) => {
    item.addEventListener("click", (e) => {
      if (e.target.closest(".btn-remove-world-item")) return;
      _openLocalItemModal(l, i);
    });
    item.querySelector(".btn-remove-world-item")?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (confirm("Remover este item?")) {
        l.itens.splice(i, 1);
        saveLocal(l);
        list.innerHTML = _renderItens(l.itens);
        _attachItensListeners(l);
      }
    });
  });
}

function _attachPoiListeners(l) {
  const list = getScreen().querySelector("#local-poi-list");
  if (!list) return;
  list.querySelectorAll(".world-list-item").forEach((item, i) => {
    item.addEventListener("click", (e) => {
      if (e.target.closest(".btn-remove-world-item")) return;
      _openPoiModal(l, i);
    });
    item.querySelector(".btn-remove-world-item")?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (confirm("Remover este ponto de interesse?")) {
        l.pontosInteresse.splice(i, 1);
        saveLocal(l);
        list.innerHTML = _renderPOIs(l.pontosInteresse);
        _attachPoiListeners(l);
      }
    });
  });
}

function _attachMultiRefListeners(l, containerId, fieldKey, stateKey) {
  const screen = getScreen();
  const openBtn = screen.querySelector(`#${containerId}-chips`).parentNode.querySelector(".btn-open-ref-modal");
  if (openBtn) {
    openBtn.addEventListener("click", e => {
      const label = e.target.dataset.reflabel;
      const currentIds = l[fieldKey] || [];
      openSelectReferencesModal("Vincular " + label, stateKey, currentIds, (selectedIds) => {
        l[fieldKey] = selectedIds;
        saveLocal(l);
        renderLocalSheet();
      });
    });
  }
  screen.querySelectorAll(`#${containerId}-chips .btn-remove-ref`).forEach(btn => {
    btn.addEventListener("click", () => {
      l[fieldKey] = (l[fieldKey] || []).filter(i => i !== btn.dataset.refid);
      saveLocal(l); renderLocalSheet();
    });
  });
}

export function startNewLocal() {
  const l = createNewLocal();
  saveLocal(l);
  loadLocalSheet(l);
}
