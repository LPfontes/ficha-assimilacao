import { worldState, saveAmeaca, deleteAmeaca, createNewAmeaca } from "./world-state.js";
import { hideAllScreens, goToLanding, esc, setupImageUpload } from "./screen-utils.js";
import { renderImageFrame } from "./screen-components.js";
import { executeCustomRoll } from "./roller.js";
import { getDieFaceImgSrc } from "./chat.js";

const OBJETIVO_TIPOS = ["Principal", "Secundário", "Nenhum"];

let _pendingAmeacaIdForRoll = null;
let _activeModalAmeaca = null;
let _activeModalOnUpdate = null;
let _ameacaActTab = "ativas"; // "ativas" | "historico"

function getScreen() {
  return document.getElementById("ameaca-screen");
}

function _calcRollTotals(roll) {
  let S = roll?.bonusSuccesses || 0;
  let A = roll?.bonusAdaptations || 0;
  let P = roll?.bonusPressures || 0;

  const results = roll?.results || [];
  const indexes = Array.isArray(roll?.keptDiceIndexes) && roll.keptDiceIndexes.length > 0
    ? roll.keptDiceIndexes
    : results.map((_, i) => i);

  indexes.forEach(idx => {
    const die = results[idx];
    if (die && Array.isArray(die.symbols)) {
      die.symbols.forEach(sym => {
        if (sym === "A") S++;
        if (sym === "B") A++;
        if (sym === "C") P++;
      });
    }
  });

  return { S, A, P };
}

function _getAvailablePool(a) {
  const rolagens = a.rolagens || [];
  const activations = a.ativacoes || [];
  let sucessos = 0, adaptacoes = 0, pressoes = 0;

  rolagens.forEach(roll => {
    const t = _calcRollTotals(roll);
    sucessos += t.S;
    adaptacoes += t.A;
    pressoes += t.P;
  });

  sucessos += (a.manualAdjustS || 0) - (a.spentS || 0);
  adaptacoes += (a.manualAdjustA || 0) - (a.spentA || 0);
  pressoes += (a.manualAdjustP || 0) - (a.spentP || 0);

  let investedS = 0, investedA = 0, investedP = 0;
  activations.forEach(act => {
    investedS += act.investedS || 0;
    investedA += act.investedA || 0;
    investedP += act.investedP || 0;
  });

  return {
    S: Math.max(0, sucessos - investedS),
    A: Math.max(0, adaptacoes - investedA),
    P: Math.max(0, pressoes - investedP),
  };
}

function _parseTrigger(gatilho) {
  const clean = (gatilho || "").toUpperCase().replace(/\s+/g, "");
  return {
    S: (clean.match(/S/g) || []).length,
    A: (clean.match(/[AB]/g) || []).length,
    P: (clean.match(/[CP]/g) || []).length,
  };
}

