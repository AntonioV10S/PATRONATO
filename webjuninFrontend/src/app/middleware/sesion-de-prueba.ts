// Utilidad SOLO para pruebas: arma un JWT con el "exp" indicado (la firma no
// se valida en el navegador, solo en el backend).
export function tokenDePrueba(segundosHastaExpirar: number): string {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const exp = Math.floor(Date.now() / 1000) + segundosHastaExpirar;
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ id_cuenta: 1, exp })}.firma`;
}
