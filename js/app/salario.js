// =====================================================================
//  SALÁRIO — divide o salário em categorias, registra movimentações
//  (gastos e entradas extras), mostra gráficos e exporta planilha .xlsx.
//
//  Dados (por usuário):
//   salario     → texto com o valor do salário mensal (formato antigo mantido)
//   categorias  → [{ id, nome, pct }]
//   movimentos  → [{ id, tipo: "saida"|"entrada", descricao, valor, categoriaId, data: "AAAA-MM-DD" }]
// =====================================================================
(function (App) {
  "use strict";
  const { $, esc, reais, icone } = App;

  const MODELO = [{ nome: "Contas e necessidades", pct: 50 }, { nome: "Lazer e desejos", pct: 30 }, { nome: "Guardar / investir", pct: 20 }];
  let el, cats, movs, mesSel;

  // ---------- leitura dos dados ----------
  function carregar() {
    cats = App.Dados.ler("categorias", null) || MODELO.map((c) => Object.assign({}, c));
    // categorias antigas não tinham id: damos um para ligar com as movimentações
    let mudou = false;
    cats.forEach((c) => { if (!c.id) { c.id = App.novoId(); mudou = true; } c.pct = Number(c.pct) || 0; });
    if (mudou) App.Dados.gravar("categorias", cats);
    movs = App.Dados.ler("movimentos", []);
  }
  const salario = () => Math.max(0, Number(App.Dados.ler("salario", "")) || 0);
  const salvarCats = () => App.Dados.gravar("categorias", cats);
  const salvarMovs = () => App.Dados.gravar("movimentos", movs);
  const mesAtual = () => App.hojeISO().slice(0, 7);
  const nomeMes = (m) => { const [a, n] = m.split("-"); return App.MESES[n - 1] + " de " + a; };
  const corDe = (id) => { const i = cats.findIndex((c) => c.id === id); return i < 0 ? "#5b6b85" : App.CORES[i]; };
  const nomeCat = (id) => (cats.find((c) => c.id === id) || {}).nome || "Sem categoria";

  // números do mês escolhido (usado aqui, no dashboard e na planilha)
  function resumo(mes) {
    carregar();
    mes = mes || mesAtual();
    const sal = salario();
    const doMes = movs.filter((m) => m.data.slice(0, 7) === mes);
    const extras = doMes.filter((m) => m.tipo === "entrada").reduce((s, m) => s + m.valor, 0);
    const gasto = doMes.filter((m) => m.tipo === "saida").reduce((s, m) => s + m.valor, 0);
    const somaPct = cats.reduce((s, c) => s + c.pct, 0);
    const porCat = cats.map((c, i) => {
      const destinado = (sal * c.pct) / 100;
      const g = doMes.filter((m) => m.tipo === "saida" && m.categoriaId === c.id).reduce((s, m) => s + m.valor, 0);
      return { id: c.id, nome: c.nome || "Sem nome", pct: c.pct, cor: App.CORES[i], destinado, gasto: g, disponivel: destinado - g };
    });
    const semCat = doMes.filter((m) => m.tipo === "saida" && !cats.some((c) => c.id === m.categoriaId)).reduce((s, m) => s + m.valor, 0);
    return { mes, salario: sal, extras, recebido: sal + extras, separado: (sal * somaPct) / 100, somaPct, gasto, restante: sal + extras - gasto, porCat, semCat, doMes };
  }

  // ---------- montagem da página ----------
  function iniciar(secao) {
    el = secao;
    mesSel = mesAtual();
    el.innerHTML = `
      <div class="pagTopo">
        <div><h1>Salário</h1><p>Divida o que você recebe e acompanhe para onde o dinheiro vai</p></div>
        <div class="acoes">
          <button class="btn sec" id="sNovaMov">${icone("mais")}Movimentação</button>
          <button class="btn" id="sExportar">${icone("planilha")}Exportar planilha</button>
        </div>
      </div>
      <div class="kpis" id="sKpis"></div>
      <div class="grade grade-2">
        <section class="cartao">
          <div class="cartaoTopo"><h2>${icone("carteira")}Salário e divisão</h2>
            <button class="btn fantasma mini" id="sModelo">Usar 50/30/20</button></div>
          <label class="campo"><span>Quanto você recebe por mês (R$)</span>
            <input id="sSalario" type="number" inputmode="decimal" min="0" step="0.01" placeholder="Ex.: 2500"></label>
          <div class="catCab"><span>Categoria</span><span>%</span><span>Destinado</span><span></span></div>
          <div id="sCats"></div>
          <button class="btn sec cheio" id="sAddCat">${icone("mais")}Adicionar categoria</button>
          <div class="aviso" id="sAviso"></div>
        </section>
        <section class="cartao">
          <div class="cartaoTopo"><h2>${icone("alvo")}Distribuição</h2></div>
          <div class="roscaLinha"><div id="sRosca"></div><ul class="legenda" id="sLegenda"></ul></div>
        </section>
      </div>
      <div class="grade grade-2">
        <section class="cartao">
          <div class="cartaoTopo"><h2>${icone("desce")}Gasto por categoria</h2><select id="sMes" class="selMini" aria-label="Mês"></select></div>
          <div id="sProgresso"></div>
        </section>
        <section class="cartao">
          <div class="cartaoTopo"><h2>${icone("sobe")}Gastos nos últimos 6 meses</h2></div>
          <div id="sBarras" class="graficoCaixa"></div>
        </section>
      </div>
      <section class="cartao">
        <div class="cartaoTopo"><h2>${icone("nota")}Histórico de movimentações</h2>
          <div class="segmento" id="sFiltro"><button data-f="todos" class="ativo">Todas</button><button data-f="saida">Gastos</button><button data-f="entrada">Entradas</button></div></div>
        <div id="sLista"></div>
      </section>`;

    $("sSalario").oninput = () => { App.Dados.gravar("salario", $("sSalario").value); desenharTudo(false); };
    $("sAddCat").onclick = () => {
      if (cats.length >= App.MAX_CATEGORIAS) return App.toast("Máximo de " + App.MAX_CATEGORIAS + " categorias", "erro");
      cats.push({ id: App.novoId(), nome: "Nova categoria", pct: 0 });
      salvarCats(); desenharTudo(true);
      const ultimos = el.querySelectorAll(".catNome"); ultimos[ultimos.length - 1].select();
    };
    $("sModelo").onclick = async () => {
      if (!(await App.confirmar("Usar o modelo 50/30/20?", "Suas categorias atuais serão trocadas por: Contas (50%), Lazer (30%) e Guardar (20%). Movimentações ligadas a categorias removidas ficam como \"Sem categoria\".", "Aplicar"))) return;
      cats = MODELO.map((c) => Object.assign({ id: App.novoId() }, c));
      salvarCats(); desenharTudo(true); App.toast("Modelo 50/30/20 aplicado");
    };
    $("sNovaMov").onclick = () => editarMov(null);
    $("sExportar").onclick = exportar;
    $("sMes").onchange = () => { mesSel = $("sMes").value; desenharTudo(false); };
    el.querySelectorAll("#sFiltro button").forEach((b) => (b.onclick = () => {
      el.querySelectorAll("#sFiltro button").forEach((x) => x.classList.toggle("ativo", x === b));
      desenharLista();
    }));
  }

  function mostrar() {
    carregar();
    $("sSalario").value = App.Dados.ler("salario", "");
    desenharTudo(true);
  }

  // refazCats = redesenhar os campos das categorias (não fazemos isso
  // enquanto a pessoa digita, para não perder o cursor)
  function desenharTudo(refazCats) {
    carregar();
    const r = resumo(mesSel);
    if (refazCats) desenharCategorias(); else atualizarDestinados();
    // indicadores
    $("sKpis").innerHTML =
      kpi("carteira", "Total recebido", reais(r.recebido), r.extras ? "Salário + " + reais(r.extras) + " extras" : "Salário do mês", "azul") +
      kpi("alvo", "Total separado", reais(r.separado), r.somaPct.toFixed(0) + "% do salário dividido", "") +
      kpi("desce", "Gasto em " + App.MESES[mesSel.slice(5) - 1], reais(r.gasto), r.recebido ? ((r.gasto / r.recebido) * 100).toFixed(0) + "% do recebido" : "—", "") +
      kpi("sobe", "Dinheiro restante", reais(r.restante), r.restante < 0 ? "Você gastou mais do que recebeu" : "Recebido − gastos", r.restante < 0 ? "ruim" : "bom");
    // aviso de soma
    const av = $("sAviso");
    if (!cats.length) { av.textContent = "Adicione categorias para dividir o salário."; av.className = "aviso"; }
    else if (Math.abs(r.somaPct - 100) < 0.01) { av.innerHTML = icone("check", 16) + " As categorias somam 100%"; av.className = "aviso bom"; }
    else if (r.somaPct < 100) { av.textContent = "Faltam " + (100 - r.somaPct).toFixed(0) + "% — " + reais((r.salario * (100 - r.somaPct)) / 100) + " sem destino"; av.className = "aviso ruim"; }
    else { av.textContent = "Passou de 100% em " + (r.somaPct - 100).toFixed(0) + "%: você está dividindo mais do que ganha"; av.className = "aviso ruim"; }
    // rosca + legenda
    const fatias = r.porCat.map((c) => ({ nome: c.nome, valor: r.salario ? c.destinado : c.pct, cor: c.cor }));
    if (r.somaPct < 100 && r.salario) fatias.push({ nome: "Sem destino", valor: (r.salario * (100 - r.somaPct)) / 100, cor: "#3a4a66" });
    App.Graficos.rosca($("sRosca"), { fatias, formato: r.salario ? reais : (n) => n + "%", centro: r.salario ? reais(r.salario) : "—", subCentro: r.salario ? "salário" : "informe o salário", rotulo: "Divisão do salário" });
    $("sLegenda").innerHTML = fatias.length ? fatias.map((f) => '<li><i class="ponto" style="background:' + f.cor + '"></i><span>' + esc(f.nome) + "</span><b>" + (r.salario ? reais(f.valor) : f.valor + "%") + "</b></li>").join("") : '<li class="suave">Sem categorias</li>';
    // seletor de mês (meses com movimentação + atual)
    const meses = Array.from(new Set([mesAtual(), mesSel].concat(movs.map((m) => m.data.slice(0, 7))))).sort().reverse();
    $("sMes").innerHTML = meses.map((m) => '<option value="' + m + '"' + (m === mesSel ? " selected" : "") + ">" + nomeMes(m) + "</option>").join("");
    // progresso por categoria
    $("sProgresso").innerHTML = r.porCat.length ? r.porCat.map((c) => {
      const p = c.destinado ? Math.min(100, (c.gasto / c.destinado) * 100) : c.gasto ? 100 : 0;
      const estourou = c.gasto > c.destinado;
      return '<div class="prog"><div class="progTopo"><span><i class="ponto" style="background:' + c.cor + '"></i>' + esc(c.nome) + '</span><span class="' + (estourou ? "txtRuim" : "suave") + '">' + reais(c.gasto) + " de " + reais(c.destinado) + "</span></div>" +
        '<div class="progTrilho"><div style="width:' + p + "%;background:" + c.cor + '"></div></div>' +
        '<small class="' + (estourou ? "txtRuim" : "suave") + '">' + (estourou ? "Passou " + reais(-c.disponivel) + " do previsto" : "Disponível: " + reais(c.disponivel)) + "</small></div>";
    }).join("") + (r.semCat ? '<p class="suave pequeno">Gastos sem categoria: ' + reais(r.semCat) + "</p>" : "") : '<div class="vazio">Sem categorias</div>';
    // barras dos últimos 6 meses
    const dados = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i);
      const m = App.isoDia(d).slice(0, 7);
      const v = movs.filter((x) => x.tipo === "saida" && x.data.slice(0, 7) === m).reduce((s, x) => s + x.valor, 0);
      dados.push({ rotulo: App.MESES[d.getMonth()].slice(0, 3), valor: v, dica: "<b>" + nomeMes(m) + "</b><br>Gastos: " + reais(v) });
    }
    App.Graficos.barras($("sBarras"), { dados, formato: (n, eixo) => (eixo ? "R$ " + Math.round(n).toLocaleString("pt-BR") : reais(n)), vazio: "Registre gastos para ver o gráfico" });
    desenharLista();
  }

  const kpi = (ic, rotulo, valor, sub, tom) =>
    '<div class="kpi ' + tom + '"><div class="kpiIc">' + icone(ic) + '</div><div><span class="kpiRot">' + esc(rotulo) + '</span><b class="kpiVal">' + esc(valor) + '</b><small>' + esc(sub) + "</small></div></div>";

  function desenharCategorias() {
    const caixa = $("sCats");
    caixa.innerHTML = "";
    cats.forEach((c, i) => {
      const d = document.createElement("div");
      d.className = "catLinha";
      d.innerHTML = '<input class="catNome" aria-label="Nome da categoria" maxlength="40" value="' + esc(c.nome) + '" style="border-left-color:' + App.CORES[i] + '">' +
        '<input class="catPct" aria-label="Porcentagem" type="number" min="0" max="100" step="1" value="' + c.pct + '">' +
        '<b class="catValor"></b><button class="icBotao perigo" title="Remover categoria" aria-label="Remover categoria">' + icone("lixo", 18) + "</button>";
      const [nome, pct, , x] = d.children;
      // sempre procura a categoria pelo id (a lista pode ter sido recarregada)
      const atual = () => cats.find((k) => k.id === c.id) || c;
      nome.oninput = () => { atual().nome = nome.value; salvarCats(); desenharTudo(false); };
      pct.oninput = () => { atual().pct = Math.max(0, Number(pct.value) || 0); salvarCats(); desenharTudo(false); };
      x.onclick = async () => {
        const usadas = movs.filter((m) => m.categoriaId === c.id).length;
        if (usadas && !(await App.confirmar("Remover \"" + atual().nome + "\"?", usadas + " movimentação(ões) ficarão como \"Sem categoria\". Nada é apagado do histórico.", "Remover"))) return;
        cats = cats.filter((k) => k.id !== c.id); salvarCats(); desenharTudo(true);
      };
      caixa.appendChild(d);
    });
    $("sAddCat").disabled = cats.length >= App.MAX_CATEGORIAS;
    atualizarDestinados();
  }
  function atualizarDestinados() {
    const sal = salario();
    el.querySelectorAll(".catLinha .catValor").forEach((b, i) => (b.textContent = cats[i] ? reais((sal * cats[i].pct) / 100) : ""));
  }

  function desenharLista() {
    const filtro = (el.querySelector("#sFiltro .ativo") || {}).dataset.f || "todos";
    const lista = movs.filter((m) => filtro === "todos" || m.tipo === filtro).sort((a, b) => (b.data + b.id).localeCompare(a.data + a.id));
    const caixa = $("sLista");
    if (!lista.length) { caixa.innerHTML = '<div class="vazio">' + icone("nota", 28) + "<p>Nenhuma movimentação ainda.<br>Registre gastos e entradas extras para acompanhar o mês.</p></div>"; return; }
    let ultimoMes = "";
    caixa.innerHTML = "";
    lista.slice(0, 200).forEach((m) => {
      if (m.data.slice(0, 7) !== ultimoMes) {
        ultimoMes = m.data.slice(0, 7);
        const g = document.createElement("div"); g.className = "grupoTitulo"; g.textContent = nomeMes(ultimoMes); caixa.appendChild(g);
      }
      const it = document.createElement("div");
      it.className = "item";
      const saida = m.tipo === "saida";
      it.innerHTML = '<div class="itemIc ' + (saida ? "ruim" : "bom") + '">' + icone(saida ? "desce" : "sobe", 18) + "</div>" +
        '<div class="itemInfo"><b>' + esc(m.descricao || (saida ? "Gasto" : "Entrada")) + "</b><small>" + App.dataCurta(m.data + "T00:00") +
        (saida ? ' · <i class="ponto" style="background:' + corDe(m.categoriaId) + '"></i>' + esc(nomeCat(m.categoriaId)) : " · Entrada extra") + "</small></div>" +
        '<b class="itemValor ' + (saida ? "txtRuim" : "txtBom") + '">' + (saida ? "− " : "+ ") + reais(m.valor) + "</b>" +
        '<div class="itemAcoes"><button class="icBotao" title="Editar" aria-label="Editar">' + icone("lapis", 17) + '</button><button class="icBotao perigo" title="Excluir" aria-label="Excluir">' + icone("lixo", 17) + "</button></div>";
      const [ed, ex] = it.querySelectorAll(".itemAcoes button");
      ed.onclick = () => editarMov(m);
      ex.onclick = async () => {
        if (!(await App.confirmar("Excluir movimentação?", (m.descricao || "Movimentação") + " — " + reais(m.valor)))) return;
        movs = movs.filter((x) => x.id !== m.id); salvarMovs(); desenharTudo(false); App.toast("Movimentação excluída");
      };
      caixa.appendChild(it);
    });
  }

  // ---------- janela de nova/editar movimentação ----------
  function editarMov(m) {
    carregar();
    const novo = !m;
    m = m || { tipo: "saida", descricao: "", valor: "", categoriaId: (cats[0] || {}).id || "", data: App.hojeISO() };
    const corpo = `
      <div class="segmento cheio" id="mTipo"><button data-t="saida">${icone("desce", 16)}Gasto</button><button data-t="entrada">${icone("sobe", 16)}Entrada extra</button></div>
      <label class="campo"><span>Descrição</span><input id="mDesc" maxlength="80" placeholder="Ex.: Mercado, Conta de luz, Freela" value="${esc(m.descricao)}"></label>
      <div class="grade grade-2 justo">
        <label class="campo"><span>Valor (R$)</span><input id="mValor" type="number" inputmode="decimal" min="0" step="0.01" value="${m.valor}"></label>
        <label class="campo"><span>Data</span><input id="mData" type="date" value="${m.data}"></label>
      </div>
      <label class="campo" id="mCatCampo"><span>Categoria</span><select id="mCat">${cats.map((c) => '<option value="' + c.id + '"' + (c.id === m.categoriaId ? " selected" : "") + ">" + esc(c.nome) + "</option>").join("")}<option value=""${m.categoriaId && cats.some((c) => c.id === m.categoriaId) ? "" : " selected"}>Sem categoria</option></select></label>
      <div class="msgErro" id="mErro"></div>`;
    const j = App.modal({
      titulo: novo ? "Nova movimentação" : "Editar movimentação", corpo, largura: 480,
      botoes: [{ texto: "Cancelar", classe: "sec", acao: () => {} }, { texto: icone("check", 18) + "Salvar", acao: salvar }],
    });
    let tipo = m.tipo;
    const pintarTipo = () => {
      j.corpo.querySelectorAll("#mTipo button").forEach((b) => b.classList.toggle("ativo", b.dataset.t === tipo));
      j.corpo.querySelector("#mCatCampo").style.display = tipo === "saida" ? "" : "none";
    };
    j.corpo.querySelectorAll("#mTipo button").forEach((b) => (b.onclick = () => { tipo = b.dataset.t; pintarTipo(); }));
    pintarTipo();
    j.corpo.addEventListener("keydown", (e) => { if (e.key === "Enter") j.fundo.querySelector(".modalRodape .btn:last-child").click(); });
    function salvar() {
      const valor = Number(j.corpo.querySelector("#mValor").value);
      const data = j.corpo.querySelector("#mData").value;
      const erro = j.corpo.querySelector("#mErro");
      if (!(valor > 0)) { erro.textContent = "Informe um valor maior que zero."; return false; }
      if (!data) { erro.textContent = "Escolha a data."; return false; }
      const dados = { tipo, descricao: j.corpo.querySelector("#mDesc").value.trim(), valor: Math.round(valor * 100) / 100, data, categoriaId: tipo === "saida" ? j.corpo.querySelector("#mCat").value : "" };
      if (novo) movs.push(Object.assign({ id: App.novoId() }, dados));
      else Object.assign(movs.find((x) => x.id === m.id), dados);
      salvarMovs();
      mesSel = data.slice(0, 7);
      App.atualizarPagina();
      App.toast(novo ? "Movimentação registrada" : "Movimentação atualizada");
    }
  }

  // ---------- exportar planilha ----------
  function exportar() {
    carregar();
    const r = resumo(mesSel);
    const agora = new Date();
    const resumoAba = {
      nome: "Resumo", larguras: [34, 22, 40],
      linhas: [
        [{ v: "Organiza Aí — Relatório financeiro", s: "titulo" }],
        [{ v: "Gerado em " + agora.toLocaleString("pt-BR") + " · " + App.Dados.usuario.nome, s: "sub" }],
        [],
        [{ v: "Mês de referência", s: "cab" }, { v: nomeMes(r.mes), s: "cab" }, { v: "", s: "cab" }],
        ["Salário mensal", { v: r.salario, s: "moeda" }],
        ["Entradas extras", { v: r.extras, s: "moeda" }],
        [{ v: "Total recebido", s: "negrito" }, { v: r.recebido, s: "moedaNeg" }],
        ["Total separado nas categorias", { v: r.separado, s: "moeda" }, r.somaPct.toFixed(0) + "% do salário"],
        ["Total gasto no mês", { v: r.gasto, s: "moeda" }],
        [{ v: "Dinheiro restante", s: "negrito" }, { v: r.restante, s: "moedaNeg" }, "Recebido − gastos"],
      ],
    };
    const div = {
      nome: "Divisão", larguras: [30, 12, 18, 18, 18],
      linhas: [[{ v: "Divisão do salário — " + nomeMes(r.mes), s: "titulo" }], [],
        ["Categoria", "Porcentagem", "Destinado", "Gasto no mês", "Disponível"].map((t) => ({ v: t, s: "cab" }))]
        .concat(r.porCat.map((c) => [c.nome, { v: c.pct, s: "pct" }, { v: c.destinado, s: "moeda" }, { v: c.gasto, s: "moeda" }, { v: c.disponivel, s: "moeda" }]))
        .concat([[{ v: "Total", s: "negrito" }, { v: r.somaPct, s: "pct" }, { v: r.separado, s: "moedaNeg" }, { v: r.porCat.reduce((s, c) => s + c.gasto, 0), s: "moedaNeg" }, { v: r.porCat.reduce((s, c) => s + c.disponivel, 0), s: "moedaNeg" }]]),
    };
    const ordenadas = movs.slice().sort((a, b) => a.data.localeCompare(b.data));
    const movAba = {
      nome: "Movimentações", larguras: [14, 12, 26, 40, 16],
      linhas: [[{ v: "Histórico de movimentações", s: "titulo" }], [],
        ["Data", "Tipo", "Categoria", "Descrição", "Valor"].map((t) => ({ v: t, s: "cab" }))]
        .concat(ordenadas.map((m) => [App.dataCurta(m.data + "T00:00"), m.tipo === "saida" ? "Gasto" : "Entrada", m.tipo === "saida" ? nomeCat(m.categoriaId) : "—", m.descricao || "", { v: m.tipo === "saida" ? -m.valor : m.valor, s: "moeda" }]))
        .concat(ordenadas.length ? [] : [["Nenhuma movimentação registrada"]]),
    };
    const meses = Array.from(new Set(movs.map((m) => m.data.slice(0, 7)))).sort();
    const mesAba = {
      nome: "Por mês", larguras: [22, 18, 18, 18],
      linhas: [[{ v: "Resumo por mês", s: "titulo" }], [],
        ["Mês", "Entradas extras", "Gastos", "Saldo (com salário)"].map((t) => ({ v: t, s: "cab" }))]
        .concat(meses.map((m) => {
          const e = movs.filter((x) => x.tipo === "entrada" && x.data.slice(0, 7) === m).reduce((s, x) => s + x.valor, 0);
          const g = movs.filter((x) => x.tipo === "saida" && x.data.slice(0, 7) === m).reduce((s, x) => s + x.valor, 0);
          return [nomeMes(m), { v: e, s: "moeda" }, { v: g, s: "moeda" }, { v: r.salario + e - g, s: "moeda" }];
        })),
    };
    App.baixar(App.XLSX.gerar([resumoAba, div, movAba, mesAba]), "financeiro-" + App.hojeISO() + ".xlsx");
    App.toast("Planilha exportada");
  }

  App.paginas = App.paginas || {};
  App.paginas.salario = { titulo: "Salário", icone: "carteira", iniciar, mostrar, novaMov: () => editarMov(null), exportar };
  App.Salario = { resumo };
})(window.App);
