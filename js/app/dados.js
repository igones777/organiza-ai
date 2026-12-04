// =====================================================================
//  ARMAZENAMENTO
//  • Textos e números (salário, agenda, registros) → localStorage,
//    separados por usuário: "meuApp.dados.<idDoUsuario>.<chave>".
//  • Fotos → IndexedDB (banco do navegador feito para arquivos grandes),
//    cada foto marcada com o id do dono. Só o usuário logado as lê.
//  • Pedimos ao navegador armazenamento PERSISTENTE (não é apagado
//    automaticamente quando falta espaço) e há backup em arquivo.
//  Os dados antigos são convertidos para o formato novo sem perder nada.
// =====================================================================
(function (App) {
  "use strict";

  let prefixo = "";
  const Dados = {
    usuario: null,

    // chamado uma vez, logo depois de confirmar o login
    async iniciar(usuario) {
      Dados.usuario = usuario;
      prefixo = "meuApp.dados." + usuario.id + ".";
      // recupera do IndexedDB o que for mais novo (ex.: navegador fechou à força)
      try { await Promise.race([sincronizar(), new Promise((ok) => setTimeout(ok, 3000))]); } catch (e) { /* segue com o localStorage */ }
      migrarDadosSemLogin();
      normalizar();
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    },
    ler(chave, padrao) {
      try { const v = JSON.parse(localStorage.getItem(prefixo + chave)); return v === null ? padrao : v; } catch (e) { return padrao; }
    },
    gravar(chave, valor) {
      const quando = Date.now();
      try {
        localStorage.setItem(prefixo + chave, JSON.stringify(valor));
        const c = carimbos(); c[chave] = quando; localStorage.setItem(prefixo + "_carimbos", JSON.stringify(c));
      } catch (e) { App.toast("Sem espaço para salvar. Faça um backup e apague fotos antigas.", "erro"); }
      espelhar(chave, valor, quando);
    },
  };

  // ------------------------------------------------------------------
  //  CÓPIA DE SEGURANÇA AUTOMÁTICA
  //  O navegador grava o localStorage em disco "em lotes"; se ele fechar
  //  à força, as últimas mudanças podem se perder. Por isso cada gravação
  //  também vai para o IndexedDB (gravado na hora), com data e hora.
  //  Ao abrir o app, fica valendo a versão mais recente das duas.
  // ------------------------------------------------------------------
  const CHAVES_ESPELHO = ["salario", "categorias", "movimentos", "lembretes", "cocos", "aba", "menuRecolhido"];
  function carimbos() { try { return JSON.parse(localStorage.getItem(prefixo + "_carimbos")) || {}; } catch (e) { return {}; } }
  function espelhar(chave, valor, quando) {
    banco().then((db) => {
      const tx = db.transaction("dados", "readwrite");
      tx.objectStore("dados").put({ chave: prefixo + chave, valor, quando });
    }).catch(() => { /* sem IndexedDB: fica só o localStorage */ });
  }
  async function sincronizar() {
    const db = await banco();
    const copias = await new Promise((ok, erro) => {
      const req = db.transaction("dados").objectStore("dados").getAll(IDBKeyRange.bound(prefixo, prefixo + "￿"));
      req.onsuccess = () => ok(req.result || []);
      req.onerror = () => erro(req.error);
    });
    const c = carimbos();
    const naCopia = new Set();
    for (const r of copias) {
      const chave = r.chave.slice(prefixo.length);
      naCopia.add(chave);
      if (r.quando > (c[chave] || 0)) {   // a cópia é mais nova: restaura
        localStorage.setItem(r.chave, JSON.stringify(r.valor));
        c[chave] = r.quando;
      }
    }
    localStorage.setItem(prefixo + "_carimbos", JSON.stringify(c));
    // dados de antes desta versão ainda não têm cópia: cria agora
    for (const k of CHAVES_ESPELHO) {
      const v = localStorage.getItem(prefixo + k);
      if (v !== null && !naCopia.has(k)) { try { espelhar(k, JSON.parse(v), c[k] || 1); } catch (e) { /* valor inválido */ } }
    }
  }

  // Antes do login existir os dados ficavam em "meuApp.<chave>": a primeira conta herda.
  function migrarDadosSemLogin() {
    if (localStorage.getItem("meuApp.migrado")) return;
    for (const k of ["salario", "categorias", "lembretes", "cocos", "aba"]) {
      const antigo = localStorage.getItem("meuApp." + k);
      if (antigo !== null && localStorage.getItem(prefixo + k) === null) localStorage.setItem(prefixo + k, antigo);
    }
    localStorage.setItem("meuApp.migrado", "1");
  }

  // Converte formatos antigos para o novo (sem apagar nada)
  function normalizar() {
    // cocô: antes era só uma lista de horários → agora { id, ts, obs }
    const cocos = Dados.ler("cocos", []);
    if (cocos.some((c) => typeof c === "number")) {
      Dados.gravar("cocos", cocos.map((c) => (typeof c === "number" ? { id: "c" + c, ts: c, obs: "" } : c)));
    }
    // agenda: ganha descrição e "avisar X minutos antes"
    const lem = Dados.ler("lembretes", []);
    if (lem.some((l) => l.descricao === undefined || l.aviso === undefined)) {
      Dados.gravar("lembretes", lem.map((l) => Object.assign({ descricao: "", aviso: l.hora ? 0 : -1 }, l, { id: String(l.id) })));
    }
    // a última aba antiga se chamava "aba"; agora usamos rotas (#dashboard, ...)
  }

  // ------------------------------------------------------------------
  //  FOTOS (IndexedDB)
  // ------------------------------------------------------------------
  let bancoPromessa = null;
  function banco() {
    if (!bancoPromessa) bancoPromessa = new Promise((ok, erro) => {
      if (!window.indexedDB) return erro(new Error("Este navegador não permite guardar fotos."));
      const req = indexedDB.open("organizaAi", 2);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("fotos")) db.createObjectStore("fotos", { keyPath: "id" }).createIndex("usuario", "usuario");
        if (!db.objectStoreNames.contains("dados")) db.createObjectStore("dados", { keyPath: "chave" });   // cópia de segurança
      };
      req.onsuccess = () => ok(req.result);
      req.onerror = () => erro(req.error);
    });
    return bancoPromessa;
  }
  async function transacao(modo, fn) {
    const db = await banco();
    return new Promise((ok, erro) => {
      const tx = db.transaction("fotos", modo);
      const r = fn(tx.objectStore("fotos"));
      tx.oncomplete = () => ok(r && "result" in r ? r.result : undefined);
      tx.onerror = () => erro(tx.error);
      tx.onabort = () => erro(tx.error || new Error("Operação cancelada (talvez falte espaço)."));
    });
  }

  App.Fotos = {
    // todas as fotos do usuário logado (mais novas primeiro)
    async listar() {
      const lista = await transacao("readonly", (s) => s.index("usuario").getAll(Dados.usuario.id));
      return (lista || []).sort((a, b) => b.ts - a.ts);
    },
    async pegar(id) {
      const f = await transacao("readonly", (s) => s.get(id));
      return f && f.usuario === Dados.usuario.id ? f : null;   // nunca entrega foto de outra conta
    },
    async salvar(foto) {
      foto.usuario = Dados.usuario.id;
      await transacao("readwrite", (s) => s.put(foto));
      return foto;
    },
    async excluir(id) {
      const f = await App.Fotos.pegar(id);
      if (f) await transacao("readwrite", (s) => s.delete(id));
    },
    async excluirDoRegistro(registroId) {
      const lista = (await App.Fotos.listar()).filter((f) => f.registroId === registroId);
      for (const f of lista) await App.Fotos.excluir(f.id);
      return lista.length;
    },
    // reduz a foto (economiza espaço) e gera a miniatura
    async preparar(arquivo) {
      const img = await carregarImagem(arquivo);
      return { imagem: await redimensionar(img, 1600, 0.85), miniatura: await redimensionar(img, 360, 0.78) };
    },
  };

  function carregarImagem(arquivo) {
    return new Promise((ok, erro) => {
      const url = URL.createObjectURL(arquivo);
      const img = new Image();
      img.onload = () => { ok(img); setTimeout(() => URL.revokeObjectURL(url), 0); };
      img.onerror = () => erro(new Error("Não consegui abrir essa imagem."));
      img.src = url;
    });
  }
  function redimensionar(img, max, qualidade) {
    const k = Math.min(1, max / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
    const c = document.createElement("canvas");
    c.width = Math.round((img.naturalWidth || img.width) * k);
    c.height = Math.round((img.naturalHeight || img.height) * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return new Promise((ok) => c.toBlob(ok, "image/jpeg", qualidade));
  }

  // ------------------------------------------------------------------
  //  BACKUP — um arquivo .json com tudo (inclusive fotos) para guardar
  //  fora do navegador e restaurar em outro computador.
  // ------------------------------------------------------------------
  const CHAVES = ["salario", "categorias", "movimentos", "lembretes", "cocos"];
  const blobParaTexto = (b) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
  const textoParaBlob = async (t) => (await fetch(t)).blob();

  App.Backup = {
    async gerar() {
      const dados = {};
      CHAVES.forEach((k) => (dados[k] = Dados.ler(k, null)));
      const fotos = [];
      for (const f of await App.Fotos.listar()) {
        fotos.push({ id: f.id, registroId: f.registroId, ts: f.ts, criadoEm: f.criadoEm, obs: f.obs, imagem: await blobParaTexto(f.imagem), miniatura: await blobParaTexto(f.miniatura) });
      }
      const conteudo = { app: "organiza-ai", versao: 1, geradoEm: new Date().toISOString(), conta: Dados.usuario.email, dados, fotos };
      return new Blob([JSON.stringify(conteudo)], { type: "application/json" });
    },
    async restaurar(arquivo) {
      let c;
      try { c = JSON.parse(await arquivo.text()); } catch (e) { throw new Error("Esse arquivo não é um backup válido."); }
      if (!c || c.app !== "organiza-ai" || !c.dados) throw new Error("Esse arquivo não é um backup do Organiza Aí.");
      CHAVES.forEach((k) => { if (c.dados[k] !== null && c.dados[k] !== undefined) Dados.gravar(k, c.dados[k]); });
      normalizar();
      let n = 0;
      for (const f of c.fotos || []) {
        await App.Fotos.salvar({ id: f.id, registroId: f.registroId, ts: f.ts, criadoEm: f.criadoEm, obs: f.obs || "", imagem: await textoParaBlob(f.imagem), miniatura: await textoParaBlob(f.miniatura) });
        n++;
      }
      return n;
    },
  };

  App.Dados = Dados;
})(window.App);
