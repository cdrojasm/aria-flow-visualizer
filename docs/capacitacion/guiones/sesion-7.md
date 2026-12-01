# Guion · Sesión 7 — Rollbacks, Remarcación y Otros

**Duración:** 90 min · **Audiencia:** todos los roles · **Presentación:** `sesion-7-rollbacks-remarcacion-otros.html`

## Elenco
| Pestaña | Usuario | Para qué |
|---|---|---|
| A | Ops Analyst | Detectar el problema |
| B | Channel Manager | Confirmar la versión y pedir la reversa |
| C | Release Manager | Aprobar el rollback y revertir un release |
| D | Manager | Llave de paso, respaldos |
| E | Fraud Reviewer | Remarcar la alerta de Ana; archivo y retención |

## Preparación
- [ ] La **v14** está en producción y la **v13** fue desplegada antes (es el punto seguro).
- [ ] Hay un **release del optimizador** en Canary 25 (de la sesión 5) para revertir.
- [ ] La **alerta de Ana** fue resuelta (sesión 4) y su marca está **Pendiente** de revisión.
- [ ] Hay al menos un **respaldo completado** reciente en Respaldos.
- [ ] Hay una alerta de más de un año en el **Archivo**, o un UUID conocido para buscar.

## Guion

### 0:00 · Diapositivas 1–3 · Los tres niveles (15 min)
**Hace (D):** Operación → señala la **Llave de paso** y el **Estado del agente**. No los cambia todavía.
**Dice:** «El nivel 1 contiene el daño; el 2 y el 3 lo corrigen.»

### 0:15 · Diapositiva 4 · Decidir (5 min)
**Pregunta al grupo** cada fila de la tabla antes de mostrar la respuesta.

### 0:20 · Diapositiva 5 · Demo: rollback de la v14 (15 min)
**Hace (A):** Dashboard → Histórico → señala la marca de despliegue de la v14 y el salto en «referidas a analista».
**Hace (B):** Configuración → grafo de versiones → selecciona la **v13** (desplegada antes) → **Activar esta versión** → **Desplegar ahora** con motivo:
> «La v14 duplicó las escaladas a analista en Digital desde su despliegue; se vuelve a la v13 mientras se analiza.»

**Hace (C):** Solicitudes de despliegue → **Aprobar y desplegar**.
**Pregunta:** «¿Había que bajar la llave de paso?» → No: el problema eran escaladas, no errores.

### 0:35 · Diapositiva 6 · Revertir un release (5 min)
**Hace (C):** Monitor → Optimizador → releases → el release en Canary 25 → **Rollback** con el motivo de la diapositiva.
**Debe verse:** estado **ROLLED_BACK** con el motivo registrado.

### 0:40 · Diapositivas 7–10 · Remarcación (25 min)
**Narra:** «Tres semanas después, el cliente de la alerta de Ana…». Para este demo, invertir el caso: la alerta que el analista dejó pasar resultó fraude, o la que bloqueó resultó legítima.
**Hace (E):** Histórico → busca la alerta → **Revisar fraude** → resultado real → motivo:
> «Cliente presentó contracargo; validado con el área de disputas que no reconoce la compra. Ref. caso [número].»

**Debe verse:** la revisión en la **auditoría de revisiones**.
**Hace (A):** Dashboard → **Revisión del equipo de fraude** → revisadas con cambio sube en 1.
**Hace (E):** muestra **Descargar plantilla** y **Cargar CSV de revisiones** para volumen (sin cargar).

### 1:05 · Diapositivas 11–12 · Respaldos y archivo (10 min)
**Hace (D):** Respaldos → historial → **Descargar JSON**. **No restaura.**
**Hace (E):** Histórico → **Archivo** → busca por UUID → muestra **Retener** una alerta con motivo y luego **levantar** la retención.

### 1:15 · Diapositivas 13–15 · Preguntas frecuentes y cierre del programa (15 min)
Anotar las preguntas nuevas para el documento vivo. Presentar la evaluación final integradora.

## Plan B
| Si… | Entonces… |
|---|---|
| No hay una versión anterior desplegada | Explicar con el grafo y la captura; no improvisar un rollback sobre producción. |
| No hay release en canary | Mostrar la diapositiva 6 y el estado de un release existente. |
| El Archivo no tiene alertas | Mostrar la búsqueda vacía y explicar que solo guarda alertas de más de un año. |