function _renderRollLogHtml(a) {
  const rolagens = a.rolagens || [];
  if (rolagens.length === 0) {
    return `<div class="world-list-empty">Nenhuma rolagem registrada.</div>`;
  }
  return [...rolagens].reverse().map(roll => {
    const diceParts = [];
    if (roll.diceCounts?.d6 > 0) diceParts.push(`${roll.diceCounts.d6}d6`);
    if (roll.diceCounts?.d10 > 0) diceParts.push(`${roll.diceCounts.d10}d10`);
    if (roll.diceCounts?.d12 > 0) diceParts.push(`${roll.diceCounts.d12}d12`);
    const diceStr = diceParts.join(" + ") || roll.formula || "Dados";

    const totals = _calcRollTotals(roll);
    const facesHtml = (roll.results || []).map(r => {
      const src = getDieFaceImgSrc ? getDieFaceImgSrc(r.sides, r.value) : "";
      return src
        ? `<img src="${src}" alt="d${r.sides}:${r.value}" class="conflito-log-die-img" title="d${r.sides}: ${r.value}">`
        : `<span class="conflito-log-die-fallback">d${r.sides}:${r.value}</span>`;
    }).join("");

    const timeStr = roll.time || (roll.timestamp ? new Date(roll.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "");

    return `
      <div class="conflito-log-item">
        <div class="conflito-log-item-top">
          <span class="conflito-log-totals">
            <span style="color:var(--color-sucesso);">S: ${totals.S || 0}</span>
            <span style="color:var(--color-adaptacao);">A: ${totals.A || 0}</span>
            <span style="color:var(--color-pressao);">P: ${totals.P || 0}</span>
          </span>
          <span class="conflito-log-formula">${esc(diceStr)}</span>
          <span class="conflito-log-time">${esc(timeStr)}</span>
        </div>
        ${facesHtml ? `<div class="conflito-log-faces">${facesHtml}</div>` : ""}
      </div>
    `;
  }).join("");
}

function _renderAtivacoesHtml(a) {
  const list = a.ativacoes || [];
  if (list.length === 0) {
    return `<div class="world-list-empty">Nenhuma ativação cadastrada.</div>`;
  }
  return list.map((act, idx) => {
    const req = _parseTrigger(act.gatilho);
    const totalReq = req.S + req.A + req.P;
    const invS = act.investedS || 0;
    const invA = act.investedA || 0;
    const invP = act.investedP || 0;
    const isCompleted = totalReq > 0 && invS >= req.S && invA >= req.A && invP >= req.P;

    return `
      <div class="conflito-ativacao-item ${isCompleted ? "ativacao-pronta" : ""}" data-act-idx="${idx}">
        <div class="ameaca-act-header">
          <input type="text" class="ameaca-act-titulo-input" data-idx="${idx}" value="${esc(act.titulo || "")}" placeholder="Nome da ativação...">
          <input type="text" class="ameaca-act-gatilho-input" data-idx="${idx}" value="${esc(act.gatilho || "")}" placeholder="Ex: PP, S, A" title="Gatilho (S=Sucesso, A=Adaptação, P=Pressão)">
          <button type="button" class="btn btn-sm btn-danger btn-ameaca-del-act" data-idx="${idx}" title="Remover ativação">&times;</button>
        </div>
        <textarea class="ws-textarea ameaca-act-efeito-input" data-idx="${idx}" placeholder="Efeito da ativação...">${esc(act.efeito || "")}</textarea>
        ${totalReq > 0 ? `
          <div class="ameaca-act-invest-row">
            ${req.S > 0 ? `
              <span class="conflito-result-badge badge-s">
                <img src="assets/sucesso.webp" alt="S" class="conflito-symbol-icon">
                <button type="button" class="btn-ameaca-inv-dec" data-idx="${idx}" data-type="S">-</button>
                <span class="invest-val ${invS >= req.S ? "met" : ""}">${invS}/${req.S}</span>
                <button type="button" class="btn-ameaca-inv-inc" data-idx="${idx}" data-type="S">+</button>
              </span>` : ""}
            ${req.A > 0 ? `
              <span class="conflito-result-badge badge-a">
                <img src="assets/adaptacao.webp" alt="A" class="conflito-symbol-icon">
                <button type="button" class="btn-ameaca-inv-dec" data-idx="${idx}" data-type="A">-</button>
                <span class="invest-val ${invA >= req.A ? "met" : ""}">${invA}/${req.A}</span>
                <button type="button" class="btn-ameaca-inv-inc" data-idx="${idx}" data-type="A">+</button>
              </span>` : ""}
            ${req.P > 0 ? `
              <span class="conflito-result-badge badge-p">
                <img src="assets/pressao.webp" alt="P" class="conflito-symbol-icon">
                <button type="button" class="btn-ameaca-inv-dec" data-idx="${idx}" data-type="P">-</button>
                <span class="invest-val ${invP >= req.P ? "met" : ""}">${invP}/${req.P}</span>
                <button type="button" class="btn-ameaca-inv-inc" data-idx="${idx}" data-type="P">+</button>
              </span>` : ""}
            ${isCompleted ? `<button type="button" class="btn btn-sm btn-ameaca-gastar-act" data-idx="${idx}">Gastar</button>` : ""}
          </div>
        ` : ""}
      </div>
    `;
  }).join("");
}

function _renderHistoricoAtivacoesHtml(a) {
  const hist = a.historicoAtivacoes || [];
  if (hist.length === 0) {
    return `<div class="world-list-empty">Nenhuma ativação gasta ainda.</div>`;
  }
  const itemsHtml = [...hist].reverse().map(entry => {
    const badges = [
      entry.spentS > 0 ? `<span class="conflito-result-badge badge-s"><img src="assets/sucesso.webp" alt="S" class="conflito-symbol-icon">${entry.spentS}</span>` : "",
      entry.spentA > 0 ? `<span class="conflito-result-badge badge-a"><img src="assets/adaptacao.webp" alt="A" class="conflito-symbol-icon">${entry.spentA}</span>` : "",
      entry.spentP > 0 ? `<span class="conflito-result-badge badge-p"><img src="assets/pressao.webp" alt="P" class="conflito-symbol-icon">${entry.spentP}</span>` : "",
    ].filter(Boolean).join("");

    return `
      <div class="ativacoes-hist-item">
        <div class="ativacoes-hist-header">
          <strong class="ativacoes-hist-titulo">${esc(entry.titulo || "Ativação")}</strong>
          <span class="ativacoes-hist-time">${esc(entry.time || "")}</span>
        </div>
        ${badges ? `<div class="ativacoes-hist-badges">${badges}</div>` : ""}
        ${entry.efeito ? `<div class="ativacoes-hist-efeito">${esc(entry.efeito)}</div>` : ""}
      </div>
    `;
  }).join("");

  return `
    <div class="ativacoes-hist-toolbar">
      <button type="button" class="btn btn-sm btn-danger btn-ameaca-clear-act-hist">Limpar Histórico</button>
    </div>
    ${itemsHtml}
  `;
}

function _buildAmeacaSheetInnerHtml(a, isModal = false) {
  const pool = _getAvailablePool(a);
  const idPrefix = isModal ? "ameaca-modal" : "ameaca";

  return `
    <div class="world-sheet-screen ${isModal ? "ameaca-modal-sheet" : ""}">
      <div class="world-sheet-header">
        ${isModal
          ? `<button type="button" class="sheet-back-btn" id="${idPrefix}-close-btn">✕ Fechar</button>`
          : `<button type="button" class="sheet-back-btn" id="${idPrefix}-back-btn">← Voltar</button>`
        }
        <div class="world-sheet-title-group">
          <input class="world-name-input" id="${idPrefix}-nome" type="text" value="${esc(a.nome)}" placeholder="Nome da Ameaça">
        </div>
        ${isModal
          ? `<button type="button" class="btn btn-sm btn-blue" id="${idPrefix}-open-full-btn" title="Abrir ficha em tela cheia">Tela Cheia</button>`
          : `<button type="button" class="btn btn-danger btn-sm" id="${idPrefix}-delete-btn">Excluir</button>`
        }
      </div>

      <div class="world-sheet-body ameaca-sheet-body">
        <!-- Coluna 1: Identidade, Descrição e Histórico -->
        <div class="card-glass conflito-col-refs">
          <div class="conflito-refs-header-grid">
            <div class="conflito-refs-top-grid">
              ${renderImageFrame(a, idPrefix)}
              <div class="ameaca-meta-fields">
                <div class="select-attr-row">
                  <label for="${idPrefix}-obj-tipo">Objetivo</label>
                  <select id="${idPrefix}-obj-tipo">
                    ${OBJETIVO_TIPOS.map(t => `<option value="${t}" ${t === (a.objetivoTipo || "Principal") ? "selected" : ""}>${t}</option>`).join("")}
                  </select>
                </div>
              </div>
            </div>
          </div>

          <div class="conflito-narrativa-wrapper">
            <label class="ws-label">Descrição / Comportamento</label>
            <textarea id="${idPrefix}-descricao" class="ws-textarea conflito-descricao-textarea" placeholder="Descreva a ameaça, táticas, fraquezas...">${esc(a.descricao || "")}</textarea>
          </div>

          <div>
            <label class="ws-label">Anotações</label>
            <textarea id="${idPrefix}-notas" class="ws-textarea conflito-notas-textarea" placeholder="Notas da sessão...">${esc(a.notas || "")}</textarea>
          </div>

          <div class="conflito-rolagem-wrapper">
            <div class="conflito-rolagem-log">
              <div class="conflito-log-header">
                <span>Histórico de Rolagens</span>
                <button type="button" id="${idPrefix}-clear-log" class="btn btn-sm btn-danger btn-conflito-clear-log" title="Limpar Histórico">Limpar</button>
              </div>
              <div id="${idPrefix}-rolagem-log-list" class="conflito-rolagem-log-list">
                ${_renderRollLogHtml(a)}
              </div>
            </div>
          </div>
        </div>

        <!-- Coluna 2: Dados + Pool + Ativações da Ameaça -->
        <div class="card-glass conflito-col-ativacoes">
          <div class="conflito-col3-section">
            <div class="conflito-col3-header">
              <h3 class="conflito-col3-title">Dados da Ameaça</h3>
            </div>
            <div class="conflito-rolagem-panel">
              <div class="conflito-dice-row">
                <div class="conflito-dice-card group-s">
                  <img src="assets/d6/3-4(D6).webp" alt="d6" class="conflito-dice-img">
                  <span class="conflito-dice-label">d6</span>
                  <div class="conflito-dice-controls">
                    <button type="button" class="btn-conf-qty-dec btn-ameaca-dice-dec" data-sides="6">-</button>
                    <span class="conflito-dice-val" data-dice-val="6">${a.d6 ?? 1}</span>
                    <button type="button" class="btn-conf-qty-inc btn-ameaca-dice-inc" data-sides="6">+</button>
                  </div>
                </div>
                <div class="conflito-dice-card group-a">
                  <img src="assets/d10/6(D10).webp" alt="d10" class="conflito-dice-img">
                  <span class="conflito-dice-label">d10</span>
                  <div class="conflito-dice-controls">
                    <button type="button" class="btn-conf-qty-dec btn-ameaca-dice-dec" data-sides="10">-</button>
                    <span class="conflito-dice-val" data-dice-val="10">${a.d10 || 0}</span>
                    <button type="button" class="btn-conf-qty-inc btn-ameaca-dice-inc" data-sides="10">+</button>
                  </div>
                </div>
                <div class="conflito-dice-card group-p">
                  <img src="assets/d12/11(D12).webp" alt="d12" class="conflito-dice-img">
                  <span class="conflito-dice-label">d12</span>
                  <div class="conflito-dice-controls">
                    <button type="button" class="btn-conf-qty-dec btn-ameaca-dice-dec" data-sides="12">-</button>
                    <span class="conflito-dice-val" data-dice-val="12">${a.d12 || 0}</span>
                    <button type="button" class="btn-conf-qty-inc btn-ameaca-dice-inc" data-sides="12">+</button>
                  </div>
                </div>
                <button type="button" id="${idPrefix}-roll-btn" class="btn btn-sm btn-block conflito-roll-btn">
                  Rolar
                </button>
              </div>
            </div>

            <div class="conflito-last-roll-counter">
              <span class="last-roll-label">Disponível:</span>
              <span class="conflito-result-badge badge-s" title="Sucessos">
                <img src="assets/sucesso.webp" alt="S" class="conflito-symbol-icon">
                <button type="button" class="btn-pool-adjust btn-ameaca-pool-dec" data-type="S">-</button>
                <span>S: ${pool.S}</span>
                <button type="button" class="btn-pool-adjust btn-ameaca-pool-inc" data-type="S">+</button>
              </span>
              <span class="conflito-result-badge badge-a" title="Adaptações">
                <img src="assets/adaptacao.webp" alt="A" class="conflito-symbol-icon">
                <button type="button" class="btn-pool-adjust btn-ameaca-pool-dec" data-type="A">-</button>
                <span>A: ${pool.A}</span>
                <button type="button" class="btn-pool-adjust btn-ameaca-pool-inc" data-type="A">+</button>
              </span>
              <span class="conflito-result-badge badge-p" title="Pressões">
                <img src="assets/pressao.webp" alt="P" class="conflito-symbol-icon">
                <button type="button" class="btn-pool-adjust btn-ameaca-pool-dec" data-type="P">-</button>
                <span>P: ${pool.P}</span>
                <button type="button" class="btn-pool-adjust btn-ameaca-pool-inc" data-type="P">+</button>
              </span>
            </div>
          </div>

          <div class="conflito-col3-section">
            <div class="conflito-col3-header">
              <h3 class="conflito-col3-title">Ativações da Ameaça</h3>
              <button type="button" id="${idPrefix}-add-act-btn" class="btn btn-sm btn-blue conflito-col3-add-btn">+ Ativação</button>
            </div>
            <div class="ativacoes-tabs-bar">
              <button type="button" class="ativacoes-tab-btn btn-ameaca-act-tab ${_ameacaActTab === 'ativas' ? 'active' : ''}" data-tab="ativas">Ativações (${(a.ativacoes || []).length})</button>
              <button type="button" class="ativacoes-tab-btn btn-ameaca-act-tab ${_ameacaActTab === 'historico' ? 'active' : ''}" data-tab="historico">Histórico (${(a.historicoAtivacoes || []).length})</button>
            </div>
            <div id="${idPrefix}-ativacoes-list" class="conflito-ativacoes-list ameaca-ativacoes-list ${_ameacaActTab === 'ativas' ? '' : 'hidden'}">
              ${_renderAtivacoesHtml(a)}
            </div>
            <div id="${idPrefix}-ativacoes-hist-list" class="conflito-ativacoes-list ameaca-ativacoes-list ativacoes-hist-list ${_ameacaActTab === 'historico' ? '' : 'hidden'}">
              ${_renderHistoricoAtivacoesHtml(a)}
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function _bindAmeacaSheetEvents(root, a, isModal, rerenderFn) {
  const idPrefix = isModal ? "ameaca-modal" : "ameaca";
  const notifyChange = () => {
    saveAmeaca(a);
    if (isModal && typeof _activeModalOnUpdate === "function") {
      _activeModalOnUpdate(a);
    }
  };

  if (isModal) {
    root.querySelector(`#${idPrefix}-close-btn`)?.addEventListener("click", closeAmeacaSheetModal);
    root.querySelector(`#${idPrefix}-open-full-btn`)?.addEventListener("click", () => {
      closeAmeacaSheetModal();
      loadAmeacaSheet(a);
    });
  } else {
    root.querySelector(`#${idPrefix}-back-btn`)?.addEventListener("click", goToLanding);
    root.querySelector(`#${idPrefix}-delete-btn`)?.addEventListener("click", () => {
      if (confirm(`Excluir a Ameaça "${a.nome}"?`)) {
        deleteAmeaca(a.id);
        goToLanding();
      }
    });
  }

  setupImageUpload(`${idPrefix}-image-frame`, `${idPrefix}-image-input`, a, notifyChange, "portrait-overlay");

  root.querySelector(`#${idPrefix}-nome`)?.addEventListener("input", e => {
    a.nome = e.target.value;
    notifyChange();
  });
  root.querySelector(`#${idPrefix}-obj-tipo`)?.addEventListener("change", e => {
    a.objetivoTipo = e.target.value;
    notifyChange();
  });
  root.querySelector(`#${idPrefix}-descricao`)?.addEventListener("input", e => {
    a.descricao = e.target.value;
    notifyChange();
  });
  root.querySelector(`#${idPrefix}-notas`)?.addEventListener("input", e => {
    a.notas = e.target.value;
    notifyChange();
  });

  // Dados d6/d10/d12
  root.querySelectorAll(".btn-ameaca-dice-dec").forEach(btn => {
    btn.addEventListener("click", () => {
      const prop = `d${btn.dataset.sides}`;
      a[prop] = Math.max(0, (a[prop] || 0) - 1);
      notifyChange();
      rerenderFn();
    });
  });
  root.querySelectorAll(".btn-ameaca-dice-inc").forEach(btn => {
    btn.addEventListener("click", () => {
      const prop = `d${btn.dataset.sides}`;
      a[prop] = Math.min(20, (a[prop] || 0) + 1);
      notifyChange();
      rerenderFn();
    });
  });

  // Rolar dados da Ameaça
  root.querySelector(`#${idPrefix}-roll-btn`)?.addEventListener("click", () => {
    const d6 = a.d6 || 0;
    const d10 = a.d10 || 0;
    const d12 = a.d12 || 0;
    const parts = [];
    if (d6 > 0) parts.push(`${d6}d6`);
    if (d10 > 0) parts.push(`${d10}d10`);
    if (d12 > 0) parts.push(`${d12}d12`);
    if (parts.length === 0) {
      alert("Selecione pelo menos um dado para rolar!");
      return;
    }

    const customFormulaInput = document.getElementById("dice-custom-formula");
    if (customFormulaInput) {
      customFormulaInput.value = parts.join("+");
    }

    _pendingAmeacaIdForRoll = a.id;
    window._pendingAmeacaModalRoll = true;
    executeCustomRoll();
  });

  // Limpar histórico
  root.querySelector(`#${idPrefix}-clear-log`)?.addEventListener("click", () => {
    if (confirm("Limpar histórico de rolagens desta ameaça?")) {
      a.rolagens = [];
      a.manualAdjustS = 0;
      a.manualAdjustA = 0;
      a.manualAdjustP = 0;
      a.spentS = 0;
      a.spentA = 0;
      a.spentP = 0;
      notifyChange();
      rerenderFn();
    }
  });

  // Ajustar pool disponível
  root.querySelectorAll(".btn-ameaca-pool-dec, .btn-ameaca-pool-inc").forEach(btn => {
    btn.addEventListener("click", () => {
      const type = btn.dataset.type;
      const delta = btn.classList.contains("btn-ameaca-pool-inc") ? 1 : -1;
      const key = `manualAdjust${type}`;
      a[key] = (a[key] || 0) + delta;
      notifyChange();
      rerenderFn();
    });
  });

  // Adicionar ativação (via modal-nova-ativacao)
  root.querySelector(`#${idPrefix}-add-act-btn`)?.addEventListener("click", () => {
    _openNovaAtivacaoAmeacaModal(a, () => {
      notifyChange();
      rerenderFn();
    });
  });

  // Editar campos das ativações
  root.querySelectorAll(".ameaca-act-titulo-input").forEach(inp => {
    inp.addEventListener("input", e => {
      const idx = parseInt(inp.dataset.idx, 10);
      a.ativacoes[idx].titulo = e.target.value;
      notifyChange();
    });
  });
  root.querySelectorAll(".ameaca-act-gatilho-input").forEach(inp => {
    inp.addEventListener("change", e => {
      const idx = parseInt(inp.dataset.idx, 10);
      a.ativacoes[idx].gatilho = e.target.value.toUpperCase();
      notifyChange();
      rerenderFn();
    });
  });
  root.querySelectorAll(".ameaca-act-efeito-input").forEach(inp => {
    inp.addEventListener("input", e => {
      const idx = parseInt(inp.dataset.idx, 10);
      a.ativacoes[idx].efeito = e.target.value;
      notifyChange();
    });
  });

  // Remover ativação
  root.querySelectorAll(".btn-ameaca-del-act").forEach(btn => {
    btn.addEventListener("click", () => {
      const idx = parseInt(btn.dataset.idx, 10);
      if (confirm("Remover esta ativação?")) {
        a.ativacoes.splice(idx, 1);
        notifyChange();
        rerenderFn();
      }
    });
  });

  // Investir / Desinvestir
  root.querySelectorAll(".btn-ameaca-inv-inc, .btn-ameaca-inv-dec").forEach(btn => {
    btn.addEventListener("click", () => {
      const idx = parseInt(btn.dataset.idx, 10);
      const type = btn.dataset.type;
      const act = a.ativacoes[idx];
      const prop = `invested${type}`;
      if (btn.classList.contains("btn-ameaca-inv-inc")) {
        act[prop] = (act[prop] || 0) + 1;
      } else {
        act[prop] = Math.max(0, (act[prop] || 0) - 1);
      }
      notifyChange();
      rerenderFn();
    });
  });

  // Gastar ativação completa
  root.querySelectorAll(".btn-ameaca-gastar-act").forEach(btn => {
    btn.addEventListener("click", () => {
      const idx = parseInt(btn.dataset.idx, 10);
      const act = a.ativacoes[idx];
      const spentS = act.investedS || 0;
      const spentA = act.investedA || 0;
      const spentP = act.investedP || 0;

      if (!a.historicoAtivacoes) a.historicoAtivacoes = [];
      a.historicoAtivacoes.push({
        titulo: act.titulo || "Ativação",
        gatilho: act.gatilho || "",
        efeito: act.efeito || "",
        spentS,
        spentA,
        spentP,
        timestamp: Date.now(),
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      });

      a.spentS = (a.spentS || 0) + spentS;
      a.spentA = (a.spentA || 0) + spentA;
      a.spentP = (a.spentP || 0) + spentP;
      act.investedS = 0;
      act.investedA = 0;
      act.investedP = 0;
      act.snapshotS = 0;
      act.snapshotA = 0;
      act.snapshotP = 0;
      notifyChange();
      rerenderFn();
    });
  });

  // Tabs Ativações / Histórico
  root.querySelectorAll(".btn-ameaca-act-tab").forEach(tabBtn => {
    tabBtn.addEventListener("click", () => {
      _ameacaActTab = tabBtn.dataset.tab;
      rerenderFn();
    });
  });

  // Limpar histórico de ativações
  root.querySelector(".btn-ameaca-clear-act-hist")?.addEventListener("click", () => {
    if (confirm("Limpar o histórico de ativações desta ameaça?")) {
      a.historicoAtivacoes = [];
      notifyChange();
      rerenderFn();
    }
  });
}

