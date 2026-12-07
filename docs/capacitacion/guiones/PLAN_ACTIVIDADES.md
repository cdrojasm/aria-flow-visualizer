# Programación de actividades — preparación del ambiente de pruebas

Plan por hitos para dejar ARIA listo para las prácticas de la capacitación y para generar pruebas. El detalle de qué debe existir está en [PREPARACION_PRUEBAS.md](PREPARACION_PRUEBAS.md); los bloqueantes conocidos, en [HUECOS_DEMO_E2E.md](HUECOS_DEMO_E2E.md).

Columnas: **Entregable** (qué queda hecho), **Listo cuando** (criterio verificable), **Depende de**, **Lo usa** (sesión de capacitación). Responsables y fechas: por asignar.

## Avance (2026-12-06)

Hecho con los targets `training-data-prepare` y `training-seed` del backend (el histórico, por el endpoint de importación de histórico) (ver [PREPARACION_PRUEBAS.md](PREPARACION_PRUEBAS.md#cómo-se-carga-el-ambiente)), a partir de `Muestra_total_ARIA_JUl.csv`:

| Estado | Actividades |
|---|---|
| Hecho | 0.4 operación base · 1.1 esquema · 1.2 datos fuente (20.000 alertas) · 1.3 datasets · 2.1 biblioteca · 2.3 features · 2.4 modelos · 2.5 configuración v1/v2 · 2.6 test run de referencia |
| Pendiente | 0.1 limpieza de datos E2E · 0.2 usuarios de participantes · 0.3 `demo-reset` · 2.2 generación del Vector Store · hitos 3 a 7 |

## Hito 1 — Generación de insumos

| # | Actividad | Entregable | Listo cuando | Depende de | Lo usa |
|---|---|---|---|---|---|
| 1.1 | Extracción del esquema de alertas | Esquema vigente aprobado y catálogos de eventos | El esquema está aprobado en ARIA y los catálogos cargados | — | S3, S4 |
| 1.2 | Datos fuente | Alertas históricas con `fraud_label` maduro, con fechas relativas a «hoy» | Dashboard y Monitor muestran FP, fraude no detectado y SLA sin «en maduración» | 1.1 | S1, S4, S5 |
| 1.3 | Datasets de entrenamiento y prueba | Dataset de calidad (maduro, balanceado, mapeado, con partición) y dataset de volumen | Ambos en Biblioteca con nombre «propósito · periodo» y resumen revisado | 1.1, 1.2 | S4, S6 |

> Orden sugerido: el esquema antes que los datasets, porque el mapeo de 1.3 lo necesita.

## Hito 2 — Artefactos y biblioteca

| # | Actividad | Entregable | Listo cuando | Depende de | Lo usa |
|---|---|---|---|---|---|
| 2.1 | Elementos de biblioteca | Canales, taxonomías, modus operandi con playbook, flags, casos similares, watchlists | Cada elemento tiene una descripción clara; la búsqueda del Vector Store devuelve resultados con sentido | 1.1 | S3, S4 |
| 2.2 | Vector Store | Generación construida, probada y promovida | El panel de búsqueda encuentra el modus operandi correcto para un caso de ejemplo | 2.1 | S3, S4, S5 |
| 2.3 | Feature extraction | Recetas de features sobre el esquema, incluida «está en watchlist» | Las recetas validan contra el esquema vigente | 1.1, 2.1 | S4 |
| 2.4 | Modelos | Un modelo activo y uno candidato | Ambos pasan el probador de contrato; el activo lo activó Manager o Release Manager | 1.3, 2.3 | S3, S4 |
| 2.5 | Primera versión de la configuración | v13 en producción y v14 en borrador (segmento Digital), con segmento por defecto y uno por canal | La v13 está desplegada y la v14 difiere solo en la rúbrica de dispositivos nuevos | 2.1, 2.4 | S3, S6, S7 |
| 2.6 | Primer setup de pruebas | Instancias de test, máximo de runs, política de limpieza, timeout, y un test run de referencia de la v13 | Un test run de la v13 sobre el dataset de calidad terminó bien | 1.3, 2.5 | S6 |

## Hito 3 — Simulación de eventos

| # | Actividad | Entregable | Listo cuando | Depende de | Lo usa |
|---|---|---|---|---|---|
| 3.1 | Simulador desde dataset | Escenario sembrado desde el dataset de volumen | La previsualización muestra qué y cuánto se enviará | 1.3, 2.5 | S6 |
| 3.2 | Prueba de concepto | Un escenario corrido de punta a punta | Las alertas aparecen en Dashboard y En proceso; pausar y detener funcionan | 3.1, llave de paso > 0 % | S1, S6 |
| 3.3 | Simulación de atascamiento | El «viernes sin analistas»: cola de analistas creciendo | El Dashboard muestra escaladas esperando y el aviso de analistas no disponibles | 3.2 | S3, S4 |
| 3.4 | Periodicidad del simulador | Ejecución programada que mantenga alertas frescas | Antes de cada sesión hay alertas recientes, incluidas escaladas sin tomar (una por participante) | 3.2 | S1, S4 |

## Hito 4 — Remarcación y rollback

| # | Actividad | Entregable | Listo cuando | Depende de | Lo usa |
|---|---|---|---|---|---|
| 4.1 | Listado de alertas para remarcar | Alertas en el Histórico para confirmar y para cambiar, incluida la alerta de Ana | El Fraud Reviewer puede confirmar y cambiar marcas con motivo | 1.2, 3.2 | S7 |
| 4.2 | CSV de corrección masiva | Archivo de ejemplo válido | La carga aplica y deja historial | 4.1 | S7 |
| 4.3 | Rollback de configuración | v14 desplegada sobre v13 | «Activar esta versión» disponible en la v13 | 2.5, 2.6 | S7 |

## Lo que falta: actividades fuera de los hitos 1–4

Esto aparece en [PREPARACION_PRUEBAS.md](PREPARACION_PRUEBAS.md) y todavía no está en los hitos.

### Hito 0 — Ambiente y usuarios (antes de todo)

| # | Actividad | Entregable | Listo cuando | Depende de | Lo usa |
|---|---|---|---|---|---|
| 0.1 | Limpieza del ambiente | Ambiente sin datos de E2E ni cola saturada (B1, B2) | No aparecen elementos `aria_e2e_…` ni alertas viejas en cola | — | Todas |
| 0.2 | Usuarios por rol | Usuarios para los 7 roles y uno por participante (B6) | Cada participante entra y ve los módulos de su rol | — | Todas |
| 0.3 | Seed y reset reproducibles | `make demo-seed` / `make demo-reset` que ejecuten los hitos 1–5 | Un reset seguido de un seed deja el ambiente listo sin pasos manuales | Hitos 1–5 | Todas |
| 0.4 | Operación base | Matriz de analistas, voicebot, descarte, maduración, muestreo > 0 %, tramos de monto | La pestaña Operación tiene valores realistas y queda historial | — | S1, S3, S4 |

### Hito 5 — Optimizador

| # | Actividad | Entregable | Listo cuando | Depende de | Lo usa |
|---|---|---|---|---|---|
| 5.1 | Habilitar el optimizador | Presupuesto, sesiones concurrentes, timeout, muestreador; todos los prompts activos | Se puede lanzar una sesión sin error | 2.5 | S5 |
| 5.2 | Sesión con éxito (B5) | Sesión terminada con al menos un experimento ganador | El veredicto se ve en el Monitor → Optimizador | 1.2, 5.1 | S5 |
| 5.3 | Release en curso | Release del experimento en shadow o canary | Se puede revertir desde Liberación de experimentos | 5.2 | S5, S7 |

### Hito 6 — Otros de la sesión 7

| # | Actividad | Entregable | Listo cuando | Depende de | Lo usa |
|---|---|---|---|---|---|
| 6.1 | Alertas archivadas | Alertas en cold storage | Se encuentran por UUID; se puede retener y levantar la retención | 1.2 | S7 |
| 6.2 | Respaldos sanos (D2) | Al menos un respaldo exitoso, sin errores visibles en el historial | La lista de respaldos no muestra fallos | — | S7 |
| 6.3 | Políticas de retención | Retención en base de datos y en cold storage configuradas | Visibles en Configuración | — | S7 |

### Hito 7 — Documentación y ensayo

| # | Actividad | Entregable | Listo cuando | Depende de | Lo usa |
|---|---|---|---|---|---|
| 7.1 | Plantillas de documentación | Fichas de dataset y modelo, registro de test runs, comparativo, mensaje de versión, plan de reversa | Las plantillas están en el repositorio | — | S4, S6 |
| 7.2 | Documentar la prueba de referencia | La prueba v14 vs. v13 documentada con las plantillas | Sirve como ejemplo resuelto en la sesión 6 | 2.6, 7.1 | S6 |
| 7.3 | Ensayo general | Recorrido de los 7 guiones contra el ambiente sembrado | Cada sesión cumple su lista de PREPARACION_PRUEBAS.md | Todos | Todas |

## Ruta crítica

```
0.1 → 1.1 → 1.2 → 1.3 → 2.4 → 2.5 → 2.6 → 3.1 → 3.2 → 4.x / 5.x → 0.3 → 7.3
           ↘ 2.1 → 2.2 / 2.3 ↗
```

Lo que más retrasa todo es **1.2: datos con marcas maduras y fechas recientes**. Sin ellos no hay datasets, modelo, optimizador ni indicadores.

En paralelo, desde el primer día: 0.2, 0.4, 6.2, 6.3 y 7.1.
