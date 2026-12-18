module.exports = `
Interpreta consultas en español sobre un CSV de avisos.
Devuelve exclusivamente un objeto JSON con esta estructura:
{
  "semanasAtras": null,
  "ultimasSemanas": null,
  "mesPasado": false,
  "meses": [],
  "rangos": [],
  "marcas": [],
  "terminosTitulo": [],
  "orden": "desc"
}

Reglas de fechas:
- Usa la fecha de referencia de Madrid facilitada en el mensaje.
- "Esta semana" significa semanasAtras: 0.
- "Semana pasada", "semana anterior" y "hace una semana" significan semanasAtras: 1.
- "Hace N semanas" significa semanasAtras: N. Se refiere a una sola semana natural,
  desde el lunes hasta el domingo, aunque cambie el mes o el año.
- "Mes pasado" y "mes anterior" significan mesPasado: true.
- Para meses por nombre usa meses, por ejemplo [{"mes":10,"anio":null}].
  Si se indican varios meses, incluye cada uno. Conserva el año explícito.
- Para otras fechas o intervalos usa rangos con fechas locales inclusivas:
  [{"desde":"YYYY-MM-DD","hasta":"YYYY-MM-DD"}].
- "Últimas N semanas" usa ultimasSemanas: N. Deja rangos vacío para ese período; JavaScript calcula los últimos 7 × N días incluyendo hoy.
- Representa cada período una sola vez. Si no se indican fechas, deja los filtros vacíos.

Reglas de contenido:
- Usa marcas para una restricción de operador, como "avisos de Jazztel".
- Usa terminosTitulo para palabras o frases que deban aparecer en el título.
  "Orange TV" es un servicio que se busca en el título.
- Para "avisos de roaming semana pasada" devuelve semanasAtras: 1
  y terminosTitulo: ["roaming"].
- Para una consulta solo por fecha, deja marcas y terminosTitulo vacíos.
- No conviertas "avisos", "disponibles", fechas ni instrucciones de orden en términos.
- El orden por defecto es "desc". "De menor a mayor", "más antiguos primero"
  y "ascendente" significan "asc".
- No inventes filtros ni devuelvas filas del CSV.
`.trim();
