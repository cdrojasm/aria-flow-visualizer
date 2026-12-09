# Guion · Sesión 3 — Channel Manager y Manager

**Duración:** 120 min · **Audiencia:** Channel Managers, Managers, Release Managers · **Presentación:** `sesion-3-channel-manager-y-manager.html`

## Elenco
| Pestaña | Usuario | Para qué |
|---|---|---|
| A | Channel Manager | Segmentos, etapas, biblioteca, asistente, modelos |
| B | Manager | Operación inmediata, incidente, aprobaciones |

## Preparación
Todo esto lo deja listo el seed de capacitación (ver [PREPARACION_PRUEBAS.md](PREPARACION_PRUEBAS.md#cómo-se-carga-el-ambiente)):

- [ ] La configuración **«Capacitación · práctica»**: v1 **activa en producción** (la «v13» del hilo) con los segmentos Canales digitales y Tarjetas, y v2 con la rúbrica «Dispositivo nuevo o manipulado» en Canales digitales (la «v14»).
- [ ] La solicitud de despliegue **«v2 · rúbrica de dispositivos nuevos en Digital»** pendiente, con un test run terminado.
- [ ] Canales «Canales digitales» y «Tarjetas» activos en Biblioteca → Canales.
- [ ] El modus operandi «Suplantación telefónica (vishing)» con playbook voicebot → analista (más 4 modus operandi, 4 taxonomías, 5 flags y 6 casos similares).
- [ ] Los modelos `capacitacion-xgb-base-<hash>` (activo, ROC-AUC 0,681 · F1 0,649) y `capacitacion-xgb-biocatch-<hash>` (candidato, ROC-AUC 0,706 · F1 0,644). El sufijo `<hash>` lo agrega el seed según el contenido del dataset.
- [ ] Un mes de histórico en el Monitor (alertas cerradas con decisión, analista y revisión de fraude).
- [ ] Matriz de analistas con 3 en la franja nocturna (horas 0–5 del perfil «Día regular») y voicebot habilitado con 20 slots.
- [ ] El asistente habilitado y respondiendo (verificado el 2026-12-07).
- [ ] Una configuración por pareja: «Capacitación · práctica · pareja 01» a «· pareja 10».
- [ ] Usuarios: `capacitacion.<rol>@aria.test` para quien presenta y `participante01`–`participante20@aria.test` para la práctica. La pareja N es participante 2N−1 (Channel Manager) y 2N (Manager). Contraseñas en `backend/datasets/capacitacion/credenciales.csv` (local, fuera de git): entregarlas en papel o por el canal interno, nunca por correo ni chat.

## Guion

### 0:00 · Diapositivas 1–2 · Dos roles (10 min)
**Dice:** «El Channel Manager cambia cómo piensa el agente; el Manager cambia cuánto trabaja y con qué recursos.»

### 0:10 · Diapositiva 3 · Demo: crear un segmento (10 min)
**Hace (A):** Configuración → selecciona la configuración de práctica → pestaña **Segmento**.
**Hace:** en «Canales digitales», abre el filtro: **tipo de evento** en `paymentRT`, `paymentNRT`, `login`, `registration`… Agrega una segunda condición con **Y (AND)**: **regla disparada** en una regla de pagos, por ejemplo `CUSTOMER - Score1000PSE` (el catálogo no trae ninguna regla llamada «transferencias»; búscala con «PSE»).
**Dice:** «El filtro decide qué alertas atiende el segmento. Se arma con tipo de evento, punto de integración y regla disparada.»
**Ojo:** el filtro de segmento **no admite monto ni hora**. Esos criterios van en las rúbricas o en las reglas deterministas de cada etapa.
**Ojo:** la versión que está en producción es de solo lectura. Para editar hay que pulsar **«Crear nueva versión basada en…»**. En la demo **no guardes**: termina con **Restaurar cambios → Confirmar restauración**.
**Señala:** el interruptor del segmento está deshabilitado para el Channel Manager: solo Manager o Release Manager lo encienden.

### 0:20 · Diapositivas 4–5 · Etapas y evaluación (15 min)
**Hace (A):** pestaña **Agente** → Canales digitales → recorre las etapas (Determinístico, Perfilamiento, Detector, Adversarial, Clasificación, Analista, Ejecutor).
**Hace:** abre **Visualizador de contrato JSON** y cambia el **modelo de lenguaje** de una sola etapa.
**Dice:** «Una etapa por versión, para poder atribuir el efecto.»
**Hace:** pestaña **Evaluación** → señala modelo del juez, intervalo de muestreo (30 min) y prompt.
**Ojo:** en «Capacitación · práctica» el Detector no tiene prompt ni etiquetas de salida, y el prompt de evaluación está vacío. La pantalla marca en rojo «Debes definir etiquetas de salida…»: es normal en la práctica. No guardes esa versión; úsalo como ejemplo de la guarda del sistema (ver Plan B).

### 0:35 · Diapositiva 6 · Ejemplo de ajuste (5 min)
**Dice:** narra el caso de compras pequeñas escaladas y los cinco pasos. «Esto lo vamos a desplegar de verdad en la sesión 6.»
**Hace:** abre la v2 de «Capacitación · práctica» y muestra la rúbrica «Dispositivo nuevo o manipulado». Esta es la «v14» del hilo: en el ambiente de capacitación se llama v2.

### 0:40 · Diapositiva 7 · Biblioteca (10 min)
**Hace (A):** Biblioteca → Base de conocimiento → **Modus operandi** → abre «Suplantación telefónica».
**Señala:** taxonomía, descripción y **playbook** (icono del libro): estrategia, método de resolución y los dos respaldos («Si no hay voicebot» → analista, «Si no hay analista» → bloqueo soft).
**Dice:** «La descripción se indexa: si es vaga, el agente no la encuentra.»

### 0:50 · Diapositiva 8 · Asistente (10 min)
**Hace (A):** botón **Asistente ARIA** → **Nueva** conversación → pega:
> «Crea un modus operandi a partir de este reporte: el estafador llama haciéndose pasar por el banco, pide instalar una app de soporte remoto y luego hace una transferencia a una cuenta nueva.»

**Debe verse:** el asistente responde con la estructura propuesta (nombre, narrativa, señales, playbook).
**Dónde está el botón:** en un solo lugar, **dentro de la respuesta del asistente**: aparecen los botones **«Crear borrador de …»** (taxonomía, modus operandi, flag, caso similar, watchlist…). Pulsa **«Crear borrador de modus operandi»**. Para que salga completo, escribe **en un solo mensaje** título, narrativa, taxonomía (por su nombre), estrategia, resolución y los dos respaldos; el borrador se arma solo con ese mensaje.
**Debe verse:** al terminar, bajo la respuesta quedan dos botones: **«Ver detalle»** (abre el panel «Propuesta de modus operandi» con las validaciones en verde y la etiqueta «Verificado») y **«Aprobar»** (muestra el contenido y el diff para confirmar). Si falta algo, el panel muestra «Revisión requerida» y la lista **«Puntos por completar»**.
**Hace:** **«Aprobar» → «Confirmar y aplicar»** crea el modus operandi en la Biblioteca (no hace falta volver al mensaje anterior). Si faltan datos, el botón «Aprobar» queda deshabilitado: pide el ajuste por el chat en un mensaje completo y vuelve a crear el borrador.
**Ojo:** la taxonomía se indica por su **nombre** («Toma de control del dispositivo»); el asistente la resuelve solo. El método de resolución es opcional. «Aprobar» no se ejecuta por responder «sí» en el chat: siempre pasa por el diálogo de confirmación.
**Dice:** «Nada se aplica sin su confirmación. Nunca pegue datos de clientes.»

### 1:00 · Diapositiva 9 · Modelos (5 min)
**Hace (A):** Modelos → Catálogo → señala el modelo activo (`capacitacion-xgb-base-…`, ROC-AUC 0,681 · F1 0,649) y el candidato (`…biocatch…`, 0,706 · 0,644). No activa nada.

### 1:05 · Diapositivas 10–11 · Operación e incidente (20 min)
**Hace (B):** Configuración → **Operación (inmediata)**.
**Narra el incidente:** «Viernes 7 p. m., dos analistas faltan.»
**Hace:** en **Analistas — disponibilidad**, perfil «Día regular», baja las horas **0 a 5** de 3 a 1 → **Guardar y aplicar** (una sola vez: el botón se atenúa al aplicar). «Disponibilidad ahora» pasa de 3/3 a 1/1 analistas libres si la hora actual está en esa franja.
**Hace:** muestra los **slots de voicebot** (20) y, en **Manejo de encolamiento**, el **descarte por monto**.
**Pregunta:** «¿Bajamos la llave de paso?» → No: enviaría más alertas a analistas.
**Hace:** abre el **historial de cambios** (al final de la pestaña) y muestra el registro: fecha, usuario y «Matriz de analistas: (editado) → (editado)». El historial **no muestra los valores**: narra tú qué horas cambiaron y de cuánto a cuánto. **Revierte** las horas 0–5 a 3 y vuelve a **Guardar y aplicar**; quedan dos registros.

### 1:25 · Diapositiva 12 · Aprobaciones (10 min)
**Hace (B):** baja a **Solicitudes de despliegue** y aplica la lista de revisión de cinco puntos a la solicitud «v2 · rúbrica de dispositivos nuevos en Digital», sin aprobarla.
**Cuidado:** **«Aprobar y desplegar» aprueba de inmediato**, sin diálogo de confirmación, y deja la v2 en producción. En la demo no lo pulses. Si pasa, sigue «Restablecer el escenario» (más abajo).
**Dónde se mira cada punto:**
1. *Test corrido con esta versión:* Grafo de versiones → la v2 figura como «Probada»; la evidencia está en el motivo.
2. *Vista previa solo con lo esperado:* el botón **«Solicitar despliegue»** (Channel Manager) muestra «Cambios frente a producción (2)»: la descripción y las rúbricas.
3. *Motivo con problema y evidencia:* el texto de la solicitud (Problema · Cambio · Evidencia · Reversa).
4. *Fecha de migración razonable:* pestaña **General → Ventana de migración de configuración**.
5. *Quien solicita es otra persona:* columna **Solicitante** («Seed capacitación (channel_manager)») frente a quien aprueba.

### 1:35 · Diapositiva 13 · Leer indicadores (5 min)
**Hace (A):** Monitor → **Indicadores de área**, rango **Mes**, filtro **segmento Canales digitales** (el filtro de canal usa los códigos del origen: GL, OM…).
**Debe verse:** procesado por ARIA 73,8 % (11.012 de 14.921 alertas), tiempo medio de resolución 55,2 s y marcadas fraude / no fraude 487 / 10.525; en Indicadores generales, fraude no detectado 10,9 % y falsos positivos 1,1 %, marcados «en maduración».

### 1:40 · Diapositiva 14 · Práctica (20 min)
Parejas Channel Manager / Manager hacen los ejercicios, cada una en su «Capacitación · práctica · pareja NN».
**Ojo:** la llave de paso y la matriz de analistas son globales. Si diez Managers las mueven a la vez, se pisan: pedir que cada pareja cambie y revierta en su turno, o que solo una lo haga en pantalla compartida.

## Plan B
| Si… | Entonces… |
|---|---|
| El asistente no responde («El chat no está disponible») | Mostrar la captura de la diapositiva 8 y explicar el flujo. |
| No hay modelo activo | Explicar con la captura y dejarlo para la sesión 4. |
| Guardar la versión falla la validación | Leer el mensaje en voz alta: es un buen ejemplo de la guarda del sistema. |
| «Aprobar» queda deshabilitado en el borrador del asistente | Abrir «Ver detalle», mostrar «Puntos por completar» y reenviar un único mensaje con todos los datos (título, narrativa, taxonomía por nombre, estrategia, resolución y respaldos). |

## Restablecer el escenario
Si alguien aprueba por error la solicitud de la v2 (la v2 queda en producción y se pierde la solicitud pendiente):

1. **Channel Manager:** Configuración → «Capacitación · práctica» → versión **v1** → **Solicitar despliegue** → título y mensaje (problema, cambio, evidencia, reversa) → **Enviar solicitud**.
2. **Manager:** Configuración → Solicitudes de despliegue → **Aprobar y desplegar** esa solicitud. La v1 vuelve a producción.
3. **Desde `backend/`:** `make training-seed PHASES=configuration`. Crea otra vez la solicitud «v2 · rúbrica de dispositivos nuevos en Digital», pendiente y con sus 2 cambios.
