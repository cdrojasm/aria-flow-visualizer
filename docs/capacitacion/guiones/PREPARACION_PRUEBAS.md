# Preparación del ambiente para las prácticas y pruebas

Qué debe existir en ARIA antes de cada sesión de capacitación y antes de generar una prueba (test run o escenario). Sale de las prácticas, demostraciones y ejemplos de las presentaciones 1 a 7. No es un inventario del ambiente actual: contrastarlo con [HUECOS_DEMO_E2E.md](HUECOS_DEMO_E2E.md).

## Cómo se carga el ambiente

Tres targets de Make en `../backend`. Los tres son idempotentes: se pueden volver a correr y solo crean lo que falta.

```bash
cd ../backend
make local-docker-run                       # stack local (backend); luego `make run` en frontend_mockup
make local-auth-up                          # solo si la API arrancó sin token de aprovisionamiento
make training-data-prepare SRC=/ruta/Muestra_total_ARIA_JUl.csv
make training-seed                          # operación, esquema, canales, biblioteca, watchlist, datasets, modelos, configuración
make training-seed PHASES=history          # un mes de histórico para Dashboard y Monitor (endpoint de importación)
```

| Paso | Qué deja | Tiempo aprox. |
|---|---|---|
| `training-data-prepare` | `datasets/capacitacion/`: `historico.csv` (20.000), `calidad.csv` (5.000), `volumen.csv` (2.000), disjuntos y deterministas, con las fechas corridas para que el mes termine ayer, y `manifest.json` con el corrimiento y las distribuciones | 5 min |
| `training-seed` | Tramos de monto, matriz de analistas (3 de noche), voicebot · canales «Canales digitales» y «Tarjetas» · 4 taxonomías, 5 modus operandi con playbook, 5 flags, 6 casos similares · watchlist de 25 beneficiarios reportados · datasets `capacitacion_calidad` y `capacitacion_volumen` · modelos `capacitacion-base` (activo) y `capacitacion-biocatch` · configuración «Capacitación · práctica» v1 y v2, test run de la v2 y solicitud de despliegue pendiente | 10–15 min |
| `training-seed PHASES=history` | Sube `historico.csv` por el endpoint de importación de histórico (partes reanudables) y espera el procesamiento por tramos: 20.000 alertas cerradas con decisión de ARIA, resolución del analista y revisión de fraude con las fechas del archivo | 15–30 min |

Detalles:

- **Fase por fase:** `make training-seed PHASES=datasets,models`. Fases: `operation`, `schema`, `channels`, `library`, `watchlists`, `datasets`, `models`, `configuration`, `vector_store`, `full_configuration`, `session3`.
- **Sesión 3:** la fase `configuration` deja «Capacitación · práctica» v1 **activa en producción** y la solicitud de la v2 pendiente (solo 2 cambios). La fase `session3` crea los 7 usuarios `capacitacion.<rol>@aria.test`, 20 participantes (`TRAINING_PAIRS`, por defecto 10 parejas) y una configuración de práctica por pareja. Las contraseñas quedan en `backend/datasets/capacitacion/credenciales.csv` (modo 600, fuera de git) y se reutilizan en cada corrida.
- **Ambiente limpio:** antes de sembrar, `make db-backup` y después limpiar los datos de E2E. `make e2e-clean` corta a los 30 s, así que en un ambiente grande conviene ejecutar el limpiador directamente (`DynamoE2EStateCleaner`, ver el historial de 2026-12-07) y luego `docker compose restart api aria-worker-main`. Los datasets viven en el almacenamiento de objetos y se borran aparte por la API.
- **Modelos:** la plataforma entrena cada modelo una sola vez; si cambia el dataset, el seed crea uno nuevo cuyo tag lleva la huella del dataset (`capacitacion-xgb-base-<huella>`).
- **Usuarios:** el seed usa cuentas de servicio `seed.<rol>@aria.test` y les pone una contraseña aleatoria nueva en cada corrida. No se imprime ni se guarda. Las cuentas de los participantes se crean aparte.
- **Decisión de ARIA en el histórico:** se toma de `reviewstatus_first` (`no-risk` → deja pasar, `risk` → bloquea, `risk-suspected` → escala a analista). El analista resuelve con `marcacion_final` y la verdad final es `tipo`. De ahí salen los falsos positivos y el fraude no detectado.
- **Fechas:** el corrimiento es en semanas completas, así se conservan el día de la semana y la hora. Las marcas que quedarían en el futuro se recortan a la fecha de fin, y el manifiesto dice cuántas fueron.
- **Versión «v14»:** en el ambiente sembrado, la v14 del hilo es la **v2** de «Capacitación · práctica».

## Importación de histórico (navegador o API)