function _openNovaAtivacaoAmeacaModal(a, onSaved) {
  let modal = document.getElementById("ameaca-modal-nova-ativacao");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "ameaca-modal-nova-ativacao";
    modal.className = "conflito-modal hidden";
    modal.style.zIndex = "1300";
    document.body.appendChild(modal);
  }

  let counts = { S: 0, A: 0, P: 0 };

  modal.innerHTML = `
    <div class="conflito-modal-content card-glass">
      <div class="conflito-modal-header">
        <h4 class="conflito-modal-title">Nova Ativação da Ameaça</h4>
        <button type="button" class="btn-close-modal" id="btn-close-ameaca-act-modal">&times;</button>
      </div>
      <div class="conflito-modal-body">
        <div class="conflito-form-group">
          <label class="ws-label">Custo / Gatilho</label>
          <div style="display:flex; flex-direction:column; gap:8px;">
            <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap; min-height:36px; padding:6px 10px; background:rgba(0,0,0,0.3); border:1px solid rgba(255,255,255,0.1); border-radius:4px;">
              <span id="ameaca-gatilho-preview" style="display:flex; align-items:center; gap:4px; min-height:26px;"></span>
              <button type="button" id="btn-ameaca-gatilho-clear" style="margin-left:auto; background:none; border:none; color:var(--text-muted); cursor:pointer; font-size: var(--font-size-xs);" title="Limpar">&times;</button>
            </div>
            <div style="display:flex; gap:8px;">
              <div class="investimento-control-group group-s" style="flex:1; flex-direction:column; padding:8px; gap:6px; cursor:default;">
                <img src="assets/sucesso.webp" alt="S" style="width:32px;height:32px;object-fit:contain;">
                <div style="display:flex; align-items:center; gap:4px; justify-content:center;">
                  <button type="button" class="btn-ameaca-gatilho-qty" data-type="S" data-dir="dec" style="background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); color:#fff; width:22px;height:22px;border-radius:3px;cursor:pointer;font-weight:bold;">-</button>
                  <span id="ameaca-gatilho-count-s" class="invest-val" style="min-width:16px;text-align:center;">0</span>
                  <button type="button" class="btn-ameaca-gatilho-qty" data-type="S" data-dir="inc" style="background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); color:#fff; width:22px;height:22px;border-radius:3px;cursor:pointer;font-weight:bold;">+</button>
                </div>
              </div>
              <div class="investimento-control-group group-a" style="flex:1; flex-direction:column; padding:8px; gap:6px; cursor:default;">
                <img src="assets/adaptacao.webp" alt="A" style="width:32px;height:32px;object-fit:contain;">
                <div style="display:flex; align-items:center; gap:4px; justify-content:center;">
                  <button type="button" class="btn-ameaca-gatilho-qty" data-type="A" data-dir="dec" style="background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); color:#fff; width:22px;height:22px;border-radius:3px;cursor:pointer;font-weight:bold;">-</button>
                  <span id="ameaca-gatilho-count-a" class="invest-val" style="min-width:16px;text-align:center;">0</span>
                  <button type="button" class="btn-ameaca-gatilho-qty" data-type="A" data-dir="inc" style="background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); color:#fff; width:22px;height:22px;border-radius:3px;cursor:pointer;font-weight:bold;">+</button>
                </div>
              </div>
              <div class="investimento-control-group group-p" style="flex:1; flex-direction:column; padding:8px; gap:6px; cursor:default;">
                <img src="assets/pressao.webp" alt="P" style="width:32px;height:32px;object-fit:contain;">
                <div style="display:flex; align-items:center; gap:4px; justify-content:center;">
                  <button type="button" class="btn-ameaca-gatilho-qty" data-type="P" data-dir="dec" style="background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); color:#fff; width:22px;height:22px;border-radius:3px;cursor:pointer;font-weight:bold;">-</button>
                  <span id="ameaca-gatilho-count-p" class="invest-val" style="min-width:16px;text-align:center;">0</span>
                  <button type="button" class="btn-ameaca-gatilho-qty" data-type="P" data-dir="inc" style="background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); color:#fff; width:22px;height:22px;border-radius:3px;cursor:pointer;font-weight:bold;">+</button>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div class="conflito-form-group">
          <label class="ws-label" for="ameaca-modal-act-titulo">Título / Nome da Ação</label>
          <input type="text" id="ameaca-modal-act-titulo" placeholder="Nome da Ação" class="conflito-form-input-titulo" style="width:100%; box-sizing:border-box;">
        </div>
        <div class="conflito-form-group">
          <label class="ws-label" for="ameaca-modal-act-efeito">Efeito / Descrição</label>
          <textarea id="ameaca-modal-act-efeito" placeholder="Descrição do Efeito..." class="conflito-form-textarea-efeito" style="width:100%; box-sizing:border-box; height:80px;"></textarea>
        </div>
      </div>
      <div class="conflito-modal-footer">
        <button type="button" class="btn btn-sm" id="btn-cancel-ameaca-act-modal">Cancelar</button>
        <button type="button" class="btn btn-sm btn-blue" id="btn-save-ameaca-act-modal">Salvar Ativação</button>
      </div>
    </div>
  `;

  const updatePreview = () => {
    const preview = modal.querySelector("#ameaca-gatilho-preview");
    modal.querySelector("#ameaca-gatilho-count-s").textContent = counts.S;
    modal.querySelector("#ameaca-gatilho-count-a").textContent = counts.A;
    modal.querySelector("#ameaca-gatilho-count-p").textContent = counts.P;
    const imgs = [
      ...Array(counts.S).fill(`<img src="assets/sucesso.webp" alt="S" class="conflito-trigger-badge-img badge-img-s">`),
      ...Array(counts.A).fill(`<img src="assets/adaptacao.webp" alt="A" class="conflito-trigger-badge-img badge-img-a">`),
      ...Array(counts.P).fill(`<img src="assets/pressao.webp" alt="P" class="conflito-trigger-badge-img badge-img-p">`),
    ];
    preview.innerHTML = imgs.length ? imgs.join("") : `<span style="color:var(--text-muted);font-size:var(--font-size-xs);">Nenhum símbolo selecionado</span>`;
  };

  const closeModal = () => modal.classList.add("hidden");

  modal.querySelectorAll(".btn-ameaca-gatilho-qty").forEach(btn => {
    btn.addEventListener("click", () => {
      const t = btn.dataset.type;
      const dir = btn.dataset.dir;
      counts[t] = dir === "inc" ? Math.min(10, counts[t] + 1) : Math.max(0, counts[t] - 1);
      updatePreview();
    });
  });

  modal.querySelector("#btn-ameaca-gatilho-clear")?.addEventListener("click", () => {
    counts = { S: 0, A: 0, P: 0 };
    updatePreview();
  });

  modal.querySelector("#btn-close-ameaca-act-modal")?.addEventListener("click", closeModal);
  modal.querySelector("#btn-cancel-ameaca-act-modal")?.addEventListener("click", closeModal);
  modal.onclick = (e) => { if (e.target === modal) closeModal(); };

  modal.querySelector("#btn-save-ameaca-act-modal")?.addEventListener("click", () => {
    const titulo = modal.querySelector("#ameaca-modal-act-titulo")?.value.trim() || "";
    const efeito = modal.querySelector("#ameaca-modal-act-efeito")?.value.trim() || "";
    const gatilho = "S".repeat(counts.S) + "A".repeat(counts.A) + "P".repeat(counts.P);
    if (!titulo) {
      alert("Informe o título da ativação.");
      return;
    }
    if (!a.ativacoes) a.ativacoes = [];
    a.ativacoes.push({
      titulo,
      gatilho: gatilho || "P",
      efeito,
      investedS: 0,
      investedA: 0,
      investedP: 0,
      snapshotS: 0,
      snapshotA: 0,
      snapshotP: 0,
    });
    closeModal();
    if (typeof onSaved === "function") onSaved();
  });

  updatePreview();
  modal.classList.remove("hidden");
  modal.querySelector("#ameaca-modal-act-titulo")?.focus();
}

