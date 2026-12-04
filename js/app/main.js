// =====================================================================
//  INÍCIO DO APP — confere o login, monta o menu lateral, troca de
//  página sem recarregar (pelo endereço: #dashboard, #salario...),
//  backup dos dados e verificação dos lembretes.
// =====================================================================
(async function (App) {
  "use strict";
  const { $, icone } = App;

  const usuario = Auth.sessao();
  if (!usuario) return;   // o Auth.exigirLogin() do <head> já redirecionou
  await App.Dados.iniciar(usuario);

  // ordem das páginas no menu
  const ROTAS = ["dashboard", "salario", "agenda", "coco", "galeria"];
  let atual = null;

  // ---------- menu lateral ----------
  $("menuLinks").innerHTML = ROTAS.map((r) => {
    const p = App.paginas[r];
    return '<a href="#' + r + '" data-rota="' + r + '" class="' + (r === "galeria" ? "sub" : "") + '" title="' + p.titulo + '">' + icone(p.icone, 20) + "<span>" + p.titulo + "</span></a>";
  }).join("");

  const ehCelular = () => matchMedia("(max-width: 900px)").matches;
  const corpo = document.body;
  if (App.Dados.ler("menuRecolhido", false)) corpo.classList.add("menuRecolhido");
  $("botaoMenu").onclick = () => {
    if (ehCelular()) corpo.classList.toggle("menuAberto");
    else { corpo.classList.toggle("menuRecolhido"); App.Dados.gravar("menuRecolhido", corpo.classList.contains("menuRecolhido")); }
    $("botaoMenu").setAttribute("aria-expanded", ehCelular() ? corpo.classList.contains("menuAberto") : !corpo.classList.contains("menuRecolhido"));
  };
  $("menuFundo").onclick = () => corpo.classList.remove("menuAberto");
  $("fecharMenu").onclick = () => corpo.classList.remove("menuAberto");

  // ---------- usuário ----------
  const inicial = (usuario.nome || "?").trim().charAt(0).toUpperCase();
  document.querySelectorAll(".avatar").forEach((a) => {
    if (usuario.foto) { const img = document.createElement("img"); img.src = usuario.foto; img.alt = ""; img.referrerPolicy = "no-referrer"; a.appendChild(img); }
    else a.textContent = inicial;
  });
  $("uNome").textContent = usuario.nome;
  $("uEmail").textContent = usuario.email + (usuario.tipo === "google" ? " · Google" : "");
  $("sair").onclick = async () => {
    if (!(await App.confirmar("Sair da conta?", "Seus dados continuam salvos e voltam quando você entrar de novo.", "Sair"))) return;
    Auth.sair(); location.replace("index.html");
  };
  $("backup").onclick = abrirBackup;

  // ---------- páginas ----------
  ROTAS.forEach((r) => App.paginas[r].iniciar($("pag-" + r)));
  App.pintarIcones();

  function irPara(rota) {
    if (!App.paginas[rota]) rota = "dashboard";
    atual = rota;
    document.querySelectorAll(".pagina").forEach((s) => s.classList.toggle("ativa", s.id === "pag-" + rota));
    document.querySelectorAll("#menuLinks a").forEach((a) => {
      const ativo = a.dataset.rota === rota;
      a.classList.toggle("ativo", ativo);
      if (ativo) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    $("tituloTopo").textContent = App.paginas[rota].titulo;
    document.title = App.paginas[rota].titulo + " · Organiza Aí";
    corpo.classList.remove("menuAberto");
    App.Dados.gravar("aba", rota);
    App.paginas[rota].mostrar();
    window.scrollTo(0, 0);
  }
  // redesenha a página aberta (chamado depois de salvar algo)
  App.atualizarPagina = () => { if (atual) App.paginas[atual].mostrar(); };
  window.addEventListener("hashchange", () => irPara(location.hash.slice(1)));

  // primeira página: a do endereço ou o dashboard
  const inicialRota = location.hash.slice(1);
  if (!App.paginas[inicialRota]) history.replaceState(null, "", "#dashboard");
  irPara(App.paginas[inicialRota] ? inicialRota : "dashboard");

  // data no topo
  $("dataTopo").textContent = new Date().toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "").replace(/^./, (c) => c.toUpperCase());

  // lembretes da agenda: verificados em qualquer página
  App.Agenda.verificar();
  setInterval(App.Agenda.verificar, 20000);

  // ---------- backup ----------
  function abrirBackup() {
    const corpoHtml = `
      <p class="suave">Seus dados ficam salvos de forma permanente neste navegador. Para não depender só dele
      (formatar o PC, trocar de celular, limpar o navegador), baixe um backup de vez em quando e guarde em local seguro.</p>
      <div class="opcoesBackup">
        <button class="opcao" id="bBaixar">${icone("baixar", 24)}<b>Baixar backup</b><small>Tudo da sua conta, inclusive fotos (.json)</small></button>
        <button class="opcao" id="bRestaurar">${icone("enviar", 24)}<b>Restaurar backup</b><small>Substitui os dados atuais por um backup</small></button>
      </div>
      <p class="suave pequeno">${icone("cadeado", 13)} O arquivo de backup contém suas fotos e informações pessoais: não compartilhe.</p>
      <p class="suave pequeno" id="bEstado"></p>`;
    const j = App.modal({ titulo: "Backup dos dados", corpo: corpoHtml, largura: 520 });
    const estado = j.corpo.querySelector("#bEstado");
    if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then((p) => (estado.textContent = p ? "✓ Armazenamento persistente ativado neste navegador." : "O navegador ainda não confirmou o armazenamento persistente; mantenha backups."));
    j.corpo.querySelector("#bBaixar").onclick = async () => {
      estado.textContent = "Gerando backup…";
      App.baixar(await App.Backup.gerar(), "organiza-ai-backup-" + App.hojeISO() + ".json");
      estado.textContent = "Backup baixado.";
    };
    j.corpo.querySelector("#bRestaurar").onclick = () => {
      const inp = document.createElement("input");
      inp.type = "file"; inp.accept = ".json,application/json";
      inp.onchange = async () => {
        if (!inp.files[0]) return;
        if (!(await App.confirmar("Restaurar backup?", "Salário, agenda e registros atuais serão trocados pelos do arquivo. As fotos do backup são adicionadas à galeria.", "Restaurar"))) return;
        try { const n = await App.Backup.restaurar(inp.files[0]); j.fechar(); App.atualizarPagina(); App.toast("Backup restaurado (" + n + " fotos)"); }
        catch (e) { App.toast(e.message, "erro"); }
      };
      inp.click();
    };
  }
})(window.App);