En **Histórico de Gestión de Fraude → Importar histórico** (solo Manager, permiso `history_import`) se carga un export de alertas ya decididas (formato ARIC):

1. Elegir el CSV, escribir IMPORTAR y pulsar «Subir e importar». Se sube en partes de 5 MB; si se corta la red o se recarga la página, volver a elegir **el mismo archivo** (o «Ver» en *Importaciones recientes*) envía solo las partes que faltan.
2. El worker de datos procesa por lotes de 200 filas y guarda su posición tras cada lote. **Pausar / Reanudar / Cancelar** actúan en el siguiente borde de lote; si el worker se cae, «Reanudar» sigue desde la última posición guardada. Nunca se crea dos veces la misma alerta (id = evento), ni se aplica dos veces su revisión de fraude.
3. Filas inválidas (fecha ilegible, decisión sin mapear) se cuentan y se listan; no detienen la carga.
4. **Deshacer importación** borra solo las alertas que creó esa importación y realinea los indicadores.

Por API es lo mismo (`/api/v0/alert-history-imports`: crear, `PUT .../parts/{n}`, `start`, `pause`, `resume`, `cancel`, `undo`); la fase `history` de `make training-seed` lo usa. Se puede apagar por ambiente con `ALERT_HISTORY_IMPORT_ENABLED=false`.

### En OKD

Todo va por la API pública, sin pods ni `oc cp`:

```bash
cd backend
ARIA_BASE_URL=https://<ruta-de-aria> ARIA_BOOTSTRAP_TOKEN=<token> make training-seed
```

(`SSL_CERT_FILE=<CA>` si la ruta usa un certificado corporativo.) O, para el histórico, desde el navegador con la pantalla de arriba. Ojo: el seed aprueba esquema, cambia la operación, activa modelo y configuración: úsalo en un namespace de capacitación, no en el productivo real.

## 1. Por sesión

### Sesión 1 — Plataforma
1. Un usuario por participante con su rol asignado (se valida qué módulos ve cada rol).
2. API arriba; el menú muestra **ARIA Agente · Operativo**.
3. **Alertas ya procesadas** en Histórico y En proceso, con segmento, método del playbook, acción ejecutada y razonamiento del agente visibles.
4. Al menos una alerta dentro de la **muestra de evaluación de calidad** (muestreo > 0 %).
5. Datos en el Dashboard (cola y estados).

### Sesión 2 — Roles y gobierno
- Nada propio: la práctica es un quiz y una dinámica hablada.
- Opcional para la demostración: una configuración con varias versiones en el grafo y cambios en el historial de Operación.

### Sesión 3 — Channel Manager y Manager
1. Usuarios Channel Manager, Manager y Release Manager.
2. **Configuración de práctica** con una versión desplegada sobre la cual iniciar una nueva.
3. **Canales activos** en Biblioteca (sin ellos no se crea un segmento).
4. Biblioteca mínima: taxonomías, modus operandi, flags, casos similares y watchlists.
5. **Asistente ARIA habilitado** y un texto de patrón ficticio para crear un modus operandi.
6. Un modelo XGBoost activo y uno candidato (probador de contrato). La activación la hacen el Manager o el Release Manager.
7. Operación configurada: matriz de analistas, llave de paso, voicebot, descarte de cola, maduración y muestreo.
8. **Una solicitud de despliegue pendiente** hecha por otra persona, para practicar la lista de revisión.
9. Datos en el Monitor para el ejemplo de escaladas por segmento.

### Sesión 4 — Fraud Analyst, Ops y Data
1. Usuarios Fraud Analyst, Ops Analyst y Data Analyst.
2. **Alertas escaladas a analista sin tomar**, una por participante (la reserva es individual, 30 min). Idealmente alertas parecidas para comparar notas.
3. Matriz de analistas con disponibilidad en la franja de la sesión.
4. **Histórico con varios días de datos** (canales y horas variados) para encontrar la hora con peor SLA.
5. Monitor con datos de calidad, salud y evaluación.
6. **Alertas históricas con marcas maduras** de un segmento y periodo concretos, para extraer el dataset.
7. Esquema de alerta vigente para el mapeo.
8. Un archivo para cargar como dataset (opcional).
9. Recetas de features, un modelo entrenado o un entrenamiento en curso, y una generación del Vector Store para la búsqueda.

### Sesión 5 — Agente Optimizador
1. **Optimizador habilitado** en Configuración: presupuesto, sesiones concurrentes, timeout y muestreador.
2. **Todos los prompts del agente activos** (si falta uno, la sesión no lanza).
3. Suficientes **alertas maduras por segmento**: agregados de al menos 30 casos; sin muestra mínima no hay ganador.
4. Costo máximo bajo, para que la sesión se pause y pida aprobación en la práctica.
5. Channel Manager (aprueba esperas) y Release Manager o Manager (shadow → canary).
6. Una sesión ya terminada con veredicto, por si la de la práctica no alcanza en 25 minutos.

