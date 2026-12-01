# Huecos para un demo e2e a lo largo de la capacitación

Observado el 2026-11-30 al tomar las capturas contra el stack local (`http://localhost`), con un usuario por rol. Cada hueco dice **qué se vio**, **por qué afecta el demo** y **qué haría falta**. Lo marcado *(por verificar)* no lo probé de punta a punta.

## 1. Bloqueantes: sin esto el hilo del demo no se puede contar en vivo

| # | Hueco | Qué se vio | Qué hace falta |
|---|---|---|---|
| B1 | **No hay un seed de demo** | Todo el ambiente está lleno de datos de E2E: «E2E Deployment Candidate v242», canales «ARIA E2E canal E2E-…», 77 solicitudes de despliegue (16 pendientes), taxonomías y datasets `aria_e2e_…`. | Un target tipo `make demo-seed` / `make demo-reset` que deje un ambiente limpio con: canales Digital y Tarjetas, 3–4 taxonomías y modus operandi reales, la v13 en producción y la v14 en borrador, y la alerta de Ana. |
| B2 | **La cola de analistas está saturada con alertas viejas** | 706 alertas «referidas a analista», tiempos en cola de ~69.000 min, «Desbordamiento de analistas 706/8». | Purgar o cerrar alertas viejas en el seed, o un filtro de antigüedad en la cola. Con esto no se puede mostrar «tomar la alerta de Ana». |
| B3 | **No hay una alerta «bonita» de punta a punta** | La alerta abierta muestra «El agente aún no decide», clasificación `unknown`, «no encontró un registro enlazado» y «No hay historial de transacciones disponible para este cliente». | Una alerta sembrada con cliente que tenga perfil e historial, que recorra todo el pipeline y quede escalada sin tomar. Idealmente un endpoint o script «inyectar alerta de demo». |
| B4 | **Faltan marcas maduras recientes** | Dashboard y Monitor del último día dicen «sin datos» o «en maduración» en falsos positivos, fraude no detectado y SLA. | Datos históricos con `fraud_label` maduro en el rango del demo (fechas relativas a «hoy»), para que los indicadores tengan valores. |
| B5 | **No hay una sesión del optimizador con éxito** | Monitor → Optimizador: 26 sesiones (20 en pausa, 6 esperando al Channel Manager); experimentos: 5 fallaron, 1 rechazado por restricción, **ninguno cumplió el objetivo**. La pestaña Optimizador de la configuración dice «Aún no hay sesiones». | Una sesión preparada con al menos un experimento exitoso, para demostrar validación retrospectiva, release y shadow → canary → rollback. Sin ella, la sesión 5 queda solo en diapositivas. |
| B6 | **No hay pantalla para crear usuarios ni asignar roles** | Los usuarios solo se crean por API con el token de arranque (`X-Bootstrap-Token`). | Para la capacitación (un usuario por participante) hace falta un alta masiva o una pantalla de administración de usuarios para el Manager. |

## 2. Datos que se ven mal en pantalla

| # | Hueco | Qué se vio |
|---|---|---|
| D1 | Indicadores de explicabilidad alarmantes | Alucinaciones 85,0 % y uso correcto de datos 15,0 %, probablemente por evaluaciones de E2E con mocks. En un demo esto genera la pregunta equivocada. |
| D2 | Respaldos fallidos visibles | El historial muestra respaldos con error («Object of type bytes is not JSON serializable», «Errno 17 File exists»). |
| D3 | Procesado por ARIA 1,0 % | En Monitor → Indicadores de área, porque casi todo se escaló. Contradice el mensaje «ARIA resuelve lo que puede». |
| D4 | Histórico todo «Pendiente» | No hay alertas con marca confirmada o corregida para mostrar la auditoría de revisiones. |

## 3. Huecos de producto o UX que se notan durante el demo

| # | Hueco | Detalle |
|---|---|---|
| P1 | La guarda de despliegue es global, no por versión | En `src/routes/configuracion.tsx` (~línea 362), «Corre al menos un test antes de desplegar» se cumple si **cualquier** test run del sistema terminó bien, no si se probó **esta** versión. El propio comentario lo reconoce. En la capacitación decimos «sin test no se despliega»: alguien lo va a notar. |
| P2 | Idioma mezclado | «Pending Alerts for Analyst», «Yellow flags», «Red flags», «Vector store» en una interfaz en español. |
| P3 | «Cambios sin guardar» al abrir | Al entrar a Configuración, la versión aparece como «Cambios sin guardar» sin que nadie haya editado nada. Confunde al explicar el ciclo de versiones. |
| P4 | El ciclo de versionado es solo un tooltip | «Ver ciclo de versionado» se abre al pasar el mouse; en un proyector o con pantalla táctil es difícil de mostrar. |
| P5 | El panel de releases está escondido | «Liberación de experimentos» es una pestaña dentro del Optimizador del Monitor y pide pegar los UUID de sesión y experimento a mano. Para el demo sería mejor un botón «Llevar a producción» desde el experimento. |
| P6 | Aprobaciones hechas por un usuario técnico | Todas las solicitudes dicen «Aprobada por E2E Observability». Sin el seed (B1) no se ve la separación de funciones entre personas. |

## 4. Integraciones que no existen en el ambiente local *(por verificar)*

| # | Hueco | Efecto en el demo |
|---|---|---|
| I1 | ARIC | «Las notas viajan como comentario ARIC» no se puede mostrar; solo se ve el evento original guardado. |
| I2 | Voicebot | «En llamada con Voicebot» siempre en 0: el playbook voicebot → analista no se puede demostrar en vivo. |
| I3 | Contracargos / área de disputas | La remarcación de la sesión 7 se hace a mano; no hay una fuente que la dispare. |
| I4 | Simulador de tráfico (escenarios) | La lista de escenarios solo aparece si ya existen; no encontré cómo crearlos desde la UI para la sesión 6. |

## Orden sugerido para cerrar los huecos

1. **B1 + B2 + B3 + B4**: un solo `demo-seed` lo resuelve casi todo, incluidos D1–D4 y P6.
2. **B5**: una sesión del optimizador grabada o sembrada con un experimento exitoso.
3. **B6**: alta masiva de usuarios para los participantes.
4. **P1** (guarda por versión) y **P2–P5**: mejoras de producto, no bloquean el demo.
