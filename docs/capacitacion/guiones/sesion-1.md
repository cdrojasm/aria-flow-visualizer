# Guion · Sesión 1 — Plataforma Parte 1

**Duración:** 90 min · **Audiencia:** todos los roles · **Presentación:** `sesion-1-plataforma-parte-1.html`

## Elenco
| Pestaña | Usuario | Para qué |
|---|---|---|
| A | Manager | Recorrido completo del menú y detalle de alerta |
| B | Ops Analyst | Mostrar que el menú cambia según el rol |
| C | Fraud Reviewer | Mostrar el menú mínimo (solo Histórico) |

## Preparación
- [ ] La **alerta de Ana** existe, ya pasó por todo el pipeline y tiene razonamiento completo (perfilamiento, ancla numérica, decisión, adversarial, playbook). Anotar su URL `/alerta/<id>`.
- [ ] Hay alertas en las últimas 24 h para que el Dashboard no muestre «sin datos».
- [ ] La cola de analistas no está desbordada con alertas viejas.

## Guion

### 0:00 · Diapositivas 1–3 · Agenda y objetivo del programa (10 min)
**Dice:** «Son siete sesiones. Hoy y en la 2 y la 7 estamos todos; la 3 y la 4 se dividen por rol.»
**Dice sobre el objetivo:** «Vamos a explicar cada capacidad de ARIA desde el rol que la usa, con un ejemplo en vivo.» Lee una tarjeta por rol.
**Dinámica:** cada participante dice en cuál tarjeta se reconoce.

### 0:10 · Diapositiva 4 · Vocabulario común (10 min)
**Dice:** presenta los doce términos antes de entrar a la plataforma. Detenerse en tres:
- **fraud_label**: «el agente decide en minutos; la verdad la confirma después el equipo de fraude».
- **Maduración**: «por eso los indicadores recientes pueden moverse».
- **Ancla numérica**: «un puntaje de riesgo que no decide; le da al LLM una referencia cuantitativa para razonar».

### 0:20 · Diapositivas 5–6 · Qué es ARIA y sus capacidades (15 min)
**Dice:** «ARIA no reemplaza al analista: resuelve lo que puede resolver con evidencia y escala el resto. Tres ideas para todo el programa: decide con evidencia, opera con control, mejora con medición.»
**Hace:** recorre las seis capacidades anticipando en qué sesión se ve cada una.

### 0:35 · Diapositiva 7 · El camino de una alerta (10 min)
**Dice:** cuenta los seis pasos con la alerta de Ana como hilo: «A las 2:14 de la mañana llega esta transferencia…». En el paso 3: «el ancla numérica orienta al LLM, pero la decisión sale del razonamiento con evidencia».
**Pregunta al grupo:** «¿Qué pasa si el agente está apagado?» → se escala directo a un analista y queda registrada.

### 0:45 · Diapositiva 8 · Demo: la línea de tiempo (10 min)
**Hace (pestaña A):** abre `/alerta/<id de Ana>` → pestaña **Razonamiento del agente**.
**Debe verse:** línea de tiempo con Ejecutor, Reglas deterministas, Perfilamiento, Adversarial, Detector, cada uno con tiempo y modelo.
**Hace:** expande el paso Adversarial y lee la objeción en voz alta.

### 0:55 · Diapositivas 9–12 · Recorrido por la plataforma (20 min)
**Hace:** muestra lado a lado las pestañas A, B y C y cómo cambia el menú lateral. Señala **ARIA Agente · Operativo**.
**Hace (pestaña A):** recorre el menú, 1 minuto por módulo:
1. **Dashboard** → filtros, indicadores generales y distribución en tiempo real.
2. **En proceso** → pestañas *Alertas en proceso* y *Pending Alerts for Analyst*.
3. **Histórico** → columna Marca / resultado.
4. **Monitor**, **Biblioteca**, **Modelos**, **Configuración**, **Respaldos** → solo entrar y decir qué pregunta responde cada uno.

### 1:15 · Diapositivas 13–14 · Anatomía de la alerta y caso de Ana (15 min)
**Hace:** vuelve a la alerta de Ana → pestaña **Resumen**: perfilamiento, decisión del agente y playbook. Luego **Evento original (ARIC)** y los campos faltantes del esquema, si los hay.
**Dice:** narra el caso con el flujo de la diapositiva 14.
**Pregunta:** «¿Qué pasaría si el voicebot no tiene cupo?» → el playbook define el respaldo: la cola de analistas.

### 1:30 · Diapositiva 15 · Cierre
Tarea: revisar dos alertas antes de la sesión 2 y traer una duda sobre qué rol hace qué.

## Plan B
| Si… | Entonces… |
|---|---|
| La alerta de Ana no tiene razonamiento | Usar la captura de la diapositiva 8 (clic para ampliar) y seguir. |
| El Dashboard dice «sin datos» | Cambiar el rango a **Mes**. |
| El menú dice «No disponible» | La API cayó: seguir con las capturas de la presentación. |
