/** Município de Goiás como vem da API de localidades do IBGE (campos usados). */
export interface MunicipioIbge {
  id: number;
  nome: string;
  microrregiao: { nome: string };
  'regiao-imediata': {
    nome: string;
    'regiao-intermediaria': { nome: string };
  };
}

/** Registro do JSON gerado a partir da SES-GO: um município (código de 6 dígitos) em um ano. */
export interface RegistroSes {
  cod6: string;
  ano: number;
  notificados: number;
  confirmados: number;
  graves: number;
  obitos: number;
}

export interface ArquivoSes {
  atualizadoEm: string;
  fonte: string;
  origem: string;
  totalNotificacoes: number;
  registros: RegistroSes[];
}

/** Linha já cruzada: SES + IBGE, para um município num ano. */
export interface LinhaMunicipio {
  codIbge: string; // 7 dígitos (IBGE)
  municipio: string;
  microrregiao: string;
  regiaoIntermediaria: string;
  populacao: number;
  ano: number;
  notificados: number;
  confirmados: number;
  graves: number;
  obitos: number;
  incidencia: number; // confirmados por 100 mil habitantes
}

export interface TotalAno {
  ano: number;
  notificados: number;
  confirmados: number;
  graves: number;
  obitos: number;
  incidencia: number;
  variacaoPct: number | null; // confirmados contra o ano anterior
}

export interface TotalRegiao {
  regiao: string;
  municipios: number;
  confirmados: number;
  populacao: number;
  incidencia: number;
}
