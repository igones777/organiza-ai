// =====================================================================
//  LOGIN — cadastro com e-mail/senha e entrada com o Google.
//
//  ► PARA ATIVAR O GOOGLE: cole o seu "ID do cliente" (Client ID) abaixo.
//    Veja o passo a passo no LEIA-ME.txt.
// =====================================================================
(function (global) {
  "use strict";

  const CONFIG = {
    googleClientId: "",   // ex.: "1234567890-abc123.apps.googleusercontent.com"
  };

  const P = "meuApp.";
  const ler = (k, padrao) => { try { const v = JSON.parse(localStorage.getItem(P + k)); return v === null ? padrao : v; } catch (e) { return padrao; } };
  const gravar = (k, v) => localStorage.setItem(P + k, JSON.stringify(v));

  // A senha nunca é guardada: guardamos só um "resumo" (hash) dela com um sal aleatório.
  async function resumo(senha, sal) {
    const texto = sal + ":" + senha;
    if (global.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
    }
    let h = 5381;   // reserva simples se o navegador não tiver criptografia
    for (let i = 0; i < texto.length; i++) h = ((h << 5) + h + texto.charCodeAt(i)) | 0;
    return "s" + (h >>> 0).toString(16);
  }
  function salAleatorio() {
    const a = new Uint8Array(16);
    (global.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, i) => (a[i] = Math.random() * 256));
    return Array.from(a).map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  const emailValido = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

  async function cadastrar(dados) {
    const nome = (dados.nome || "").trim(), email = (dados.email || "").trim().toLowerCase(), senha = dados.senha || "";
    if (nome.length < 2) throw new Error("Digite seu nome.");
    if (!emailValido(email)) throw new Error("Esse e-mail não parece válido.");
    if (senha.length < 6) throw new Error("A senha precisa ter pelo menos 6 caracteres.");
    if (senha !== dados.confirmar) throw new Error("As senhas não são iguais.");
    const usuarios = ler("usuarios", []);
    if (usuarios.some((u) => u.email === email)) throw new Error("Já existe uma conta com esse e-mail. Faça login.");
    const sal = salAleatorio();
    const u = { id: "local:" + Date.now().toString(36), nome, email, sal, hash: await resumo(senha, sal), criadoEm: Date.now() };
    usuarios.push(u);
    gravar("usuarios", usuarios);
    return iniciarSessao({ id: u.id, nome, email, foto: null, tipo: "email" });
  }

  async function entrar(email, senha) {
    email = (email || "").trim().toLowerCase();
    const u = ler("usuarios", []).find((x) => x.email === email);
    if (!u || (await resumo(senha || "", u.sal)) !== u.hash) throw new Error("E-mail ou senha incorretos.");
    return iniciarSessao({ id: u.id, nome: u.nome, email: u.email, foto: null, tipo: "email" });
  }

  function iniciarSessao(s) {
    s.desde = Date.now();
    gravar("sessao", s);
    return s;
  }
  const sessao = () => ler("sessao", null);

  function sair() {
    const s = sessao();
    localStorage.removeItem(P + "sessao");
    if (s && s.tipo === "google" && global.google && google.accounts) google.accounts.id.disableAutoSelect();
  }

  // Use no topo das páginas que só quem está logado pode ver
  function exigirLogin() {
    if (!sessao()) location.replace("login.html");
  }

  // ----------------- Google (Google Identity Services) -----------------
  function lerTokenGoogle(token) {
    const parte = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(parte.padEnd(parte.length + ((4 - (parte.length % 4)) % 4), "="));
    return JSON.parse(decodeURIComponent(Array.from(bin).map((c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0")).join("")));
  }

  // Desenha o botão oficial "Fazer login com o Google" dentro de "elemento".
  // aoEntrar(sessao) é chamado depois do login; avisar(texto) mostra problemas.
  function botaoGoogle(elemento, aoEntrar, avisar, textoBotao) {
    if (!CONFIG.googleClientId) {
      elemento.innerHTML = '<button class="botaoGoogle desativado" type="button"><img alt="" src="data:image/svg+xml;utf8,' + encodeURIComponent(LOGO_G) + '">Continuar com o Google</button>';
      elemento.querySelector("button").onclick = () => avisar("O login com Google ainda não foi ativado: falta colar o Client ID em js/auth.js (veja o LEIA-ME.txt).");
      return;
    }
    if (!/^https?:$/.test(location.protocol)) {
      avisar("Para o login com Google funcionar, abra o site pelo servidor (servidor.ps1) em http://localhost:8080, e não pelo arquivo direto.");
      return;
    }
    const iniciar = () => {
      google.accounts.id.initialize({
        client_id: CONFIG.googleClientId,
        callback: (resp) => {
          try {
            const d = lerTokenGoogle(resp.credential);
            aoEntrar(iniciarSessao({ id: "google:" + d.sub, nome: d.name || d.email, email: d.email, foto: d.picture || null, tipo: "google" }));
          } catch (e) { avisar("Não foi possível ler a resposta do Google."); }
        },
      });
      google.accounts.id.renderButton(elemento, { theme: "filled_black", size: "large", shape: "pill", text: textoBotao || "continue_with", width: 300, locale: "pt-BR" });
    };
    if (global.google && google.accounts) return iniciar();
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = iniciar;
    s.onerror = () => avisar("Não consegui carregar o Google. Verifique sua internet.");
    document.head.appendChild(s);
  }

  const LOGO_G = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';

  global.Auth = { CONFIG, cadastrar, entrar, sessao, sair, exigirLogin, botaoGoogle, emailValido };
})(window);
