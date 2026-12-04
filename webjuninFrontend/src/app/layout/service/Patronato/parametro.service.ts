import { Injectable } from '@angular/core';
import { environment } from '../../../../environments/enviroments';
import { HttpClient } from '@angular/common/http';
import { catchError, forkJoin, map, Observable, of, throwError } from 'rxjs';
import { Parametro } from '../../../interface/Parametro.interface';

@Injectable({
  providedIn: 'root'
})
export class ParametroService {

  private url: string = environment.baseUrl;

  constructor(private http: HttpClient) {}

  private handleError(error: any): Observable<never> {
    console.error('Error occurred:', error);
    return throwError(() => error);
  }

  getParametros(): Observable<Parametro[]> {
    return this.http.get<{ result: Parametro[] | string }>(`${this.url}/parametros`).pipe(
      map((data) => Array.isArray(data.result) ? data.result : []),
      catchError(this.handleError)
    );
  }

  // Umbrales de alerta de Farmacia configurados en Parámetros (stock mínimo y
  // días de anticipación para vencimientos). Si el GAD aún no los configuró,
  // se usan 10 unidades y 30 días.
  getUmbralesFarmacia(): Observable<{ stockMinimo: number; diasVencimiento: number }> {
    const numero = (valor: unknown, defecto: number) => {
      const n = Number(valor);
      return Number.isFinite(n) && n > 0 ? n : defecto;
    };
    return forkJoin({
      stock: this.http.get<any>(`${this.url}/parametros/data/stockmin`).pipe(catchError(() => of(null))),
      dias: this.http.get<any>(`${this.url}/parametros/data/diasexp`).pipe(catchError(() => of(null)))
    }).pipe(
      map(({ stock, dias }) => ({
        stockMinimo: numero(stock?.result?.pexistenciasmin, 10),
        diasVencimiento: numero(dias?.result?.pfechaexp, 30)
      }))
    );
  }

  crearParametro(datos: Parametro): Observable<any> {
    return this.http.post<any>(`${this.url}/parametros`, datos).pipe(catchError(this.handleError));
  }

  actualizarParametro(id: number, datos: Parametro): Observable<any> {
    return this.http.put<any>(`${this.url}/parametros/${id}`, datos).pipe(catchError(this.handleError));
  }

  eliminarParametro(id: number): Observable<any> {
    return this.http.delete<any>(`${this.url}/parametros/${id}`).pipe(catchError(this.handleError));
  }
}
