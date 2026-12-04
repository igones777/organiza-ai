// =====================================================================
//  UTILITÁRIOS COMPARTILHADOS — ícones, formatação, avisos (toast),
//  janelas (modal) e confirmação. Tudo fica no objeto global "App".
// =====================================================================
window.App = window.App || {};
(function (App) {
  "use strict";

  // ---------- atalhos ----------
  App.$ = (id) => document.getElementById(id);
  App.esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  App.reais = (n) => (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  App.novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // ---------- datas ----------
  // "AAAA-MM-DD" no fuso local (o toISOString usa UTC e erraria o dia à noite)
  App.isoDia = (d) => { d = new Date(d); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  App.hojeISO = () => App.isoDia(new Date());
  App.isoHora = (d) => { d = new Date(d); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
  App.inicioDoDia = (d) => { d = new Date(d); d.setHours(0, 0, 0, 0); return d; };
  App.dataLonga = (d) => new Date(d).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  App.dataCurta = (d) => new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
  App.diaRelativo = (iso) => {
    const dias = Math.round((new Date(iso + "T00:00") - App.inicioDoDia(new Date())) / 86400000);
    if (dias === 0) return "Hoje";
    if (dias === 1) return "Amanhã";
    if (dias === -1) return "Ontem";
    return new Date(iso + "T00:00").toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" }).replace(/\./g, "");
  };
  App.MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

  // ---------- ícones (SVG em linha, estilo traço) ----------
  const P = {
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    carteira: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
    calendario: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    coco: '<path d="M12 3c2 .8 2.6 2.2 2 3.4 2.3.1 3.7 1.5 3.4 3.3 2.2.4 3.4 1.9 3.1 3.8 1.3.7 1.9 2 1.5 3.4-.6 2-2.9 3.1-6 3.1H8c-3.1 0-5.4-1.1-6-3.1-.4-1.4.2-2.7 1.5-3.4-.3-1.9.9-3.4 3.1-3.8-.3-1.8 1.1-3.2 3.4-3.3C9.5 5 10.4 3.6 12 3z"/><path d="M9 15.5c1.8 1 4.2 1 6 0"/>',
    imagem: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
    mais: '<path d="M5 12h14M12 5v14"/>',
    lapis: '<path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
    lixo: '<path d="M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    baixar: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    enviar: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
    camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
    sino: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    relogio: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    esq: '<path d="m15 18-6-6 6-6"/>',
    dir: '<path d="m9 18 6-6-6-6"/>',
    sair: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    casa: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
    sobe: '<path d="m22 7-8.5 8.5-5-5L2 17M16 7h6v6"/>',
    desce: '<path d="m22 17-8.5-8.5-5 5L2 7M16 17h6v-6"/>',
    alvo: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    banco: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5M3 12a9 3 0 0 0 18 0"/>',
    cadeado: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    planilha: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M8 13h2M14 13h2M8 17h2M14 17h2"/>',
    nota: '<path d="M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z"/><path d="M15 3v6h6M8 13h8M8 17h5"/>',
    seta: '<path d="M5 12h14M12 5l7 7-7 7"/>',
    raio: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
  };
  App.icone = (nome, tam) => '<svg class="ic" width="' + (tam || 20) + '" height="' + (tam || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[nome] || "") + "</svg>";
  // troca <i data-ic="nome"></i> do HTML pelo ícone correspondente
  App.pintarIcones = (raiz) => (raiz || document).querySelectorAll("i[data-ic]").forEach((el) => { el.outerHTML = App.icone(el.dataset.ic, el.dataset.tam); });

  // ---------- aviso rápido (toast) ----------
  App.toast = (msg, tipo) => {
    const t = App.$("toast");
    t.innerHTML = App.icone(tipo === "erro" ? "x" : "check", 18) + "<span>" + App.esc(msg) + "</span>";
    t.className = "toast mostra " + (tipo || "");
    clearTimeout(App.toast.t);
    App.toast.t = setTimeout(() => (t.className = "toast"), 2600);
  };

  // ---------- janela (modal) ----------
  // App.modal({ titulo, corpo (html), botoes: [{texto, classe, acao(fechar) -> false para manter aberto}] , largura })
  App.modal = (op) => {
    const fundo = document.createElement("div");
    fundo.className = "modalFundo";
    fundo.innerHTML = '<div class="modal" role="dialog" aria-modal="true" style="' + (op.largura ? "max-width:" + op.largura + "px" : "") + '">' +
      '<div class="modalTopo"><h3>' + App.esc(op.titulo) + '</h3><button class="icBotao" data-fechar aria-label="Fechar">' + App.icone("x") + "</button></div>" +
      '<div class="modalCorpo"></div><div class="modalRodape"></div></div>';
    const corpo = fundo.querySelector(".modalCorpo");
    if (typeof op.corpo === "string") corpo.innerHTML = op.corpo; else if (op.corpo) corpo.appendChild(op.corpo);
    let fechada = false;
    const fechar = () => {
      if (fechada) return;
      fechada = true;
      fundo.classList.add("saindo"); setTimeout(() => fundo.remove(), 180);
      document.removeEventListener("keydown", tecla);
      window.removeEventListener("hashchange", fechar);
      if (op.aoFechar) op.aoFechar();
    };
    // Esc fecha só a janela de cima (quando há uma confirmação sobre outra janela)
    const tecla = (e) => { const todas = document.querySelectorAll(".modalFundo"); if (e.key === "Escape" && fundo === todas[todas.length - 1]) fechar(); };
    document.addEventListener("keydown", tecla);
    window.addEventListener("hashchange", fechar);   // trocar de página (ou "voltar" no celular) fecha a janela
    fundo.addEventListener("mousedown", (e) => { if (e.target === fundo) fechar(); });
    fundo.querySelector("[data-fechar]").onclick = fechar;
    const rodape = fundo.querySelector(".modalRodape");
    (op.botoes || []).forEach((b) => {
      const el = document.createElement("button");
      el.className = "btn " + (b.classe || "");
      el.innerHTML = b.texto;
      el.onclick = async () => { el.disabled = true; try { if ((await b.acao(fechar)) !== false) fechar(); } finally { el.disabled = false; } };
      rodape.appendChild(el);
    });
    if (!rodape.children.length) rodape.remove();
    document.body.appendChild(fundo);
    const primeiro = corpo.querySelector("input:not([type=hidden]), textarea, select");
    if (primeiro && matchMedia("(pointer:fine)").matches) setTimeout(() => primeiro.focus(), 60);
    return { fundo, corpo, fechar };
  };

  // confirmação bonita no lugar do confirm() do navegador
  App.confirmar = (titulo, texto, rotulo) => new Promise((ok) => {
    let decidiu = false;
    App.modal({
      titulo, corpo: "<p class='suave'>" + App.esc(texto) + "</p>", largura: 420,
      aoFechar: () => { if (!decidiu) ok(false); },
      botoes: [
        { texto: "Cancelar", classe: "sec", acao: () => {} },
        { texto: rotulo || "Excluir", classe: "perigo", acao: () => { decidiu = true; ok(true); } },
      ],
    });
  });

  // baixa um arquivo gerado no navegador
  App.baixar = (blob, nome) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };
})(window.App);