### Sesión 6 — Configuración, pruebas y promoción
1. Parejas con **roles cruzados** (Channel Manager / Release Manager) en cuentas distintas.
2. Una versión en producción y otra desplegada anteriormente.
3. **Dataset de calidad** maduro, balanceado y mapeado, el mismo para todas las parejas.
4. **Dataset de volumen** para el escenario.
5. Instancias de test disponibles y máximo de test runs suficiente para todas las parejas.
6. Llave de paso > 0 % (el simulador la respeta).
7. Horario que permita programar la migración a 30 minutos o más.

### Sesión 7 — Rollbacks, remarcación y otros
1. **Al menos dos versiones desplegadas anteriormente** («Activar esta versión»).
2. **Un release del optimizador en curso** (shadow o canary) para revertir.
3. **Alertas en el Histórico** para remarcar: unas para confirmar y otras para cambiar.
4. Un **CSV** de corrección masiva.
5. Usuario Fraud Reviewer.
6. **Alertas archivadas** para buscar por UUID y practicar retener / levantar retención legal.
7. **Respaldos existentes** y usuario Manager. No restaurar en un ambiente compartido.
8. Políticas de retención configuradas.

### Dependencias entre sesiones
- S3 deja segmentos y versiones que usa S6.
- S5 deja el release que se revierte en S7.
- S6 deja las versiones desplegadas que se reactivan en S7.

Si las sesiones no se dan en orden o en el mismo ambiente, sembrar esos datos de antemano.

## 2. Recursos a cargar para generar una prueba

En este orden, porque cada bloque depende del anterior.

**Usuarios**
1. Channel Manager
2. Data Analyst
3. Manager o Release Manager (distinto de quien solicita el despliegue)

**Biblioteca: base**
4. Esquema de alerta vigente
5. Catálogos de eventos
6. Canales activos

**Biblioteca: conocimiento**
7. Taxonomías
8. Modus operandi con su playbook
9. Flags asociados
10. Casos similares
11. Watchlists
12. Generación del Vector Store construida y promovida

**Modelos**
13. Recetas de features (incluida «está en watchlist»)
14. Modelo XGBoost entrenado o cargado, que pase el probador de contrato y esté activo

**Datasets**
15. Alertas históricas con marcas maduras
16. Dataset de calidad: maduro, fraude / no fraude balanceado, mapeado al esquema, con partición
17. Dataset de volumen para el escenario

**Configuración**
18. Versión en producción como referencia
19. Segmentos: el de por defecto y al menos uno por canal, con filtros
20. Etapas con su modelo de lenguaje y rúbricas
21. Instancias de test (Infraestructura)
22. Ajustes de Test: máximo de runs, política de limpieza, timeout de ciclos
23. Ventana de maduración (Operación)
24. Llave de paso > 0 %

## 3. Documentación para las pruebas

**Diseño de la prueba**
1. Objetivo: qué problema se ataca y qué se espera que mejore.
2. Descripción del cambio: segmento y etapa tocados (un solo cambio o un grupo coherente).
3. Versión de referencia contra la que se compara.
4. Criterios de éxito: métricas y umbrales (falsos positivos, fraude no detectado, escaladas, tokens, tiempo por caso).

**Datos y conocimiento**
5. Ficha de cada dataset: nombre con propósito y periodo, origen, filtros, marcas maduras, balance, mapeo y partición.
6. Ventana de maduración usada.
7. Descripciones de la biblioteca (se indexan para la búsqueda semántica).
8. Playbook de cada modus operandi.
9. Ficha del modelo: dataset de entrenamiento, features, métricas y resultado del probador de contrato.

**Evidencia**
10. Registro de test runs: ID, configuración, dataset y fecha.
11. Comparativo lado a lado nueva vs. vigente sobre el mismo dataset.
12. Revisión manual de los casos que cambiaron de decisión.
13. Resultado del escenario de volumen (cola, cupos, SLA), si el cambio afecta la operación.

**Promoción**
14. Mensaje de la versión: qué cambia y por qué.
15. Checklist de 10 puntos de la sesión 6 diligenciado.
16. Lista de revisión del aprobador (sesión 3) y registro de devoluciones con su observación.
17. Plan de despliegue: franja de bajo volumen y escalones de la llave de paso con criterio para avanzar.
18. Aviso a Ops y analistas de turno.
19. Plan de reversa: a qué versión desplegada anteriormente se vuelve.
