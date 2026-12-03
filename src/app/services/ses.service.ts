import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ArquivoSes } from '../models';

/**
 * Dados de dengue da SES-GO.
 *
 * O Portal de Dados Abertos de Goiás não libera CORS e o CSV tem ~200 MB,
 * então o navegador não lê a SES direto. O script `scripts/atualizar-dados.mjs`
 * baixa o CSV, soma por município e ano, e grava `public/data/dengue-municipios.json`,
 * que é servido junto com o painel. O GitHub Actions roda o script toda semana.
 */
@Injectable({ providedIn: 'root' })
export class SesService {
  private http = inject(HttpClient);

  casosDengue(): Observable<ArquivoSes> {
    return this.http.get<ArquivoSes>('data/dengue-municipios.json');
  }
}
