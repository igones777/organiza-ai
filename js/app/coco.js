// =====================================================================
//  CONTADOR DE COCÔ — registro com data/hora automáticas, observações,
//  estatísticas, gráfico por dia/semana/mês, edição e exclusão.
//
//  Dados (por usuário), chave "cocos": [{ id, ts (milissegundos), obs }]
//  As fotos de cada registro ficam na galeria (IndexedDB), ligadas pelo id.
// =====================================================================
(function (App) {
  "use strict";
  const { $, esc, icone } = App;
  const DIA = 86400000;
  let el, regs, visao = "dia", periodo = "7";

  const carregar = () => (regs = App.Dados.ler("cocos", []).filter((r) => r && r.ts).sort((a, b) => b.ts - a.ts));
  const salvar = () => App.Dados.gravar("cocos", regs);
  const hora = (ts) => new Date(ts).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  function inicioSemana(d) { d = App.inicioDoDia(d); d.setDate(d.getDate() - d.getDay()); return d; }

  function estatisticas() {
    carregar();
    const hoje = App.inicioDoDia(new Date()).getTime();
    const sete = hoje - 6 * DIA;
    const mes = new Date(); mes.setDate(1); mes.setHours(0, 0, 0, 0);
    const primeiro = regs.length ? Math.min(...regs.map((r) => r.ts)) : Date.now();
    const dias = Math.max(1, Math.ceil((Date.now() - App.inicioDoDia(primeiro).getTime()) / DIA));
    return {
      total: regs.length,
      hoje: regs.filter((r) => r.ts >= hoje).length,
      semana: regs.filter((r) => r.ts >= sete).length,
      mes: regs.filter((r) => r.ts >= mes.getTime()).length,
      media: regs.length ? regs.length / dias : 0,
      ultimo: regs[0] || null,
    };
  }

  function iniciar(secao) {
    el = secao;
    el.innerHTML = `
      <div class="pagTopo">
        <div><h1>Contador de Cocô</h1><p>Porque saúde também é estatística</p></div>
        <div class="acoes"><a class="btn sec" href="#galeria">${icone("imagem")}Galeria de fotos</a></div>
      </div>
      <div class="grade grade-coco">
        <section class="cartao destaqueCoco">
          <button class="botaoRegistrar" id="kRegistrar" aria-label="Registrar agora">
            <span class="anel"></span>${icone("coco", 54)}<b>Registrar</b>
          </button>
          <p class="suave" id="kUltimo"></p>
          <div class="kpis kpis-mini" id="kNumeros"></div>
        </section>
        <section class="cartao">
          <div class="cartaoTopo"><h2>${icone("sobe")}Frequência</h2>
            <div class="segmento" id="kVisao"><button data-v="dia">Dia</button><button data-v="semana">Semana</button><button data-v="mes">Mês</button></div></div>
          <div id="kGrafico" class="graficoCaixa"></div>
        </section>
      </div>
      <section class="cartao">
        <div class="cartaoTopo"><h2>${icone("nota")}Histórico</h2>
          <div class="segmento" id="kPeriodo"><button data-p="1">Hoje</button><button data-p="7">7 dias</button><button data-p="30">30 dias</button><button data-p="tudo">Tudo</button></div></div>
        <div id="kLista"></div>
      </section>`;
    $("kRegistrar").onclick = registrar;
    el.querySelectorAll("#kVisao button").forEach((b) => (b.onclick = () => { visao = b.dataset.v; desenharGrafico(); }));
    el.querySelectorAll("#kPeriodo button").forEach((b) => (b.onclick = () => { periodo = b.dataset.p; desenharLista(); }));
  }

  function mostrar() { carregar(); desenhar(); }
  function desenhar() { desenharNumeros(); desenharGrafico(); desenharLista(); }

  const FRASES = ["Missão cumprida!", "Mais leve agora", "Registrado com sucesso", "O intestino agradece"];
  function registrar() {
    carregar();
    const r = { id: App.novoId(), ts: Date.now(), obs: "" };
    regs.unshift(r);
    salvar();
    App.atualizarPagina();
    const b = $("kRegistrar"); if (b) { b.classList.remove("pulsa"); void b.offsetWidth; b.classList.add("pulsa"); }
    // aviso com atalho para completar o registro (observação/foto)
    const t = $("toast");
    App.toast(FRASES[Math.floor(Math.random() * FRASES.length)]);
    const link = document.createElement("button");
    link.className = "toastAcao"; link.textContent = "Adicionar detalhes";
    link.onclick = () => { t.className = "toast"; editar(r.id); };
    t.appendChild(link);
    clearTimeout(App.toast.t);
    App.toast.t = setTimeout(() => (t.className = "toast"), 5000);   // mais tempo para clicar
    return r;
  }

  function desenharNumeros() {
    const e = estatisticas();
    $("kUltimo").textContent = e.ultimo ? "Último: " + App.diaRelativo(App.isoDia(e.ultimo.ts)).toLowerCase() + " às " + hora(e.ultimo.ts) : "Nenhum registro ainda — toque para começar";
    const n = (v, r) => '<div class="kpiMini"><b>' + v + "</b><span>" + r + "</span></div>";
    $("kNumeros").innerHTML = n(e.hoje, "hoje") + n(e.semana, "7 dias") + n(e.mes, "no mês") + n(e.total, "total") + n(e.media.toFixed(1).replace(".", ","), "média/dia");
  }

  function desenharGrafico() {
    el.querySelectorAll("#kVisao button").forEach((b) => b.classList.toggle("ativo", b.dataset.v === visao));
    const dados = [];
    const conta = (ini, fim) => regs.filter((r) => r.ts >= ini && r.ts < fim).length;
    if (visao === "dia") {
      for (let i = 13; i >= 0; i--) {
        const d = App.inicioDoDia(new Date()); d.setDate(d.getDate() - i);
        const f = new Date(d); f.setDate(f.getDate() + 1);
        const v = conta(d.getTime(), f.getTime());
        dados.push({ rotulo: i === 0 ? "hoje" : String(d.getDate()), valor: v, dica: "<b>" + App.dataLonga(d) + "</b><br>" + v + " registro(s)" });
      }
    } else if (visao === "semana") {
      for (let i = 7; i >= 0; i--) {
        const d = inicioSemana(new Date()); d.setDate(d.getDate() - 7 * i);
        const f = new Date(d); f.setDate(f.getDate() + 7);
        const v = conta(d.getTime(), f.getTime());
        const fimTxt = new Date(f.getTime() - DIA);
        dados.push({ rotulo: d.getDate() + "/" + (d.getMonth() + 1), valor: v, dica: "<b>Semana de " + App.dataCurta(d).slice(0, 5) + " a " + App.dataCurta(fimTxt).slice(0, 5) + "</b><br>" + v + " registro(s)" });
      }
    } else {
      for (let i = 5; i >= 0; i--) {
        const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); d.setMonth(d.getMonth() - i);
        const f = new Date(d); f.setMonth(f.getMonth() + 1);
        const v = conta(d.getTime(), f.getTime());
        dados.push({ rotulo: App.MESES[d.getMonth()].slice(0, 3), valor: v, dica: "<b>" + App.MESES[d.getMonth()] + " de " + d.getFullYear() + "</b><br>" + v + " registro(s)" });
      }
    }
    App.Graficos.barras($("kGrafico"), { dados, cor: App.CORES[0], inteiro: true, formato: (n) => String(Math.round(n)), vazio: "Os registros aparecem aqui" });
  }

  async function desenharLista() {
    el.querySelectorAll("#kPeriodo button").forEach((b) => b.classList.toggle("ativo", b.dataset.p === periodo));
    const corte = periodo === "tudo" ? 0 : App.inicioDoDia(new Date()).getTime() - (Number(periodo) - 1) * DIA;
    const itens = regs.filter((r) => r.ts >= corte);
    const caixa = $("kLista");
    if (!itens.length) { caixa.innerHTML = '<div class="vazio">' + icone("coco", 30) + "<p>Nenhum registro neste período.</p></div>"; return; }
    // fotos por registro (para mostrar miniaturas)
    let fotos = [];
    try { fotos = await App.Fotos.listar(); } catch (e) { /* sem fotos */ }
    caixa.innerHTML = "";
    let dia = "";
    itens.slice(0, 300).forEach((r) => {
      const iso = App.isoDia(r.ts);
      if (iso !== dia) {
        dia = iso;
        const qtd = itens.filter((x) => App.isoDia(x.ts) === iso).length;
        const g = document.createElement("div"); g.className = "grupoTitulo";
        g.innerHTML = esc(App.diaRelativo(iso) + " · " + App.dataCurta(r.ts)) + '<span class="contaBolha">' + qtd + "</span>";
        caixa.appendChild(g);
      }
      const minhas = fotos.filter((f) => f.registroId === r.id);
      const it = document.createElement("div");
      it.className = "item";
      it.innerHTML = '<div class="itemIc">' + icone("coco", 18) + '</div><div class="itemInfo"><b>' + hora(r.ts) + "</b>" +
        (r.obs ? '<p class="desc">' + esc(r.obs) + "</p>" : '<small class="suave">Sem observações</small>') +
        (minhas.length ? '<div class="miniFotos">' + minhas.slice(0, 4).map((f) => '<img alt="Foto do registro" data-f="' + f.id + '" src="' + App.urlMini(f) + '">').join("") + (minhas.length > 4 ? "<span>+" + (minhas.length - 4) + "</span>" : "") + "</div>" : "") +
        '</div><div class="itemAcoes"><button class="icBotao" title="Editar" aria-label="Editar">' + icone("lapis", 17) + '</button><button class="icBotao perigo" title="Excluir" aria-label="Excluir">' + icone("lixo", 17) + "</button></div>";
      it.querySelectorAll(".miniFotos img").forEach((img) => (img.onclick = () => App.Galeria.abrir(img.dataset.f)));
      const [ed, ex] = it.querySelectorAll(".itemAcoes button");
      ed.onclick = () => editar(r.id);
      ex.onclick = () => excluir(r.id, minhas.length);
      caixa.appendChild(it);
    });
  }

  async function excluir(id, nFotos) {
    const txt = "O registro será apagado" + (nFotos ? " junto com " + nFotos + " foto(s) dele." : ".");
    if (!(await App.confirmar("Excluir registro?", txt))) return;
    carregar();
    regs = regs.filter((r) => r.id !== id);
    salvar();
    if (nFotos) await App.Fotos.excluirDoRegistro(id);
    App.atualizarPagina();
    App.toast("Registro excluído");
  }

  // ---------- janela de editar (data, hora, observações, fotos) ----------
  function editar(id) {
    carregar();
    const r = regs.find((x) => x.id === id);
    if (!r) return;
    const corpo = `
      <div class="grade grade-2 justo">
        <label class="campo"><span>Data</span><input id="eData" type="date" value="${App.isoDia(r.ts)}"></label>
        <label class="campo"><span>Horário</span><input id="eHora" type="time" value="${App.isoHora(r.ts)}"></label>
      </div>
      <label class="campo"><span>Observações</span><textarea id="eObs" rows="3" maxlength="500" placeholder="Como foi? Consistência, cor, algo diferente...">${esc(r.obs)}</textarea></label>
      <div class="campo"><span>Fotos deste registro</span>
        <div class="fotosRegistro" id="eFotos"></div>
        <div class="linhaBotoes">
          <button class="btn sec mini" id="eCam" type="button">${icone("camera", 16)}Tirar foto</button>
          <button class="btn sec mini" id="eArq" type="button">${icone("imagem", 16)}Da galeria</button>
        </div>
        <small class="suave">${icone("cadeado", 13)} As fotos ficam só neste aparelho, na sua conta.</small>
      </div>
      <div class="msgErro" id="eErro"></div>`;
    const j = App.modal({
      titulo: "Registro de " + App.dataCurta(r.ts) + " às " + hora(r.ts), corpo, largura: 520,
      botoes: [{ texto: "Cancelar", classe: "sec", acao: () => {} }, { texto: icone("check", 18) + "Salvar", acao: salvarJanela }],
      aoFechar: () => App.atualizarPagina(),
    });
    const q = (s) => j.corpo.querySelector(s);
    async function pintarFotos() {
      const minhas = (await App.Fotos.listar()).filter((f) => f.registroId === r.id);
      q("#eFotos").innerHTML = minhas.length ? minhas.map((f) => '<div class="fotoMini"><img alt="Foto" src="' + App.urlMini(f) + '" data-f="' + f.id + '"><button type="button" class="icBotao perigo" data-x="' + f.id + '" aria-label="Excluir foto">' + icone("x", 14) + "</button></div>").join("") : '<small class="suave">Nenhuma foto.</small>';
      q("#eFotos").querySelectorAll("img").forEach((img) => (img.onclick = () => App.Galeria.abrir(img.dataset.f)));
      q("#eFotos").querySelectorAll("[data-x]").forEach((b) => (b.onclick = async () => {
        if (!(await App.confirmar("Excluir foto?", "A foto será apagada permanentemente."))) return;
        await App.Fotos.excluir(b.dataset.x); pintarFotos(); App.toast("Foto excluída");
      }));
    }
    const adicionar = async (modo) => {
      const salva = await App.Galeria.novaFoto({ registroId: r.id, modo });
      if (salva) pintarFotos();
    };
    q("#eCam").onclick = () => adicionar("camera");
    q("#eArq").onclick = () => adicionar("arquivo");
    pintarFotos();
    function salvarJanela() {
      const d = q("#eData").value, h = q("#eHora").value;
      if (!d || !h) { q("#eErro").textContent = "Preencha data e horário."; return false; }
      const ts = new Date(d + "T" + h).getTime();
      if (ts > Date.now() + 60000) { q("#eErro").textContent = "O horário não pode estar no futuro."; return false; }
      carregar();
      const alvo = regs.find((x) => x.id === r.id);
      if (alvo) { alvo.ts = ts; alvo.obs = q("#eObs").value.trim(); salvar(); }
      App.toast("Registro atualizado");
    }
  }

  // lista para escolher a qual registro uma foto pertence
  function opcoesRegistros() {
    carregar();
    return regs.slice(0, 60).map((r) => ({ id: r.id, texto: App.dataCurta(r.ts) + " às " + hora(r.ts) + (r.obs ? " — " + r.obs.slice(0, 30) : "") }));
  }

  App.paginas = App.paginas || {};
  App.paginas.coco = { titulo: "Contador de Cocô", icone: "coco", iniciar, mostrar };
  App.Coco = { estatisticas, registrar, editar, opcoesRegistros, pegar: (id) => (carregar(), regs.find((r) => r.id === id)) };
})(window.App);
