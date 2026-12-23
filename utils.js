const { MESES, NUMEROS } = require('./config-avisos');

function extractJson(text) {
  let start = text.indexOf('{');
  if (start === -1) return null;

  let count = 0;

  for (let i = start; i < text.length; i++) {
    if (text[i] === '{') count++;
    if (text[i] === '}') count--;

    if (count === 0) {
      return text.slice(start, i + 1);
    }
  }

  return null;
}

function parseGeneratedJsonString(generatedText) {
  try {
    const jsonString = extractJson(generatedText);

    if (!jsonString) {
      throw new Error('No se pudo extraer JSON');
    }

    return JSON.parse(jsonString);
  } catch (error) {
    console.error('Error al parsear el JSON LLM:', error);
    console.log('Texto recibido:', generatedText);
    return null;
  }
}

function normalizar(texto) {
    return String(texto ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
}

function fechaMadrid(ahora = new Date()) {
    return new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Europe/Madrid',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).format(ahora);
}

function crearPlan() {
    return {
        semanasAtras: null,
        ultimasSemanas: null,
        mesPasado: false,
        meses: [],
        rangos: [],
        marcas: [],
        terminosTitulo: [],
        orden: 'desc'
    };
}

// Las consultas habituales de fecha se resuelven sin llamar a LiteLLM.
function planTemporalDirecto(texto) {
    const plan = crearPlan();
    let consulta = normalizar(texto).replace(/[¿?¡!.]/g, '').trim();

    const orden = consulta.match(
        /(?:,\s*|\s+)(?:ordenados?\s+)?(?:por fecha\s+)?(de menor a mayor|ascendente|mas antiguos primero|de mayor a menor|descendente|mas recientes primero)$/
    );

    if (orden) {
        if (['de menor a mayor', 'ascendente', 'mas antiguos primero'].includes(orden[1])) {
            plan.orden = 'asc';
        }
        consulta = consulta.slice(0, orden.index).trim();
    }

    // Solo se resuelve aquí si todo lo que sigue es un periodo reconocido.
    const periodo = consulta
        .replace(/^avisos?\s+publicados?\s+(?:en\s+)?/, '')
        .replace(/^avisos\b\s*/, '')
        .replace(/^(?:de las|de la|del|de|las|la|el)\s+/, '')
        .trim();

    if (periodo === 'semana pasada' || periodo === 'semana anterior') {
        plan.semanasAtras = 1;
        return plan;
    }

    if (periodo === 'esta semana' || periodo === 'semana actual') {
        plan.semanasAtras = 0;
        return plan;
    }

    const semana = periodo.match(/^(hace|ultimas?) (?:(\d+|[a-z]+) )?semanas?$/);
    if (semana) {
        const palabra = semana[2] ?? (periodo === 'ultima semana' ? 'una' : '');
        const cantidad = /^\d+$/.test(palabra) ? Number(palabra) : NUMEROS.indexOf(palabra);
        if (cantidad >= 1 && cantidad <= 5200) {
            if (semana[1] === 'hace') plan.semanasAtras = cantidad;
            else plan.ultimasSemanas = cantidad;
            return plan;
        }
    }

    if (periodo === 'mes pasado' || periodo === 'mes anterior') {
        plan.mesPasado = true;
        return plan;
    }

    // Ejemplos: "octubre", "octubre y noviembre", "octubre de 2025".
    for (const parte of periodo.split(/\s*(?:,|\by\b|\bo\b)\s*/)) {
        const match = parte.match(/^([a-z]+)(?: (?:de )?(\d{4}))?$/);
        const mes = match ? MESES.indexOf(match[1]) + 1 : 0;
        if (!mes) return null;

        plan.meses.push({
            mes,
            anio: match[2] ? Number(match[2]) : null
        });
    }

    // "Octubre y noviembre de 2025": el año final se aplica a ambos.
    const ultimo = plan.meses.at(-1);
    if (ultimo?.anio && plan.meses.slice(0, -1).every(m => m.anio === null)) {
        for (const mes of plan.meses) mes.anio = ultimo.anio;
    }

    return plan;
}

function fechaISO(anio, mesBaseCero, dia) {
    return new Date(Date.UTC(anio, mesBaseCero, dia)).toISOString().slice(0, 10);
}

function rangoMes(anio, mes) {
    return {
        desde: fechaISO(anio, mes - 1, 1),
        hasta: fechaISO(anio, mes, 0)
    };
}

function calcularRangos(plan, hoy) {
    const fecha = new Date(`${hoy}T00:00:00Z`);
    const anio = fecha.getUTCFullYear();
    const mes = fecha.getUTCMonth() + 1;
    const rangos = [...plan.rangos];

    if (plan.semanasAtras !== null) {
        const diasDesdeLunes = (fecha.getUTCDay() + 6) % 7;
        const lunes = fecha.getUTCDate() - diasDesdeLunes - 7 * plan.semanasAtras;

        rangos.push({
            desde: fechaISO(anio, mes - 1, lunes),
            hasta: fechaISO(anio, mes - 1, lunes + 6)
        });
    }

    if (plan.ultimasSemanas != null) {
        const inicio = fecha.getUTCDate() - (7 * plan.ultimasSemanas - 1);
        rangos.push({ desde: fechaISO(anio, mes - 1, inicio), hasta: hoy });
    }

    if (plan.mesPasado) rangos.push(rangoMes(anio, mes - 1));

    for (const pedido of plan.meses) {
        const anioMes = pedido.anio ?? (pedido.mes <= mes ? anio : anio - 1);
        rangos.push(rangoMes(anioMes, pedido.mes));
    }

    return rangos;
}

// El CSV usa punto y coma. Un título entre comillas puede contener
// punto y coma, saltos de línea o comillas dobles escapadas.
function leerCsv(csv) {
    const texto = csv.replace(/^\uFEFF/, '');
    const filas = [];
    let fila = [];
    let campo = '';
    let entreComillas = false;

    function cerrarFila() {
        fila.push(campo);
        if (fila.length > 1 || fila[0] !== '') filas.push(fila);
        fila = [];
        campo = '';
    }

    for (let i = 0; i < texto.length; i++) {
        const caracter = texto[i];

        if (caracter === '"' && (entreComillas || campo === '')) {
            if (entreComillas && texto[i + 1] === '"') {
                campo += '"';
                i++;
            } else {
                entreComillas = !entreComillas;
            }
        } else if (!entreComillas && caracter === ';') {
            fila.push(campo);
            campo = '';
        } else if (!entreComillas && (caracter === '\n' || caracter === '\r')) {
            cerrarFila();
            if (caracter === '\r' && texto[i + 1] === '\n') i++;
        } else {
            campo += caracter;
        }
    }

    if (entreComillas) throw new Error('El CSV contiene un campo sin cerrar');
    cerrarFila();

    const [columnas, ...datos] = filas;
    for (const nombre of ['id_contenido', 'titulo', 'lastmod', 'marca']) {
        if (!columnas?.includes(nombre)) {
            throw new Error(`Falta la columna ${nombre} en el CSV de avisos`);
        }
    }

    return datos.map((valores, i) => {
        if (valores.length !== columnas.length) {
            throw new Error(`Número de columnas incorrecto en el registro ${i + 2} del CSV`);
        }
        return Object.fromEntries(columnas.map((nombre, j) => [nombre, valores[j]]));
    });
}

// Validación del plan anterior de LiteLLM.
// function fechaValida(valor) {
//     if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
//     const fecha = new Date(`${valor}T00:00:00Z`);
//     return Number.isFinite(fecha.getTime()) && fecha.toISOString().startsWith(valor);
// }
//
// function validarPlan(plan) {
//     const listaTexto = valor =>
//         Array.isArray(valor) && valor.every(v => typeof v === 'string' && v.trim());
//
//     if (
//         !plan ||
//         !(plan.semanasAtras === null ||
//             (Number.isSafeInteger(plan.semanasAtras) &&
//              plan.semanasAtras >= 0 && plan.semanasAtras <= 5200)) ||
//         !(plan.ultimasSemanas == null || (Number.isInteger(plan.ultimasSemanas) &&
//             plan.ultimasSemanas >= 1 && plan.ultimasSemanas <= 5200)) ||
//         typeof plan.mesPasado !== 'boolean' ||
//         !Array.isArray(plan.meses) ||
//         !plan.meses.every(m => m && Number.isInteger(m.mes) && m.mes >= 1 && m.mes <= 12 &&
//             (m.anio === null || (Number.isInteger(m.anio) && m.anio >= 1000 && m.anio <= 9999))) ||
//         !Array.isArray(plan.rangos) ||
//         !plan.rangos.every(r => r && fechaValida(r.desde) && fechaValida(r.hasta) &&
//             r.desde <= r.hasta) ||
//         !listaTexto(plan.marcas) ||
//         !listaTexto(plan.terminosTitulo) ||
//         !['asc', 'desc'].includes(plan.orden)
//     ) {
//         throw new Error('Plan de búsqueda de avisos no válido');
//     }
// }

// El filtro local solo se usa para consultas exclusivamente temporales.
function filtrarPeriodo(filas, plan, hoy) {
    const rangos = calcularRangos(plan, hoy);
    return filas.filter(aviso => {
        const fecha = aviso.lastmod.slice(0, 10);
        return rangos.some(r => fecha >= r.desde && fecha <= r.hasta);
    }).sort((a, b) => {
        const fecha = a.lastmod.localeCompare(b.lastmod);
        return (plan.orden === 'asc' ? fecha : -fecha) || a.id_contenido.localeCompare(b.id_contenido);
    });
}

function claveTitulo(texto) {
    return normalizar(texto).replace(/[^\p{L}\p{N}+#%]+/gu, ' ').trim();
}

function construirValue(ordenados) {
    const value = [];
    const vistos = new Set();
    for (const aviso of ordenados) {
        if (!aviso || vistos.has(aviso.id_contenido)) continue;
        vistos.add(aviso.id_contenido);
        // value.push({ scoring: 8 - value.length, id_contenido: aviso.id_contenido, titulo: aviso.titulo });
        const { id_contenido, titulo, lastmod, marca } = aviso;
        value.push({ scoring: 8 - value.length, id_contenido, titulo, lastmod, marca });
        if (value.length === 8) break;
    }
    return value;
}

function ordenarPorRelevancia(resultado, filas) {
    if (!Array.isArray(resultado?.value)) throw new Error('LiteLLM no devolvió una lista value');
    const porId = new Map(filas.map(fila => [fila.id_contenido, fila]));
    const validos = resultado.value.filter(item => porId.has(item?.id_contenido) &&
        Number.isInteger(item.scoring) && item.scoring >= 1 && item.scoring <= 8);
    if (resultado.value.length && !validos.length) throw new Error('LiteLLM no devolvió identificadores y puntuaciones válidos');
    // El título siempre se recupera del CSV, nunca se sustituye por texto del modelo.
    return validos.sort((a, b) => b.scoring - a.scoring).map(item => porId.get(item.id_contenido));
}

module.exports = { parseGeneratedJsonString, fechaMadrid, planTemporalDirecto, leerCsv,
    filtrarPeriodo, claveTitulo, construirValue, ordenarPorRelevancia };

// Filtro de títulos anterior y exportaciones originales.
// function filtrarAvisos(question, plan, hoy) {
//     const rangos = calcularRangos(plan, hoy);
//     const marcas = plan.marcas.map(normalizar);
//     const terminos = plan.terminosTitulo.map(normalizar);
//     const vistos = new Set();
//
//     const avisos = leerCsv(question).filter(aviso => {
//         const fecha = aviso.lastmod.slice(0, 10);
//         if (rangos.length && !rangos.some(r => fecha >= r.desde && fecha <= r.hasta)) {
//             return false;
//         }
//         if (marcas.length && !marcas.includes(normalizar(aviso.marca))) return false;
//
//         const titulo = normalizar(aviso.titulo);
//         if (!terminos.every(termino => titulo.includes(termino))) return false;
//
//         const clave = JSON.stringify(aviso);
//         if (vistos.has(clave)) return false;
//         vistos.add(clave);
//         return true;
//     });
//
//     avisos.sort((a, b) => {
//         const porFecha = a.lastmod.localeCompare(b.lastmod);
//         if (porFecha !== 0) return plan.orden === 'asc' ? porFecha : -porFecha;
//         return a.id_contenido.localeCompare(b.id_contenido);
//     });
//
//     return avisos;
// }
//
// module.exports = { parseGeneratedJsonString, fechaMadrid, planTemporalDirecto, validarPlan, filtrarAvisos };
