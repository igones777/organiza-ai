// =====================================================================
//  DASHBOARD — página inicial do app: saudação, data, atalhos e um
//  resumo de cada área (finanças, agenda e contador).
// =====================================================================
(function (App) {
  "use strict";
  const { $, esc, reais, icone } = App;
  let el;

  function saudacao() {
    const h = new Date().getHours();
    return h < 5 ? "Boa madrugada" : h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
  }

  function iniciar(secao) {
    el = secao;
    el.innerHTML = `
      <div class="boasVindas">
        <div>
          <p class="dataHoje" id="dData"></p>
          <h1 id="dOla"></h1>
          <p class="suave" id="dFrase"></p>
        </div>
      </div>
      <div class="atalhos">
        <button class="atalho" id="dCoco">${icone("coco", 22)}<span>Registrar cocô</span></button>
        <button class="atalho" id="dComp">${icone("calendario", 22)}<span>Novo compromisso</span></button>
        <button class="atalho" id="dMov">${icone("carteira", 22)}<span>Nova movimentação</span></button>
        <button class="atalho" id="dFoto">${icone("camera", 22)}<span>Tirar foto</span></button>
        <button class="atalho" id="dXlsx">${icone("planilha", 22)}<span>Exportar planilha</span></button>
      </div>
      <div class="grade grade-dash">
        <section class="cartao">
          <div class="cartaoTopo"><h2>${icone("carteira")}Resumo financeiro</h2><a class="link" href="#salario">Ver tudo ${icone("seta", 15)}</a></div>
          <div id="dFin"></div>
        </section>
        <section class="cartao">
          <div class="cartaoTopo"><h2>${icone("calendario")}Próximos compromissos</h2><a class="link" href="#agenda">Agenda ${icone("seta", 15)}</a></div>
          <div id="dAgenda"></div>
        </section>
        <section class="cartao">
          <div class="cartaoTopo"><h2>${icone("coco")}Contador</h2><a class="link" href="#coco">Abrir ${icone("seta", 15)}</a></div>
          <div id="dCocoResumo"></div>
        </section>
      </div>`;
    $("dCoco").onclick = () => App.Coco.registrar();
    $("dComp").onclick = () => App.paginas.agenda.novo();
    $("dMov").onclick = () => App.paginas.salario.novaMov();
    $("dFoto").onclick = () => App.Galeria.novaFoto({ modo: "camera" });
    $("dXlsx").onclick = () => App.paginas.salario.exportar();
  }

  async function mostrar() {
    const u = App.Dados.usuario;
    $("dData").textContent = App.dataLonga(new Date()).replace(/^./, (c) => c.toUpperCase());
    $("dOla").textContent = saudacao() + ", " + u.nome.trim().split(/\s+/)[0] + "!";

    // frase de resumo do dia
    const prox = App.Agenda.proximos(5);
    const hoje = prox.filter((l) => l.data === App.hojeISO()).length;
    const atr = App.Agenda.atrasados();
    $("dFrase").textContent = (hoje ? "Você tem " + hoje + " compromisso" + (hoje > 1 ? "s" : "") + " hoje" : "Nenhum compromisso para hoje") +
      (atr ? " e " + atr + " atrasado" + (atr > 1 ? "s" : "") + "." : ".");

    // finanças
    const r = App.Salario.resumo();
    const pctGasto = r.recebido ? Math.min(100, (r.gasto / r.recebido) * 100) : 0;
    $("dFin").innerHTML = r.salario || r.gasto || r.extras ? `
      <div class="finLinhas">
        <div><span>Recebido</span><b>${reais(r.recebido)}</b></div>
        <div><span>Separado</span><b>${reais(r.separado)}</b></div>
        <div><span>Gasto no mês</span><b class="txtRuim">${reais(r.gasto)}</b></div>
        <div><span>Restante</span><b class="${r.restante < 0 ? "txtRuim" : "txtBom"}">${reais(r.restante)}</b></div>
      </div>
      <div class="progTrilho grande"><div style="width:${pctGasto}%;background:${pctGasto > 90 ? "var(--vermelho)" : "var(--azul)"}"></div></div>
      <small class="suave">${pctGasto.toFixed(0)}% do que entrou em ${App.MESES[new Date().getMonth()]} já foi gasto</small>`
      : '<div class="vazio">' + icone("carteira", 28) + '<p>Informe seu salário para ver o resumo.</p><a class="btn sec mini" href="#salario">Configurar</a></div>';

    // agenda
    $("dAgenda").innerHTML = prox.length ? '<div class="miniLista">' + prox.map((l) =>
      '<a class="miniItem" href="#agenda"><span class="miniData"><b>' + new Date(l.data + "T00:00").getDate() + "</b>" + App.MESES[new Date(l.data + "T00:00").getMonth()].slice(0, 3) + "</span>" +
      "<span><b>" + esc(l.titulo) + "</b><small>" + esc(App.diaRelativo(l.data)) + (l.hora ? " · " + l.hora : " · dia todo") + "</small></span></a>").join("") + "</div>"
      : '<div class="vazio">' + icone("calendario", 28) + '<p>Nada agendado pela frente.</p><button class="btn sec mini" id="dAgNovo">Adicionar</button></div>';
    if ($("dAgNovo")) $("dAgNovo").onclick = () => App.paginas.agenda.novo();

    // contador
    const e = App.Coco.estatisticas();
    const nFotos = await App.Galeria.contar();
    $("dCocoResumo").innerHTML = `
      <div class="numeroGrande"><b>${e.total}</b><span>registros no total</span></div>
      <div class="finLinhas tres">
        <div><span>Hoje</span><b>${e.hoje}</b></div>
        <div><span>7 dias</span><b>${e.semana}</b></div>
        <div><span>Fotos</span><b>${nFotos}</b></div>
      </div>
      <small class="suave">${e.ultimo ? "Último registro: " + esc(App.diaRelativo(App.isoDia(e.ultimo.ts)).toLowerCase()) + " às " + App.isoHora(e.ultimo.ts) : "Nenhum registro ainda"}</small>`;
  }

  App.paginas = App.paginas || {};
  App.paginas.dashboard = { titulo: "Dashboard", icone: "dashboard", iniciar, mostrar };
})(window.App);
