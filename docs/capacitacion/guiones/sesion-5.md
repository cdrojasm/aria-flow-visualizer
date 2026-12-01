# Guion · Sesión 5 — Agente Optimizador

**Duración:** 90 min · **Audiencia:** Channel Managers, Data Analysts, Release Managers · **Presentación:** `sesion-5-agente-optimizador.html`

> Una sesión del optimizador tarda más que una clase. El guion usa **dos sesiones**: una que se lanza en vivo y otra **preparada el día anterior** que ya tiene veredictos y una espera de aprobación.

## Elenco
| Pestaña | Usuario | Para qué |
|---|---|---|
| A | Channel Manager | Lanzar, aprobar esperas, solicitar release |
| B | Manager | Límites del optimizador |
| C | Release Manager | Aprobar y avanzar el release |

## Preparación
- [ ] Optimizador habilitado y con prompts activos.
- [ ] **Sesión preparada**: meta «Revisa si las alertas de Digital en la noche generan más falsos positivos», con al menos un experimento **Cumplió el objetivo**, uno **Sin cambios** y una espera **Esperando al Channel Manager**.
- [ ] Hay **marcas maduras** suficientes en el periodo (al menos 30 por corte).
- [ ] Presupuesto bajo configurado para que la sesión en vivo no gaste de más.

## Guion

### 0:00 · Diapositivas 1–3 · Qué es y sus límites (15 min)
**Dice:** «Es un investigador con presupuesto, no un piloto automático.» Lee las dos columnas: puede / no puede.

### 0:15 · Diapositivas 4–5 · El ciclo y dónde vive (10 min)
**Hace (B):** Configuración → **Asistente y optimizador** → señala habilitado, sesiones concurrentes, candidatos por sesión y tope de presupuesto.

### 0:25 · Diapositivas 6–7 · Demo: lanzar (15 min)
**Hace (A):** Configuración → pestaña **Optimizador** → **Lanzar optimizador**.
**Hace:** primero escribe en notas «Revisa la alerta 8f3a del cliente Pérez» → **Debe verse:** el sistema bloquea datos personales.
**Hace:** escribe la meta bien planteada: «La precisión cae en alertas de montos altos; empieza por ahí». Marca **Configuración** y **Modelos**. Costo máximo bajo. **Revisar y confirmar**.
**Dice:** «Síntoma, segmento, por dónde empezar.»

### 0:40 · Diapositivas 8–9 · Acompañar y aprobar (15 min)
**Hace (A):** Monitor → **Optimizador** → señala sesiones en curso y «Esperando al Channel Manager».
**Hace:** abre la **sesión preparada** → línea de tiempo → espera → **Dar contexto**:
> «Revisa si las alertas de Digital en la noche generan más falsos positivos.»

**Dice:** «Solo el Channel Manager aprueba más presupuesto o iteraciones, y queda auditado.»

### 0:55 · Diapositivas 10–11 · Evaluación y veredictos (10 min)
**Hace (A):** en la sesión preparada → **Experimentos** → abre el que **Cumplió el objetivo**: línea base contra candidato y muestra usada. Luego uno **Sin cambios**.

### 1:05 · Diapositiva 12 · Del experimento a producción (10 min)
**Hace (A):** pestaña de **releases** del optimizador (Liberación de experimentos) → pega UUID de sesión y de experimento → **Validar**.
**Dice:** «La validación retrospectiva reproduce el pipeline real con 30 observaciones; puede tardar.»
**Hace (A):** solicita el release con título y motivo.
**Hace (C):** aprueba → avanza a **Shadow**. Explica Canary 25, 50 y Full sin avanzar.

### 1:15 · Diapositivas 13–14 · Práctica y cierre (15 min)
Cada Channel Manager escribe una meta con la fórmula y la comparte.

## Plan B
| Si… | Entonces… |
|---|---|
| «El optimizador está deshabilitado» | Habilitarlo en Asistente y optimizador (pestaña B) en vivo: también enseña. |
| La sesión preparada no tiene experimento exitoso | Explicar el release con la diapositiva 12 y la captura. |
| La validación retrospectiva queda en RUNNING | Seguir con la explicación; volver al final de la sesión. |
