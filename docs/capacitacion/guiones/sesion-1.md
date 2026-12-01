# Guion · Sesión 1 — Plataforma Parte 1

**Duración:** 90 min · **Audiencia:** todos los roles · **Presentación:** `sesion-1-plataforma-parte-1.html`

## Elenco
| Pestaña | Usuario | Para qué |
|---|---|---|
| A | Manager | Recorrido completo del menú y detalle de alerta |
| B | Ops Analyst | Mostrar que el menú cambia según el rol |
| C | Fraud Reviewer | Mostrar el menú mínimo (solo Histórico) |

## Preparación
- [ ] La **alerta de Ana** existe, ya pasó por todo el pipeline y tiene razonamiento completo (perfilamiento, decisión, adversarial, playbook). Anotar su URL `/alerta/<id>`.
- [ ] Hay alertas en las últimas 24 h para que el Dashboard no muestre «sin datos».
- [ ] La cola de analistas no está desbordada con alertas viejas.

## Guion

### 0:00 · Diapositivas 1–3 · Apertura y qué es ARIA (15 min)
**Dice:** «ARIA no reemplaza al analista: resuelve lo que puede resolver con evidencia y escala el resto. Vamos a repetir tres ideas todo el programa: decide con evidencia, opera con control, mejora con medición.»
**Hace:** nada en ARIA todavía. Recorre las seis capacidades anticipando en qué sesión se ve cada una.

### 0:15 · Diapositiva 4 · El camino de una alerta (10 min)
**Dice:** cuenta los seis pasos con la alerta de Ana como hilo: «A las 2:14 de la mañana llega esta transferencia…».
**Pregunta al grupo:** «¿Qué pasa si el agente está apagado?» → se escala directo a un analista y queda registrada.

### 0:25 · Diapositiva 5 · Demo: la línea de tiempo (10 min)
**Hace (pestaña A):** abre `/alerta/<id de Ana>` → pestaña **Razonamiento del agente**.
**Debe verse:** línea de tiempo con Ejecutor, Reglas deterministas, Perfilamiento, Adversarial, Detector, cada uno con tiempo y modelo.
**Dice:** «Cada etapa deja rastro. Si alguien pregunta por qué ARIA decidió algo, la respuesta está aquí.»
**Hace:** expande el paso Adversarial y lee la objeción en voz alta.

### 0:35 · Diapositiva 6 · Ingreso y roles (5 min)
**Hace:** muestra lado a lado las pestañas A, B y C. Señala cómo cambia el menú lateral.
**Dice:** «El rol viene del servidor; no se elige al entrar.» Señala **ARIA Agente · Operativo** abajo del menú.
**Dinámica:** cada participante entra con su usuario y dice en voz alta qué módulos ve.

### 0:40 · Diapositivas 7–9 · Recorrido por los módulos (15 min)
**Hace (pestaña A):** recorre el menú en este orden, 1 minuto por módulo:
1. **Dashboard** → señala filtros, indicadores generales y distribución en tiempo real.
2. **En proceso** → pestañas *Alertas en proceso* y *Pending Alerts for Analyst*.
3. **Histórico** → columna Marca / resultado.
4. **Monitor** → pestañas de indicadores (solo nombrarlas; se ven en la sesión 4).
5. **Biblioteca**, **Configuración**, **Respaldos** → solo entrar y decir qué pregunta responde cada uno.

### 0:55 · Diapositiva 10 · Anatomía de la alerta (10 min)
**Hace:** vuelve a la alerta de Ana → pestaña **Resumen**. Recorre perfilamiento del usuario, de la transacción, histórico y la tarjeta **Decisión del agente**.
**Hace:** abre la pestaña **Evento original (ARIC)** y señala los campos faltantes del esquema, si los hay.

### 1:05 · Diapositivas 11–12 · Ejemplo y vocabulario (10 min)
**Dice:** narra el caso de Ana con el flujo de la diapositiva 11. Deja visible el glosario dos minutos.
**Pregunta:** «¿Qué diferencia hay entre la decisión del agente y el fraud_label?»

### 1:15 · Diapositiva 13 · Práctica (15 min)
Los participantes, con su propio usuario, abren una alerta resuelta y explican la decisión en una frase.

### 1:30 · Diapositiva 14 · Cierre
Tarea: revisar dos alertas más antes de la sesión 2.

## Plan B
| Si… | Entonces… |
|---|---|
| La alerta de Ana no tiene razonamiento | Usar la captura de la diapositiva 5 (clic para ampliar) y seguir. |
| El Dashboard dice «sin datos» | Cambiar el rango a **Mes**. |
| El menú dice «No disponible» | La API cayó: seguir con las capturas de la presentación. |
