// =====================================================================
//  AGENDA — calendário mensal, compromissos com data, hora, descrição
//  e lembrete (aviso X minutos antes), concluir, editar e excluir.
//
//  Dados (por usuário), chave "lembretes" (nome antigo mantido):
//   [{ id, titulo, descricao, data: "AAAA-MM-DD", hora: "HH:MM" | "",
//      aviso: minutos antes (-1 = sem aviso), feito, avisado }]
// =====================================================================
(function (App) {
  "use strict";
  const { $, esc, icone } = App;

  const AVISOS = [[-1, "Sem lembrete"], [0, "Na hora"], [10, "10 minutos antes"], [30, "30 minutos antes"], [60, "1 hora antes"], [1440, "1 dia antes"]];
  const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  let el, lista, mesVisto, diaSel, filtro = "proximos";

  const carregar = () => (lista = App.Dados.ler("lembretes", []));
  const salvar = () => App.Dados.gravar("lembretes", lista);
  // momento do compromisso (sem hora = fim do dia, para não ficar "atrasado" de manhã)
  const momento = (l) => new Date(l.data + "T" + (l.hora || "23:59"));
  const momentoAviso = (l) => new Date(new Date(l.data + "T" + (l.hora || "08:00")).getTime() - Math.max(0, l.aviso) * 60000);
  const atrasado = (l) => !l.feito && momento(l) < new Date();
  const ordenar = (a, b) => momento(a) - momento(b);

  // próximos compromissos pendentes (usado também no dashboard)
  function proximos(n) {
    carregar();
    const agora = App.inicioDoDia(new Date());
    return lista.filter((l) => !l.feito && new Date(l.data + "T00:00") >= agora).sort(ordenar).slice(0, n || 5);
  }

  function iniciar(secao) {
    el = secao;
    const hoje = new Date();
    mesVisto = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
    diaSel = App.hojeISO();
    el.innerHTML = `
      <div class="pagTopo">
        <div><h1>Agenda</h1><p>Compromissos, tarefas e lembretes num só lugar</p></div>
        <div class="acoes"><span class="chip" id="aNotif"></span><button class="btn" id="aNovo">${icone("mais")}Novo compromisso</button></div>
      </div>
      <div class="grade grade-agenda">
        <section class="cartao">
          <div class="cartaoTopo calTopo">
            <button class="icBotao" id="aAnt" aria-label="Mês anterior">${icone("esq")}</button>
            <h2 id="aMes"></h2>
            <button class="icBotao" id="aProx" aria-label="Próximo mês">${icone("dir")}</button>
          </div>
          <div class="calendario" id="aCal"></div>
          <button class="btn fantasma mini" id="aHoje" style="margin-top:10px">Ir para hoje</button>
        </section>
        <section class="cartao">
          <div class="cartaoTopo"><h2 id="aDiaTitulo"></h2><button class="btn sec mini" id="aAddDia">${icone("mais", 16)}Adicionar</button></div>
          <div id="aDia"></div>
        </section>
      </div>
      <section class="cartao">
        <div class="cartaoTopo"><h2>${icone("relogio")}Compromissos</h2>
          <div class="segmento" id="aFiltro">
            <button data-f="proximos">Próximos</button><button data-f="atrasados">Atrasados</button><button data-f="feitos">Concluídos</button><button data-f="todos">Todos</button>
          </div></div>
        <div id="aLista"></div>
      </section>`;
    $("aNovo").onclick = () => editar(null, App.hojeISO());
    $("aAddDia").onclick = () => editar(null, diaSel);
    $("aAnt").onclick = () => { mesVisto.setMonth(mesVisto.getMonth() - 1); desenharCalendario(); };
    $("aProx").onclick = () => { mesVisto.setMonth(mesVisto.getMonth() + 1); desenharCalendario(); };
    $("aHoje").onclick = () => { const h = new Date(); mesVisto = new Date(h.getFullYear(), h.getMonth(), 1); diaSel = App.hojeISO(); desenhar(); };
    el.querySelectorAll("#aFiltro button").forEach((b) => (b.onclick = () => { filtro = b.dataset.f; desenharLista(); }));
    $("aNotif").onclick = pedirPermissao;
  }

  function mostrar() { carregar(); desenhar(); }
  function desenhar() { desenharCalendario(); desenharDia(); desenharLista(); atualizarNotif(); }

  function desenharCalendario() {
    $("aMes").textContent = App.MESES[mesVisto.getMonth()].replace(/^./, (c) => c.toUpperCase()) + " " + mesVisto.getFullYear();
    const inicio = new Date(mesVisto); inicio.setDate(1 - inicio.getDay());
    const hoje = App.hojeISO();
    let html = SEMANA.map((d) => '<span class="calSemana">' + d + "</span>").join("");
    for (let i = 0; i < 42; i++) {
      const d = new Date(inicio); d.setDate(inicio.getDate() + i);
      const iso = App.isoDia(d);
      const doDia = lista.filter((l) => l.data === iso);
      const pend = doDia.filter((l) => !l.feito).length;
      const cls = ["calDia", d.getMonth() !== mesVisto.getMonth() ? "fora" : "", iso === hoje ? "hoje" : "", iso === diaSel ? "sel" : "", doDia.length ? "tem" : ""].join(" ");
      html += '<button class="' + cls + '" data-d="' + iso + '" aria-label="' + App.dataLonga(d) + (doDia.length ? ", " + doDia.length + " compromisso(s)" : "") + '"><span>' + d.getDate() + "</span>" +
        (doDia.length ? '<i class="calPonto ' + (pend ? "" : "ok") + '"></i>' : "") + "</button>";
    }
    $("aCal").innerHTML = html;
    $("aCal").querySelectorAll(".calDia").forEach((b) => (b.onclick = () => {
      diaSel = b.dataset.d;
      const d = new Date(diaSel + "T00:00");
      if (d.getMonth() !== mesVisto.getMonth()) mesVisto = new Date(d.getFullYear(), d.getMonth(), 1);
      desenharCalendario(); desenharDia();
    }));
  }

  function desenharDia() {
    $("aDiaTitulo").textContent = App.diaRelativo(diaSel) === "Hoje" ? "Hoje, " + new Date(diaSel + "T00:00").toLocaleDateString("pt-BR", { day: "numeric", month: "long" }) : App.dataLonga(diaSel + "T00:00").replace(/^./, (c) => c.toUpperCase());
    const doDia = lista.filter((l) => l.data === diaSel).sort(ordenar);
    const caixa = $("aDia");
    caixa.innerHTML = "";
    if (!doDia.length) { caixa.innerHTML = '<div class="vazio">' + icone("calendario", 28) + "<p>Nada marcado para este dia.</p></div>"; return; }
    doDia.forEach((l) => caixa.appendChild(itemEl(l, false)));
  }

  function desenharLista() {
    el.querySelectorAll("#aFiltro button").forEach((b) => b.classList.toggle("ativo", b.dataset.f === filtro));
    const hoje = App.inicioDoDia(new Date());
    let itens;
    if (filtro === "proximos") itens = lista.filter((l) => !l.feito && !atrasado(l) && new Date(l.data + "T00:00") >= hoje).sort(ordenar);
    else if (filtro === "atrasados") itens = lista.filter(atrasado).sort(ordenar);
    else if (filtro === "feitos") itens = lista.filter((l) => l.feito).sort((a, b) => ordenar(b, a));
    else itens = lista.slice().sort(ordenar);
    const nAtr = lista.filter(atrasado).length;
    const bAtr = el.querySelector('#aFiltro [data-f="atrasados"]');
    bAtr.innerHTML = "Atrasados" + (nAtr ? ' <span class="contaBolha">' + nAtr + "</span>" : "");
    const caixa = $("aLista");
    caixa.innerHTML = "";
    if (!itens.length) {
      const txt = { proximos: "Nenhum compromisso pela frente. Que tal planejar algo?", atrasados: "Nada atrasado. Tudo em dia!", feitos: "Nenhum compromisso concluído ainda.", todos: "Sua agenda está vazia." }[filtro];
      caixa.innerHTML = '<div class="vazio">' + icone("check", 28) + "<p>" + txt + "</p></div>";
      return;
    }
    let ultimo = "";
    itens.slice(0, 150).forEach((l) => {
      if (l.data !== ultimo) { ultimo = l.data; const g = document.createElement("div"); g.className = "grupoTitulo"; g.textContent = App.diaRelativo(l.data) + " · " + App.dataCurta(l.data + "T00:00"); caixa.appendChild(g); }
      caixa.appendChild(itemEl(l, true));
    });
  }

  // um compromisso na lista (com concluir, editar e excluir)
  function itemEl(l) {
    const it = document.createElement("div");
    const atr = atrasado(l);
    it.className = "item compromisso" + (l.feito ? " feito" : atr ? " atrasado" : "");
    const aviso = l.aviso >= 0 && !l.feito ? '<span class="tag">' + icone("sino", 13) + (AVISOS.find((a) => a[0] === l.aviso) || [0, ""])[1] + "</span>" : "";
    it.innerHTML = '<button class="marcar" role="checkbox" aria-checked="' + !!l.feito + '" aria-label="Marcar como concluído">' + icone("check", 16) + "</button>" +
      '<div class="itemInfo"><b>' + esc(l.titulo) + "</b>" + (l.descricao ? '<p class="desc">' + esc(l.descricao) + "</p>" : "") +
      "<small>" + (atr ? '<span class="txtRuim">Atrasado · </span>' : "") + (l.hora ? icone("relogio", 13) + " " + l.hora : "Dia todo") + " " + aviso + "</small></div>" +
      '<div class="itemAcoes"><button class="icBotao" title="Editar" aria-label="Editar">' + icone("lapis", 17) + '</button><button class="icBotao perigo" title="Excluir" aria-label="Excluir">' + icone("lixo", 17) + "</button></div>";
    it.querySelector(".marcar").onclick = () => {
      carregar();
      const x = lista.find((y) => y.id === l.id);   // pega a versão mais recente salva
      if (!x) return;
      x.feito = !x.feito; salvar(); App.atualizarPagina();
      App.toast(x.feito ? "Concluído!" : "Marcado como pendente");
    };
    const [ed, ex] = it.querySelectorAll(".itemAcoes button");
    ed.onclick = () => editar(l);
    ex.onclick = async () => {
      if (!(await App.confirmar("Excluir compromisso?", "\"" + l.titulo + "\" será apagado da agenda."))) return;
      carregar(); lista = lista.filter((x) => x.id !== l.id); salvar(); App.atualizarPagina(); App.toast("Compromisso excluído");
    };
    return it;
  }

  // ---------- janela de novo/editar ----------
  function editar(l, dataPadrao) {
    carregar();
    const novo = !l;
    l = l || { titulo: "", descricao: "", data: dataPadrao || App.hojeISO(), hora: "", aviso: 0, feito: false };
    const corpo = `
      <label class="campo"><span>Título</span><input id="cTitulo" maxlength="100" placeholder="Ex.: Consulta no dentista" value="${esc(l.titulo)}"></label>
      <label class="campo"><span>Descrição <em>(opcional)</em></span><textarea id="cDesc" rows="3" maxlength="500" placeholder="Endereço, o que levar, observações...">${esc(l.descricao)}</textarea></label>
      <div class="grade grade-2 justo">
        <label class="campo"><span>Data</span><input id="cData" type="date" value="${l.data}"></label>
        <label class="campo"><span>Horário <em>(opcional)</em></span><input id="cHora" type="time" value="${l.hora}"></label>
      </div>
      <label class="campo"><span>Lembrete</span><select id="cAviso">${AVISOS.map((a) => '<option value="' + a[0] + '"' + (a[0] === l.aviso ? " selected" : "") + ">" + a[1] + "</option>").join("")}</select></label>
      <small class="suave" id="cDica">Sem horário, o lembrete toca às 08:00 do dia.</small>
      ${novo ? "" : '<label class="check"><input type="checkbox" id="cFeito"' + (l.feito ? " checked" : "") + "> Concluído</label>"}
      <div class="msgErro" id="cErro"></div>`;
    const j = App.modal({
      titulo: novo ? "Novo compromisso" : "Editar compromisso", corpo, largura: 500,
      botoes: [{ texto: "Cancelar", classe: "sec", acao: () => {} }, { texto: icone("check", 18) + "Salvar", acao: salvarJanela }],
    });
    const q = (s) => j.corpo.querySelector(s);
    const dica = () => (q("#cDica").style.display = !q("#cHora").value && q("#cAviso").value !== "-1" ? "" : "none");
    q("#cHora").oninput = dica; q("#cAviso").onchange = dica; dica();
    q("#cTitulo").addEventListener("keydown", (e) => { if (e.key === "Enter") j.fundo.querySelector(".modalRodape .btn:last-child").click(); });
    function salvarJanela() {
      const titulo = q("#cTitulo").value.trim();
      if (!titulo) { q("#cErro").textContent = "Dê um título ao compromisso."; q("#cTitulo").focus(); return false; }
      if (!q("#cData").value) { q("#cErro").textContent = "Escolha a data."; return false; }
      const dados = { titulo, descricao: q("#cDesc").value.trim(), data: q("#cData").value, hora: q("#cHora").value, aviso: Number(q("#cAviso").value), feito: q("#cFeito") ? q("#cFeito").checked : false };
      carregar();
      if (novo) lista.push(Object.assign({ id: App.novoId(), avisado: false }, dados));
      else {
        const alvo = lista.find((x) => x.id === l.id);
        const mudouHorario = alvo.data !== dados.data || alvo.hora !== dados.hora || alvo.aviso !== dados.aviso;
        Object.assign(alvo, dados, mudouHorario ? { avisado: false } : {});
      }
      salvar();
      diaSel = dados.data;
      const d = new Date(dados.data + "T00:00"); mesVisto = new Date(d.getFullYear(), d.getMonth(), 1);
      if (dados.aviso >= 0) pedirPermissao();
      App.atualizarPagina();
      App.toast(novo ? "Compromisso salvo" : "Compromisso atualizado");
    }
  }

  // ---------- lembretes (notificação + som + janela) ----------
  function pedirPermissao() {
    if ("Notification" in window && Notification.permission === "default") Notification.requestPermission().then(atualizarNotif);
    atualizarNotif();
  }
  function atualizarNotif() {
    const c = $("aNotif");
    if (!c) return;
    const p = "Notification" in window ? Notification.permission : "nenhuma";
    c.innerHTML = icone("sino", 15) + (p === "granted" ? "Notificações ativas" : p === "denied" ? "Notificações bloqueadas" : p === "default" ? "Ativar notificações" : "Avisos só na tela");
    c.className = "chip " + (p === "granted" ? "bom" : p === "default" ? "clicavel" : "");
    c.title = p === "denied" ? "Libere as notificações nas configurações do navegador. Os avisos continuam aparecendo na tela." : "Os lembretes tocam com a página aberta.";
  }
  function bip() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.22, 0.44].forEach((t) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 880; g.gain.value = 0.12; o.connect(g); g.connect(ctx.destination); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.14); });
    } catch (e) { /* sem som */ }
  }
  // roda a cada 20 s em qualquer página do app
  function verificar() {
    carregar();
    const agora = new Date();
    const disparar = lista.filter((l) => !l.feito && !l.avisado && l.aviso >= 0 && momentoAviso(l) <= agora);
    if (!disparar.length) return;
    disparar.forEach((l) => (l.avisado = true));
    salvar();
    bip();
    disparar.forEach((l) => {
      const quando = App.diaRelativo(l.data) + (l.hora ? " às " + l.hora : "");
      if ("Notification" in window && Notification.permission === "granted") { try { new Notification("Lembrete: " + l.titulo, { body: quando + (l.descricao ? "\n" + l.descricao : "") }); } catch (e) { /* alguns celulares exigem service worker */ } }
      App.modal({
        titulo: "Lembrete", largura: 420,
        corpo: '<div class="lembreteAviso">' + icone("sino", 30) + "<div><b>" + esc(l.titulo) + "</b><p class='suave'>" + esc(quando) + "</p>" + (l.descricao ? "<p>" + esc(l.descricao) + "</p>" : "") + "</div></div>",
        botoes: [{ texto: "Ok", classe: "sec", acao: () => {} }, { texto: icone("check", 18) + "Concluir", acao: () => { carregar(); const x = lista.find((y) => y.id === l.id); if (x) { x.feito = true; salvar(); App.atualizarPagina(); } } }],
      });
    });
    App.atualizarPagina();
  }

  App.paginas = App.paginas || {};
  App.paginas.agenda = { titulo: "Agenda", icone: "calendario", iniciar, mostrar, novo: () => editar(null, App.hojeISO()) };
  App.Agenda = { proximos, verificar, atrasados: () => (carregar(), lista.filter(atrasado).length) };
})(window.App);
