# Painel de dengue em Goiás

Projeto de **teste** em Angular que cruza dados abertos da **SES-GO** (casos de dengue) com a **API do IBGE** (municípios, regiões, população e mapa), por município.

O painel mostra, para cada ano epidemiológico de 2010 até hoje:

- casos confirmados, incidência por 100 mil habitantes, notificações, casos graves e óbitos;
- um mapa de Goiás pintado pela incidência de cada município;
- a incidência por região intermediária do IBGE;
- a série histórica de casos confirmados;
- os 20 municípios com maior incidência.

## De onde vêm os dados

| Fonte | O que traz | Como o painel consome |
| --- | --- | --- |
| [Portal de Dados Abertos de Goiás](https://dadosabertos.go.gov.br/dataset/dengue) (SES-GO) | Casos notificados de dengue por município de residência | Arquivo `public/data/dengue-municipios.json`, gerado pelo script `scripts/atualizar-dados.mjs` |
| [IBGE – API de localidades](https://servicodados.ibge.gov.br/api/docs/localidades) | Os 246 municípios de Goiás, micro e regiões | Ao vivo, pelo navegador |
| [IBGE – API de agregados](https://servicodados.ibge.gov.br/api/docs/agregados?versao=3) (tabela 4709) | População do Censo 2022 | Ao vivo, pelo navegador |
| [IBGE – API de malhas](https://servicodados.ibge.gov.br/api/docs/malhas?versao=3) | Contorno dos municípios (GeoJSON) | Ao vivo, pelo navegador |

**Por que a SES não é consumida ao vivo?** O portal de Goiás não libera CORS (o navegador bloqueia a chamada) e o CSV de dengue tem cerca de 200 MB. Por isso um script em Node baixa o CSV, soma por município e ano e grava um JSON de ~350 KB que vai junto com o site. O GitHub Actions roda esse script toda segunda-feira.

**Como o cruzamento funciona:** a SES usa o código IBGE do município com 6 dígitos e o IBGE usa 7 (o último é verificador). O painel compara os 6 primeiros dígitos.

## Como rodar

Precisa de Node 20 ou 22.

```bash
npm install
npm start
```

Abra http://localhost:4200.

Para atualizar os dados da SES manualmente:

```bash
node scripts/atualizar-dados.mjs
```

## Estrutura

```
scripts/atualizar-dados.mjs        baixa o CSV da SES-GO e gera o JSON
public/data/dengue-municipios.json casos somados por município (6 dígitos) e ano
src/app/services/ibge.service.ts   chamadas à API do IBGE
src/app/services/ses.service.ts    leitura do JSON da SES
src/app/services/painel.service.ts cruzamento e cálculos (signals)
src/app/components/mapa            mapa coroplético com d3
src/app/components/serie           gráfico de barras por ano com d3
.github/workflows/deploy.yml       atualiza os dados e publica no GitHub Pages
```

## Definições

- **Confirmados**: notificações classificadas como "dengue", "dengue com sinais de alarme" ou "dengue grave".
- **Incidência**: confirmados ÷ população do Censo 2022 × 100 mil. A mesma população é usada em todos os anos.
- **Município**: o de residência do paciente.
- **Ano**: ano epidemiológico da notificação.

Dados usados apenas para teste e estudo.