// ---- TELA CHEIA ----
export function startNewAmeaca() {
  const a = createNewAmeaca();
  saveAmeaca(a);
  loadAmeacaSheet(a);
}

export function loadAmeacaSheet(ameaca) {
  worldState.currentAmeaca = ameaca;
  worldState.sheetMode = "ameaca";
  hideAllScreens();
  getScreen()?.classList.remove("hidden");
  renderAmeacaSheet();
}

export function renderAmeacaSheet() {
  const a = worldState.currentAmeaca;
  const screen = getScreen();
  if (!a || !screen) return;

  const prevScrollY = window.scrollY;
  screen.innerHTML = _buildAmeacaSheetInnerHtml(a, false);
  _bindAmeacaSheetEvents(screen, a, false, renderAmeacaSheet);
  window.scrollTo(0, prevScrollY);
}

// ---- MODAL (usado dentro do Conflito) ----
function _ensureAmeacaModalElement() {
  let overlay = document.getElementById("ameaca-sheet-modal-overlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "ameaca-sheet-modal-overlay";
    overlay.className = "conflito-modal ameaca-sheet-modal-overlay hidden";
    overlay.innerHTML = `<div class="ameaca-sheet-modal-box" id="ameaca-sheet-modal-box"></div>`;
    document.body.appendChild(overlay);
    overlay.addEventListener("click", e => {
      if (e.target === overlay) closeAmeacaSheetModal();
    });
  }
  return overlay;
}

