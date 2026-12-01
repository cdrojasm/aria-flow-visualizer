# Guion · Sesión 4 — Fraud Analyst, Ops y Data

**Duración:** 120 min · **Audiencia:** Fraud Analysts, Ops Analysts, Data Analysts · **Presentación:** `sesion-4-fraud-ops-data.html`

## Elenco
| Pestaña | Usuario | Para qué |
|---|---|---|
| A | Fraud Analyst | Tomar y resolver la alerta de Ana |
| B | Fraud Analyst 2 | Provocar «Otro analista tomó esta alerta» |
| C | Ops Analyst | Dashboard y Monitor |
| D | Data Analyst | Datasets, Vector Store, modelos |

## Preparación
- [ ] La **alerta de Ana** está en **Pending Alerts for Analyst**, sin tomar.
- [ ] La cola tiene pocas alertas (5–15) y recientes; no cientos de alertas viejas.
- [ ] La matriz de analistas tiene analistas disponibles a la hora del demo.
- [ ] Hay tráfico del día (simulador o carga previa) para que el Dashboard tenga datos.
- [ ] Un dataset pequeño listo para particionar y un modelo entrenado en Operaciones.

## Guion

### Bloque Fraud Analyst · 0:00–0:35

**0:00 · Diapositiva 2 · La bandeja.** **Hace (A):** En proceso → **Pending Alerts for Analyst**. Señala tiempo en cola, veredicto y el contador de analistas libres.

**0:05 · Diapositiva 3 · La reserva.** **Hace (A):** **Tomar** la alerta de Ana.
**Hace (B):** intenta tomar la misma → **Debe verse:** «Otro analista tomó esta alerta».
**Hace (A):** intenta abrir otra → **Debe verse:** «Ya estás atendiendo otra alerta…» (solo lectura).
**Dice:** «Una a la vez, reservada por 30 minutos.»

**0:12 · Diapositiva 4 · Leer.** **Hace (A):** en la alerta de Ana, lee el razonamiento, el perfilamiento y la objeción adversarial.
**Dice:** «No se repite el análisis: se valida o se descarta la hipótesis del agente.»

**0:20 · Diapositivas 5–6 · Decidir.** **Hace (A):** **Confirmar fraude (bloquear)** con la nota:
> «Cliente confirmó por teléfono que no reconoce la transferencia; dispositivo nuevo y beneficiario inscrito minutos antes. Se bloquea.»

Primero intenta con la nota «fraude» → **Debe verse:** el mínimo de caracteres impide continuar.
**Dice:** «Esta nota viaja a ARIC y la va a leer el equipo de fraude.»

**0:30 · Diapositiva 7 · Avisos.** Lee la tabla; pregunta cuál es el más grave (matriz sin analistas).

### Bloque Ops Analyst · 0:35–1:05

**0:35 · Diapositiva 8 · Dashboard.** **Hace (C):** Dashboard, rango **Último día** → señala la foto en tiempo real (cada 20 s) y el aviso de desbordamiento.
**0:42 · Diapositiva 9 · Tendencias.** **Hace (C):** rango **Mes** → pestaña **Histórico** → señala las marcas de despliegue en la serie. Pestaña **Por dimensión** → agrupa por canal.
**0:50 · Diapositivas 10–11 · Monitor.** **Hace (C):** Monitor → **Indicadores técnicos** → Pasos del workflow. Luego **Explicabilidad** → alucinaciones y uso correcto de datos.
**0:58 · Diapositiva 12 · Escalar.** **Dinámica:** el grupo redacta el aviso del «viernes sin analistas» con captura y filtros.

### Bloque Data Analyst · 1:05–1:40

**1:05 · Diapositiva 13 · Datasets.** **Hace (D):** Biblioteca → **Datasets** → **Extraer / derivar** desde alertas del segmento Digital del último mes → **Particionar** 80/20.
**1:18 · Diapositiva 14 · Vector Store.** **Hace (D):** Biblioteca → **Vector store** → **Probar búsqueda** con «llamada del banco pidiendo transferencia de seguridad». Señala qué devuelve.
**1:28 · Diapositiva 15 · Modelos.** **Hace (D):** Modelos → **Nuevo modelo** → recorre *Datos y objetivo → Variables → XGBoost → Revisión* sin lanzar. Luego **Operaciones** → muestra un entrenamiento completado.

### 1:40 · Diapositivas 16–17 · Práctica y cierre (20 min)

## Plan B
| Si… | Entonces… |
|---|---|
| La alerta de Ana ya fue tomada | Liberarla desde el usuario que la tiene o usar otra escalada. |
| La cola tiene cientos de alertas | Filtrar por segmento y mostrar solo la de Ana. |
| La reserva venció durante la demo | Muy buen momento para mostrar «Tu reserva ya no está activa». |
