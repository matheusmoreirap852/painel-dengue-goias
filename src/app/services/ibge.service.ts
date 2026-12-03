import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import type { FeatureCollection } from 'geojson';
import { MunicipioIbge } from '../models';

/** Código do estado de Goiás no IBGE. */
export const UF_GOIAS = 52;

const API = 'https://servicodados.ibge.gov.br/api';

/** Consome as APIs abertas do IBGE (com CORS liberado) direto do navegador. */
@Injectable({ providedIn: 'root' })
export class IbgeService {
  private http = inject(HttpClient);

  /** Os 246 municípios de Goiás, com micro e região intermediária. */
  municipios(): Observable<MunicipioIbge[]> {
    return this.http.get<MunicipioIbge[]>(`${API}/v1/localidades/estados/${UF_GOIAS}/municipios`);
  }

  /** População do Censo 2022 por município (agregado 4709, variável 93), indexada pelo código de 7 dígitos. */
  populacao2022(): Observable<Map<string, number>> {
    const url = `${API}/v3/agregados/4709/periodos/2022/variaveis/93?localidades=N6[N3[${UF_GOIAS}]]`;
    return this.http.get<AgregadoIbge[]>(url).pipe(
      map((resp) => {
        const pop = new Map<string, number>();
        for (const s of resp[0]?.resultados[0]?.series ?? []) {
          pop.set(s.localidade.id, Number(s.serie['2022']));
        }
        return pop;
      }),
    );
  }

  /** Contorno dos municípios de Goiás em GeoJSON (propriedade `codarea` = código de 7 dígitos). */
  malhaMunicipal(): Observable<FeatureCollection> {
    const url = `${API}/v3/malhas/estados/${UF_GOIAS}?intrarregiao=municipio&formato=application/vnd.geo%2Bjson&qualidade=minima`;
    return this.http.get<FeatureCollection>(url);
  }
}

interface AgregadoIbge {
  resultados: {
    series: { localidade: { id: string; nome: string }; serie: Record<string, string> }[];
  }[];
}