export function openAmeacaSheetModal(ameaca, onUpdate = null) {
  if (!ameaca) return;
  _activeModalAmeaca = ameaca;
  _activeModalOnUpdate = onUpdate;
  const overlay = _ensureAmeacaModalElement();
  overlay.classList.remove("hidden");
  renderAmeacaSheetModal();
}

export function renderAmeacaSheetModal() {
  if (!_activeModalAmeaca) return;
  const box = document.getElementById("ameaca-sheet-modal-box");
  if (!box) return;
  const prevScrollTop = box.scrollTop;
  box.innerHTML = _buildAmeacaSheetInnerHtml(_activeModalAmeaca, true);
  _bindAmeacaSheetEvents(box, _activeModalAmeaca, true, renderAmeacaSheetModal);
  box.scrollTop = prevScrollTop;
}

export function closeAmeacaSheetModal() {
  const overlay = document.getElementById("ameaca-sheet-modal-overlay");
  if (overlay) overlay.classList.add("hidden");
  const cb = _activeModalOnUpdate;
  const ameaca = _activeModalAmeaca;
  _activeModalAmeaca = null;
  _activeModalOnUpdate = null;
  if (typeof cb === "function" && ameaca) cb(ameaca);
}

// Escuta rolagens iniciadas pela ficha de Ameaça (tela cheia ou modal)
document.addEventListener("roll-added", (e) => {
  if (!_pendingAmeacaIdForRoll) return;
  const targetId = _pendingAmeacaIdForRoll;
  _pendingAmeacaIdForRoll = null;
  setTimeout(() => { window._pendingAmeacaModalRoll = false; }, 0);

  const a = (worldState.ameacas || []).find(item => item.id === targetId)
    || (_activeModalAmeaca?.id === targetId ? _activeModalAmeaca : null)
    || (worldState.currentAmeaca?.id === targetId ? worldState.currentAmeaca : null);
  if (!a) return;

  if (!a.rolagens) a.rolagens = [];
  a.rolagens.push(e.detail);
  if (a.rolagens.length > 50) a.rolagens.shift();
  (a.ativacoes || []).forEach(act => {
    act.snapshotS = act.investedS || 0;
    act.snapshotA = act.investedA || 0;
    act.snapshotP = act.investedP || 0;
  });
  saveAmeaca(a);

  if (_activeModalAmeaca && _activeModalAmeaca.id === a.id) {
    renderAmeacaSheetModal();
    if (typeof _activeModalOnUpdate === "function") _activeModalOnUpdate(a);
  } else if (worldState.sheetMode === "ameaca" && worldState.currentAmeaca?.id === a.id) {
    renderAmeacaSheet();
  }
});
