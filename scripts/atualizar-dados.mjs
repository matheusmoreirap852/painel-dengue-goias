// Baixa o CSV de casos notificados de dengue da SES-GO e gera um JSON pequeno,
// somado por municipio (codigo IBGE de 6 digitos) e ano epidemiologico.
//
// Por que existe: o Portal de Dados Abertos de Goias nao libera CORS e o CSV
// tem ~200 MB, entao o navegador nao consegue consumir a SES direto.
// O painel Angular le o JSON gerado aqui e busca o resto (municipios,
// populacao e mapa) ao vivo na API do IBGE.
//
// Uso:
//   node scripts/atualizar-dados.mjs              # baixa da SES
//   node scripts/atualizar-dados.mjs caminho.csv  # usa um CSV ja baixado

import { createReadStream, writeFileSync, mkdirSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';

const CKAN = 'https://dadosabertos.go.gov.br/api/3/action';
const RECURSO_CASOS = '0c7c9ff8-cdb2-4cee-892d-c9ef28c0ba9f';
const SAIDA = new URL('../public/data/dengue-municipios.json', import.meta.url);

const CONFIRMADOS = new Set(['DENGUE', 'DENGUE COM SINAIS DE ALARME', 'DENGUE GRAVE']);
const GRAVES = new Set(['DENGUE COM SINAIS DE ALARME', 'DENGUE GRAVE']);

async function abrirCsv() {
  const local = process.argv[2];
  if (local) return { stream: createReadStream(local), origem: local };
  const meta = await fetch(`${CKAN}/resource_show?id=${RECURSO_CASOS}`).then((r) => r.json());
  const url = meta.result.url;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Download falhou: HTTP ${resp.status}`);
  return { stream: Readable.fromWeb(resp.body), origem: url };
}

const { stream, origem } = await abrirCsv();
const linhas = createInterface({ input: stream, crlfDelay: Infinity });

let cabecalho = null;
let total = 0;
const soma = new Map(); // "cod6|ano" -> [notificados, confirmados, graves, obitos]

for await (const linha of linhas) {
  const col = linha.split(';');
  if (!cabecalho) {
    cabecalho = Object.fromEntries(col.map((c, i) => [c.trim(), i]));
    continue;
  }
  const cod6 = (col[cabecalho.dmun_codibge] || '').trim().slice(0, 6);
  const ano = Number(col[cabecalho.ano_epidemiologica]);
  if (cod6.length !== 6 || !ano) continue;
  total++;
  const chave = `${cod6}|${ano}`;
  const s = soma.get(chave) ?? [0, 0, 0, 0];
  const classe = (col[cabecalho.classificao] || '').trim();
  s[0]++;
  if (CONFIRMADOS.has(classe)) s[1]++;
  if (GRAVES.has(classe)) s[2]++;
  if ((col[cabecalho.evolucao] || '').trim() === 'OBITO PELO AGRAVO') s[3]++;
  soma.set(chave, s);
}

const registros = [...soma.entries()]
  .map(([chave, [notificados, confirmados, graves, obitos]]) => {
    const [cod6, ano] = chave.split('|');
    return { cod6, ano: Number(ano), notificados, confirmados, graves, obitos };
  })
  .sort((a, b) => a.ano - b.ano || a.cod6.localeCompare(b.cod6));

mkdirSync(new URL('.', SAIDA), { recursive: true });
writeFileSync(
  SAIDA,
  JSON.stringify({
    atualizadoEm: new Date().toISOString(),
    fonte: 'SES-GO - Portal de Dados Abertos de Goias (dengue: casos notificados)',
    origem,
    totalNotificacoes: total,
    registros,
  }),
);
console.log(`${total} notificacoes -> ${registros.length} registros (municipio x ano)`);
