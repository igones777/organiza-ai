// =====================================================================
//  GALERIA DE FOTOS DO CONTADOR
//  • Tirar foto (câmera) ou escolher da galeria do aparelho
//  • Cada foto fica ligada a um registro do contador
//  • Miniaturas organizadas por data, visualizador em tela cheia,
//    observações e exclusão individual
//  Privacidade: as fotos ficam no IndexedDB deste navegador, marcadas
//  com o id da conta; nunca são enviadas para a internet.
// =====================================================================
(function (App) {
  "use strict";
  const { $, esc, icone } = App;
  let el, fotos = [], filtroMes = "todos";

  // endereço temporário da miniatura (guardado para não recriar)
  const cacheMini = new Map();
  App.urlMini = (f) => {
    if (!cacheMini.has(f.id)) cacheMini.set(f.id, URL.createObjectURL(f.miniatura || f.imagem));
    return cacheMini.get(f.id);
  };
  const esquecerMini = (id) => { if (cacheMini.has(id)) { URL.revokeObjectURL(cacheMini.get(id)); cacheMini.delete(id); } };
  const celular = () => matchMedia("(pointer:coarse)").matches;

  // ---------- escolher/capturar imagem ----------
  // Precisa ser chamado direto do clique (o navegador exige um gesto do usuário).
  function escolher(modo) {
    if (modo === "camera" && !celular() && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) return cameraNoComputador();
    return new Promise((ok) => {
      const inp = document.createElement("input");
      inp.type = "file";
      inp.accept = "image/*";
      if (modo === "camera") inp.setAttribute("capture", "environment");   // no celular abre a câmera
      inp.onchange = () => ok(inp.files[0] || null);
      inp.addEventListener("cancel", () => ok(null));
      inp.click();
    });
  }

  // no computador: mostra a webcam numa janela e tira a foto
  function cameraNoComputador() {
    return new Promise((ok) => {
      let fluxo = null, resolvido = false;
      const fim = (v) => { if (resolvido) return; resolvido = true; if (fluxo) fluxo.getTracks().forEach((t) => t.stop()); ok(v); };
      const j = App.modal({
        titulo: "Tirar foto", largura: 640,
        corpo: '<div class="camera"><video autoplay playsinline muted></video><p class="suave" id="camMsg">Abrindo a câmera…</p></div>',
        aoFechar: () => fim(null),
        botoes: [
          { texto: icone("imagem", 18) + "Escolher arquivo", classe: "sec", acao: async (fechar) => { const f = await escolher("arquivo"); fim(f); fechar(); return false; } },
          { texto: icone("camera", 18) + "Capturar", acao: () => {
            const v = j.corpo.querySelector("video");
            if (!v.videoWidth) { App.toast("A câmera ainda não está pronta", "erro"); return false; }
            const c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight;
            c.getContext("2d").drawImage(v, 0, 0);
            return new Promise((pronto) => c.toBlob((b) => { fim(b); pronto(); }, "image/jpeg", 0.92));
          } },
        ],
      });
      navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }).then((s) => {
        fluxo = s;
        if (resolvido) return fim(null);
        j.corpo.querySelector("video").srcObject = s;
        j.corpo.querySelector("#camMsg").textContent = "";
      }).catch(() => {
        const m = j.corpo.querySelector("#camMsg");
        if (m) m.textContent = "Não consegui acessar a câmera (permissão negada ou sem câmera). Use \"Escolher arquivo\".";
      });
    });
  }

  /**
   * Fluxo completo de adicionar foto: escolher → pré-visualizar →
   * ligar a um registro → observação → salvar.
   * op = { registroId (opcional), modo: "camera" | "arquivo" }. Devolve a foto salva ou null.
   */
  async function novaFoto(op) {
    const arquivo = await escolher(op.modo);
    if (!arquivo) return null;
    if (arquivo.type && !/^image\//.test(arquivo.type)) { App.toast("Escolha um arquivo de imagem", "erro"); return null; }
    let preparada;
    try { preparada = await App.Fotos.preparar(arquivo); } catch (e) { App.toast(e.message, "erro"); return null; }
    const previa = URL.createObjectURL(preparada.miniatura);
    const opcoes = App.Coco.opcoesRegistros();
    if (op.registroId && !opcoes.some((o) => o.id === op.registroId)) {
      const r = App.Coco.pegar(op.registroId);
      if (r) opcoes.unshift({ id: r.id, texto: App.dataCurta(r.ts) + " às " + App.isoHora(r.ts) });
    }
    return new Promise((ok) => {
      let salva = null;
      const corpo = `
        <div class="previa"><img alt="Pré-visualização" src="${previa}"></div>
        <label class="campo"><span>Registro do contador</span>
          <select id="fReg">
            ${op.registroId ? "" : '<option value="__novo">Criar um registro agora</option>'}
            ${opcoes.map((o) => '<option value="' + o.id + '"' + (o.id === op.registroId ? " selected" : "") + ">" + esc(o.texto) + "</option>").join("")}
          </select></label>
        <label class="campo"><span>Observação <em>(opcional)</em></span><textarea id="fObs" rows="2" maxlength="300" placeholder="Algo para lembrar sobre esta foto"></textarea></label>
        <small class="suave">${icone("cadeado", 13)} Privada: fica só neste aparelho, na sua conta.</small>`;
      App.modal({
        titulo: "Salvar foto", corpo, largura: 460,
        aoFechar: () => { URL.revokeObjectURL(previa); ok(salva); },
        botoes: [{ texto: "Cancelar", classe: "sec", acao: () => {} }, {
          texto: icone("check", 18) + "Salvar foto", acao: async () => {
            const sel = document.getElementById("fReg").value;
            const reg = sel === "__novo" ? App.Coco.registrar() : App.Coco.pegar(sel);
            try {
              salva = await App.Fotos.salvar({ id: App.novoId(), registroId: reg.id, ts: reg.ts, criadoEm: Date.now(), obs: document.getElementById("fObs").value.trim(), imagem: preparada.imagem, miniatura: preparada.miniatura });
              App.toast("Foto salva na galeria");
              App.atualizarPagina();
            } catch (e) { App.toast("Não foi possível salvar a foto (pouco espaço?)", "erro"); return false; }
          },
        }],
      });
    });
  }

  // ---------- visualizador em tela cheia ----------
  async function abrir(id) {
    const lista = await App.Fotos.listar();
    let i = lista.findIndex((f) => f.id === id);
    if (i < 0) return;
    const caixa = document.createElement("div");
    caixa.className = "visor";
    caixa.innerHTML = `
      <div class="visorTopo"><div id="vInfo"></div>
        <div class="acoes">
          <button class="icBotao" id="vReg" title="Abrir registro" aria-label="Abrir registro">${icone("nota")}</button>
          <button class="icBotao perigo" id="vExc" title="Excluir foto" aria-label="Excluir foto">${icone("lixo")}</button>
          <button class="icBotao" id="vFechar" title="Fechar" aria-label="Fechar">${icone("x")}</button>
        </div></div>
      <div class="visorImg"><button class="visorSeta esq" aria-label="Anterior">${icone("esq", 28)}</button><img alt="Foto"><button class="visorSeta dir" aria-label="Próxima">${icone("dir", 28)}</button></div>
      <div class="visorObs"><textarea rows="2" maxlength="300" placeholder="Adicionar observação…" aria-label="Observação"></textarea><button class="btn mini">Salvar</button></div>`;
    document.body.appendChild(caixa);
    const img = caixa.querySelector("img"), obs = caixa.querySelector("textarea");
    let url = null;
    const pintar = () => {
      const f = lista[i];
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(f.imagem);
      img.src = url;
      obs.value = f.obs || "";
      caixa.querySelector("#vInfo").innerHTML = "<b>" + esc(App.dataLonga(f.ts).replace(/^./, (c) => c.toUpperCase())) + "</b><small>" + new Date(f.ts).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) + " · " + (i + 1) + " de " + lista.length + "</small>";
      caixa.querySelector(".esq").style.visibility = i > 0 ? "" : "hidden";
      caixa.querySelector(".dir").style.visibility = i < lista.length - 1 ? "" : "hidden";
    };
    const fechar = () => {
      if (!caixa.isConnected) return;
      if (url) URL.revokeObjectURL(url);
      caixa.remove();
      document.removeEventListener("keydown", tecla);
      window.removeEventListener("hashchange", fechar);
      App.atualizarPagina();
    };
    window.addEventListener("hashchange", fechar);   // botão "voltar" / trocar de página fecha o visor
    const tecla = (e) => {
      if (document.querySelector(".modalFundo")) return;
      if (e.key === "Escape") fechar();
      if (e.target === obs) return;
      if (e.key === "ArrowLeft" && i > 0) { i--; pintar(); }
      if (e.key === "ArrowRight" && i < lista.length - 1) { i++; pintar(); }
    };
    document.addEventListener("keydown", tecla);
    caixa.querySelector(".esq").onclick = () => { if (i > 0) { i--; pintar(); } };
    caixa.querySelector(".dir").onclick = () => { if (i < lista.length - 1) { i++; pintar(); } };
    caixa.querySelector("#vFechar").onclick = fechar;
    caixa.querySelector(".visorImg").addEventListener("click", (e) => { if (e.target.classList.contains("visorImg")) fechar(); });
    caixa.querySelector(".visorObs .btn").onclick = async () => {
      lista[i].obs = obs.value.trim();
      await App.Fotos.salvar(lista[i]);
      App.toast("Observação salva");
    };
    caixa.querySelector("#vReg").onclick = () => {
      const reg = App.Coco.pegar(lista[i].registroId);
      if (!reg) return App.toast("O registro desta foto foi apagado", "erro");
      fechar();
      if (location.hash !== "#coco") { location.hash = "#coco"; setTimeout(() => App.Coco.editar(reg.id), 50); }
      else App.Coco.editar(reg.id);
    };
    caixa.querySelector("#vExc").onclick = async () => {
      if (!(await App.confirmar("Excluir foto?", "A foto será apagada permanentemente."))) return;
      const id = lista[i].id;
      await App.Fotos.excluir(id); esquecerMini(id);
      lista.splice(i, 1);
      App.toast("Foto excluída");
      if (!lista.length) return fechar();
      i = Math.min(i, lista.length - 1); pintar();
    };
    // deslizar o dedo para trocar de foto
    let x0 = null;
    img.addEventListener("touchstart", (e) => (x0 = e.touches[0].clientX), { passive: true });
    img.addEventListener("touchend", (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (dx > 50 && i > 0) { i--; pintar(); } else if (dx < -50 && i < lista.length - 1) { i++; pintar(); }
    });
    pintar();
  }

  // ---------- página da galeria ----------
  function iniciar(secao) {
    el = secao;
    el.innerHTML = `
      <div class="pagTopo">
        <div><h1>Galeria</h1><p>Fotos dos registros do contador, organizadas por data</p></div>
        <div class="acoes">
          <button class="btn sec" id="gArq">${icone("imagem")}Da galeria</button>
          <button class="btn" id="gCam">${icone("camera")}Tirar foto</button>
        </div>
      </div>
      <div class="aviso privacidade">${icone("cadeado", 18)}<span>Suas fotos são privadas: ficam guardadas só neste aparelho, dentro da sua conta, e não são enviadas para a internet. <b id="gEspaco"></b></span></div>
      <section class="cartao">
        <div class="cartaoTopo"><h2 id="gTotal">${icone("imagem")}Fotos</h2><select id="gMes" class="selMini" aria-label="Filtrar por mês"></select></div>
        <div id="gGrade"></div>
      </section>`;
    $("gCam").onclick = () => novaFoto({ modo: "camera" });
    $("gArq").onclick = () => novaFoto({ modo: "arquivo" });
    $("gMes").onchange = () => { filtroMes = $("gMes").value; desenharGrade(); };
  }

  async function mostrar() {
    try { fotos = await App.Fotos.listar(); }
    catch (e) { $("gGrade").innerHTML = '<div class="vazio">' + esc(e.message) + "</div>"; return; }
    const meses = Array.from(new Set(fotos.map((f) => App.isoDia(f.ts).slice(0, 7))));
    if (filtroMes !== "todos" && !meses.includes(filtroMes)) filtroMes = "todos";
    $("gMes").innerHTML = '<option value="todos">Todas as datas</option>' + meses.map((m) => '<option value="' + m + '"' + (m === filtroMes ? " selected" : "") + ">" + App.MESES[m.slice(5) - 1] + " de " + m.slice(0, 4) + "</option>").join("");
    $("gTotal").innerHTML = icone("imagem") + fotos.length + (fotos.length === 1 ? " foto" : " fotos");
    if (navigator.storage && navigator.storage.estimate) {
      navigator.storage.estimate().then((e) => { const b = $("gEspaco"); if (b && e.usage != null) b.textContent = "Espaço usado: " + (e.usage / 1048576).toFixed(1).replace(".", ",") + " MB."; }).catch(() => {});
    }
    desenharGrade();
  }

  function desenharGrade() {
    const grade = $("gGrade");
    const lista = fotos.filter((f) => filtroMes === "todos" || App.isoDia(f.ts).slice(0, 7) === filtroMes);
    if (!lista.length) {
      grade.innerHTML = '<div class="vazio">' + icone("camera", 30) + "<p>Nenhuma foto ainda.<br>Use \"Tirar foto\" ou \"Da galeria\" para adicionar.</p></div>";
      return;
    }
    let html = "", dia = "";
    lista.forEach((f) => {
      const iso = App.isoDia(f.ts);
      if (iso !== dia) { if (dia) html += "</div>"; dia = iso; html += '<div class="grupoTitulo">' + esc(App.diaRelativo(iso) + " · " + App.dataCurta(f.ts)) + '</div><div class="fotos">'; }
      html += '<button class="foto" data-f="' + f.id + '" aria-label="Abrir foto"><img loading="lazy" alt="" src="' + App.urlMini(f) + '">' +
        '<span class="fotoHora">' + new Date(f.ts).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) + "</span>" +
        (f.obs ? '<span class="fotoObs">' + esc(f.obs) + "</span>" : "") + "</button>";
    });
    grade.innerHTML = html + "</div>";
    grade.querySelectorAll(".foto").forEach((b) => (b.onclick = () => abrir(b.dataset.f)));
  }

  App.paginas = App.paginas || {};
  App.paginas.galeria = { titulo: "Galeria", icone: "imagem", iniciar, mostrar };
  App.Galeria = { novaFoto, abrir, contar: async () => { try { return (await App.Fotos.listar()).length; } catch (e) { return 0; } } };
})(window.App);
