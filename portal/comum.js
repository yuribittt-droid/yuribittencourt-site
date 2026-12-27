// Funções usadas pela área do cliente e pelo painel.
(function () {
  const STATUS = { producao: "Em produção", aprovar: "Para aprovar", entregue: "Entregue" };
  const SINGULAR = { "Vídeos": "Vídeo", "Reacts": "React", "Roteiros": "Roteiro", "Carrosséis": "Carrossel", "Stories": "Story", "Artes": "Arte", "Fotos": "Foto" };

  async function chamar(dados) {
    const api = (window.PORTAL_API || "").trim();
    if (!api) throw new Error("O portal ainda não está ligado ao banco de dados.");
    let resposta;
    try {
      // text/plain evita a checagem extra do navegador, que o Google não responde.
      resposta = await fetch(api, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(dados),
        cache: "no-store"
      });
    } catch (e) {
      throw new Error("Sem conexão. Confira a internet e tente de novo.");
    }
    let json;
    try {
      json = await resposta.json();
    } catch (e) {
      throw new Error("O servidor respondeu de um jeito inesperado.");
    }
    if (!json.ok) {
      const erro = new Error(json.erro || "Não deu certo.");
      erro.codigo = json.codigo;
      throw erro;
    }
    return json;
  }

  // Cria elementos sem montar HTML com texto digitado (evita código malicioso).
  function el(tag, atributos, ...filhos) {
    const no = document.createElement(tag);
    for (const [chave, valor] of Object.entries(atributos || {})) {
      if (valor === null || valor === undefined || valor === false) continue;
      if (chave.startsWith("on")) no.addEventListener(chave.slice(2), valor);
      else if (chave === "value") no.value = valor;
      else no.setAttribute(chave, valor === true ? "" : valor);
    }
    for (const filho of filhos.flat()) {
      if (filho === null || filho === undefined || filho === false) continue;
      no.append(filho instanceof Node ? filho : document.createTextNode(String(filho)));
    }
    return no;
  }

  function linkSeguro(valor) {
    try {
      const u = new URL(valor);
      return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
    } catch (e) {
      return null;
    }
  }

  function dataBR(iso) {
    const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    return partes ? `${partes[3]}/${partes[2]}` : "";
  }

  // Conta o combinado contra o que já foi entregue.
  function resumo(periodo) {
    const entregas = periodo.entregas || [];
    const tipos = (periodo.combinado || []).map((i) => ({ tipo: i.tipo, qtd: i.qtd }));
    for (const e of entregas) {
      if (!tipos.some((t) => t.tipo === e.tipo)) tipos.push({ tipo: e.tipo, qtd: 0 });
    }
    const linhas = tipos.map((t) => {
      const doTipo = entregas.filter((e) => e.tipo === t.tipo);
      const feitos = doTipo.filter((e) => e.status === "entregue").length;
      return { tipo: t.tipo, qtd: t.qtd, feitos, andamento: doTipo.length - feitos };
    }).filter((l) => l.qtd || l.feitos || l.andamento);
    const combinado = linhas.reduce((s, l) => s + l.qtd, 0);
    const feitos = linhas.reduce((s, l) => s + Math.min(l.feitos, l.qtd), 0);
    return { linhas, combinado, feitos, porcento: combinado ? Math.round((feitos / combinado) * 100) : 0 };
  }

  function aviso(mensagem) {
    document.querySelector(".aviso")?.remove();
    const no = el("div", { class: "aviso", role: "status" }, mensagem);
    document.body.append(no);
    setTimeout(() => no.remove(), 3500);
  }

  function marca() {
    return el("a", { class: "marca", href: "/", "aria-label": "Yuri Bittencourt" }, "YB", el("span", {}));
  }

  window.Portal = { STATUS, chamar, el, linkSeguro, dataBR, resumo, aviso, marca, singular: (t) => SINGULAR[t] || t };
})();
