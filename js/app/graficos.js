// =====================================================================
//  GRÁFICOS — feitos à mão com HTML/SVG (sem bibliotecas).
//  • barras(): colunas verticais de uma série, com dica ao passar o mouse
//  • rosca():  divisão em fatias, com total no meio e legenda
//  Cores das séries: paleta categórica fixa (validada para daltonismo),
//  sempre na mesma ordem — a categoria 1 é sempre azul, a 2 laranja, etc.
// =====================================================================
(function (App) {
  "use strict";

  App.CORES = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];
  App.MAX_CATEGORIAS = App.CORES.length;

  // ---------- dica flutuante compartilhada ----------
  let dica;
  function mostrarDica(e, html) {
    if (!dica) { dica = document.createElement("div"); dica.className = "dica"; document.body.appendChild(dica); }
    dica.innerHTML = html;
    dica.style.opacity = "1";
    const x = Math.min(window.innerWidth - dica.offsetWidth - 8, Math.max(8, e.clientX - dica.offsetWidth / 2));
    const y = e.clientY - dica.offsetHeight - 14;
    dica.style.transform = "translate(" + x + "px," + (y < 8 ? e.clientY + 18 : y) + "px)";
  }
  const esconderDica = () => { if (dica) dica.style.opacity = "0"; };
  window.addEventListener("scroll", esconderDica, true);
  function ligarDica(el, html) {
    el.addEventListener("pointermove", (e) => mostrarDica(e, html));
    el.addEventListener("pointerdown", (e) => mostrarDica(e, html));
    el.addEventListener("pointerleave", esconderDica);
  }

  // escala "bonita" para o eixo (1, 2, 5, 10, 20, 50...)
  function topoBonito(max) {
    if (max <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(max)));
    for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= max) return m * p;
    return 10 * p;
  }

  /**
   * Gráfico de barras.
   * op = { dados: [{ rotulo, valor, dica }], formato: fn(n) -> texto, cor, vazio: "texto" }
   */
  function barras(alvo, op) {
    const dados = op.dados || [];
    const fmt = op.formato || ((n) => String(n));
    const max = Math.max(0, ...dados.map((d) => d.valor));
    if (!dados.length || max === 0) { alvo.innerHTML = '<div class="graficoVazio">' + App.esc(op.vazio || "Sem dados ainda") + "</div>"; return; }
    let topo = topoBonito(max), passos = 4;
    if (op.inteiro) {   // contagens: só marcas inteiras no eixo (0, 1, 2...)
      passos = Math.min(4, Math.max(1, Math.ceil(max)));
      topo = Math.ceil(max / passos) * passos;
    }
    let grade = "";
    for (let i = passos; i >= 0; i--) grade += '<div class="gLinha"><span>' + App.esc(fmt((topo * i) / passos, true)) + "</span></div>";
    // rótulos seletivos: só o maior valor e o último (o resto aparece na dica)
    const iMax = dados.reduce((m, d, i) => (d.valor > dados[m].valor ? i : m), 0);
    const iUlt = dados.length - 1;
    const colunas = dados.map((d, i) => {
      const h = (d.valor / topo) * 100;
      const rot = (i === iMax || i === iUlt) && d.valor > 0 ? '<b class="gValor">' + App.esc(fmt(d.valor)) + "</b>" : "";
      return '<div class="gCol" data-i="' + i + '"><div class="gBarra" style="height:' + h + "%;background:" + (op.cor || App.CORES[0]) + '">' + rot + "</div></div>";
    }).join("");
    const rotulos = dados.map((d) => "<span>" + App.esc(d.rotulo) + "</span>").join("");
    alvo.innerHTML = '<div class="gBarras"><div class="gGrade">' + grade + '</div><div class="gArea">' + colunas + '</div><div class="gRotulos">' + rotulos + "</div></div>";
    alvo.querySelectorAll(".gCol").forEach((col) => {
      const d = dados[col.dataset.i];
      ligarDica(col, d.dica || "<b>" + App.esc(d.rotulo) + "</b><br>" + App.esc(fmt(d.valor)));
    });
  }

  /**
   * Gráfico de rosca.
   * op = { fatias: [{ nome, valor, cor }], formato, centro: "texto grande", subCentro: "texto pequeno" }
   */
  function rosca(alvo, op) {
    const fatias = (op.fatias || []).filter((f) => f.valor > 0);
    const total = fatias.reduce((s, f) => s + f.valor, 0);
    const fmt = op.formato || ((n) => String(n));
    const R = 70, C = 2 * Math.PI * R;
    let svg = '<svg viewBox="0 0 180 180" class="roscaSvg" role="img" aria-label="' + App.esc(op.rotulo || "Gráfico de rosca") + '">' +
      '<circle cx="90" cy="90" r="' + R + '" fill="none" stroke="var(--trilho)" stroke-width="22"/>';
    let acumulado = 0;
    const vao = fatias.length > 1 ? 2.5 : 0;   // espaço de 2px entre fatias
    fatias.forEach((f, i) => {
      const comp = (f.valor / total) * C;
      svg += '<circle data-i="' + i + '" cx="90" cy="90" r="' + R + '" fill="none" stroke="' + f.cor + '" stroke-width="22" ' +
        'stroke-dasharray="' + Math.max(0.5, comp - vao) + " " + (C - Math.max(0.5, comp - vao)) + '" stroke-dashoffset="' + -acumulado + '" transform="rotate(-90 90 90)" class="fatiaSvg"/>';
      acumulado += comp;
    });
    svg += "</svg>";
    alvo.innerHTML = '<div class="rosca">' + svg + '<div class="roscaCentro"><b>' + App.esc(op.centro || "") + "</b><span>" + App.esc(op.subCentro || "") + "</span></div></div>";
    alvo.querySelectorAll(".fatiaSvg").forEach((el) => {
      const f = fatias[el.dataset.i];
      ligarDica(el, '<i class="ponto" style="background:' + f.cor + '"></i><b>' + App.esc(f.nome) + "</b><br>" + App.esc(fmt(f.valor)) + " · " + ((f.valor / total) * 100).toFixed(1).replace(".", ",") + "%");
    });
  }

  App.Graficos = { barras, rosca, ligarDica };
})(window.App);
